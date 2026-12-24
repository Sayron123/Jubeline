package com.sayron123.jubeline;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.PermissionRequest;
import android.widget.FrameLayout;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/**
 * Full screen for the page: the player's own button and YouTube's. Android hands over a view with what should fill
 * the screen and leaves showing it to the app. Capacitor's version says no at once, so nothing happened before.
 * Everything else (choosing files, the camera, the page's questions) stays Capacitor's.
 */
class FullScreen extends BridgeWebChromeClient {

    private final Activity activity;
    /** Runs before Android may ask a question, such as whether the page can use the microphone. */
    private final Runnable asking;

    /** All of these are only set while something fills the screen. */
    private FrameLayout shown;
    private CustomViewCallback page;
    private Drawable behind;
    private int turned;
    private int bars;

    FullScreen(Bridge bridge, Runnable asking) {
        super(bridge);
        this.asking = asking;
        activity = bridge.getActivity();
    }

    @Override
    public void onPermissionRequest(PermissionRequest request) {
        asking.run();
        super.onPermissionRequest(request);
    }

    @Override
    public void onShowCustomView(View view, CustomViewCallback callback) {
        // Not super: it takes the view down again.
        if (shown != null) {
            callback.onCustomViewHidden();
            return;
        }
        ViewGroup window = window();
        page = callback;
        shown = new FrameLayout(activity);
        shown.setBackgroundColor(Color.BLACK);
        shown.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        window.addView(shown, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        blacken();

        turned = activity.getRequestedOrientation();
        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);

        WindowInsetsControllerCompat system = system();
        bars = system.getSystemBarsBehavior();
        system.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        system.hide(WindowInsetsCompat.Type.systemBars());
    }

    /** The page left full screen. */
    @Override
    public void onHideCustomView() {
        leave();
    }

    /** Leaves full screen. Returns whether there was anything to leave. */
    boolean leave() {
        if (shown == null) {
            return false;
        }
        FrameLayout gone = shown;
        CustomViewCallback told = page;
        // First, since telling the page can bring us here again.
        shown = null;
        page = null;

        window().removeView(gone);
        gone.removeAllViews();
        window().setBackground(behind);
        behind = null;
        system().show(WindowInsetsCompat.Type.systemBars());
        system().setSystemBarsBehavior(bars);
        activity.setRequestedOrientation(turned);
        told.onCustomViewHidden();
        return true;
    }

    /** After a turn or a new theme Capacitor paints the window in the theme's color again, a moment later. */
    void changed() {
        window().post(() -> {
            if (shown != null) {
                blacken();
            }
        });
    }

    /** Capacitor keeps the page clear of the camera cutout, so the window itself shows there. */
    private void blacken() {
        behind = window().getBackground();
        // A new one: setBackgroundColor would change the color of the one kept in `behind`.
        window().setBackground(new ColorDrawable(Color.BLACK));
    }

    private ViewGroup window() {
        return (ViewGroup) activity.getWindow().getDecorView();
    }

    private WindowInsetsControllerCompat system() {
        return WindowCompat.getInsetsController(activity.getWindow(), window());
    }
}
