package com.sayron123.jubeline;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;

/** Loads a song's picture for the notification, from YouTube's own picture servers only. Used on the main thread. */
final class Cover {

    /** The hosts that features/remote/protocol.ts accepts. */
    private static final Pattern HOST = Pattern.compile("([a-z0-9-]+\\.)+(ytimg|ggpht|googleusercontent)\\.com");
    private static final int MAX_BYTES = 1 << 20;
    private static final int MAX_SIDE = 512;
    /** For each wait on the network, and for the picture as a whole. */
    private static final int WAIT_MS = 5000;
    private static final int TOTAL_MS = 10000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Runnable ready;
    private volatile String wanted = "";
    private Bitmap picture;

    /** @param ready - runs when the picture that was last asked for is there */
    Cover(Runnable ready) {
        this.ready = ready;
    }

    /** The picture at this address, or null while it loads and when there is none. */
    Bitmap of(String address) {
        if (!address.equals(wanted)) {
            wanted = address;
            picture = null;
            if (!address.isEmpty()) {
                worker.execute(() -> load(address, (loaded) -> {
                    picture = loaded;
                    ready.run();
                }));
            }
        }
        return picture;
    }

    void close() {
        wanted = "";
        worker.shutdownNow();
    }

    private void load(String address, Consumer<Bitmap> done) {
        // Several quick presses on Next: only the last song's picture matters.
        if (!address.equals(wanted)) {
            return;
        }
        Bitmap loaded = null;
        try {
            loaded = decode(read(new URL(address)));
        } catch (IOException | RuntimeException ignored) {} // The notification then has no picture.
        Bitmap result = loaded;
        if (result != null) {
            main.post(() -> {
                if (address.equals(wanted)) {
                    done.accept(result);
                }
            });
        }
    }

    static boolean allowed(URL url) {
        return (
            "https".equals(url.getProtocol()) &&
            url.getPort() == -1 &&
            url.getUserInfo() == null &&
            HOST.matcher(url.getHost()).matches()
        );
    }

    private static byte[] read(URL url) throws IOException {
        if (!allowed(url)) {
            throw new IOException("host");
        }
        long end = SystemClock.uptimeMillis() + TOTAL_MS;
        HttpsURLConnection link = (HttpsURLConnection) url.openConnection();
        try {
            link.setInstanceFollowRedirects(false);
            link.setConnectTimeout(WAIT_MS);
            link.setReadTimeout(WAIT_MS);
            if (link.getResponseCode() != HttpsURLConnection.HTTP_OK) {
                throw new IOException("status");
            }
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] part = new byte[8192];
            try (InputStream in = link.getInputStream()) {
                for (int n = in.read(part); n != -1; n = in.read(part)) {
                    all.write(part, 0, n);
                    if (all.size() > MAX_BYTES || SystemClock.uptimeMillis() > end) {
                        throw new IOException("limit");
                    }
                }
            }
            return all.toByteArray();
        } finally {
            link.disconnect();
        }
    }

    /** Looks at the size first, so a huge picture is made smaller before it takes any memory. */
    private static Bitmap decode(byte[] data) {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(data, 0, data.length, options);
        int side = Math.max(options.outWidth, options.outHeight);
        if (side <= 0) {
            return null;
        }
        options.inJustDecodeBounds = false;
        options.inSampleSize = 1;
        while (side / options.inSampleSize > MAX_SIDE) {
            options.inSampleSize *= 2;
        }
        return BitmapFactory.decodeByteArray(data, 0, data.length, options);
    }
}
