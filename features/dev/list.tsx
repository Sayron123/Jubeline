import { useMemo, useState, useSyncExternalStore } from "react";
import { FolderOpen } from "lucide-react";
import { Btn, Chip } from "@/shared/ui";
import { getSupabase } from "@/features/auth/supabase";
import type { SessionActions } from "@/features/settings/leave";
import { useCfg } from "@/features/settings/provider";
import { live } from "@/shared/lib/live";
import { logProblem } from "@/shared/lib/problem";
import { Link } from "@/shared/nav";
import { desktop, invoke } from "./bridge";

type Device = { id: string; name: string; platform: string; last_seen: string };
type Loaded = { list: Device[]; failed: boolean };

/** Gets the desktop app's import folder. "" when it can't be read or the picker was closed. */
const folder = live(() => invoke<string>("folder").catch(() => ""));

function Folder() {
  const path = useSyncExternalStore(folder.subscribe, folder.get, () => undefined);
  const [msg, setMsg] = useState("");

  async function pick() {
    setMsg("");
    try {
      const next = await invoke<string>("choose_folder");
      if (next) folder.set(next);
    } catch {
      setMsg("Couldn’t open that folder. Try another one.");
    }
  }

  return (
    <>
      <h3>Imported models and voices</h3>
      <p>{path === "" ? "Couldn’t find the folder. Choose one below." : path}</p>
      <div>
        <Btn onClick={pick}>
          <FolderOpen size={16} /> Change folder
        </Btn>
      </div>
      {msg && <p role="status">{msg}</p>}
    </>
  );
}

export default function Devices({ auth, leave, busy }: SessionActions) {
  const { dev } = useCfg();
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState("");
  const id = auth.usr?.id;

  const devices = useMemo(
    () =>
      live(async (last?: Loaded): Promise<Loaded> => {
        const sb = getSupabase();
        const list = last?.list ?? [];
        if (!sb || !id || !dev) return { list, failed: false };
        const { data, error, status } = await sb
          .from("devices")
          .select("id,name,platform,last_seen")
          .eq("user_id", id)
          .order("last_seen", { ascending: false });
        if (error) logProblem("devices", { code: error.code, status });
        return error ? { list, failed: true } : { list: data, failed: false };
      }, 60000),
    [id, dev],
  );
  const { list = [], failed = false } = useSyncExternalStore(devices.subscribe, devices.get, () => undefined) ?? {};

  async function remove(item: Device) {
    if (confirm !== item.id) return setConfirm(item.id);
    setConfirm("");
    if (item.id === dev) return leave("local");
    const res = await getSupabase()?.rpc("remove_device", { p_id: item.id });
    if (!res || res.error) return setMsg("Couldn’t remove the device. Please try again.");
    devices.set({ list: list.filter((row) => row.id !== item.id), failed: false });
    setMsg("Device removed.");
  }

  return (
    <>
      {id ? (
        <>
          <h3>Signed-in devices</h3>
          <p>These are the phones, computers and browsers signed in to your account. Remove any you don’t use or don’t recognize.</p>
          {!list.length && <small>{failed ? "Couldn’t load your devices. Trying again in a minute." : "Loading your devices…"}</small>}
          {list.map((item) => (
            <div key={item.id} className="pref-device">
              <div>
                {item.name} · {item.platform} {item.id === dev && <Chip>This device</Chip>}
                <small>Last seen {new Date(item.last_seen).toLocaleString()}</small>
              </div>
              <div className="pref-actions">
                <Btn disabled={busy} onClick={() => remove(item)}>
                  {confirm === item.id ? "Confirm removal" : "Remove"}
                </Btn>
                {confirm === item.id && <Btn onClick={() => setConfirm("")}>Cancel</Btn>}
              </div>
            </div>
          ))}
          {msg && <p role="status">{msg}</p>}
          <small>Removing a device signs it out. That can take up to an hour. Phones connected with a code are in the player, under Account.</small>
          <div>
            <Btn disabled={busy} onClick={() => leave("global")}>
              Sign out everywhere
            </Btn>
          </div>
        </>
      ) : (
        <>
          <p>Sign in to see the phones, computers and browsers that use your account.</p>
          <div>
            <Link className="btn solid" href="/login">
              Sign in
            </Link>
          </div>
        </>
      )}
      {desktop() && <Folder />}
    </>
  );
}
