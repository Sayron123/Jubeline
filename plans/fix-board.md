# Jubeline fix plan (from fix.excalidraw)

Status: waves approved. T0 and T3 to T8 are merged, including the T3 follow-up. The Medium problem in T9 is fixed (PR 29, checked on merged `main`); its four Low ones are left. T1a is merged (PR 30). T1b is merged (PR 31, `ef8de48`). The taskbar buttons and Windows media controls are a separate task that T1b's session started (`goat/taskbar-media-d22b2b`, built on T1b), followed by `goat/media-keys-sad-robinson`; both are in PR 32, checked at `aab17f9`. T10 and T11 come from the user's second board, T12 to T15 from the third. T12 (PR 34, `1292665`) and T10 (PR 35, `1e5abae`) are merged, together with PR 32 (`main` is `f5be417`). T11 (PR 36), T13 (PR 37) and T14 (PR 38) are merged (`main` is `b5114e4`). T14: Pengu plays real animations recorded from the user's Mascot Animation page (recorder and sheets in `D:\jubeline-check\pengu`). T11 also found that YouTube's developer policies (III.I, item 9) forbid playing while the player is not displayed, for example while the main window is minimized. The user chose the mini player for that (2026-12-23): T16, checked and in PR 39 (`29df65a`). Still open: the website keeps playing in a hidden browser tab. T16 (PR 39) and T15 (PR 40 playlists, PR 41 live voice) are merged on 2026-12-23; `main` is `dc0d4b1`, identical to the copy that was tested, and live on Vercel. Voice stays off until `PUFF_LIVE=1` is set in Vercel, and it was never tried with a real Gemini key. Since then PRs 42, 43 and 44 (app updates, release guard, connecting a phone inside the app) came from other sessions, and v0.3.0 is out. T17 to T21 come from the user's phone test of v0.3.0: T17, T19, T20 and T21 run at the same time since 2026-12-23, T18 waited for T17. On 2026-12-24 T19 (`ab3f735`, PR 45) and T21 (`d0943cb`, PR 46) are checked and open. T20 (`fec840f`, PR 47) is checked and open too. T17 (`6cfd8c9`, PR 48) is checked and open. All four together with `main` pass 366 tests and both builds. T18 is proposed as a card, waiting for the user to start it. Left are T9's four Low findings and the website playing in a hidden tab. On 2026-12-24 T18 and T22 were started; PRs 45 to 48 were still open on GitHub at that point. T18 (`e3a29f3`, `goat/hopeful-kirch-3d8ce8`, pushed) and T22 (`af49c34`, `goat/t22-own-key-48baa7`, local) are reviewed: no blockers. All six branches together pass 427 tests and both builds. Open their PRs after 45, 47 and 48 are merged. PRs 45 to 48 are merged (`main` is `d71203a`, live site checked). T18 is PR 49 and T22 is PR 50; `main` plus both is the exact tree that passed 427 tests. PRs 49 and 50 are merged (`main` is `120362f`, live site checked). T23 is PR 51. PR 51 is merged (`main` is `4acadc5`). The 0.4.0 changelog is on `goat/changelog-0-4-0`; after it is merged and the website test is fine, tag v0.4.0. PR 52 is merged and v0.4.0 is released (2026-12-24). T24 is next.

## Decisions

- **App type:** the desktop and mobile apps ship their own React SPA (Vite) instead of opening the hosted website. The marketing site, the API and the browser versions of `/player` and `/remote` stay on Next.js. Both use the same `features/` code.
- **Python:** scripts only (sprite sheets, asset tooling). The API stays in TypeScript.
- **No useEffect:** no new `useEffect` or `useLayoutEffect`. A task also removes the ones in files it changes. Use derived values, event handlers, `useSyncExternalStore`, `key` resets or React 19 ref callbacks with cleanup. There are 51 calls today; a test fails if the count rises.
- **pstack:** every session follows pstack's worker rules and PR format. pstack has no useEffect rule of its own, so ours goes in `AGENTS.md`.
- **Not used:** the `ryu-*` skills. They are written for a different project.

## Order

| Wave | Tasks | Starts when |
|---|---|---|
| 1 | T0 App SPA, T6 Appearance | plan approved |
| 2 | T3 Sign-in, T4 Remote, T5 Library, T7 Settings, T8 Mascot | T0 and T6 are merged |
| 3 | T1 App window | T5 is merged (both edit `player.tsx`) |

T2 (Docs/Privacy/Terms) is now part of T1, because both edit the same lines of the player footer.

## Tasks

### T0: Ship the app as its own SPA
- **Problem:** "its still a Browser type which is Wrong"; "the Website should diff with the App".
- **Cause:** `desktop/cfg.mjs` opens `APP_URL/player` and `mobile/capacitor.config.js` sets `server.url`. The logo links to `/` (`player.tsx:634`), which is the marketing site.
- **Approach:**
  1. Test first: play a YouTube embed inside a locally bundled Tauri build. If YouTube refuses the local origin, stop and report before changing anything else.
  2. Add the Vite entry. Bundle it through Tauri `frontendDist` and Capacitor `webDir`.
  3. Replace `next/link` and `next/navigation` in 4 files (`login.tsx`, `bar.tsx`, `player.tsx`, `panel.tsx`) with a small shared link/router.
  4. Send the relative `/api/...` calls through one helper with a base URL, and allow the app origins on the API (CORS).
  5. Add the no-useEffect rule to `AGENTS.md`, plus the count test.
- **Watch for:**
  - The app's web origin changes, so data in `localStorage` (queue, likes, playlists, sign-in) will not carry over by itself for people who already installed it. The PR must migrate it or say plainly that it resets.
  - `features/auth/headers.ts:16` rejects personal API keys on any page that is not `https:`.
  - `process.env.NEXT_PUBLIC_*` values need to be supplied at SPA build time.
- **Skills:** senior-eng-review, pstack architect
- **Done when:** the installed app never shows the marketing site, search and playback work, and the web version still works.

### T1: App window, mini player and pop-ups (includes old T2)
- **Problem:** background around the window; "add the minimize Button"; mini player button not working; Puff input should be at the bottom; Docs/Privacy/Terms should pop up like Settings.
- **Cause:** the mini player uses the browser's Document Picture-in-Picture. One screenshot shows "Internal error: no window" behind Settings, which probably comes from that call failing in the desktop app.
- **Approach:** remove the outer frame; replace the mini player on desktop with a real always-on-top Tauri window; pin the Puff input to the bottom; show the docs and legal text in the Settings-style panel.
- **Files:** `desktop/src-tauri/`, `mini.tsx`, `player.tsx`, `chat.tsx`, `styles/player.css`
- **Skills:** senior-eng-review, engineering:debug, clean-app-ui
- **Model:** split in two, one after the other, because both edit `player.tsx`:
  - **T1a, Standard:** Docs/Privacy/Terms pop-ups, Puff input at the bottom, Settings tabs squeezed at phone width, "Play" to "Start" in `mini.tsx`, the duplicate "Phone remote" link.
  - **T1b, Deep:** remove the outer frame, the always-on-top mini player window, minimize and maximize.
    **Changed by the user on 2026-12-22:** no separate mini window. The main window itself shrinks into the mini player and stays on top, with the small real video in place of the cover picture, then title, singer and controls. One window means one YouTube player that stays visible, as YouTube's rules seem to require, and the big window is gone while the mini player is open.

### T3: Google/GitHub sign-in in the real browser
- **Problem:** picking the wrong provider traps you, because there is no back button.
- **Cause:** `signInWithOAuth` (`auth.ts:87`) navigates the app window itself.
- **Approach:** in the app, open the provider page in the system browser and return through a deep link. The web version keeps its current flow.
- **Files:** `features/auth/auth.ts`, `form.tsx`, `login.tsx`, desktop and mobile deep-link setup
- **Skills:** senior-eng-review, security-review
- **Needs you:** add the callback URL to Supabase's Redirect URLs.

### T4: Remote, pairing and connection messages
- **Problem:** "Can't reach Supabase"; messy Remote layout; "Go" should be a search icon; "Sign out of this phone"; pairing fails; "Remove" shows with no phone paired; unclear Sync; Devices needs an explanation.
- **Cause:**
  - Codes have 8 characters, but the Pair button turns on at 6 (`remote.tsx:103`).
  - Your phone screenshot shows "Code pairing is not turned on (Anonymous sign-ins)". That is a Supabase setting.
  - `use-sync.ts` reports every failure as "offline", including missing tables or permissions, so the message may be wrong. You were signed in when it showed.
- **Approach:** find the real sync error first; use plain messages without the word Supabase; rebuild the Remote layout; add a QR code that carries the pairing code; hide "Remove" until a phone is paired; explain Sync and Devices in one line each. Check whether both devices can pair without an account using guest sessions.
- **Files:** `features/remote/*`, `features/auth/account.tsx`, `features/dev/list.tsx`, `features/plist/use-sync.ts`
- **Skills:** senior-eng-review, engineering:debug, design:ux-copy
- **Needs you:** turn on Anonymous sign-ins, and check that both files in `supabase/migrations/` were applied. The connected Supabase account does not list the Jubeline project, so this could not be checked.

### T5: Queue, Likes, History and Playlists
- **Problem:** search inside Queue without interrupting the song; "Play" becomes "Start"; the count sits too close to the title; "Add to Playlist" and "Add to Queue"; History repeats on loop; playlists should be folders.
- **Cause (History):** each loop calls `playIndex`, which logs the song again. `addHistory` (`merge.ts:39`) only skips repeats within 10 seconds.
- **Approach:** log a song once until a different song plays, and update `merge.test.ts` to match; add queue search; make playlists folders you can add songs to at any time.
- **Limit:** playlists can be saved and opened offline. The songs cannot, because YouTube's terms do not allow downloading them.
- **Files:** `features/queue/*`, `features/plist/*` except `use-sync.ts`, `player.tsx`
- **Skills:** senior-eng-review, engineering:testing-strategy

### T6: Appearance
- **Problem:** accent color is confusing; wants top and bottom colors with a preview, plus Black, Gray and White; colors only work with Animated background on; use the built-in dropdown.
- **Cause:** `sky.tsx` mixes the accent with two fixed colors and hides the whole background when animation is off.
- **Approach:** two color settings (top, bottom) with a live preview; draw one still frame when animation is off; add the simple presets; swap `Sel` for the existing `Pick` in Customize and General. The board's stock image is a style reference only.
- **Also, to prevent conflicts:** move the Mascot section of `customize.tsx` into its own file, and add the "follow cursor" setting that T8 will use.
- **Files:** `customize.tsx`, `general.tsx`, `cfg.ts`, `safe.ts`, `sky.tsx`, `styles/tokens.css`
- **Skills:** senior-eng-review, clean-app-ui, pro-design

### T7: Settings controls
- **Problem:** press a key instead of a dropdown, with a warning on conflicts; Switch account logs you out even if you cancel; trash icon for Delete account; API key fields confuse people because shared keys already work.
- **Cause (Switch account):** `leave("switch")` signs out first and then opens `/login` (`leave.ts`), so there is nothing left to cancel.
- **Approach:** sign out only after the new sign-in succeeds; key-capture input; say "Built-in key in use" and move personal keys under an optional section; use `Pick` in the AI tab.
- **Files:** `shortcuts.tsx`, `features/player/hooks/shortcuts.ts`, `safe.ts`, `features/settings/account.tsx`, `leave.ts`, `ai.tsx`
- **Skills:** senior-eng-review, engineering:debug

### T8: Mascot
- **Problem:** Pengu's animation and the girl/boy/black versions are missing; Smooth mode looks like it drops frames; needs an off switch for Follow cursor.
- **Cause:** Pengu is a set of still images. No Pengu animation or variant art exists in the repo. Following the cursor is always on (`sprite.tsx:69`).
- **Approach:** measure Smooth mode and fix it, using the Python sprite script if the sheet is at fault; wire up the follow switch; add the Pengu variant picker once art exists.
- **Files:** `features/mas/*`, the new Mascot settings file, `public/mascots/`, `scripts/smooth-sheet.py`
- **Skills:** senior-eng-review, engineering:debug
- **Needs you:** the Pengu art. The session will not invent it.

### T9: Security fixes
Found by the first run of `jubeline-security` on 2026-12-22. No High, one Medium, four Low.
- **FIXED in PR 29. Medium, A06 Insecure Design:** `/api/playlist` and `/api/video` use the shared YouTube key with no limit per person or per day. Tested locally with a fake YouTube: one guest caused 2,500 calls and none were refused, while search stopped at 90. Google's default is 10,000 units a day for these calls, so one person could stop pasted links for everyone until midnight Pacific time. Search has its own quota at Google and keeps working. **Fix:** give both routes the same two limits search has.
- **Low (A02):** the site sends no content security policy, `frame-ancestors`, `nosniff` or referrer policy, and the desktop app has no content security policy. No way to inject code was found, but these would limit the damage, because personal keys are readable by page code. YouTube must still play.
- **Low (A06), from reading:** `claim_pair_code` stops everyone from pairing for a minute after 30 wrong codes in total. Several guest sessions could keep it blocked.
- **Low (A04):** guest addresses are stored as a plain SHA-256 hash, which can be reversed in about two hours on one PC. Only the server can read them. **Fix:** use a keyed hash (HMAC) with a server secret.
- **Low (A03):** CI does not check packages for known holes. Today's check found none that reach users.
- **Files:** `app/api/playlist/route.ts`, `app/api/video/route.ts`, `shared/lib/server.ts`, `next.config.ts`, `desktop/src-tauri/tauri.conf.json`, `features/auth/identity.ts`, `.github/workflows/ci.yml`, a new migration
- **Skills:** senior-eng-review, jubeline-security
- **Model:** Standard for the two route limits and CI; Deep for the pairing SQL and the content security policy, because a wrong one can stop music from playing.

### T10: Colors that really change the app
- **Problem (second board, 2026-12-22):** "I try to use this Costumize Color as you can see its all Black and 100 Percent. yet the Feeling is still Default. what i mean is i can still feel the Violet color of the App instead of feeling of Focus or kinda Productive Feeling".
- **Cause:** the color setting only changes the background (`--sky-top`, `--sky-bottom`). The surfaces on top of it are fixed violet in `styles/tokens.css`: `--solid` #211f36, `--fill` rgb(23 21 45), `--accent` #b4a4ff, plus `--text`, `--muted`, `--shadow` and `--focus`. On desktop the player covers the whole window, so almost none of the chosen color is left.
- **Approach:** work out the surface, line, text and accent colors from the two chosen colors, so Black gives neutral dark surfaces and a neutral accent. The Jubeline preset must look exactly as today. The preview in Customize uses the same colors. Keep text at 4.5:1 or better in both themes, checked by a test like `shared/lib/sky.test.ts`.
- **Settings too (third board):** "ABOUT THE SETTINGS COLOR PLEASE SYNC IT WHAT THEY CHOOSE IN COSTUMIZE. BECAUSE RIGHT NOW ITS IN DEFAULT COLOR." The Settings panel uses the same fixed `--solid` and `--panel`, so the same fix covers it. Check every Settings tab.
- **Files:** `styles/tokens.css`, `styles/glass.css`, `shared/lib/sky.ts`, `features/settings/provider.tsx`, `features/settings/customize.tsx`, the mini window
- **Skills:** senior-eng-review, clean-app-ui, design:accessibility-review
- **Model:** Standard. The cause and files are known, and a mistake is easy to see.
- **Security:** not needed

### T11: Cleaner YouTube video
- **Problem (second board):** "The Youtube Functions Shouldn't be seen Because we should all have that. Except the Resolution and Caption and Share." and "It also Had a Recom too" (recommended videos over the video).
- **Cause:** `player.tsx` creates the player with `controls: 1, rel: 0`. `rel: 0` only limits related videos to the same channel.
- **Limits, from Google's docs:** nothing may cover, crop or change the player. `controls=0` is a documented option. There is no documented way to choose the resolution from our own button, or to switch captions while playing (only `cc_load_policy` when the player loads). Related videos cannot be turned off, and the channel picture and title can still show before playing, on pause and at the end.
- **Approach (approved by the user on 2026-12-22):** `controls: 0` by default. Our own Share button (copies the link) and Captions button (reloads the player at the same second with captions on). A "YouTube controls" button that reloads the player at the same second with its own controls, for choosing the resolution. When the queue ends, take the player away and show our cover art instead of its end screen; do not cover it. Cards that a channel adds to the last seconds of its video stay.
- **Also check:** the developer policies seem to forbid playing from a player that is not displayed. Read that part in full before the mini player is released, because it keeps playing while the main window is minimized.
- **Files:** `features/player/ui/player.tsx`, `features/player/lib/iframe.ts`, `features/player/lib/framed.ts`, `public/embed.html` (the macOS app plays through it), `features/remote/*` only if needed
- **Skills:** senior-eng-review, clean-app-ui
- **Model:** Deep. Reloading the player at the right second touches playback timing, and the YouTube rules matter.
- **Security:** `/jubeline-security` for the change to `embed.html` messages

### T12: Small fixes: queue, Gemini key, Puff switches
- **Problem (third board, 2026-12-22):** "Queue Shouldn't be Double a One Song."; "I try to Put an API of GEMINI this is not Wrong btw yet this what happen" (the form says "Enter 10 to 256 letters, numbers, underscores or hyphens."); "IF the Puff is off the Ai replies should also off and so the Tone and System too. so adjust this make the Puff like the Parent of this."
- **Cause:** `addToQueue`, `queueNext` and `playNow` in `player.tsx` always add a copy. The key check `[-\w]{10,256}` refuses a dot, and AI Studio now makes a new kind of key ("auth keys", since 2026-05-28 per Google's docs) that users report starts with `AQ.`. The same check is in four places: `features/settings/ai.tsx:25`, `features/auth/keys.ts:13`, `features/auth/personal.ts:5` (server) and `desktop/src-tauri/src/keys.rs:37` (desktop). Puff and AI replies are separate switches.
- **Approach:** one shared key check that also allows a dot, with a test; still no spaces or line breaks, because the key goes into a request header. A song is in the queue once: adding it again keeps the one there and says "Already in the queue", Start on a queued song jumps to it, and "next" moves it. Adding a playlist skips songs already there and says how many. Puff, the phone remote and playlists follow the same rule. With Puff off, show AI replies, Tone and System voice (and the speech URL) as off and disabled, but keep the saved choices for when Puff is turned on again.
- **Files:** `features/player/ui/player.tsx`, `features/puff/actions.ts`, `features/settings/ai.tsx`, `features/auth/keys.ts`, `features/auth/personal.ts`, `desktop/src-tauri/src/keys.rs`, their tests
- **Skills:** senior-eng-review
- **Model:** Standard. Causes and files are known.
- **Security:** `/jubeline-security` for the key check

### T13: Puff chat look
- **Problem:** "Please Fix this Send button i dont like that. better if it looks like this then if they Type this what it should look like." and "The AI is Very Plane so Add a Loading reply so they know that the AI is replying".
- **Approach:** one rounded bar holding the text field and its buttons, as in the user's pictures: microphone (and the talk button from T15 once it exists) inside on the right; a round up-arrow Send button appears only when there is text. While Puff works, show a Puff bubble with moving dots, still with reduced motion, and announced once to screen readers. Remove the word "Working…" from the field. No "+" button, as Puff takes no files.
- **Files:** `features/puff/chat.tsx`, `styles/player.css`
- **Skills:** senior-eng-review, clean-app-ui, design:accessibility-review
- **Model:** Standard
- **Security:** not needed

### T14: Mascot animations that count
- **Problem:** "This one is useless. the purpose of this is what the Mascot should do while they're just chillin. those animation that they choose reflect on what the Mascot doing at the Top" and "The Pengu has no Animation Please i said add the Animation of it."
- **Cause:** the chosen animation is only `useState` in `features/settings/mascot.tsx`, for the preview. Pengu is four still pictures (`mas.tsx`), and no Pengu animation art exists.
- **Approach:** save the chosen animation in `cfg.mas` (checked in `safe.ts`) and play it at the top, in the chat and in the mini window whenever the mascot is idle or music is playing; thinking, speaking and resting keep their own. Pengu: animate the four pictures with transforms (breathe, sway to music, hop, tilt, a soft change between poses) and offer those in the same picker; still with reduced motion. Only transform and opacity, because redraws in the mini window slow down the video. Full frame-by-frame Pengu needs art from the user.
- **Files:** `features/mas/*`, `features/settings/mascot.tsx`, `features/settings/cfg.ts`, `features/settings/safe.ts`, styles for the mascot
- **Skills:** senior-eng-review, clean-app-ui
- **Model:** Standard
- **Security:** not needed

### T15: Talk with Puff live, and playlists by asking
- **Problem:** "We Have this but we dont have an AI that they can talk. The purpose of that is to Interact with Ai realtime like they can ask Ai to create a Playlist for them. or they Choose what genre etc."
- **Today:** the microphone only turns speech into text. Puff's tools can search, play, queue and control, but not make a playlist, and a request gets at most 2 searches and 3 songs.
- **Approach, in two steps:** (1) a `create_playlist` tool for typed chat: a name and songs found by search, shown to the user before it is saved, never replacing a playlist. (2) a Talk button that opens a live voice session with Gemini's Live API, with the same tools. The server gives the app a short-lived, single-use token; the real key never reaches the app. Limits per person and per day, a maximum session length, a clear "listening" state and a Stop button. Music gets quieter while Puff talks.
- **Watch:** each search costs quota (about 100 a day), so a playlist needs few, broad searches. Check the current model names, prices and free limits in Google's docs at the start.
- **Files:** `features/puff/*`, a new API route for the token, `shared/lib/server.ts`, `features/plist/*`, `features/player/ui/player.tsx`, Privacy text
- **Skills:** senior-eng-review, engineering:system-design, claude-api is not needed (Gemini)
- **Model:** Deep. Keys, cost limits, microphone and live audio.
- **Security:** `/jubeline-security` is required
- **Order:** after T12 and T13, because they change the same files

### T16: Minimizing while music plays opens the mini player
- **Problem:** YouTube's developer policies (III.I, item 9) forbid playing while the player is not displayed. Jubeline keeps playing when its window is minimized. The user chose: "Use the mini player".
- **Cause:** `frame.hide("minimize")` always minimizes the window, and Windows itself can minimize it too (taskbar click, Win+D, Win+M). Nothing in the page reacts to that. There is no tray, and Close quits the app.
- **Approach:** one rule, music never plays while the window is minimized. Full player minimized while playing: it becomes the mini player. Mini player minimized: pause, and go on when it comes back. Play pressed while minimized (media keys, taskbar buttons, the phone remote): the mini player comes back. Nothing playing: minimize as today.
- **Files:** `features/player/ui/player.tsx`, `features/player/hooks/frame.ts`, `features/dev/window.ts`, `features/dev/bar.tsx`, `desktop/src-tauri/src/main.rs`, `desktop/src-tauri/src/shrink.rs`, docs, changelog, tests
- **Skills:** senior-eng-review, jubeline-security
- **Model:** Deep. Native window state and timing, and a mistake is hard to see.
- **Security:** required, it touches the desktop bridge
- **Order:** built on T11 (PR 36), because both edit `player.tsx`

### T17: Phone remote: one scan, clear state, boxed code

- **From:** phone test on 2026-12-23 (v0.3.0): "still says Pair with Code even though it's already connected", "make it a box with -", "make the QR stop popping once linked"
- **Cause:** a code works once, but the PC closes it only when its phone count goes up (`joined` in `features/remote/phones.tsx`). A phone that was already counted never raises it, so the code stays. Scanning it again is a wrong code, and five of those lock the phone for 10 minutes. `remote.tsx` shows "Connect with a code" whether connected or not
- **Model:** Deep. Pairing and permissions
- **Security:** required

### T18: Profile (Account tab) that is easy to read

- **From:** "it looks confusing since most of the words are in the same font", asked for a UI designer and UI doctor
- **Cause:** `features/auth/account.tsx`, `phones.tsx` and `control.tsx` are one flat list: titles, status and help have nearly the same size and color, and there are two solid buttons
- **Model:** Standard
- **Security:** not needed, layout and text only
- **Order:** after T17, built on its branch, because both edit `phones.tsx` and `control.tsx`

### T19: Puff answers the first message

- **From:** first chat said "Puff is resting. The AI isn't answering", asking again worked
- **Cause:** `callGemini` in `app/api/puff/route.ts` tries once. Any failure but 429 becomes "resting", and nothing is logged, so the real reason is unknown. "can you play X" is not understood without the AI
- **Model:** Standard
- **Security:** required, AI route

### T20: A natural voice for Puff

- **From:** "all of it sounds robot right now"
- **Cause:** `speakReply` in `features/puff/local.ts` only uses the voices of the device
- **Approach:** Google's speech model through our server, with limits and an off switch, and the best device voices first in the list
- **Model:** Deep. Costs money, uses the server key
- **Security:** required

### T21: Logo animation when the app opens

- **From:** "add a simple animation of our logo"
- **Files:** `spa/` and one new CSS file
- **Model:** Standard
- **Security:** not needed

## Which model

Pick the cheapest level that fits, and write it in the brief. The session starts on that model.

| Level | Model, effort | Use it when | Examples here |
|---|---|---|---|
| Light | Haiku, low | The change is already known word for word | Changelog and README text, renaming a label, removing a duplicate link |
| Standard | Sonnet, medium | The cause and the files are known, and a mistake is easy to see | A layout fix, a pop-up, a settings field, tests for finished code |
| Deep | Opus, high | The cause is unknown, or a mistake is hard to see or undo | Sign-in, database rules, sync, deleting data, native windows, timing bugs |

- **Always Deep:** sign-in, permissions, SQL, and anything that can lose a person's data.
- **Moving up:** if a session fails the same check twice, it stops and reports what it tried. The next level continues from that report.
- **Moving down:** if a Deep task has a simple part, split that part off as its own Standard or Light task, unless both must edit the same files at the same time.
- **Final check:** one Deep review covers all branches of a wave together. Separate tasks do not each need one, except the "always Deep" kinds.

## Brief every session receives

```
Read <pstack>/skills/poteto-mode/worker.md before anything else.
Goal:         what the user gets when this is done
Problem:      the board notes, word for word
Cause:        what we already know, with file and line
Files:        the only files this task may change
Skills:       /senior-eng-review first, then the task's own skills
Security:     run /jubeline-security before the PR if the task touches sign-in, accounts, API routes,
              SQL, pairing, keys, AI, the desktop bridge, packages or CI. Otherwise write "not needed"
Model:        Light, Standard or Deep, and why in one line (see "Which model")
Rules:        no new useEffect; read the Next.js docs named in AGENTS.md
Approach:     the steps above
Out of scope: what belongs to another task
Done when:    typecheck, tests and build pass, plus before/after screenshots
PR:           title type(scope): subject
              body: Why / What changed / Scope / Tradeoffs / Blast Radius / Verification
```

`/code-review` runs on each PR before you merge it.

## Open point

**Minimize button:** the app in your screenshot already has one, and your arrow points at it. T1 will check that it works and add a maximize button, unless you meant something else.

### T22: Own AI key for playlists and voice input

Model: Deep (Opus, high). Base: `main` plus T19 `ab3f735` and T20 `fec840f` if PRs 45 and 47 are not merged yet.

- Playlists for Claude and OpenAI-compatible services through the shared `toolbox()` in `features/puff/tools.ts`.
- Voice input: OpenAI and Groq with the person's own key. Claude takes no audio, so our Gemini turns speech into text (approved by the user; Settings must say so).
- One retry and error messages that name the real provider. OpenRouter and Ollama voice, and live voice for other providers, come later.

### T23: Free voice people can download (Kokoro)

Model: Standard (Sonnet, medium). Base: T22 `af49c34` (holds T19 and T20) until those are merged.

- User decision 2026-12-24: add Kokoro to the voice list with a Download button; nothing downloads by itself.
- CPU version (about 92 MB), PC only, English voices, device voice as fallback, Delete download button.
- Check first: licences of the packages `kokoro-js` brings in (eSpeak NG may be GPL).
- Built and reviewed 2026-12-24: `5ed5661` plus label fix `2ddb558` on `goat/t23-kokoro-voice-4a9685` (local). No blockers. With `main`, PR 49 and PR 50 it combines cleanly, passes 441 tests and both builds. Open its PR after PR 50 is merged. PR text: `t23-pr-body.md`.
- Fixed in T23, but older than it: in a browser window about 670 px wide the "Puff's voice" label in Settings is squeezed (`.pick` min-width 190px in `styles/glass.css`). PC app and phone sizes are fine.

### T24: Full-screen phone layout that runs smoothly

- Problem: on an older phone the frame rate drops, and the player looks like a box in a box in a box.
- Likely cause, to be measured: the moving background repaints 30 times a second under a glass blur, and the mascot redraws on every frame.
- Approach: no blur and no moving background on phones. Edge to edge pages with Home, Search and Library at the bottom, a tile grid in Library and a small player bar.
- Rule: the video stays visible while music plays (at least 200 by 200 px), docked at the top of the other pages. The frame is never moved or rebuilt.
- PC website, desktop app and mini players stay the same.
- Model: Deep (Opus, high).
- Status 2026-12-24: built on `goat/t24-phone-layout-29ae51` (`40aab50` speed, `ed82b30` layout), reviewed, no blockers, not pushed. Open: PR, test on the real phone, Android Back button (leaves the app today).
- PR 53 merged 2026-12-24 (`7a7558c`).

### T25: Android Back goes to the previous page

- Problem: Back leaves the app from every page.
- Approach: pages and pop-ups become history steps. Back closes the top pop-up, then goes to the previous page, then leaves the app. Also in a phone's browser.
- Built on T24's branch, which is now merged.
- Model: Standard (Sonnet, medium).
- Status 2026-12-24: built on `goat/t25-back-button-025f95` (`7e3f1af`), reviewed. One bug sent back: after a failed sign-in, Back reloads the page. No PR yet.
- Fixed in `5d3c543` and checked again on 2026-12-24: 471 tests, no reload. Ready for its PR. Then: try Back on a real phone, and check if music goes on after leaving the app.
- PR 54 opened 2026-12-24.
- Changelog for 0.5.0 written 2026-12-24 on `goat/changelog-0-5-0`, not pushed. PR 54 still open on GitHub then, and it has to be merged before the changelog.
- PR 54 merged 2026-12-24 (`fc38aaf`). Changelog is PR 55.
- v0.5.0 released 2026-12-24 (tag on `31fbdf8`, run 51526094813). Still to test on the real phone: speed, Android Back in the app, keyboard, music after leaving the app.

### T26: Phone touch, motion and pull-up controls

- From the user's v0.5.0 screenshots (2026-12-24): blue flash on taps, no motion, heart becomes a Like button, Home controls as a sheet with two positions.
- Cause of the flash: no tap highlight color is set, so Android most likely draws its own.
- "Like(all)" read as: a thumbs-up in place of every heart, phone and PC. Confirmed by the user 2026-12-24.
- Model: Standard (Sonnet, medium).
- Status 2026-12-24: ready on `goat/t26-phone-touch-5b7dc1` (`3d81e7a`, `be03be5`). Reviewed twice, all checks pass, tap highlight gone on every page. PR 56 opened 2026-12-24.
- 2026-12-24: user said merged, but PR 56 is still open on GitHub (all checks green). 0.6.0 changelog is committed locally on `goat/changelog-0-6-0` (`2427134`), not pushed.
- Found: `still = reduced || !cfg.motion` in `player.tsx`. The "Animated background" choice syncs from the PC and its switch is locked on phones, so turning it off on a PC removes all phone motion with no way back on the phone. Proposed fix: on phones follow only the device's reduced motion setting.
- 2026-12-24: motion bug fixed in `bda45a4`, all checks green, PR 56 merged (`f314cfa`). The 0.6.0 changelog is on `goat/changelog-0-6-0` with its own PR. No tag yet: the release waits for the user's yes.
- 2026-12-24: PR 57 merged (`c8f86dd`). Tag `v0.6.0` pushed on it; release run 51552460571 is building.
- 2026-12-24: v0.6.0 released (run 51552460571 all green, not a draft, all files download, desktop updates signed). Still open: how it feels on the user's phone, and whether music stops when the app is left.

### T27: Website player as a full-page web app

- From the user's Chrome screenshots (2026-12-24): the website looks like a floating window with its own minimize and close buttons, and the pop-out mini player is a box inside a box.
- "Multiplayer" read as "mini player", because the second picture shows it.
- Website on a PC only. The desktop app and phones keep their layouts.
- Model: Deep (Opus, medium), because it is a new layout with YouTube's rules in it.

### T28: Update pop-up and a see-through app icon

- From the user (2026-12-24): ask about updates in a pop-up in the center with "Update now" and "Not now"; the taskbar icon should be only the J, without the dark square. The heart stays (confirmed by the user).
- The pop-up may not cover the video, so with a song on screen the quiet strip stays. "Not now" asks again after a day at the earliest.
- iPhone, Android and maskable icons keep their background, because those systems need a full square.
- Runs next to T27; both touch `player.tsx`, T28 only a few lines. Merge T27 first, then bring T28 up to date.
- Model: Standard (Sonnet, medium).

Status 2026-12-24: T27 (`28654fe`, `f82ed4d`) and T28 (`8fb1266`, `c32f253`) are built and checked, not pushed. They merge together without conflicts. Waiting for the user's yes to open both PRs.

PRs open: 59 (T27), 60 (T28), 58 (Nunito font, opened from its own chat). The font was checked on the T27 layout at 1920, 1280 and 800 px: nothing cut off or wrapped that was not before. Merge order: 59, 60, 58.

Status 2026-12-24: 59 merged, 60 and 58 still open and green. The 0.7.0 changelog is committed on goat/changelog-0-7-0, not pushed.

Status 2026-12-24: 58, 59 and 60 are merged (main db3493f). PR 61 has the 0.7.0 changelog. Next: the user merges 61, then tag v0.7.0 when the user asks.

### T29: Synced animation

- From the user (2026-12-24): "Add animation for Synced". One small shared icon for Settings and the Account sync card: turning while syncing, a check that draws itself once when done. No motion with reduced motion.
- Model: Standard (Sonnet, medium).

### T30: Hum to search with ACRCloud

- From the user (2026-12-24): "if possible add the humming feature the same as YT". YouTube's own version has no public API, so it needs an outside recognition service with its own account and price.
- The user chose ACRCloud on 2026-12-24. They make the account and put the keys in Vercel themselves; the button stays hidden until then. Daily limits, because it is paid after a 14-day trial. The trial starts at sign-up, so sign up only when T30 is merged.
- Model: Deep (Opus, medium), because of keys and cost.
- 2026-12-24: T29 (goat/t29-synced-animation-3410c8, 3b92750) and T30 (goat/t30-hum-search-29612c, 17d7b3c) reviewed, all checks pass, no conflicts. Not pushed; waiting for the user's yes to open the PRs. PR 61 is merged (main 1f52b57).

### T31: Full screen on phone and desktop

- From the user (2026-12-24): "add the Full Screen implementation in Phone and Desktop [...] even the Fullscreen in YT didnt work". On Android, Capacitor's BridgeWebChromeClient refuses every full screen request. Needs an app release.
- Model: Deep (Opus, medium), because of the Android and Tauri code.

### T32: Phone volume and Jubeline's volume together (starts after T31, same files)

- From the user (2026-12-24): "the Volume in Phone is not Sync in our Volume", and then "Phone side buttons": the side buttons and the slider of Jubeline move together. Android app only; a website cannot read the volume of the phone, and an iPhone does not let apps set it.
- Model: Deep (Opus, medium).

### T33: Loading screen in the middle while searching

- From the user (2026-12-24): "if they Search instead of 3 dots create a Loading Screen in the Middle". Built on top of T30, so merge T30 first.
- Model: Standard (Sonnet, medium).

### T34: Playing bar hides and comes back when you swipe

- From the user (2026-12-24): "theres already a Bar below make that hover down or hover up if its hover down the playing bar is pop up if its up it dissapear". Read as: swipe up hides the song bar on the phone, swipe down brings it back. Built on top of T30, so merge T30 first.
- Model: Deep (Opus, medium), because it follows fingers on an old phone.

### T35: Floating video and music notification (Android; starts after T31 and T32, same files)

- From the user (2026-12-24): "if i go home screen it stops [...] what i want is it pops up here so its still works". Playing without the video on screen is against YouTube's rules, so the user chose (2026-12-24, "Yes, build both"): Android picture-in-picture that starts when they go home while a song plays, with the video visible, plus a notification with the song, previous, play and next. Closing the window or turning the screen off pauses; the notification then says "Paused" and one tap opens the app.
- YouTube's rules do not mention floating windows: a grey area, and the user was told. Keep the window at 200 x 200 or as near as Android allows.
- Model: Deep (Opus, medium).

### T36: Small video button (starts after T31 and T34, same files)

- From the user (2026-12-24): "a button where they can choose if no Video is playing for example they play lyrics type no one ones to watch that". Hiding the video or playing only the sound is against YouTube's rules, so the user chose: the video shrinks to the smallest allowed size (200 x 200) and the cover, song name and buttons get the space.
- Model: Standard (Sonnet, medium).

Order: T31, T33, T34 run now. Then T32. Then T35 and T36.

### Review of T31 to T34 (2026-12-24)

- T31 `goat/t31-full-screen-583cb1` (978fdb9), T32 `say/t32-phone-volume-4470f3` (ff6177b, on top of T31), T33 `goat/t33-search-loading-ac6d19` (90d9a17, on top of T30), T34 `goat/t34-swipe-bar-b75f3f` (2bbb729, on top of T30): code read, tests, types, website and app builds and an own Chrome run pass for each. Not pushed. The Android code has never been built.
- Merge order: T29 any time; T30, then T33 and T34; T31, then T32. T32 conflicts with T30, T33 and T34 in `player.tsx`, so it needs an update from `main` before its pull request can merge.
- T35 starts on top of T32 as soon as the user writes again (a card cannot start from another branch). T36 starts when T31 and T34 are merged.

### Later on 2026-12-24

- Pull requests open and green: 62 (T29), 63 (T30), 64 (T31). The Android build of T31 passed on GitHub.
- T35 `say/t35-floating-video-2cad47` (faa65d4, on top of T32): code read, 526 tests, types, both builds and an own Chrome run at 390x780 and 320x568 pass. Not pushed. Needs Android 11 or later.
- Merged: 62 (T29), 63 (T30), 64 (T31); `main` = 6156fce, live on the website. T33 and T34 merge cleanly; tried together on the new main: 537 tests, types, both builds and the Chrome runs pass. T32 is being updated by its own chat, then T35. T36 starts once T34 is merged.
- Open and green: 65 (T33), 66 (T34), 67 (T32). T35 is now c93efd5, on top of T32 with main. It conflicts with T34 at one place in `player.tsx` (`playIndex`): keep `startSong(p, track.id)` from T35 and `[bar]` from T34. Tried in a temporary copy with all four: 578 tests, types, both builds and the Chrome runs pass.
- After 65, 66 and 67 are merged: update T35 from main, then its pull request; start T36 from main.
- Merged: 65 (T33), 66 (T34), 67 (T32); `main` = 7b1eebf. T35 is up to date with it (01cb08a, 578 tests), ready for its pull request. T36 runs in its own chat on top of T35.
- Merged: 68 (T35); `main` = 8dab742. T36 `say/t36-small-video-6b9fb0` (17c991c): code read, 583 tests, types, both builds and an own Chrome run at five sizes pass; merges cleanly. Not pushed.
- A separate chat of the Lead Editor ("Close the YouTube rule gaps before promotion") starts from 8dab742 and waits for the user's answer. It may touch `player.tsx`.
- Merged: 69 (T36); `main` = 83e8bac. All of T29 to T36 is in. The YouTube rule fixes run in their own chat and come before 0.7.0.
