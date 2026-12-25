package com.sayron123.jubeline;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResultLauncher;
import androidx.browser.auth.AuthTabIntent;
import androidx.browser.customtabs.CustomTabsClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens Google or GitHub sign-in in the phone's browser and passes the answer to the page, which checks it
 * (features/auth/phone.ts). Sends one "answer" event for each sign-in: { link }, or { end } when there is no link.
 *
 * The answer holds a code, and only an app that the website names in public/.well-known/assetlinks.json may get it:
 * - Chrome's sign-in tab checks that for the app that opened the tab, and then hands the answer to that app.
 * - Other browsers go to the website's return address. Android opens that in Jubeline after the same check (the
 *   intent filter in AndroidManifest.xml).
 */
@CapacitorPlugin(name = "PhoneSignIn")
public class SignInPlugin extends Plugin {

    private static final String RETURN = "/auth/return/";
    private static final String CHROME = "com.android.chrome";

    private ActivityResultLauncher<Intent> tab;

    /** Whether the open tab itself reports how it ended. Other browsers always say "cancelled", even after an answer. */
    private boolean reports;

    /** Runs before the activity starts, as Android asks, so an answer also arrives when Android had closed the app. */
    @Override
    public void load() {
        tab = AuthTabIntent.registerActivityResultLauncher(getActivity(), this::ended);
    }

    /** Opens { url }, a page that ends at { back }. Rejects when no browser could be opened. */
    @PluginMethod
    public void open(PluginCall call) {
        Uri url = web(call.getString("url"));
        Uri back = web(call.getString("back"));
        if (url == null || back == null) {
            call.reject("failed");
            return;
        }
        String browser = CustomTabsClient.getPackageName(getContext(), null); // the person's own choice
        if (!hasSignInTab(browser) && hasSignInTab(CHROME)) browser = CHROME;
        AuthTabIntent ask = new AuthTabIntent.Builder().build();
        if (browser != null) ask.intent.setPackage(browser);
        boolean own = hasSignInTab(browser);
        getActivity().runOnUiThread(() -> {
            try {
                reports = own;
                ask.launch(tab, url, back.getHost(), back.getPath());
                call.resolve();
            } catch (ActivityNotFoundException e) {
                call.reject("failed");
            }
        });
    }

    private boolean hasSignInTab(String browser) {
        return browser != null && CustomTabsClient.isAuthTabSupported(getContext(), browser);
    }

    private static Uri web(String address) {
        Uri uri = address == null ? null : Uri.parse(address);
        return uri != null && "https".equals(uri.getScheme()) && uri.getHost() != null ? uri : null;
    }

    private void ended(AuthTabIntent.AuthResult result) {
        if (result.resultCode == AuthTabIntent.RESULT_OK && result.resultUri != null) {
            answer("link", result.resultUri.toString());
        } else if (
            result.resultCode == AuthTabIntent.RESULT_VERIFICATION_FAILED ||
            result.resultCode == AuthTabIntent.RESULT_VERIFICATION_TIMED_OUT
        ) {
            answer("end", "unproven");
        } else if (reports) {
            answer("end", "closed");
        }
    }

    /** The return address, opened by Android. Any app can send this too: the page only takes the answer it waits for. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        Uri link = intent.getData();
        if (!Intent.ACTION_VIEW.equals(intent.getAction()) || link == null) return;
        if (!"https".equals(link.getScheme()) || link.getPath() == null || !link.getPath().startsWith(RETURN)) return;
        intent.setData(null);
        answer("link", link.toString());
    }

    /** Kept until the page listens, for when the answer had to start the app. */
    private void answer(String name, String value) {
        notifyListeners("answer", new JSObject().put(name, value), true);
    }
}
