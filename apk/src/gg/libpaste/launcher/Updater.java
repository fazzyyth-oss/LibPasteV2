package gg.libpaste.launcher;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Finds and downloads new public builds from GitHub releases. */
class Updater {
    static final String FILE = "LibPaste.apk";
    interface Progress { void at(int percent); }
    static class Build { long code, size; String name, notes, url, digest; }

    private final String repo;
    Updater(String repo) { this.repo = repo; }

    /** Null when nothing was released yet. */
    Build newest() throws Exception {
        HttpURLConnection c = open(repo + "/releases?per_page=20", "application/vnd.github+json");
        JSONArray all;
        try {
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            pour(c.getInputStream(), text, 0, null, null);
            all = new JSONArray(text.toString("UTF-8"));
        } finally {
            c.disconnect();
        }
        Build best = null;
        for (int i = 0; i < all.length(); i++) {
            JSONObject r = all.optJSONObject(i);
            if (r == null || r.optBoolean("draft", false)) continue;
            long code = codeOf(r.optString("tag_name", ""));
            if (code <= 0 || (best != null && code <= best.code)) continue;
            JSONArray files = r.optJSONArray("assets");
            if (files == null) continue;
            JSONObject exact = null, other = null;
            for (int k = 0; k < files.length(); k++) {
                JSONObject f = files.optJSONObject(k);
                if (f == null || !"uploaded".equals(f.optString("state"))) continue;
                String name = f.optString("name", ""), low = name.toLowerCase(Locale.ROOT);
                if (!low.endsWith(".apk") || low.contains("loader")) continue;
                if (FILE.equals(name)) exact = f;
                else if (other == null) other = f;
            }
            JSONObject asset = exact != null ? exact : other;
            if (asset == null) continue;
            Build b = new Build();
            b.code = code;
            b.size = asset.optLong("size", 0);
            b.name = r.isNull("name") ? r.optString("tag_name", "") : r.optString("name", r.optString("tag_name", ""));
            b.notes = r.isNull("body") ? "" : r.optString("body", "").trim();
            b.url = repo + "/releases/assets/" + asset.optLong("id", 0);
            b.digest = asset.isNull("digest") ? "" : asset.optString("digest", "");
            best = b;
        }
        return best;
    }

    /** Turns build-313000001 or 3.13.1 tags into the version code of the app. */
    static long codeOf(String tag) {
        if (tag == null) return -1;
        String t = tag.trim();
        if (t.startsWith("build-")) {
            String n = t.substring(6);
            if (!n.matches("[0-9]{1,12}")) return -1;
            try { long code = Long.parseLong(n); return code > 0 ? code : -1; } catch (NumberFormatException e) { return -1; }
        }
        if (t.startsWith("v") || t.startsWith("V")) t = t.substring(1);
        String[] parts = t.split("\\.");
        if (parts.length < 2 || parts.length > 3) return -1;
        try {
            long major = Long.parseLong(parts[0]), minor = Long.parseLong(parts[1]), patch = parts.length == 3 ? Long.parseLong(parts[2]) : 0;
            if (major < 0 || minor < 0 || minor >= 10000 || patch < 0 || patch >= 10000) return -1;
            return (major * 10000 + minor * 100 + patch) * 10000L;
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    void download(Build b, File to, Progress progress) throws Exception {
        if (b.url == null || b.url.isEmpty()) throw new IOException("This release has no download link.");
        HttpURLConnection c = open(b.url, "application/octet-stream");
        MessageDigest sum = MessageDigest.getInstance("SHA-256");
        long got;
        try (OutputStream out = new FileOutputStream(to)) {
            got = pour(c.getInputStream(), out, b.size, sum, progress);
        } finally {
            c.disconnect();
        }
        StringBuilder hex = new StringBuilder("sha256:");
        for (byte x : sum.digest()) hex.append(String.format("%02x", x));
        boolean sizeBad = b.size > 0 && got != b.size;
        boolean sumBad = b.digest.startsWith("sha256:") && !b.digest.equalsIgnoreCase(hex.toString());
        if (sizeBad || sumBad) {
            to.delete();
            throw new IOException("The download broke in the middle. Try it again.");
        }
    }

    private static long pour(InputStream from, OutputStream to, long size, MessageDigest sum, Progress progress) throws IOException {
        long got = 0;
        int told = -1;
        try (InputStream in = from) {
            byte[] part = new byte[65536];
            for (int n; (n = in.read(part)) > 0; ) {
                to.write(part, 0, n);
                if (sum != null) sum.update(part, 0, n);
                got += n;
                if (size > 0 && got > size) break;
                int now = size > 0 ? (int) (got * 100 / size) : 0;
                if (progress != null && now != told) progress.at(told = now);
            }
        }
        return got;
    }

    /** GitHub sends you to another server for files. Only https is ever followed. */
    private static HttpURLConnection open(String url, String kind) throws IOException {
        URL at = new URL(url);
        for (int hop = 0; hop < 6; hop++) {
            HttpURLConnection c = (HttpURLConnection) at.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", "LibPaste");
            c.setRequestProperty("Accept", kind);
            c.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
            int code = c.getResponseCode();
            if (code == 200) return c;
            String next = c.getHeaderField("Location");
            c.disconnect();
            if (code >= 301 && code <= 308 && next != null) {
                URL to = new URL(at, next);
                if (at.getProtocol().equals("https") && !to.getProtocol().equals("https")) throw new IOException("GitHub answered with an unsafe link.");
                at = to;
                continue;
            }
            if (code == 403 || code == 429) throw new IOException("GitHub is busy right now. Try again later.");
            if (code == 404) throw new IOException("No GitHub release was found for this app.");
            throw new IOException("GitHub said " + code + ".");
        }
        throw new IOException("GitHub sent us in circles.");
    }
}
