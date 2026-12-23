# Environment variables

Copy `.env.example` to `.env.local` for local development or `.env` for Docker. Keep secret values out of Git, browser bundles and logs.

## Music and AI

| Variable          | Purpose                                         |
| ----------------- | ----------------------------------------------- |
| `YOUTUBE_API_KEY` | Server key for YouTube Data API v3              |
| `GEMINI_API_KEY`  | Optional server key for Puff AI and voice input |
| `GEMINI_MODEL`    | Model ID, default `gemini-3.1-flash-lite`       |

## Shared limits

| Variable                 | Default                        |
| ------------------------ | ------------------------------ |
| `SEARCH_DAILY_CAP`       | 90 uncached calls, maximum 100 |
| `SEARCH_USER_DAILY_CAP`  | 20 per account                 |
| `SEARCH_GUEST_DAILY_CAP` | 5 per guest network            |
| `LINK_DAILY_CAP`         | 9000 units for pasted links    |
| `LINK_USER_DAILY_CAP`    | 400 units per account          |
| `LINK_GUEST_DAILY_CAP`   | 100 units per guest network    |
| `PUFF_DAILY_CAP`         | 200 Gemini calls               |
| `PUFF_RPM`               | 10 Gemini calls per minute     |
| `PUFF_USER_DAILY_CAP`    | 40 per account                 |
| `PUFF_GUEST_DAILY_CAP`   | 10 per guest network           |

## Live voice

Talking with Puff out loud is off unless `PUFF_LIVE` is `1`. It uses `GEMINI_API_KEY`, or a person's own key.

| Variable                    | Default                                   |
| --------------------------- | ----------------------------------------- |
| `PUFF_LIVE`                 | Off. Set `1` to turn it on                |
| `PUFF_LIVE_MODEL`           | `gemini-live-1`                           |
| `PUFF_LIVE_MAX_SECONDS`     | 180 seconds per voice chat, maximum 900   |
| `PUFF_LIVE_DAILY_CAP`       | 20 voice chats for everyone, maximum 1000 |
| `PUFF_LIVE_USER_DAILY_CAP`  | 5 per account, maximum 100                |
| `PUFF_LIVE_GUEST_DAILY_CAP` | 2 per guest network, maximum 100          |

Each person can have one voice chat open at a time. A voice chat with a personal key skips the shared daily limits.

Daily counters reset at midnight Pacific time. Per-person limits require the Supabase service role configuration.

## Supabase

- `NEXT_PUBLIC_SUPABASE_URL` is the project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` is the public client key.
- `SUPABASE_SERVICE_ROLE_KEY` is a secret used by server routes for shared quotas, caching and account administration.

In Docker, provide the Supabase URL and public key at runtime. The image sets `DOCKER=1` to expose local model settings on supported devices.

## Native builds

`APP_URL` is the HTTPS deployment that desktop and mobile apps call for search, Puff and account actions. Keep credentials out of the URL.

The apps also need `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` when they are built. For the release workflow, add all three as repository variables.
