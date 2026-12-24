package com.sayron123.jubeline;

import android.content.res.Configuration;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Null when the phone has no usable web view: Capacitor then shows its own error page. */
    private FullScreen full;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdatePlugin.class);
        registerPlugin(VolumePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (bridge != null && bridge.getWebView() != null) {
            full = new FullScreen(bridge);
            bridge.getWebView().setWebChromeClient(full);
        }
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (full != null && full.leave()) {
                    return;
                }
                // The page decides what a step back closes (features/player/lib/back.ts).
                WebView web = bridge == null ? null : bridge.getWebView();
                if (web != null && web.canGoBack()) {
                    web.goBack();
                    return;
                }
                // Nothing is left, so Android does what it would without us. From Android 12 that keeps the app
                // in the background, and before that it closes it.
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    @Override
    public void onConfigurationChanged(Configuration changed) {
        super.onConfigurationChanged(changed);
        if (full != null) {
            full.changed();
        }
    }
}
