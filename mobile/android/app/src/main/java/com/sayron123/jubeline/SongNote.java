package com.sayron123.jubeline;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import androidx.core.content.ContextCompat;
import java.util.function.Consumer;

/**
 * The music notification, and the media session behind it, from which Android also takes the buttons of the floating
 * window, the lock screen, headphones and Bluetooth. Media sessions need no notification permission.
 *
 * While the video is in sight, a button tells the page. Otherwise it opens the app, and the page does it there. Android
 * lets only a button of the notification itself open an app, not one that goes through the session. So the session then
 * has no state, which makes Android 13 and later show the notification's own buttons, and it takes no presses at all.
 */
final class SongNote {

    /** The press a button stands for, in the intent it sends. */
    static final String WHAT = "com.sayron123.jubeline.PRESS";

    private static final String CHANNEL = "song";
    private static final int ID = 1;
    /** If Android ends the app without telling it, its notification still goes away. */
    private static final long FORGET_MS = 60 * 60 * 1000;
    private static final long ACTIONS =
        PlaybackState.ACTION_PLAY |
        PlaybackState.ACTION_PAUSE |
        PlaybackState.ACTION_PLAY_PAUSE |
        PlaybackState.ACTION_SKIP_TO_PREVIOUS |
        PlaybackState.ACTION_SKIP_TO_NEXT;

    private final Activity activity;
    private final NotificationManager manager;
    private final MediaSession session;
    private final BroadcastReceiver receiver;

    /** @param pressed - gets "play", "pause", "prev" or "next" */
    SongNote(Activity activity, Consumer<String> pressed) {
        this.activity = activity;
        manager = activity.getSystemService(NotificationManager.class);
        // Low: it never makes a sound.
        NotificationChannel channel = new NotificationChannel(
            CHANNEL,
            activity.getString(R.string.song_channel),
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);

        session = new MediaSession(activity, "Jubeline");
        session.setCallback(
            new MediaSession.Callback() {
                @Override
                public void onPlay() {
                    pressed.accept("play");
                }

                @Override
                public void onPause() {
                    pressed.accept("pause");
                }

                @Override
                public void onStop() {
                    pressed.accept("pause");
                }

                @Override
                public void onSkipToPrevious() {
                    pressed.accept("prev");
                }

                @Override
                public void onSkipToNext() {
                    pressed.accept("next");
                }
            }
        );
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                pressed.accept(intent.getStringExtra(WHAT));
            }
        };
        ContextCompat.registerReceiver(activity, receiver, new IntentFilter(WHAT), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    /** @param seen - the video is in sight */
    void show(String title, String channel, Bitmap picture, boolean playing, boolean seen) {
        String below = playing ? channel : activity.getString(R.string.song_paused, channel);
        session.setMetadata(
            new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, below)
                .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, picture)
                .build()
        );
        session.setPlaybackState(
            seen
                ? new PlaybackState.Builder()
                      .setActions(ACTIONS)
                      .setState(
                          playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                          PlaybackState.PLAYBACK_POSITION_UNKNOWN,
                          playing ? 1 : 0
                      )
                      .build()
                : null
        );
        session.setActive(seen);

        Notification.Builder note = new Notification.Builder(activity, CHANNEL)
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2))
            .setSmallIcon(R.drawable.ic_song)
            .setLargeIcon(picture)
            .setContentTitle(title)
            .setContentText(below)
            .setContentIntent(open())
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .addAction(button(0, android.R.drawable.ic_media_previous, R.string.song_prev, "prev", seen))
            .addAction(
                playing
                    ? button(1, android.R.drawable.ic_media_pause, R.string.song_pause, "pause", seen)
                    : button(1, android.R.drawable.ic_media_play, R.string.song_play, "play", seen)
            )
            .addAction(button(2, android.R.drawable.ic_media_next, R.string.song_next, "next", seen));
        if (!seen) {
            note.setTimeoutAfter(FORGET_MS);
        }
        manager.notify(ID, note.build());
    }

    void hide() {
        manager.cancel(ID);
        session.setActive(false);
        session.setPlaybackState(null);
    }

    void close() {
        hide();
        activity.unregisterReceiver(receiver);
        session.release();
    }

    /** A tap beside the buttons brings the app back, as its icon does. */
    private PendingIntent open() {
        Intent home = new Intent(activity, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        return PendingIntent.getActivity(activity, 3, home.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification.Action button(int id, int icon, int name, String what, boolean seen) {
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent press = seen
            ? PendingIntent.getBroadcast(
                  activity,
                  id,
                  new Intent(WHAT).setPackage(activity.getPackageName()).putExtra(WHAT, what),
                  flags
              )
            : PendingIntent.getActivity(
                  activity,
                  id,
                  new Intent(activity, MainActivity.class).putExtra(WHAT, what).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                  flags
              );
        return new Notification.Action.Builder(Icon.createWithResource(activity, icon), activity.getString(name), press).build();
    }
}
