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
- The counter and cache live in each server instance's memory. Vercel's CDN also caches identical queries for an hour. YouTube's own 100-a-day search limit is the hard stop. Phase 3 moves the counter to Supabase.
- Pasting a YouTube video or playlist link uses `videos.list` and `playlistItems.list`, which cost 1 unit each and do not touch the search limit.

### Player rules
The video is shown exactly as YouTube serves it: no filter, no overlay, at least 200x200.

## Phase 2: Puff with Gemini

Open the **Puff** tab and type. Puff turns requests like "play something chill" into player actions with Gemini function calling (`/api/puff`).

Setup: get a key in [Google AI Studio](https://aistudio.google.com/apikey) (do not add billing) and set `GEMINI_API_KEY` in `.env.local` and in Vercel.

- **Tools:** `search_song`, `play`, `queue`, `control`, `volume`. Puff can only play ids that came back from a search in the same request.
- **Simple commands cost nothing and never use the AI:** next, previous, pause, resume, louder, quieter, volume 40, shuffle, repeat, clear queue.
- **AI off or at its limit:** "play <song>" and "queue <song>" still work through a plain search. Anything else shows "Puff is resting" with the list of simple commands.
- **Limits:** `PUFF_DAILY_CAP` Gemini calls a day (default 200, resets at midnight Pacific), `PUFF_RPM` a minute (default 10), 12 messages a minute per visitor, and a one-minute rest after Gemini answers 429. Counters live in server memory, like search; Phase 3 moves them to Supabase.
- **Privacy:** Gemini gets only your message, the current song title and channel, and the queue size, volume, shuffle and repeat. Free-tier Gemini content may be used by Google to improve its products, so don't type private info. The "Use AI" switch in the chat turns it off.
- **Animations:** Puff listens while you type, thinks while waiting, speaks when the reply arrives, and rests when the AI is unavailable. Rive files get `state` 3 (thinking) and 4 (resting); older files with 0 to 2 still work.
