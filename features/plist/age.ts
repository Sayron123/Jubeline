import type { Track } from "@/shared/lib/types";

const DAY = 24 * 60 * 60 * 1000;

/**
 * The longest that details from YouTube are kept without asking again. YouTube allows 30 days; two are left, so that
 * one missed run of the daily job does no harm. The same number is in
 * supabase/migrations/20261225130000_old_songs.sql, which deletes older details on the server.
 */
export const KEEP_MS = 28 * DAY;

/** Whether YouTube gave these details too long ago. A song that was never checked has no known age, so it is not. */
export const tooOld = (t: Track, now = Date.now()) => t.checked !== undefined && now - t.checked >= KEEP_MS;

/**
 * A song without its details from YouTube. It has no `checked`, so the app asks YouTube about it at once (./fresh.ts).
 * The daily job writes the same.
 */
export const bare = (id: string): Track => ({ id, title: "Loading song details", channel: "", thumb: "/mascots/chill.webp" });
