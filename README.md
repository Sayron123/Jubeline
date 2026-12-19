# Jubeline
A $0-first YouTube music remote with phone control, playlists, and Puff voice and text commands.

## Phase 1: player

Next.js app with a YouTube player, queue, saved playlists, search and PWA install.

```bash
npm install
cp .env.example .env.local   # add YOUTUBE_API_KEY
npm run dev
npm test                     # queue and quota logic
```

### YouTube key (no billing)
1. Create a Google Cloud project and enable **YouTube Data API v3**. Do not add billing.
2. Create an API key and restrict it to YouTube Data API v3.
3. Put it in `.env.local` as `YOUTUBE_API_KEY`, and in Vercel under Project Settings, Environment Variables.

### Search limits
- `/api/search` makes one `search.list` call per query and caches results for 24 hours.
- It stops at 90 calls a day (`SEARCH_DAILY_CAP`, max 100). The day resets at midnight Pacific time, like YouTube's quota.
- With Supabase set up (Phase 3) the counter and cache are shared by every server instance. Without it they live in each instance's memory. Vercel's CDN also caches identical queries for an hour. YouTube's own 100-a-day search limit is the hard stop.
- Pasting a YouTube video or playlist link uses `videos.list` and `playlistItems.list`, which cost 1 unit each and do not touch the search limit.

### Player rules
The video is shown exactly as YouTube serves it: no filter, no overlay, at least 200x200.

## Phase 2: Puff with Gemini

Open the **Puff** tab and type. Puff turns requests like "play something chill" into player actions with Gemini function calling (`/api/puff`).

Setup: get a key in [Google AI Studio](https://aistudio.google.com/apikey) (do not add billing) and set `GEMINI_API_KEY` in `.env.local` and in Vercel.

- **Tools:** `search_song`, `play`, `queue`, `control`, `volume`. Puff can only play ids that came back from a search in the same request.
- **Simple commands cost nothing and never use the AI:** next, previous, pause, resume, louder, quieter, volume 40, shuffle, repeat, clear queue.
- **AI off or at its limit:** "play <song>" and "queue <song>" still work through a plain search. Anything else shows "Puff is resting" with the list of simple commands.
- **Limits:** `PUFF_DAILY_CAP` Gemini calls a day (default 200, resets at midnight Pacific), `PUFF_RPM` a minute (default 10), 12 messages a minute per visitor, and a one-minute rest after Gemini answers 429. The daily counter is shared through Supabase when it is set up (Phase 3), otherwise it lives in server memory.
- **Privacy:** Gemini gets only your message, the current song title and channel, and the queue size, volume, shuffle and repeat. Free-tier Gemini content may be used by Google to improve its products, so don't type private info. The "Use AI" switch in the chat turns it off.
- **Animations:** Puff listens while you type, thinks while waiting, speaks when the reply arrives, and rests when the AI is unavailable. Rive files get `state` 3 (thinking) and 4 (resting); older files with 0 to 2 still work.

## Phase 3: login, sync, phone remote, mini player

Needs a free [Supabase](https://supabase.com) project. Everything still works without it: playlists, likes and history stay in localStorage, and the server counters fall back to memory.

### Set up Supabase (once)
1. **Database:** open SQL Editor, paste `supabase/migrations/20261219000000_phase3.sql`, and run it. It creates the tables with row-level security, the pairing functions, the Realtime channel rules, and the counter/cache tables. Running it again is safe.
2. **Google login:** Authentication > Sign In / Providers > Google. Turn it on with a Google OAuth client ID and secret (Google Cloud > APIs & Services > Credentials > OAuth client, type Web). Add Supabase's callback URL, shown on that page, as an authorized redirect URI in Google.
3. **Redirect URLs:** Authentication > URL Configuration. Set Site URL to your Vercel URL and add `https://YOUR-APP.vercel.app/**`, `https://YOUR-APP.vercel.app/remote`, and `http://localhost:3000/**`.
4. **Code pairing:** Authentication > Sign In / Providers > turn on **Allow anonymous sign-ins**. Guests get access to the remote channel only, never to your library. (Skip this if you will always sign in with Google on the phone.)
5. **Realtime:** Realtime > Settings > turn off "Allow public access" so the remote channel is private. The remote channel uses Realtime Authorization, which the migration set up.
6. **Env vars** (Vercel > Project Settings > Environment Variables, and `.env.local`):

| Variable | Where it comes from | Exposed to browser |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings > API | yes (public) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the publishable / anon key | yes (public) |
| `SUPABASE_SERVICE_ROLE_KEY` | the secret / service_role key | **no, server only** |

Redeploy after setting them. The service role key is only read by the API routes in `lib/store.ts`, and `.env*` files are in `.gitignore`.

### What syncs
Playlists, likes and play history sync when you sign in (Account tab). Newest change wins per playlist or song, and deleting a playlist syncs too. History keeps the latest 200 plays. If Supabase is paused or unreachable the app keeps working from localStorage, shows "saved on this device", and uploads the changes when it answers again. Free projects pause after a week without activity: restore it in the dashboard.

### Phone remote
- On the PC, sign in and leave Jubeline open. It is the one that plays.
- On the phone open `/remote`. Sign in with the **same Google account**, or tap "Pair a phone with a code" in the PC's Account tab and type the one-time code (8 characters, 5 minutes, one use, 5 wrong tries then a lockout) on the phone.
- The phone shows now playing, seek, volume, shuffle, repeat, search, and the queue. It says **PC is offline** if no state arrives for 3 seconds.
- The PC sends one small message a second only while a phone is connected, to stay inside Realtime's free message limit. "Remove paired phones" revokes all code-paired phones.

### Mini player
Account tab > "Pop out mini player" opens a small always-on-top window (Document Picture-in-Picture: Chrome, Edge, Brave on a PC). It shows the song, progress, previous / play / next and like. The video keeps playing in the main tab, so keep that tab open.

### Shared counters and caches
Search and Puff daily counters, the 24 hour search cache and the playlist cache now live in the `api_usage` and `api_cache` tables, reached with the service role key. Only those routes can read them: the tables have no public policies. If Supabase doesn't answer within 2.5 seconds the routes use memory for the next 30 seconds.

### Voice test
In the Puff tab tap the mic (up to 8 seconds). The clip goes to Gemini as inline audio, and Puff says what it heard and acts on it. It counts as one AI call. To test a file: `node scripts/voice-test.mjs clip.webm http://localhost:3000`. Your voice goes to Google Gemini, and free-tier content may be used by Google.
