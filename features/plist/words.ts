import type { Problem } from "@/shared/lib/problem";

export type SyncStatus = "off" | "syncing" | "synced" | Problem;

const SAVED = "Your music is saved on this device.";

export const SYNC_PURPOSE = "Sync keeps your playlists, likes, followed artists and history the same on every device.";

export const SYNC_TEXT: Record<SyncStatus, string> = {
  off: SAVED,
  syncing: "Syncing…",
  synced: "Everything is synced.",
  offline: `Can't connect right now. ${SAVED} It syncs when the connection is back.`,
  expired: `You've been signed out, so sync stopped. ${SAVED} Sign out and sign in again to sync it.`,
  refused: `Sync isn't available for your account right now. ${SAVED}`,
  slow: `Sync is taking too long. ${SAVED} It tries again in a minute.`,
  busy: `Sync is busy. ${SAVED} It tries again in a minute.`,
  full: `Your library is too big to sync. ${SAVED} Delete a playlist you don't need, and sync goes on.`,
  failed: `Sync didn't work this time. ${SAVED} It tries again in a minute.`,
};

/** Syncing is automatic, so trying by hand only helps after a failure. */
export const canRetry = (status: SyncStatus) => !["off", "syncing", "synced", "expired"].includes(status);
