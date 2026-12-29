package gg.libpaste.launcher;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.security.MessageDigest;

class UpdaterTest {
    static String list, leaked = null;
    static byte[] app = new byte[300000], sent = app;
    static int status = 200;

    static void answer(HttpExchange x, int code, byte[] body) throws java.io.IOException { x.sendResponseHeaders(code, body.length == 0 ? -1 : body.length); if (body.length > 0) x.getResponseBody().write(body); x.close(); }
    static void check(String what, boolean ok) { if (!ok) throw new AssertionError(what); System.out.println("ok " + what); }
    static String release(String tag, long id, String name, String more) { return "{\"tag_name\":\"" + tag + "\",\"name\":\"Name " + tag + "\",\"body\":\"new things\"," + more + "\"assets\":[{\"id\":" + id + ",\"name\":\"" + name + "\",\"state\":\"uploaded\",\"size\":" + app.length + ",\"digest\":\"DIGEST\"}]}"; }
    static String release(String tag, long id, String more) { return release(tag, id, "LibPaste.apk", more); }

    public static void main(String[] a) throws Exception {
        for (int i = 0; i < app.length; i++) app[i] = (byte) (i * 7);
        StringBuilder hex = new StringBuilder("sha256:"); for (byte b : MessageDigest.getInstance("SHA-256").digest(app)) hex.append(String.format("%02x", b));
        HttpServer files = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0), api = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        files.createContext("/", x -> { if (x.getRequestHeaders().containsKey("Authorization")) leaked = "yes"; answer(x, 200, sent); });
        api.createContext("/", x -> {
            String path = x.getRequestURI().getPath();
            if (x.getRequestHeaders().containsKey("Authorization")) leaked = "yes";
            if (status != 200) answer(x, status, new byte[0]);
            else if (path.endsWith("/releases")) answer(x, 200, list.getBytes("UTF-8"));
            else if (path.endsWith("/assets/7")) { x.getResponseHeaders().add("Location", "http://127.0.0.1:" + files.getAddress().getPort() + "/file"); answer(x, 302, new byte[0]); }
            else answer(x, 500, new byte[0]);
        });
        files.start(); api.start();
        Updater u = new Updater("http://127.0.0.1:" + api.getAddress().getPort() + "/repos/a/b");
        list = "[]"; check("an empty repo is fine", u.newest() == null);
        list = ("[" + release("build-312000002", 5, "") + "," + release("build-312000010", 7, "") + "," + release("build-312000099", 8, "\"draft\":true,") + "," + release("other", 9, "") + "]").replace("DIGEST", hex);
        Updater.Build b = u.newest(); check("the newest one wins", b.code == 312000010L && b.notes.equals("new things") && b.size == app.length);
        list = ("[" + release("3.13.0", 5, "") + "," + release("v3.13.1", 7, "") + "," + release("build-313020000", 8, "\"draft\":true,") + "," + release("3.13.0", 9, "LibPasteLoader.apk", "") + "]").replace("DIGEST", hex);
        Updater.Build v = u.newest(); check("a version tag works too", v.code == 313010000L && v.url.endsWith("/assets/7"));
        File to = File.createTempFile("libpaste", ".apk"); int[] last = { 0 };
        u.download(v, to, p -> last[0] = p); check("it comes in whole", java.util.Arrays.equals(Files.readAllBytes(to.toPath()), app) && last[0] == 100); check("no key is ever sent", leaked == null);
        sent = app.clone(); sent[5]++; try { u.download(v, to, null); check("a changed file", false); } catch (java.io.IOException e) { check("a changed file is thrown away", !to.exists()); }
        sent = java.util.Arrays.copyOf(app, 1000); try { u.download(v, to, null); check("half a file", false); } catch (java.io.IOException e) { check("half a file is thrown away", !to.exists()); }
        status = 404; try { u.newest(); check("a missing repo", false); } catch (java.io.IOException e) { check("a missing repo says so", e.getMessage().contains("No GitHub release")); }
        check("build and version tags make codes", Updater.codeOf("build-313000001") == 313000001L && Updater.codeOf("3.13.0") == 313000000L && Updater.codeOf("v3.13.1") == 313010000L && Updater.codeOf("other") == -1);
        files.stop(0); api.stop(0); System.out.println("updater ok");
    }
}
