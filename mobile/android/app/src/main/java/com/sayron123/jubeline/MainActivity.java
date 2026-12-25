package com.sayron123.jubeline;

import android.app.PictureInPictureUiState;
import android.content.Intent;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.RequiresApi;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {

    /** Null when the phone has no usable web view: Capacitor then shows its own error page. */
    private FullScreen full;
    private SongPlugin song;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdatePlugin.class);
        registerPlugin(VolumePlugin.class);
        registerPlugin(SongPlugin.class);
        registerPlugin(JumpPlugin.class);
        registerPlugin(SignInPlugin.class);
        if (savedInstanceState != null) {
            // Android made the app again. The button or shortcut that once opened it was already answered.
            getIntent().removeExtra(SongNote.WHAT);
            getIntent().removeExtra(JumpPlugin.OPEN);
        }
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (bridge != null && bridge.getWebView() != null) {
            PluginHandle plugin = bridge.getPlugin("PhoneSong");
            song = plugin == null ? null : (SongPlugin) plugin.getInstance();
            full = new FullScreen(bridge, this::opening);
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

    /** Everything Jubeline opens itself comes through here, and must not open the floating window. */
    @Override
    public void startActivityForResult(Intent intent, int requestCode, Bundle options) {
        opening();
        super.startActivityForResult(intent, requestCode, options);
    }

    private void opening() {
        if (song != null) {
            song.opening();
        }
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (song != null) {
            song.leaving();
        }
    }

    @Override
    public void onPictureInPictureModeChanged(boolean small, Configuration changed) {
        super.onPictureInPictureModeChanged(small, changed);
        if (song != null) {
            song.small(small);
        }
    }

    @Override
    @RequiresApi(Build.VERSION_CODES.S)
    public void onPictureInPictureUiStateChanged(PictureInPictureUiState state) {
        super.onPictureInPictureUiStateChanged(state);
        if (song == null) {
            return;
        }
        // Said before the window shrinks, so that by then only the video is left to see.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM && state.isTransitioningToPip()) {
            song.small(true);
        }
        song.edge(state.isStashed());
    }
}
