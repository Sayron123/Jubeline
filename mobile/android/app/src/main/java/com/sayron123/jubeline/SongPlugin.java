package com.sayron123.jubeline;

import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Connects the page's song to Android: the floating window (Floating.java) and the music notification (SongNote.java).
 *
 * The page tells which song there is. It hears a "seen" event { at } when the video goes in or out of sight (Sight.java),
 * and a "press" event { what, open } for a button. `open`: the press opened the app. The page's side, with the rules, is
 * features/player/lib/float.ts.
 */
@CapacitorPlugin(name = "PhoneSong")
public class SongPlugin extends Plugin {

    /** Enough for any song's name, and short enough for a notification. */
    private static final int MAX_TEXT = 300;

    // Everything below is used on the main thread only.
    private final Handler main = new Handler(Looper.getMainLooper());
    private Floating floating;
    private SongNote note;
    private Cover cover;
    private Sight sight = Sight.HIDDEN;
    private boolean started;
    private boolean small;
    private boolean edge;
    private String title = "";
    private String channel = "";
    private String art = "";
    private boolean playing;

    @Override
    public void load() {
        floating = new Floating(getActivity());
        cover = new Cover(this::show);
        note = new SongNote(getActivity(), (what) -> {
            // A press that was on its way while the video went out of sight does nothing.
            if (sight.seen()) {
                press(what, false);
            }
        });
        opened(getActivity().getIntent());
    }

    /** The song: { title, channel, art, playing }. Without a title there is none. */
    @PluginMethod
    public void tell(PluginCall call) {
        String nextTitle = text(call, "title");
        String nextChannel = text(call, "channel");
        String nextArt = text(call, "art");
        boolean nextPlaying = Boolean.TRUE.equals(call.getBoolean("playing"));
        main.post(() -> {
            if (note != null) {
                title = nextTitle;
                channel = nextChannel;
                art = nextArt;
                playing = nextPlaying && sight.seen();
                floating.playing(playing);
                show();
            }
            call.resolve();
        });
    }

    /** Resolves with where the video is, as the "seen" event does. */
    @PluginMethod
    public void look(PluginCall call) {
        main.post(() -> call.resolve(new JSObject().put("at", sight.name)));
    }

    /** Jubeline is about to open something of its own. */
    void opening() {
        if (floating != null) {
            floating.opening();
        }
    }

    void leaving() {
        floating.leaving();
    }

    /** The app became the floating window, is about to, or came back from it. */
    void small(boolean now) {
        small = now;
        edge = edge && now;
        look();
    }

    /** The floating window was pushed partly off the screen, or came back. */
    void edge(boolean now) {
        edge = now && small;
        look();
    }

    @Override
    protected void handleOnStart() {
        started = true;
        small = getActivity().isInPictureInPictureMode();
        look();
    }

    @Override
    protected void handleOnResume() {
        // Also when Android gave up on the floating window halfway.
        small(getActivity().isInPictureInPictureMode());
    }

    /** Nothing of the app is on screen: another app, the screen is off, the floating window was closed. */
    @Override
    protected void handleOnStop() {
        started = false;
        look();
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        opened(intent);
    }

    @Override
    protected void handleOnDestroy() {
        if (note == null) {
            return;
        }
        floating.close();
        cover.close();
        note.close();
        note = null;
    }

    private void look() {
        Sight now = Sight.of(started, small, edge);
        if (now == sight) {
            return;
        }
        sight = now;
        if (!now.seen()) {
            // The page pauses the song. Android hears it from here, without waiting for the page.
            playing = false;
            floating.playing(false);
        }
        show();
        notifyListeners("seen", new JSObject().put("at", now.name));
    }

    private void show() {
        if (note == null) {
            return;
        }
        if (title.isEmpty()) {
            cover.of("");
            note.hide();
        } else {
            note.show(title, channel, cover.of(art), playing, sight.seen());
        }
    }

    /** A button of the notification opened the app. */
    private void opened(Intent intent) {
        String what = intent == null ? null : intent.getStringExtra(SongNote.WHAT);
        // From the list of recent apps, Android repeats the intent that once started the app.
        if (what == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            return;
        }
        intent.removeExtra(SongNote.WHAT);
        press(what, true);
    }

    /** Kept until the page listens, for when the button had to start the app. */
    private void press(String what, boolean open) {
        notifyListeners("press", new JSObject().put("what", what).put("open", open), true);
    }

    private static String text(PluginCall call, String key) {
        String text = call.getString(key, "");
        return text.length() > MAX_TEXT ? text.substring(0, MAX_TEXT) : text;
    }
}
