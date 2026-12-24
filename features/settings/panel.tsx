"use client";

import { Link } from "@/shared/nav";
import { useState } from "react";
import {
  ArrowLeft,
  AudioLines,
  CircleUserRound,
  Keyboard,
  MonitorSmartphone,
  Palette,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { Look } from "@/shared/lib/sync-look";
import { Btn, Glass, Icn, Tab } from "@/shared/ui";
import SyncStatus from "@/shared/ui/sync";
import { useAuth } from "@/features/auth/auth";
import Devices from "@/features/dev/list";
import Account from "./account";
import Ai from "./ai";
import Customize from "./customize";
import General from "./general";
import { useLeave } from "./leave";
import { useCfg } from "./provider";
import Shortcuts from "./shortcuts";
import "./panel.css";

const tabs = [
  ["General", SlidersHorizontal, General],
  ["AI", AudioLines, Ai],
  ["Shortcuts", Keyboard, Shortcuts],
  ["Devices", MonitorSmartphone, Devices],
  ["Account", CircleUserRound, Account],
  ["Customize", Palette, Customize],
] as const;

/** The settings provider reports words. Any other word is a problem. */
const LOOKS: Record<string, Look> = { "": "none", "Syncing…": "busy", Synced: "done", "On this device": "device" };

type Props = {
  onClose?: () => void;
  /** With onClose: a page beside the rest of the player instead of a dialog on top of it. */
  page?: boolean;
  beforeLeave?: () => Promise<boolean>;
};

/** Moves the focus into the dialog when it opens. */
function enter(el: HTMLButtonElement) {
  el.focus({ preventScroll: true });
  return () => {};
}

export default function Settings({ onClose, page = false, beforeLeave }: Props) {
  const [tab, setTab] = useState(0);
  const [title, , View] = tabs[tab];
  const { status } = useCfg();
  const inline = !!onClose;
  const auth = useAuth();
  const actions = useLeave(auth, beforeLeave);

  return (
    <Glass
      data-settings=""
      className={inline ? "prefs inline" : "prefs"}
      role={inline && !page ? "dialog" : "region"}
      aria-modal={inline && !page ? true : undefined}
      aria-label="Settings"
      onKeyDown={(ev) => {
        if (ev.key === "Escape" && !ev.defaultPrevented) onClose?.();
      }}
    >
      <div className="pref-rail">
        <strong>Settings</strong>
        <nav aria-label="Settings sections">
          {tabs.map(([name, icon], i) => (
            <Tab
              key={name}
              ref={inline && i === 0 ? enter : undefined}
              aria-current={tab === i ? "page" : undefined}
              onClick={() => setTab(i)}
            >
              <Icn icon={icon} />
              {name}
            </Tab>
          ))}
        </nav>
      </div>
      <div className="pref-body">
        <div className="pref-top">
          <h2>{title}</h2>
          <SyncStatus as="small" look={LOOKS[status] ?? "trouble"} text={status} />
          {onClose ? (
            <Btn aria-label="Close settings" onClick={onClose}>
              <Icn icon={X} />
            </Btn>
          ) : (
            <Link className="btn" href="/player" aria-label="Back to player">
              <Icn icon={ArrowLeft} />
            </Link>
          )}
        </div>
        {actions.msg && <p role="alert">{actions.msg}</p>}
        <section className="pref-pane" key={title + (auth.usr?.id ?? "")} aria-label={title} tabIndex={0}>
          <View {...actions} />
        </section>
      </div>
    </Glass>
  );
}
