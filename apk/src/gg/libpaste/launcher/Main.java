package gg.libpaste.launcher;

import android.app.Activity;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.OvershootInterpolator;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.PopupWindow;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.util.Arrays;

/** One big button that sets everything up and starts Gorilla Tag with the menu. */
public class Main extends Activity {
    static final int BACK = 0xff0b0b10, CARD = 0xff15151d, EDGE = 0xffff7ab8, TEXT = 0xffffffff, SOFT = 0xffa3a3b5, BAD = 0xffff6b81;
    static final String NO_ROOT = "LibPaste has no root yet.\n\n1. Open SukiSU and go to Superuser\n2. Find LibPaste and turn it on\n3. Close this app fully and open it again";
    static final String UPDATE_REPO = "https://api.github.com/repos/fazzyyth-oss/LibPasteV2";

    private final Handler main = new Handler(Looper.getMainLooper());
    private TextView launch, stop, log, update, title, detail, banner;
    private FrameLayout root;
    private File pack, status;
    private Updater updater;
    /** The newer build that was found. */
    private Updater.Build found;
    private String versionName = "";
    private boolean shown, busy;
    /** While this is true the text on screen comes from the status file. */
    private boolean following;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        try {
            String name = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            versionName = name == null ? "" : name;
        } catch (Exception ignored) { }
        pack = new File(getFilesDir(), "pack");
        status = new File(pack, "status.txt");
        updater = new Updater(UPDATE_REPO);
        build();
        say("Ready", "Press the button and your game opens with the menu in it.", SOFT);
        check(true);
    }

    @Override protected void onResume() { super.onResume(); shown = true; if (following) follow.run(); }
    @Override protected void onPause() { super.onPause(); shown = false; main.removeCallbacks(follow); }

    // ---- what the buttons do

    private void start(final String mode) {
        if (busy) return;
        busy(true);
        say(mode.equals("run") ? "Starting" : "Stopping", "Getting the files ready...", SOFT);
        new Thread() {
            @Override public void run() {
                String problem = null;
                try {
                    unpack();
                    write(status, "");
                    String injector = getApplicationInfo().nativeLibraryDir + "/libfrida-inject.so";
                    if (!new File(injector).isFile()) throw new IOException("The injector is missing. Install the app again.");
                    String cmd = "sh '" + new File(pack, "go.sh") + "' '" + pack + "' '" + injector + "' " + mode;
                    // It gets its own session so it lives on when Android closes this app.
                    String out = root("[ \"$(id -u)\" = 0 ] || exit 9\nnohup setsid " + cmd + " </dev/null >/dev/null 2>&1 &\necho started\n");
                    if (out == null || !out.contains("started")) problem = NO_ROOT;
                } catch (Exception e) {
                    problem = "Something went wrong: " + e.getMessage();
                }
                final String bad = problem;
                main.post(new Runnable() {
                    @Override public void run() {
                        if (bad != null) { busy(false); say(NO_ROOT.equals(bad) ? "Root needed" : "That did not work", bad, BAD); return; }
                        following = true;
                        if (shown) { main.removeCallbacks(follow); follow.run(); }
                    }
                });
            }
        }.start();
    }

    private final Runnable follow = new Runnable() {
        @Override public void run() {
            String text = "";
            try { text = read(new FileInputStream(status)); } catch (IOException ignored) { }
            int end = text.indexOf("@done ");
            String body = (end < 0 ? text : text.substring(0, end)).replace("[LibPaste] ", "").trim();
            if (end < 0) {
                if (!body.isEmpty()) say("Working on it", body, SOFT);
                main.postDelayed(this, 400);
                return;
            }
            following = false;
            busy(false);
            boolean good = text.startsWith("@done 0", end);
            say(good ? "Done" : "That did not work", body, good ? SOFT : BAD);
        }
    };

    private void showLog() {
        if (busy) return;
        busy(true);
        new Thread() {
            @Override public void run() {
                String out;
                try { unpack(); out = root("[ \"$(id -u)\" = 0 ] || exit 9\nsh '" + new File(pack, "log.sh") + "'\n"); } catch (Exception e) { out = null; }
                final String text = out;
                main.post(new Runnable() {
                    @Override public void run() {
                        busy(false);
                        if (text == null || text.isEmpty()) say("Root needed", NO_ROOT, BAD); else say("Log", text.trim(), SOFT);
                    }
                });
            }
        }.start();
    }

    // ---- auto update through GitHub releases

    private void label() {
        update.setText("Version " + versionName);
        update.setContentDescription("Installed version " + versionName + ". Auto update");
    }

    /** The version at the bottom right opens a small window above it. */
    private void pressUpdate() {
        if (busy) return;
        showUpdatePopup();
    }

    private void showUpdatePopup() {
        final LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackground(shape(CARD, 0xff34343f, 16));
        box.setPadding(dp(18), dp(14), dp(18), dp(16));
        box.addView(text("Installed version", 13, SOFT, false));
        TextView ver = text(versionName, 18, TEXT, true);
        LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        vlp.topMargin = dp(2);
        box.addView(ver, vlp);
        final boolean has = found != null;
        TextView act = button(has ? "Update Now" : "Check for Updates", 15, has ? EDGE : 0xff24242f, has ? 0 : 0xff4a4a58, has ? 0xff1a0a12 : TEXT, new View.OnClickListener() {
            @Override public void onClick(View v) { }
        });
        act.setPadding(dp(18), dp(10), dp(18), dp(10));
        LinearLayout.LayoutParams alp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        alp.topMargin = dp(12);
        box.addView(act, alp);
        box.measure(View.MeasureSpec.makeMeasureSpec(dp(320), View.MeasureSpec.AT_MOST), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED));
        int pw = Math.max(dp(230), box.getMeasuredWidth()), ph = box.getMeasuredHeight();
        final PopupWindow popup = new PopupWindow(box, pw, ViewGroup.LayoutParams.WRAP_CONTENT, true);
        popup.setBackgroundDrawable(new ColorDrawable(0x00000000));
        popup.setOutsideTouchable(true);
        popup.setTouchable(true);
        popup.setElevation(dp(12));
        act.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                popup.dismiss();
                if (has) install(); else check(false);
            }
        });
        int[] at = new int[2], base = new int[2];
        update.getLocationOnScreen(at);
        root.getLocationOnScreen(base);
        int x = Math.max(dp(8), at[0] - base[0] + update.getWidth() - pw);
        int y = Math.max(dp(8), at[1] - base[1] - ph - dp(8));
        popup.showAtLocation(root, Gravity.TOP | Gravity.START, x, y);
    }

    private void showUpdateBanner(Updater.Build build) {
        if (banner == null) return;
        banner.setText("Update available: " + build.name);
        banner.animate().cancel();
        banner.setVisibility(View.VISIBLE);
        banner.setAlpha(0f);
        banner.setTranslationY(-dp(120));
        banner.animate().alpha(1f).translationY(0f).setDuration(450).setInterpolator(new OvershootInterpolator(1.25f)).start();
        playUpdateSound();
    }

    private void hideUpdateBanner() {
        if (banner == null) return;
        banner.animate().cancel();
        banner.setVisibility(View.GONE);
        banner.setAlpha(0f);
    }

    private void playUpdateSound() {
        try {
            int id = getResources().getIdentifier("update_ding", "raw", getPackageName());
            if (id == 0) return;
            final MediaPlayer player = MediaPlayer.create(this, id);
            if (player == null) return;
            player.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override public void onCompletion(MediaPlayer mp) { mp.release(); }
            });
            player.start();
        } catch (Exception ignored) { }
    }

    /** At the start it only speaks up when there is something to tell. */
    private void check(final boolean quiet) {
        if (!quiet) { busy(true); say("Auto Update", "Looking for a new version on GitHub...", SOFT); }
        new Thread() {
            @Override public void run() {
                Updater.Build got = null;
                Exception bad = null;
                try {
                    got = updater.newest();
                    if (got != null && got.code <= getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode()) got = null;
                } catch (Exception e) { bad = e; }
                final Updater.Build build = got;
                final Exception problem = bad;
                main.post(new Runnable() {
                    @Override public void run() {
                        if (quiet && busy) return;
                        if (!quiet) busy(false);
                        if (problem != null) { if (!quiet) say("Auto Update", "GitHub could not be reached. Is your internet on?\n\n" + problem.getMessage(), BAD); }
                        else if (build != null) {
                            found = build;
                            say(build.name + " is ready", (build.notes.isEmpty() ? "" : build.notes + "\n\n") + "Tap the banner at the top to install it. Your settings and capes stay.", SOFT);
                            showUpdateBanner(build);
                        } else if (!quiet) {
                            found = null;
                            hideUpdateBanner();
                            say("All good", "You already have the newest version.", SOFT);
                        }
                        label();
                    }
                });
            }
        }.start();
    }

    private void install() {
        final Updater.Build build = found;
        busy(true);
        say("Updating", "Downloading " + build.name + "...", SOFT);
        new Thread() {
            @Override public void run() {
                String problem = null;
                try {
                    unpack();
                    File apk = new File(pack, "update.apk");
                    updater.download(build, apk, new Updater.Progress() {
                        @Override public void at(final int percent) { main.post(new Runnable() { @Override public void run() { say("Updating", "Downloading " + build.name + "... " + percent + "%", SOFT); } }); }
                    });
                    trust(apk, build.code);
                    File result = new File(pack, "update.txt");
                    write(result, "");
                    String out = root("[ \"$(id -u)\" = 0 ] || exit 9\nnohup setsid sh '" + new File(pack, "update.sh") + "' '" + apk + "' '" + result + "' </dev/null >/dev/null 2>&1 &\necho started\n");
                    if (out == null || !out.contains("started")) problem = NO_ROOT;
                    // Android closes this app when it worked so only a problem ever gets read here.
                    String text = "";
                    for (int i = 0; problem == null && i < 180 && !text.contains("@done"); i++) { if (i == 0) tell("Installing... the app closes and opens again."); Thread.sleep(500); text = read(new FileInputStream(result)); }
                    if (problem == null) problem = "Android did not take the update.\n\n" + text.replace("@done", "").trim();
                } catch (Exception e) { problem = String.valueOf(e.getMessage()); }
                final String bad = problem;
                main.post(new Runnable() { @Override public void run() { busy(false); say(NO_ROOT.equals(bad) ? "Root needed" : "That did not work", bad, BAD); } });
            }
        }.start();
    }

    private void tell(final String text) { main.post(new Runnable() { @Override public void run() { say("Updating", text, SOFT); } }); }

    /** Only LibPaste signed with the same key as this one gets installed. */
    @SuppressWarnings("deprecation")
    private void trust(File apk, long code) throws Exception {
        PackageManager all = getPackageManager();
        PackageInfo it = all.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNATURES), me = all.getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES);
        long version = it == null ? -1 : (Build.VERSION.SDK_INT >= 28 ? it.getLongVersionCode() : it.versionCode);
        boolean same = it != null && getPackageName().equals(it.packageName) && version == code && it.signatures != null && it.signatures.length > 0 && Arrays.equals(it.signatures, me.signatures);
        if (!same) { apk.delete(); throw new IOException("This update is not signed by LibPaste so it was thrown away."); }
    }

    // ---- files and root

    private void unpack() throws IOException {
        AssetManager assets = getAssets();
        File files = new File(pack, "files");
        if (!files.isDirectory() && !files.mkdirs()) throw new IOException("Is the storage full?");
        for (String name : assets.list("files")) copy(assets.open("files/" + name), new File(files, name));
        for (String name : new String[] { "go.sh", "log.sh", "update.sh" }) copy(assets.open(name), new File(pack, name));
    }

    private static void copy(InputStream in, File to) throws IOException {
        try (InputStream from = in; OutputStream out = new FileOutputStream(to)) {
            byte[] part = new byte[65536];
            for (int n; (n = from.read(part)) > 0; ) out.write(part, 0, n);
        }
    }

    private static void write(File to, String text) throws IOException {
        try (OutputStream out = new FileOutputStream(to)) { out.write(text.getBytes("UTF-8")); }
    }

    private static String read(InputStream in) throws IOException {
        StringBuilder all = new StringBuilder();
        try (BufferedReader lines = new BufferedReader(new InputStreamReader(in, "UTF-8"))) {
            for (String line; (line = lines.readLine()) != null; ) all.append(line).append('\n');
        }
        return all.toString();
    }

    /** What a script printed as root. Null when this app is not allowed to have root. */
    static String root(String script) throws IOException, InterruptedException {
        Process su;
        try { su = new ProcessBuilder("su").redirectErrorStream(true).start(); } catch (IOException missing) { return null; }
        try (OutputStream in = su.getOutputStream()) { in.write((script + "exit 0\n").getBytes("UTF-8")); } catch (IOException denied) { /* the exit code tells */ }
        String out = read(su.getInputStream());
        return su.waitFor() == 0 ? out : null;
    }

    // ---- how it looks

    private void busy(boolean on) {
        busy = on;
        for (TextView b : new TextView[] { launch, stop, log, update }) { b.setEnabled(!on); b.setAlpha(on ? 0.45f : 1f); }
    }

    private void say(String head, String text, int color) { title.setText(head); title.setTextColor(color == BAD ? BAD : TEXT); detail.setText(text); }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private GradientDrawable shape(int fill, int edge, float round) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(round));
        if (edge != 0) d.setStroke(dp(1.5f), edge);
        return d;
    }

    private TextView text(String value, float size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setTypeface(Typeface.create(bold ? "sans-serif-medium" : "sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
        return t;
    }

    private TextView button(String label, float size, int fill, int edge, int color, View.OnClickListener act) {
        TextView b = text(label, size, color, true);
        b.setGravity(Gravity.CENTER);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x40ffffff), shape(fill, edge, 18), null));
        b.setClickable(true);
        b.setFocusable(true);
        b.setOnClickListener(act);
        return b;
    }

    private static LinearLayout.LayoutParams box(int w, int h, float weight, int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h, weight);
        p.topMargin = top;
        return p;
    }

    private void build() {
        final int full = LinearLayout.LayoutParams.MATCH_PARENT, wrap = LinearLayout.LayoutParams.WRAP_CONTENT;
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setBackgroundColor(BACK);
        page.setPadding(dp(36), dp(28), dp(36), dp(28));

        page.addView(text("LibPaste Client V2", 30, TEXT, true), box(full, wrap, 0, 0));
        page.addView(text("Build Version " + versionName, 15, SOFT, false), box(full, wrap, 0, dp(2)));

        page.addView(text("This is NOT a cheat menu. It has no fly or speed or long arms. If you only downloaded it for an unfair advantage you can uninstall it now.", 15, EDGE, false), box(full, wrap, 0, dp(12)));

        launch = button("Launch Gorilla Tag", 24, EDGE, 0, 0xff1a0a12, new View.OnClickListener() { @Override public void onClick(View v) { start("run"); } });
        page.addView(launch, box(full, dp(84), 0, dp(22)));

        LinearLayout row = new LinearLayout(this);
        stop = button("Stop Menu", 17, CARD, 0xff34343f, TEXT, new View.OnClickListener() { @Override public void onClick(View v) { start("stop"); } });
        log = button("Show Log", 17, CARD, 0xff34343f, TEXT, new View.OnClickListener() { @Override public void onClick(View v) { showLog(); } });
        row.addView(stop, box(0, dp(58), 1, 0));
        LinearLayout.LayoutParams right = box(0, dp(58), 1, 0);
        right.leftMargin = dp(14);
        row.addView(log, right);
        page.addView(row, box(full, wrap, 0, dp(14)));

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(shape(CARD, 0xff2a2a35, 18));
        card.setPadding(dp(22), dp(18), dp(22), dp(18));
        title = text("", 20, TEXT, true);
        detail = text("", 16, SOFT, false);
        detail.setLineSpacing(dp(3), 1f);
        detail.setTextIsSelectable(true);
        card.addView(title);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(detail);
        card.addView(scroll, box(full, 0, 1, dp(8)));
        page.addView(card, box(full, 0, 1, dp(18)));

        update = button("", 15, CARD, 0xff34343f, TEXT, new View.OnClickListener() { @Override public void onClick(View v) { pressUpdate(); } });
        update.setPadding(dp(20), 0, dp(20), 0);
        label();
        LinearLayout footer = new LinearLayout(this);
        footer.setOrientation(LinearLayout.HORIZONTAL);
        footer.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        footer.addView(update, new LinearLayout.LayoutParams(wrap, dp(42)));
        page.addView(footer, box(full, wrap, 0, dp(10)));

        root = new FrameLayout(this);
        root.setBackgroundColor(BACK);
        root.addView(page, new FrameLayout.LayoutParams(full, full));
        banner = text("", 17, TEXT, true);
        banner.setGravity(Gravity.CENTER);
        banner.setPadding(dp(22), dp(13), dp(22), dp(13));
        banner.setBackground(shape(0xff1d1224, EDGE, 18));
        banner.setElevation(dp(10));
        banner.setClickable(true);
        banner.setFocusable(true);
        banner.setVisibility(View.GONE);
        banner.setAlpha(0f);
        banner.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { if (!busy) install(); } });
        FrameLayout.LayoutParams blp = new FrameLayout.LayoutParams(wrap, wrap, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        blp.topMargin = dp(16);
        root.addView(banner, blp);
        setContentView(root);
    }
}
