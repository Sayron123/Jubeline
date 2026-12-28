import { useSyncExternalStore } from "react";
import { authHeaders } from "@/features/auth/headers";
import { live } from "@/shared/lib/live";
import { api } from "@/shared/lib/site";
import { leftText, readLeft } from "./left";

/** Loaded again each time Settings shows it. Null when it could not be loaded. */
const left = live(async () => {
  try {
    const res = await api("/api/search/left", { headers: await authHeaders() });
    return res.ok ? readLeft(await res.json()) : null;
  } catch {
    return null;
  }
});

/** How many new searches the person has left today. */
export function Searches() {
  const now = useSyncExternalStore(left.subscribe, left.get, () => undefined);
  const text = now && leftText(now);
  return (
    <>
      <h3>Search</h3>
      <div className="pref-field">
        <span>
          New searches left today
          <small>{text ? text.hint : now === null ? "Couldn’t load this. Check your connection." : "Checking…"}</small>
        </span>
        {text && <strong>{text.value}</strong>}
      </div>
      <small>Links, your own music and searches that somebody made in the last 7 days don’t use any. When many people search, each person gets fewer.</small>
    </>
  );
}
