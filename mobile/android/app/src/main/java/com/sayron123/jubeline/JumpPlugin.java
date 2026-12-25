package com.sayron123.jubeline;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Arrays;
import java.util.List;

/**
 * Tells the page which shortcut under the app's icon was used, with an "open" event { to }. The page's side is
 * features/player/lib/jump.ts.
 */
@CapacitorPlugin(name = "PhoneJump")
public class JumpPlugin extends Plugin {

    /** The place asked for, in the intent for MainActivity. */
    static final String OPEN = "com.sayron123.jubeline.OPEN";

    /** Any app can send MainActivity an intent. Only these words reach the page. */
    private static final List<String> PLACES = Arrays.asList("search", "likes", "queue", "puff");

    /** Capacitor also calls this with the intent that started the app. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        String to = intent.getStringExtra(OPEN);
        // From the list of recent apps, Android repeats the intent that once started the app.
        if (!PLACES.contains(to) || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            return;
        }
        intent.removeExtra(OPEN);
        // Kept until the page listens, for when the shortcut had to start the app.
        notifyListeners("open", new JSObject().put("to", to), true);
    }
}
