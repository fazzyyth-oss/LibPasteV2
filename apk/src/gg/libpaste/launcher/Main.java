package gg.libpaste.launcher;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.OvershootInterpolator;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.PopupWindow;
import android.widget.ScrollView;
import android.widget.TextView;
import android.animation.ValueAnimator;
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
    // Colours follow the selected iOS light or dark surface.
    int BG, TEXT, SECONDARY, TERTIARY, SEPARATOR, BLUE, GREEN, RED, ORANGE, CARD, CARD_LOW, NOTE_TOP, NOTE_LOW, POPUP_TOP, POPUP_LOW, BANNER_TOP, BANNER_LOW, BANNER_EDGE, BAD, SOFT;
    static final String NO_ROOT = "LibPaste has no root yet.\n\n1. Open SukiSU and go to Superuser\n2. Find LibPaste and turn it on\n3. Close this app fully and open it again";
    static final String UPDATE_REPO = "https://api.github.com/repos/fazzyyth-oss/LibPasteV2";

    private final Handler main = new Handler(Looper.getMainLooper());
    private TextView launch, stop, log, update, title, detail, banner;
    private View statusDot;
    private boolean dark;
    private String currentDetail = "";
    private int currentColor = 0;
    private FrameLayout root;
    private File pack, status;
    private Updater updater;
    /** The newer build that was found. */
    private Updater.Build found;
    private String versionName = "";
    private boolean shown, busy, checking, autoUpdate;
    private String shownHead = "";
    private long checkedAt = 0;
    private int quietRetries = 0;
    /** While this is true the text on screen comes from the status file. */
    private boolean following;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        dark = getSharedPreferences("libpaste_ui", MODE_PRIVATE).getBoolean("dark", false);
        applyPalette();
        applySystemBars();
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

    private void applyPalette() {
        if (dark) {
            BG = 0xff000000; TEXT = 0xffF5F5F7; SECONDARY = 0xffA1A1A6; TERTIARY = 0xff8E8E93;
            SEPARATOR = 0x29FFFFFF;
            BLUE = 0xff0A84FF; GREEN = 0xff30D158; RED = 0xffFF453A; ORANGE = 0xffFF9F0A;
            CARD = 0xE01C1C1E; CARD_LOW = 0xD11C1C1E;
            NOTE_TOP = 0xD91C1C1E; NOTE_LOW = 0xCC1C1C1E;
            POPUP_TOP = 0xF21C1C1E; POPUP_LOW = 0xE61C1C1E;
            BANNER_TOP = 0xF21C1C1E; BANNER_LOW = 0xE61A2434; BANNER_EDGE = 0x660A84FF;
        } else {
            BG = 0xffF2F2F7; TEXT = 0xff1C1C1E; SECONDARY = 0xff6C6C70; TERTIARY = 0xff8E8E93;
            SEPARATOR = 0x2E3C3C43;
            BLUE = 0xff007AFF; GREEN = 0xff34C759; RED = 0xffFF3B30; ORANGE = 0xffFF9500;
            CARD = 0xe6FFFFFF; CARD_LOW = 0xd9FFFFFF;
            NOTE_TOP = 0xE0FFFFFF; NOTE_LOW = 0xD1FFFFFF;
            POPUP_TOP = 0xF2FFFFFF; POPUP_LOW = 0xE6FFFFFF;
            BANNER_TOP = 0xF2FFFFFF; BANNER_LOW = 0xE0EEF6FF; BANNER_EDGE = 0x4D007AFF;
        }
        BAD = RED;
        SOFT = SECONDARY;
    }

    private void applySystemBars() {
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        int flags = dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        getWindow().getDecorView().setSystemUiVisibility(flags);
    }

    private void toggleTheme() {
        boolean wasBad = currentColor == BAD;
        dark = !dark;
        SharedPreferences prefs = getSharedPreferences("libpaste_ui", MODE_PRIVATE);
        prefs.edit().putBoolean("dark", dark).apply();
        applyPalette();
        applySystemBars();
        build();
        say(shownHead, currentDetail, wasBad ? BAD : SOFT);
        if (found != null && banner != null) {
            banner.setText("Update available: " + found.name);
            banner.setVisibility(View.VISIBLE);
            banner.setAlpha(1f);
            banner.setTranslationY(0f);
        }
    }

    @Override protected void onResume() {
        super.onResume();
        shown = true;
        if (following) follow.run();
        else if (!busy && !checking && found == null && System.currentTimeMillis() - checkedAt > 15000) check(true);
    }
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
        box.setBackground(new GlassDrawable(dp(20), POPUP_TOP, POPUP_LOW, SEPARATOR, true));
        box.setPadding(dp(18), dp(14), dp(18), dp(16));
        box.addView(text("Installed version", 13, SECONDARY, false));
        TextView ver = text(versionName, 18, TEXT, true);
        LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        vlp.topMargin = dp(2);
        box.addView(ver, vlp);
        final boolean has = found != null;
        TextView act = button(has ? "Update Now" : "Check for Updates", 15,
                new GlassDrawable(dp(18), has ? 0xFF0A84FF : CARD, has ? BLUE : CARD_LOW, has ? 0x33000000 : SEPARATOR, true),
                has ? 0xFFFFFFFF : BLUE, has ? 0x40FFFFFF : (dark ? 0x29FFFFFF : 0x1F000000), has ? 4 : 1, new View.OnClickListener() {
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
        banner.animate().alpha(1f).translationY(0f).setDuration(320).setInterpolator(new OvershootInterpolator(1.25f)).start();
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
        if (checking) return;
        checking = true;
        checkedAt = System.currentTimeMillis();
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
                        checking = false;
                        if (quiet && busy) return;
                        if (!quiet) busy(false);
                        if (problem != null) {
                            if (!quiet) say("Auto Update", "GitHub could not be reached. Is your internet on?\n\n" + problem.getMessage(), BAD);
                            else if (found == null && quietRetries < 2) {
                                quietRetries++;
                                main.postDelayed(new Runnable() { @Override public void run() { if (shown && !busy && !checking && found == null) check(true); } }, 15000);
                            }
                        } else {
                            quietRetries = 0;
                            if (build != null) {
                                found = build;
                                autoUpdate = true;
                                say(build.name + " is ready", (build.notes.isEmpty() ? "" : build.notes + "\n\n") + "Downloading the update automatically. Your settings and capes stay.", SOFT);
                                showUpdateBanner(build);
                                tryAutoUpdate();
                            } else if (!quiet) {
                                found = null;
                                hideUpdateBanner();
                                say("All good", "You already have the newest version.", SOFT);
                            }
                        }
                        label();
                    }
                });
            }
        }.start();
    }

    private void tryAutoUpdate() {
        if (!autoUpdate || found == null || busy || checking || following) return;
        autoUpdate = false;
        main.postDelayed(new Runnable() {
            @Override public void run() { if (!busy && found != null) install(); }
        }, 150);
    }

    private void install() {
        if (busy || found == null) return;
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
        if (!on && autoUpdate) main.postDelayed(new Runnable() { @Override public void run() { tryAutoUpdate(); } }, 300);
    }

    private void say(String head, String text, int color) {
        boolean changed = !head.equals(shownHead);
        shownHead = head;
        currentDetail = text;
        currentColor = color;
        title.setText(head);
        title.setTextColor(color == BAD ? BAD : TEXT);
        detail.setText(text);
        int dotColor = color == BAD ? RED : head.equals("Ready") || head.equals("Done") || head.endsWith("is ready") ? GREEN : head.equals("Log") ? BLUE : head.equals("Auto Update") && text.startsWith("Looking") ? BLUE : ORANGE;
        statusDot.setBackground(oval(dotColor));
        if (changed && shown && ValueAnimator.areAnimatorsEnabled()) {
            title.animate().cancel(); detail.animate().cancel();
            title.setAlpha(0.35f); detail.setAlpha(0.35f);
            title.animate().alpha(1f).setDuration(200).setInterpolator(new DecelerateInterpolator()).start();
            detail.animate().alpha(1f).setDuration(240).setInterpolator(new DecelerateInterpolator()).start();
        } else {
            title.setAlpha(1f); detail.setAlpha(1f);
        }
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private GradientDrawable oval(int color) {
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.OVAL);
        d.setColor(color);
        return d;
    }

    private Drawable bullet(int color) {
        GradientDrawable d = oval(color);
        d.setSize(dp(8), dp(8));
        d.setBounds(0, 0, dp(8), dp(8));
        return d;
    }

    private GradientDrawable mask(float radiusPx) {
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.RECTANGLE);
        d.setColor(0xFFFFFFFF);
        d.setCornerRadius(radiusPx);
        return d;
    }

    private void elevate(final View view, final float radiusPx, float elevation) {
        final float r = radiusPx;
        view.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View v, Outline outline) { outline.setRoundRect(0, 0, v.getWidth(), v.getHeight(), r); }
        });
        view.setClipToOutline(false);
        view.setElevation(dp(elevation));
    }

    private TextView text(String value, float size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setTypeface(Typeface.create(bold ? "sans-serif-medium" : "sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
        return t;
    }

    private void pressable(final View view) {
        view.setOnTouchListener(new View.OnTouchListener() {
            @Override public boolean onTouch(View v, MotionEvent event) {
                if (!v.isEnabled() || !ValueAnimator.areAnimatorsEnabled()) return false;
                switch (event.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        v.animate().cancel();
                        v.animate().scaleX(0.97f).scaleY(0.97f).setDuration(150).setInterpolator(new DecelerateInterpolator()).start();
                        break;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        v.animate().cancel();
                        v.animate().scaleX(1f).scaleY(1f).setDuration(260).setInterpolator(new OvershootInterpolator(1.4f)).start();
                        break;
                }
                return false;
            }
        });
    }

    private TextView button(String label, float size, GlassDrawable fill, int color, int ripple, float elevation, View.OnClickListener act) {
        TextView b = text(label, size, color, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(12), 0, dp(12), 0);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(ripple), fill, mask(fill.corner)));
        elevate(b, fill.corner, elevation);
        b.setClickable(true);
        b.setFocusable(true);
        pressable(b);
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
        page.setPadding(dp(26), dp(24), dp(26), dp(24));
        page.setClipChildren(false);
        page.setClipToPadding(false);

        // Header: rounded app icon, large bold title and grey build version.
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        TextView badge = text("LP", 20, 0xFFFFFFFF, true);
        badge.setGravity(Gravity.CENTER);
        GlassDrawable iconBg = new GlassDrawable(dp(14), 0xFF0A84FF, 0xFF007AFF, 0x1F000000, true);
        badge.setBackground(iconBg);
        elevate(badge, dp(14), 3);
        header.addView(badge, new LinearLayout.LayoutParams(dp(52), dp(52)));

        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        titles.addView(text("LibPaste Client V2", 26, TEXT, true), new LinearLayout.LayoutParams(full, wrap));
        LinearLayout.LayoutParams sub = new LinearLayout.LayoutParams(full, wrap);
        sub.topMargin = dp(1);
        titles.addView(text("Build Version " + versionName, 14, SECONDARY, false), sub);
        LinearLayout.LayoutParams titleBox = new LinearLayout.LayoutParams(0, wrap, 1f);
        titleBox.leftMargin = dp(14);
        header.addView(titles, titleBox);

        // Top-right button switches between the light and dark iOS surfaces.
        FrameLayout themeButton = new FrameLayout(this);
        GlassDrawable themeBg = new GlassDrawable(dp(22), CARD, CARD_LOW, SEPARATOR, true);
        themeButton.setBackground(new RippleDrawable(ColorStateList.valueOf(dark ? 0x33FFFFFF : 0x1F000000), themeBg, mask(dp(22))));
        elevate(themeButton, dp(22), 2);
        themeButton.setClickable(true);
        themeButton.setFocusable(true);
        themeButton.setContentDescription(dark ? "Switch to light theme" : "Switch to dark theme");
        themeButton.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { toggleTheme(); } });
        pressable(themeButton);
        themeButton.addView(new ThemeIconView(this, dark, dark ? ORANGE : 0xFF5856D6), new FrameLayout.LayoutParams(full, full));
        header.addView(themeButton, new LinearLayout.LayoutParams(dp(44), dp(44)));
        page.addView(header, box(full, wrap, 0, 0));

        // Notice card.
        TextView notice = text("This is NOT a cheat menu. It has no fly or speed or long arms. If you only downloaded it for an unfair advantage you can uninstall it now.", 14, SECONDARY, false);
        notice.setCompoundDrawablesRelativeWithIntrinsicBounds(bullet(BLUE), null, null, null);
        notice.setCompoundDrawablePadding(dp(10));
        notice.setLineSpacing(dp(2), 1f);
        notice.setPadding(dp(16), dp(13), dp(16), dp(13));
        notice.setBackground(new GlassDrawable(dp(20), NOTE_TOP, NOTE_LOW, SEPARATOR, true));
        elevate(notice, dp(20), 2);
        page.addView(notice, box(full, wrap, 0, dp(16)));

        // Primary blue launch button.
        launch = button("Launch Gorilla Tag", 23, new GlassDrawable(dp(28), 0xFF0A84FF, 0xFF007AFF, 0x1F000000, true), 0xFFFFFFFF, 0x40FFFFFF, 8, new View.OnClickListener() { @Override public void onClick(View v) { start("run"); } });
        page.addView(launch, box(full, dp(82), 0, dp(18)));

        // Secondary light buttons in a two column row.
        LinearLayout row = new LinearLayout(this);
        stop = button("Stop Menu", 17, new GlassDrawable(dp(20), CARD, CARD_LOW, SEPARATOR, true), RED, 0x1F000000, 2, new View.OnClickListener() { @Override public void onClick(View v) { start("stop"); } });
        log = button("Show Log", 17, new GlassDrawable(dp(20), CARD, CARD_LOW, SEPARATOR, true), BLUE, 0x1F000000, 2, new View.OnClickListener() { @Override public void onClick(View v) { showLog(); } });
        row.addView(stop, box(0, dp(56), 1, 0));
        LinearLayout.LayoutParams right = box(0, dp(56), 1, 0);
        right.leftMargin = dp(12);
        row.addView(log, right);
        page.addView(row, box(full, wrap, 0, dp(12)));

        // Status card.
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(22), dp(20), dp(22), dp(18));
        card.setBackground(new GlassDrawable(dp(28), CARD, CARD_LOW, SEPARATOR, true));
        elevate(card, dp(28), 4);

        LinearLayout statusRow = new LinearLayout(this);
        statusRow.setOrientation(LinearLayout.HORIZONTAL);
        statusRow.setGravity(Gravity.CENTER_VERTICAL);
        statusDot = new View(this);
        statusDot.setBackground(oval(GREEN));
        statusRow.addView(statusDot, new LinearLayout.LayoutParams(dp(10), dp(10)));
        title = text("", 20, TEXT, true);
        LinearLayout.LayoutParams titleInRow = new LinearLayout.LayoutParams(0, wrap, 1f);
        titleInRow.leftMargin = dp(10);
        statusRow.addView(title, titleInRow);
        card.addView(statusRow, new LinearLayout.LayoutParams(full, wrap));

        View divider = new View(this);
        divider.setBackgroundColor(SEPARATOR);
        LinearLayout.LayoutParams divBox = new LinearLayout.LayoutParams(full, dp(1));
        divBox.topMargin = dp(12);
        divBox.bottomMargin = dp(10);
        card.addView(divider, divBox);

        detail = text("", 16, SECONDARY, false);
        detail.setLineSpacing(dp(4), 1f);
        detail.setTextIsSelectable(true);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(detail, new ScrollView.LayoutParams(full, wrap));
        card.addView(scroll, box(full, 0, 1, 0));
        page.addView(card, box(full, 0, 1, dp(16)));

        // Version pill in the footer opens the update menu.
        update = button("", 15, new GlassDrawable(dp(21), CARD, CARD_LOW, SEPARATOR, true), BLUE, 0x1F000000, 2, new View.OnClickListener() { @Override public void onClick(View v) { pressUpdate(); } });
        update.setPadding(dp(20), 0, dp(20), 0);
        label();
        LinearLayout footer = new LinearLayout(this);
        footer.setOrientation(LinearLayout.HORIZONTAL);
        footer.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        footer.addView(update, new LinearLayout.LayoutParams(wrap, dp(42)));
        page.addView(footer, box(full, wrap, 0, dp(10)));

        root = new FrameLayout(this);
        root.setBackground(new WashDrawable());
        root.setClipChildren(false);
        root.addView(page, new FrameLayout.LayoutParams(full, full));

        banner = text("", 16, BLUE, true);
        banner.setGravity(Gravity.CENTER);
        banner.setCompoundDrawablesRelativeWithIntrinsicBounds(bullet(BLUE), null, null, null);
        banner.setCompoundDrawablePadding(dp(10));
        banner.setPadding(dp(22), dp(13), dp(22), dp(13));
        banner.setBackground(new GlassDrawable(dp(22), BANNER_TOP, BANNER_LOW, BANNER_EDGE, true));
        elevate(banner, dp(22), 10);
        banner.setClickable(true);
        banner.setFocusable(true);
        banner.setVisibility(View.GONE);
        banner.setAlpha(0f);
        banner.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { if (!busy) install(); } });
        pressable(banner);
        FrameLayout.LayoutParams blp = new FrameLayout.LayoutParams(wrap, wrap, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        blp.topMargin = dp(16);
        root.addView(banner, blp);
        setContentView(root);
    }

    /** Soft pastel blue, lilac and pink washes behind the frosted glass. */
    private final class WashDrawable extends Drawable {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        @Override public void draw(Canvas canvas) {
            float w = getBounds().width(), h = getBounds().height();
            canvas.drawColor(BG);
            float big = Math.max(w, h);
            if (dark) {
                blob(canvas, w * 0.08f, h * 0.10f, big * 0.60f, 0x381A6BFF, 0x001A6BFF);
                blob(canvas, w * 0.88f, h * 0.16f, big * 0.54f, 0x308E5BFF, 0x008E5BFF);
                blob(canvas, w * 0.60f, h * 0.92f, big * 0.52f, 0x2EFF375F, 0x00FF375F);
                blob(canvas, w * 0.18f, h * 0.86f, big * 0.44f, 0x241F8FFF, 0x001F8FFF);
            } else {
                blob(canvas, w * 0.08f, h * 0.10f, big * 0.60f, 0x66CFE3FF, 0x00CFE3FF);
                blob(canvas, w * 0.88f, h * 0.16f, big * 0.54f, 0x55E7DAFF, 0x00E7DAFF);
                blob(canvas, w * 0.60f, h * 0.92f, big * 0.52f, 0x4DFFE1EC, 0x00FFE1EC);
                blob(canvas, w * 0.18f, h * 0.86f, big * 0.44f, 0x40E9F5FF, 0x00E9F5FF);
            }
        }

        private void blob(Canvas canvas, float cx, float cy, float r, int center, int edge) {
            paint.setShader(new RadialGradient(cx, cy, r, center, edge, Shader.TileMode.CLAMP));
            canvas.drawCircle(cx, cy, r, paint);
        }

        @Override public void setAlpha(int alpha) { }
        @Override public void setColorFilter(ColorFilter colorFilter) { }
        @Override public int getOpacity() { return PixelFormat.OPAQUE; }
    }

    /** Frosted glass rounded card with a soft gradient, thin edge and light top line. */
    private static final class GlassDrawable extends Drawable {
        final float corner;
        private final int top, bottom, edge;
        private final boolean highlight;
        private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF rect = new RectF();

        GlassDrawable(float cornerPx, int top, int bottom, int edge, boolean highlight) {
            this.corner = cornerPx;
            this.top = top;
            this.bottom = bottom;
            this.edge = edge;
            this.highlight = highlight;
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeWidth(Math.max(1.2f, cornerPx * 0.055f));
        }

        @Override public void draw(Canvas canvas) {
            rect.set(getBounds());
            float r = Math.min(corner, Math.min(rect.width(), rect.height()) / 2f);
            fill.setShader(new LinearGradient(0, rect.top, 0, rect.bottom, top, bottom, Shader.TileMode.CLAMP));
            canvas.drawRoundRect(rect, r, r, fill);
            float inset = line.getStrokeWidth() / 2f;
            line.setColor(edge);
            canvas.drawRoundRect(new RectF(rect.left + inset, rect.top + inset, rect.right - inset, rect.bottom - inset), Math.max(0, r - inset), Math.max(0, r - inset), line);
            if (highlight && rect.width() > r * 1.4f) {
                line.setColor(0x66FFFFFF);
                float y = rect.top + line.getStrokeWidth() * 1.15f;
                canvas.drawLine(rect.left + r * 0.72f, y, rect.right - r * 0.72f, y, line);
            }
        }

        @Override public void getOutline(Outline outline) {
            float r = Math.min(corner, Math.min(getBounds().width(), getBounds().height()) / 2f);
            outline.setRoundRect(getBounds(), r);
        }

        @Override public void setAlpha(int alpha) { }
        @Override public void setColorFilter(ColorFilter colorFilter) { }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }

    /** Sun in dark mode and crescent moon in light mode. */
    private static final class ThemeIconView extends View {
        private final boolean sun;
        private final int color;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        ThemeIconView(Context context, boolean sun, int color) {
            super(context);
            this.sun = sun;
            this.color = color;
            paint.setColor(color);
        }

        @Override protected void onDraw(Canvas canvas) {
            float w = getWidth(), h = getHeight(), cx = w / 2f, cy = h / 2f, s = Math.min(w, h);
            paint.setColor(color);
            paint.setStyle(Paint.Style.FILL);
            if (sun) {
                canvas.drawCircle(cx, cy, s * 0.145f, paint);
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeCap(Paint.Cap.ROUND);
                paint.setStrokeWidth(s * 0.055f);
                for (int i = 0; i < 8; i++) {
                    double a = i * Math.PI / 4;
                    float c = (float) Math.cos(a), n = (float) Math.sin(a);
                    canvas.drawLine(cx + c * s * 0.245f, cy + n * s * 0.245f, cx + c * s * 0.34f, cy + n * s * 0.34f, paint);
                }
            } else {
                float r = s * 0.22f;
                Path moon = new Path();
                moon.addCircle(cx - s * 0.025f, cy, r, Path.Direction.CW);
                Path cut = new Path();
                cut.addCircle(cx + r * 0.62f, cy - r * 0.40f, r * 0.86f, Path.Direction.CW);
                moon.op(cut, Path.Op.DIFFERENCE);
                canvas.drawPath(moon, paint);
            }
        }
    }
}
