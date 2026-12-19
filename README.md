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
