import { useEffect, useState } from "react";
import { FolderOpen } from "lucide-react";
import { Btn, Chip } from "@/shared/ui";
import { getSupabase } from "@/features/auth/supabase";
import type { SessionActions } from "@/features/settings/leave";
import { useCfg } from "@/features/settings/provider";
import { desktop, invoke } from "./bridge";

type Device = { id: string; name: string; platform: string; last_seen: string };

function Folder() {
  const [path, setPath] = useState("");
  const [msg, setMsg] = useState("");

  async function folder(pick: boolean) {
    setMsg("");
    try {
      const next = await invoke<string>(pick ? "choose_folder" : "folder");
      if (next) setPath(next);
    } catch {
      setMsg("Couldn’t access the folder.");
    }
  }

  useEffect(() => {
    void folder(false);
  }, []);
  return (
    <>
      <h3>Imported models and voices</h3>
      <p>{path}</p>
      <div>
        <Btn onClick={() => folder(true)}>
          <FolderOpen size={16} /> Change folder
        </Btn>
      </div>
      {msg && <p role="status">{msg}</p>}
    </>
  );
}

export default function Devices({ auth, leave, busy }: SessionActions) {
  const { dev } = useCfg();
  const [list, setList] = useState<Device[]>([]);
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState("");
  const id = auth.usr?.id;

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !id || !dev) return;
    let live = true;
    const refresh = async () => {
      if (document.hidden) return;
      const { data, error: err } = await sb
        .from("devices")
        .select("id,name,platform,last_seen")
        .eq("user_id", id)
        .order("last_seen", { ascending: false });
      if (!live) return;
      if (err) setMsg("Couldn’t load your devices.");
      else setList(data);
    };
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id, dev]);

  async function remove(item: Device) {
    if (confirm !== item.id) return setConfirm(item.id);
    setConfirm("");
    if (item.id === dev) return leave("local");
    const res = await getSupabase()?.rpc("remove_device", { p_id: item.id });
    if (!res || res.error) return setMsg("Couldn’t remove the device. Please try again.");
    setList((prev) => prev.filter((row) => row.id !== item.id));
    setMsg("Device removed.");
  }

  return (
    <>
      {id ? (
        <>
          <h3>Signed-in devices</h3>
          {!list.length && <small>{dev ? "Loading devices…" : "Waiting for device sync…"}</small>}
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
          <small>Removing a device signs it out. Access tokens can still work until they expire.</small>
          <div>
            <Btn disabled={busy} onClick={() => leave("global")}>
              Sign out everywhere
            </Btn>
          </div>
        </>
      ) : (
        <p>
          <a href="/login">Sign in</a> to manage your devices.
        </p>
      )}
      {desktop() && <Folder />}
    </>
  );
}
