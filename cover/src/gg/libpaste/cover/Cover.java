package gg.libpaste.cover;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Looper;
import android.os.Process;
import android.system.Os;
import android.system.OsConstants;
import java.io.ByteArrayOutputStream;
import java.io.FileDescriptor;
import java.io.IOException;
import java.util.List;

/**
 * Writes the picture of the song that plays right now into a file for the Music Watch.
 * run-android.sh starts it as root for a moment whenever there is a new song. It only asks Android on this headset and never goes online.
 *   Cover <number that comes back in the file> <file>
 */
public final class Cover {
    static final int SIZE = 160;
    static final String[] KEYS = { MediaMetadata.METADATA_KEY_ART, MediaMetadata.METADATA_KEY_ALBUM_ART, MediaMetadata.METADATA_KEY_DISPLAY_ICON };

    private Cover() {}

    public static void main(String[] args) {
        int code = 1;
        try {
            // An app that never answers must not keep this open.
            Thread guard = new Thread() { @Override public void run() { try { sleep(12000); } catch (InterruptedException e) { return; } Runtime.getRuntime().halt(2); } };
            guard.setDaemon(true);
            guard.start();
            Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
            write(args[1], answer(args[0], best(sessions())));
            code = 0;
        } catch (Throwable t) { t.printStackTrace(); }
        Runtime.getRuntime().halt(code);
    }

    /** Everything that says it plays something. Root is allowed to ask without being an app. */
    private static List<MediaController> sessions() throws Exception {
        if (Looper.getMainLooper() == null) Looper.prepareMainLooper();
        Class<?> threads = Class.forName("android.app.ActivityThread");
        Object thread = threads.getMethod("systemMain").invoke(null);
        Context context = (Context) threads.getMethod("getSystemContext").invoke(thread);
        return ((MediaSessionManager) context.getSystemService(Context.MEDIA_SESSION_SERVICE)).getActiveSessions(null);
    }

    static String line(CharSequence t) { return t == null ? "" : t.toString().replace('\n', ' ').replace('\r', ' ').trim(); }
    static String title(MediaMetadata m) { return m == null ? "" : line(m.getDescription().getTitle()); }

    /** The one that plays wins. The menu picks the same way. */
    static MediaController best(List<MediaController> all) {
        MediaController first = null;
        for (MediaController c : all) {
            if (title(c.getMetadata()).isEmpty()) continue;
            PlaybackState s = c.getPlaybackState();
            int state = s == null ? PlaybackState.STATE_NONE : s.getState();
            if (state == PlaybackState.STATE_PLAYING || state == PlaybackState.STATE_BUFFERING) return c;
            if (first == null) first = c;
        }
        return first;
    }

    /** The biggest picture that the app gave to Android. */
    static Bitmap picture(MediaMetadata m) {
        Bitmap best = null;
        for (String key : KEYS) {
            Bitmap b = m.getBitmap(key);
            if (b != null && b.getWidth() > 0 && b.getHeight() > 0 && (best == null || b.getWidth() * b.getHeight() > best.getWidth() * best.getHeight())) best = b;
        }
        return best;
    }

    /** The middle of it as a small square. */
    static byte[] small(Bitmap from) {
        if (from.getConfig() == Bitmap.Config.HARDWARE) from = from.copy(Bitmap.Config.ARGB_8888, false);
        int w = from.getWidth(), h = from.getHeight(), side = Math.min(w, h), x = (w - side) / 2, y = (h - side) / 2;
        // Halving it a few times first keeps small text in the picture readable.
        while (side >= SIZE * 4) { from = Bitmap.createScaledBitmap(from, Math.max(1, w / 2), Math.max(1, h / 2), true); w = from.getWidth(); h = from.getHeight(); side = Math.min(w, h); x = (w - side) / 2; y = (h - side) / 2; }
        Bitmap out = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        c.drawColor(Color.BLACK);
        c.drawBitmap(from, new Rect(x, y, x + side, y + side), new Rect(0, 0, SIZE, SIZE), new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG));
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        out.compress(Bitmap.CompressFormat.PNG, 100, png);
        return png.toByteArray();
    }

    /** Six lines of text and then the picture. */
    static byte[] answer(String number, MediaController song) throws Exception {
        MediaMetadata m = song == null ? null : song.getMetadata();
        Bitmap b = m == null ? null : picture(m);
        byte[] png = b == null ? new byte[0] : small(b);
        long length = m == null ? 0 : Math.max(0, m.getLong(MediaMetadata.METADATA_KEY_DURATION));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(("LIBPASTE COVER\n" + Integer.parseInt(number) + "\n" + length + "\n" + png.length + "\n" + title(m) + "\n" + (m == null ? "" : line(m.getDescription().getSubtitle())) + "\n").getBytes("UTF-8"));
        out.write(png);
        return out.toByteArray();
    }

    /** The menu already made this file so the game is allowed to read it. Never makes a new one and never goes through a link. */
    static void write(String path, byte[] data) throws Exception {
        FileDescriptor at = Os.open(path, OsConstants.O_WRONLY | OsConstants.O_TRUNC | OsConstants.O_NOFOLLOW, 0);
        try {
            for (int n = 0, step; n < data.length; n += step) if ((step = Os.write(at, data, n, data.length - n)) <= 0) throw new IOException("the storage is full");
        } finally { Os.close(at); }
    }
}
