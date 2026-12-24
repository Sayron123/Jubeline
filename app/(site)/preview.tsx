"use client";

import { useEffect, useState } from "react";
import {
  Ellipsis,
  ThumbsUp,
  History,
  Library,
  ListMusic,
  MessageCircle,
  Minus,
  Pause,
  PictureInPicture2,
  Repeat,
  Search,
  Settings,
  UserRound,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { detect, systems } from "@/shared/lib/dl";
import { Os } from "./os";
import { Seg } from "@/shared/ui";
import Brand from "@/shared/ui/brand";

const tracks = [
  ["Sunset Drive", "Amber Coast", "3:48"],
  ["Bloom", "Fawn Lake", "4:12"],
  ["Cloud Nine", "Daystar", "2:54"],
  ["After Hours", "Violet Arcade", "3:32"],
  ["Soft Landing", "Pine & Sea", "4:06"],
];

export default function Preview({ children }: { children: React.ReactNode }) {
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(detect(navigator.userAgent, navigator.maxTouchPoints) === "macos"), []);
  return (
    <div className="site-demo">
      <div
        className="demo-box glass"
        role="img"
        aria-label={`Jubeline for ${mac ? "macOS" : "Windows"} with Puff above the video, player controls and playlist`}
      >
        <div className="demo-bar" aria-hidden="true">
          {mac ? (
            <span className="demo-dots">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <Brand />
          )}
          <span className="puff-mark" />
          {mac ? (
            <Brand />
          ) : (
            <span className="demo-win">
              <Minus />
              <Square />
              <X />
            </span>
          )}
        </div>
        <div className="demo-body" aria-hidden="true">
          <div className="demo-song">
            {children}
            <div className="demo-label">
              <div>
                <strong>{tracks[0][0]}</strong>
                <small>{tracks[0][1]}</small>
              </div>
              <ThumbsUp fill="currentColor" />
            </div>
            <div className="demo-seek">
              1:24
              <i />
              {tracks[0][2]}
            </div>
            <div className="demo-controls">
              <Shuffle />
              <SkipBack fill="currentColor" />
              <span>
                <Pause fill="currentColor" />
              </span>
              <SkipForward fill="currentColor" />
              <Repeat />
            </div>
            <div className="demo-vol">
              <Volume2 />
              <i />
              70%
            </div>
          </div>
          <div className="demo-pl">
            <div className="demo-head">
              <Search />
              <ListMusic />
              <Library />
              <ThumbsUp />
              <History />
              <MessageCircle />
              <UserRound />
            </div>
            {tracks.map(([title, artist, time], i) => (
              <div className="demo-track" key={title}>
                {i === 0 ? (
                  <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice">
                    <use href="#scene" />
                  </svg>
                ) : (
                  <span />
                )}
                <div>
                  <strong>{title}</strong>
                  <small>{artist}</small>
                </div>
                <small>{time}</small>
                <Ellipsis />
              </div>
            ))}
            <div className="demo-foot">
              Docs　 Privacy　 Terms
              <PictureInPicture2 />
              <Settings />
            </div>
          </div>
        </div>
      </div>
      <Seg
        className="demo-switch"
        label="Preview a desktop frame"
        value={mac ? "macos" : "windows"}
        onChange={(os) => setMac(os === "macos")}
        options={(["windows", "macos"] as const).map((os) => ({
          id: os,
          name: (
            <>
              <Os os={os} /> {systems[os]}
            </>
          ),
        }))}
      />
    </div>
  );
}
