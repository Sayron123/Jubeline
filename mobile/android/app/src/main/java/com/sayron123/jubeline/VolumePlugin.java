package com.sayron123.jubeline;

import android.content.Context;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaRouter;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The phone's music volume, for the page's volume slider. It counts in the phone's own steps: turning them into
 * percentages, and deciding who wins, is up to features/player/lib/volume.ts. No other volume is ever touched.
 *
 * Every answer and every "change" event is { level, max, at }: read from the phone at that moment, with a number that
 * goes up. A phone with a fixed volume, Do Not Disturb or a headphone limit may ignore a new step. The answer then
 * simply says where the volume is.
 */
@CapacitorPlugin(name = "PhoneVolume")
public class VolumePlugin extends Plugin {

    private static final int MUSIC = AudioManager.STREAM_MUSIC;
    /** Each device has a volume of its own. Android can take a moment to change over to a new one. */
    private static final long SWITCH_MS = 500;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable tell = () -> notifyListeners("change", read());
    private AudioManager audio;
    private MediaRouter router;
    private int at;

    /** Android's public way to hear about volume changes: its own volume broadcast is not meant for apps. */
    private final MediaRouter.SimpleCallback volume = new MediaRouter.SimpleCallback() {
        @Override
        public void onRouteVolumeChanged(MediaRouter router, MediaRouter.RouteInfo info) {
            tell.run();
        }

        @Override
        public void onRouteSelected(MediaRouter router, int type, MediaRouter.RouteInfo info) {
            switched();
        }
    };

    /** Headphones or a Bluetooth device came or went. Android also calls this once when it is registered. */
    private final AudioDeviceCallback devices = new AudioDeviceCallback() {
        @Override
        public void onAudioDevicesAdded(AudioDeviceInfo[] added) {
            switched();
        }

        @Override
        public void onAudioDevicesRemoved(AudioDeviceInfo[] removed) {
            switched();
        }
    };

    @Override
    public void load() {
        audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        router = (MediaRouter) getContext().getSystemService(Context.MEDIA_ROUTER_SERVICE);
        // The side buttons change the music, also when none is playing.
        getActivity().setVolumeControlStream(MUSIC);
    }

    /** Listens only while the app is in sight, and starts by telling what changed in the meantime. */
    @Override
    protected void handleOnStart() {
        router.addCallback(
            MediaRouter.ROUTE_TYPE_LIVE_AUDIO,
            volume,
            MediaRouter.CALLBACK_FLAG_UNFILTERED_EVENTS
        );
        audio.registerAudioDeviceCallback(devices, main);
        tell.run();
    }

    @Override
    protected void handleOnStop() {
        router.removeCallback(volume);
        audio.unregisterAudioDeviceCallback(devices);
        main.removeCallbacks(tell);
    }

    /** Resolves with the volume. */
    @PluginMethod
    public void get(PluginCall call) {
        call.resolve(read());
    }

    /** Puts the music on { step }, a whole number from 0 to max, without showing Android's own volume panel. */
    @PluginMethod
    public void set(PluginCall call) {
        Integer step = call.getInt("step");
        if (step == null || step < 0 || step > audio.getStreamMaxVolume(MUSIC)) {
            call.reject("bad");
            return;
        }
        try {
            audio.setStreamVolume(MUSIC, step, 0);
        } catch (SecurityException ignored) {} // Do Not Disturb. The answer says that nothing changed.
        call.resolve(read());
    }

    private void switched() {
        tell.run();
        main.removeCallbacks(tell);
        main.postDelayed(tell, SWITCH_MS);
    }

    /** Calls come from two threads. Reading and numbering together keeps the numbers in the order of the readings. */
    private synchronized JSObject read() {
        return new JSObject()
            .put("level", audio.getStreamVolume(MUSIC))
            .put("max", audio.getStreamMaxVolume(MUSIC))
            .put("at", ++at);
    }
}
