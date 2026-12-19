"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { CHANNEL_PREFIX, HEARTBEAT_MS, parseCmd, type RemoteCmd, type RemoteState } from "./remoteProtocol";
import { getSupabase } from "./supabase";

type Opts = {
  userId: string | null;
  getState: () => Omit<RemoteState, "at">;
  onCmd: (c: RemoteCmd) => void;
};

/**
 * The PC side of the remote. Listens for phone commands on the user's private
 * channel and, while at least one phone is connected, sends state every second
 * (which doubles as the "PC is online" heartbeat). Sends nothing when no phone
 * is watching, which keeps Realtime messages low on the free plan.
 */
export function useRemoteHost({ userId, getState, onCmd }: Opts) {
  const [phones, setPhones] = useState(0);
  const [linked, setLinked] = useState<"off" | "connecting" | "on" | "error">("off");
  const chan = useRef<RealtimeChannel | null>(null);
  const watching = useRef(0);
  const stateRef = useRef(getState);
  stateRef.current = getState;
  const cmdRef = useRef(onCmd);
  cmdRef.current = onCmd;

  const sendState = useCallback(() => {
    const ch = chan.current;
    if (!ch || watching.current === 0) return;
    void ch.send({ type: "broadcast", event: "state", payload: stateRef.current() });
  }, []);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !userId) {
      setLinked("off");
      setPhones(0);
      return;
    }
    let dead = false;
    const deviceId = Math.random().toString(36).slice(2, 10);
    setLinked("connecting");
    const ch = sb.channel(CHANNEL_PREFIX + userId, {
      config: { private: true, broadcast: { self: false, ack: false }, presence: { key: `pc-${deviceId}` } },
    });
    chan.current = ch;

    ch.on("broadcast", { event: "cmd" }, ({ payload }) => {
      const cmd = parseCmd(payload);
      if (!cmd) return;
      if (cmd.t !== "hello") cmdRef.current(cmd);
      // Show the result quickly instead of waiting for the next heartbeat.
      setTimeout(sendState, cmd.t === "hello" ? 0 : 250);
    });
    ch.on("presence", { event: "sync" }, () => {
      const keys = Object.keys(ch.presenceState());
      const n = keys.filter((k) => k.startsWith("phone-")).length;
      watching.current = n;
      setPhones(n);
      if (n > 0) sendState();
    });

    void (async () => {
      try {
        await sb.realtime.setAuth();
      } catch {}
      if (dead) return;
      ch.subscribe((status) => {
        if (dead) return;
        if (status === "SUBSCRIBED") {
          setLinked("on");
          void ch.track({ role: "pc" });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setLinked("error");
        else if (status === "CLOSED") setLinked("off");
      });
    })();

    const iv = setInterval(sendState, HEARTBEAT_MS);
    return () => {
      dead = true;
      clearInterval(iv);
      watching.current = 0;
      chan.current = null;
      void sb.removeChannel(ch);
      setPhones(0);
      setLinked("off");
    };
  }, [userId, sendState]);

  return { phones, linked };
}
