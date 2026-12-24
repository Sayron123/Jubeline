package com.sayron123.jubeline;

/**
 * Where the video is. Music never plays while nobody can see it. The page decides what follows from that
 * (features/player/lib/float.ts), so the names are the ones it knows.
 */
enum Sight {
    /** The app is on screen. */
    APP("app"),
    /** The app is the floating window. */
    FLOAT("float"),
    /** The floating window, pushed partly off the screen. */
    EDGE("edge"),
    /** Another app covers it, the screen is off, or the floating window was closed. */
    HIDDEN("hidden");

    final String name;

    Sight(String name) {
        this.name = name;
    }

    static Sight of(boolean started, boolean floating, boolean edge) {
        if (!started) {
            return HIDDEN;
        }
        if (!floating) {
            return APP;
        }
        return edge ? EDGE : FLOAT;
    }

    /** Whether a button may start a song right there. Otherwise it has to open the app. */
    boolean seen() {
        return this == APP || this == FLOAT;
    }
}
