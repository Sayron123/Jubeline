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
| `SEARCH_DAILY_CAP`       | 90 new searches for everyone   |
| `SEARCH_USER_DAILY_CAP`  | 10 per account                 |
| `SEARCH_USER_QUIET_DAILY_CAP` | 30 per account while more than half of everyone's searches are left |
| `SEARCH_GUEST_DAILY_CAP` | 5 per guest network            |
| `LINK_DAILY_CAP`         | 9000 units for pasted links    |
| `LINK_USER_DAILY_CAP`    | 400 units per account          |
| `LINK_GUEST_DAILY_CAP`   | 100 units per guest network    |
| `FRESH_USER_DAILY_CAP`   | 200 units per account          |
| `FRESH_GUEST_DAILY_CAP`  | 100 units per guest network    |
| `ARTIST_USER_DAILY_CAP`  | 300 units per account          |
| `ARTIST_GUEST_DAILY_CAP` | 150 units per guest network    |
| `PUFF_DAILY_CAP`         | 200 Gemini calls               |
| `PUFF_RPM`               | 10 Gemini calls per minute     |
| `PUFF_USER_DAILY_CAP`    | 40 per account                 |
| `PUFF_GUEST_DAILY_CAP`   | 10 per guest network           |

The two `FRESH` limits are for looking at saved songs again, 50 songs for each unit. They also count toward `LINK_DAILY_CAP`. So do the two `ARTIST` limits, for the newest videos of followed artists: 2 units for each artist nobody looked up in the last 6 hours, and 1 for each 10 of them.

By default, YouTube allows a project 100 searches a day, and counts video and playlist links apart. Raise `SEARCH_DAILY_CAP` only after Google gave your project more. Search results are saved for 7 days, so the same search by several people counts once.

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

## Natural voices

Google can read Puff's replies aloud in a natural voice. This is off unless `PUFF_VOICE` is `1`. It uses `GEMINI_API_KEY`. A person with their own Gemini key can use the natural voices even when this is off, without these daily limits.

| Variable                     | Default                                           |
| ---------------------------- | ------------------------------------------------- |
| `PUFF_VOICE`                 | Off. Set `1` to turn it on                        |
| `PUFF_VOICE_MODEL`           | `gemini-3.8-flash-lite-tts`                       |
| `PUFF_VOICE_DAILY_CAP`       | 100 replies read aloud for everyone, maximum 5000 |
| `PUFF_VOICE_USER_DAILY_CAP`  | 30 per account, maximum 1000                      |
| `PUFF_VOICE_GUEST_DAILY_CAP` | 10 per guest network, maximum 1000                |

One reply is at most 280 characters and 40 seconds of sound. On Google's paid tier, `gemini-3.8-flash-lite-tts` costs $0.003 per 10 seconds of sound from January 1, 2027, and half of that before. So one reply costs at most about $0.012, usually about $0.002, and the default limit of 100 a day at most about $1.20. Check [Google's prices](https://ai.google.dev/gemini-api/docs/pricing) before you raise the limits. The free tier costs nothing, but Google may use the text to improve its products.

## Hum search

People can hum, sing or whistle a melody to find a song. [ACRCloud](https://www.acrcloud.com/) recognizes it. The button shows only when all three `ACRCLOUD_` variables are set.

| Variable                 | Default                                                            |
| ------------------------ | ------------------------------------------------------------------ |
| `ACRCLOUD_HOST`          | None. The project's host, such as `identify-eu-west-1.acrcloud.com` |
| `ACRCLOUD_ACCESS_KEY`    | None. The project's access key                                     |
| `ACRCLOUD_ACCESS_SECRET` | None. The project's access secret                                  |
| `HUM_DAILY_CAP`          | 50 hum searches for everyone, maximum 5000                         |
| `HUM_USER_DAILY_CAP`     | 10 per account, maximum 1000                                       |
| `HUM_GUEST_DAILY_CAP`    | 3 per guest network, maximum 1000                                  |

To set it up:

1. Make an account in the [ACRCloud console](https://console.acrcloud.com/). It is free for 14 days. After that ACRCloud charges for it; the prices are in the console.
2. Create a project of the type **Audio & Video Recognition**. Pick the **ACRCloud Music** bucket, **Recorded Audio** as the audio source and **Cover Song (humming) Identification** as the engine. Turn on the YouTube ID under **3rd Party ID Integration** if it is offered: songs then open without using a YouTube search.
3. Copy the project's host, access key and access secret into the three variables, only on the server.
4. Restart or redeploy the site.

If hum search says it isn't available, look for `[hum] ACRCloud failed code=` in the server's log and compare the number with [ACRCloud's error codes](https://docs.acrcloud.com/sdk-reference/error-codes). For example, 3001 is a wrong access key, 3014 a wrong secret and 3003 a used-up limit.

Each search sends a recording of up to 12 seconds to ACRCloud and counts even when nothing is found. Set the limits to what you want to pay at most.

Daily counters reset at midnight Pacific time. Per-person limits require the Supabase service role configuration.

## Supabase

- `NEXT_PUBLIC_SUPABASE_URL` is the project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` is the public client key.
- `SUPABASE_SERVICE_ROLE_KEY` is a secret used by server routes for shared quotas, caching and account administration.

In Docker, provide the Supabase URL and public key at runtime. The image sets `DOCKER=1` to expose local model settings on supported devices.

## Native builds

`APP_URL` is the HTTPS deployment that desktop and mobile apps call for search, Puff and account actions. Keep credentials out of the URL.

The apps also need `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` when they are built. For the release workflow, add all three as repository variables.
