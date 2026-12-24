package com.sayron123.jubeline;

import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Rational;

/**
 * The floating window (Android's picture-in-picture), which opens by itself when the person leaves while a song plays.
 *
 * YouTube asks for a player of at least 200 by 200. By itself Android opens a window about 150 high. From Android 11 on
 * it follows the smallest size in AndroidManifest.xml, both to start with and when people pinch it. Before that nothing
 * makes the window large enough, so there the song pauses instead.
 */
final class Floating {

    /**
     * Together with the smallest size of 202 by 202 this makes 242 by 202. A wider window would not fit on a small phone,
     * where Android 14 also limits how large it can be.
     */
    private static final Rational SHAPE = new Rational(6, 5);
    /** Something Jubeline opens itself covers it within this time, or never does. */
    private static final long OPENING_MS = 1000;

    private final Activity activity;
    private final boolean can;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable opened = this::apply;
    private boolean playing;
    private long until;
    /** What Android was last told: whether the window may open by itself. */
    private boolean auto;

    Floating(Activity activity) {
        this.activity = activity;
        can =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            activity.getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
    }

    void playing(boolean now) {
        playing = now;
        apply();
    }

    /** Jubeline opens something: a file chooser, the camera, a question, the installer, a link. That is not leaving. */
    void opening() {
        until = SystemClock.uptimeMillis() + OPENING_MS;
        apply();
        main.removeCallbacks(opened);
        main.postDelayed(opened, OPENING_MS);
    }

    /** The person goes to the home screen or another app. From Android 12 on, Android does the rest itself. */
    void leaving() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S || !may() || activity.isInPictureInPictureMode()) {
            return;
        }
        try {
            activity.enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(SHAPE).build());
        } catch (IllegalStateException ignored) {} // Refused. The app goes out of sight, and that pauses the song.
    }

    void close() {
        main.removeCallbacks(opened);
    }

    private boolean may() {
        return can && playing && SystemClock.uptimeMillis() >= until;
    }

    private void apply() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || may() == auto) {
            return;
        }
        auto = !auto;
        try {
            activity.setPictureInPictureParams(
                new PictureInPictureParams.Builder().setAspectRatio(SHAPE).setAutoEnterEnabled(auto).build()
            );
        } catch (IllegalStateException ignored) {} // As above.
    }
}
