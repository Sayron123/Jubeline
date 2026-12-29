# Jubeline

Jubeline is a compact music player that works with YouTube, with playlists, a phone remote and Puff, a voice and text assistant. It runs as a [web app](https://jubeline.vercel.app) and as desktop and mobile apps that ship their own copy of the player.

| Route | Use |
| --- | --- |
| `/`, `/download` | Compare platforms, preview the player and install the app |
| `/player` | Search, play, reorder, like, save playlists or chat with Puff |
| `/settings` | Configure audio, AI, shortcuts, devices, account and appearance |
| `/login`, `/remote` | Sign in, recover a password or pair a phone |
| `/docs`, `/privacy`, `/terms`, `/license` | Read the user guides and disclosures |
| `/api/health` | Check the web server without calling external services |

## Run locally

Use Node.js 24 and npm. Copy [.env.example](.env.example) to `.env.local` and set only the services you need.

```sh
npm ci
npm run dev
```

Open [the local player](http://localhost:3000/player). Without Supabase, use guest mode. Without `YOUTUBE_API_KEY`, search and YouTube links are off, and tracks already saved on the device still play. The install script copies the Rive runtime to `public/vendor`.

The App Router groups site and app pages under `app`. Shared UI, browser hooks and common libraries live in `shared`. Feature folders hold their own logic and tests. `spa` bundles the same features with Vite for the desktop and mobile apps. The user guides are Markdown files in [content/docs](content/docs). See [environment variables](content/docs/env.md) for the full list.

## Configure the web service

1. Enable YouTube Data API v3 in a Google Cloud project. Restrict a key to that API and set `YOUTUBE_API_KEY` on the server. A YouTube video or public playlist URL uses a metadata lookup without spending an app search. Each lookup has its own daily limit: a video costs 1 unit and a playlist up to 4. The defaults are 9,000 units in total, 400 per account and 100 per guest network.
2. For Gemini chat and microphone input, set `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey). Optionally override `GEMINI_MODEL`. Review [Google's Gemini terms](https://ai.google.dev/gemini-api/terms), including eligibility and free-tier data use, before making the service available.
3. Set the same variables on your deployment host. Only the Supabase project URL and publishable or anon key belong in public configuration. Keep service keys in server environment settings and never log request headers. Personal AI keys require HTTPS. Configure reverse proxies to overwrite untrusted forwarding headers and preserve the referrer for YouTube embeds.

Search uses a shared cache of up to 7 days and a six-hour playlist cache. YouTube lets an app keep song details for 30 days, so the player asks for them again after 25 days, in the background and 50 songs for each unit (`features/plist/fresh.ts`). Of a video that is gone, only its ID stays. Limits reset at midnight Pacific time. The defaults are 90 uncached searches per day, 10 per account and 5 per guest network. Gemini defaults to 200 calls per day and 10 per minute, with 40 per account and 10 per guest network per day. One Puff request can involve several calls and at most two uncached searches, a playlist request too. The shared mode also limits messages per minute and pauses after a provider rate limit. Guest limits use an IP hash.

The service role key enables shared counters, caching and per-person limits. Without the shared backend, global limits and caches run per server instance. A personal AI key uses that provider's quota and skips its shared limits. There are no personal YouTube keys: every search and link uses `YOUTUBE_API_KEY`. Personal keys are stored in web localStorage or the desktop operating system’s credential store. They are never part of settings sync. Remove them before sharing a device.

## Configure Supabase

Use an isolated project to test database changes. SQL files are for operator review and manual deployment. No migration runs from Next.js, Docker or the release workflow.

1. On a new project apply [the base schema](supabase/migrations/20261219000000_phase3.sql) first. Existing installations with this schema only need the later files in `supabase/migrations`, in order. If sync and the phone remote are refused with code `42501`, [the table grants](supabase/migrations/20261222110000_table_grants.sql) are missing: Supabase stopped adding them by itself on 30 October 2026. [Guest pairing](supabase/migrations/20261222120000_guest_pairing.sql) lets a PC without an account connect a phone. [Playlist pictures](supabase/migrations/20261224120000_playlist_picture.sql) syncs the pictures people give their playlists; without it they stay on the device. [Deleting from history](supabase/migrations/20261225120000_history_delete.sql) lets the app remove plays of videos made for kids that were uploaded earlier. [Old song details](supabase/migrations/20261225130000_old_songs.sql) starts a daily job (pg_cron) that deletes titles, channels and pictures YouTube gave more than 28 days ago; release app 0.7.0 or later before running it. [Fair limits](supabase/migrations/20261225140000_fair_limits.sql) sets how much one account may store and how wrong pairing codes are counted. Review the RLS rules, session access and account deletion trigger. The settings [rollback](supabase/rollbacks/20261219100001_settings.sql) drops the new preferences and device records. Back them up first.
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and the server-only `SUPABASE_SERVICE_ROLE_KEY`. Use the exact variable names. The account deletion route verifies the caller's active session and matching confirmation before deleting that account through Supabase Admin.
3. Enable email with confirmation, minimum eight-character passwords and a working SMTP sender. Set up Google and GitHub OAuth clients if needed. Use the callback URL provided by Supabase for each provider. Set Site URL and allow your deployment’s `/login`, `/player` and `/remote` redirects plus the corresponding localhost paths for development. For Google and GitHub sign-in in the desktop and Android apps, also allow `https://<your deployment>/auth/return/*`. Without it Supabase sends people to the Site URL instead of back to the app. Never allow a `com.sayron123.jubeline://` address, and keep localhost addresses in a separate development project: on a phone, any app can receive those and take over the account.
4. Disable public Realtime channels for the private phone remote. Enable anonymous sign-ins for pairing by code, and consider a CAPTCHA, since each new guest adds a user. The phone can also use the same account. See [phone pairing](content/docs/remote.md).
5. After applying the migration in a test environment, check two separate accounts for isolation, sync conflicts, logout, device removal and deletion. Use disposable test accounts. Previously issued access tokens can remain usable until expiry.

The player keeps local copies and merges playlists and likes by modification time. Deletions are synced. History keeps the latest 200 plays. Offline changes can remain in a per-account cache. Settings use the newest timestamp, with device-only exceptions such as microphone, endpoint URLs, pinning and uploaded Rive files. The active session registers its device and refreshes its last-seen time while the page is visible.

## Player and Puff

The player keeps the YouTube iframe at least 200 by 200 pixels without a visual layer over it. On the web the player fills the page on a computer: a sidebar that opens and closes, the video, the chosen view and a player bar (`styles/web.css`). Phones and pages under 750 pixels wide use `styles/phone.css`. Music pauses while the video has no room. On the website, music also pauses while the tab is hidden (`features/player/lib/tab.ts`), as YouTube's Developer Policies (III.I.9) ask. Document Picture-in-Picture opens controls in a separate window on supported browsers. The official "Developed with YouTube" logo (`shared/ui/credit.tsx`) marks the pages that list YouTube songs, the pop-out and the phone remote. Its files in `public/youtube` must stay unaltered.

Live voice chat with Puff is off unless you set `PUFF_LIVE=1`. The app then gets a short-lived, single-use Gemini Live token from `/api/puff/live` and streams audio straight to Google. Defaults: 3 minutes per chat, 20 chats per day in all, 5 per account and 2 per guest network, one at a time per person. See [environment variables](content/docs/env.md#live-voice).

Google can also read Puff's replies aloud in a natural voice. This is off unless you set `PUFF_VOICE=1`, and people with their own Gemini key can use it either way. Defaults: 100 replies per day in all, 30 per account and 10 per guest network. See [environment variables](content/docs/env.md#natural-voices).

People can hum a melody to find a song. This is off unless you set `ACRCLOUD_HOST`, `ACRCLOUD_ACCESS_KEY` and `ACRCLOUD_ACCESS_SECRET` from your own [ACRCloud](https://www.acrcloud.com/) project, which is paid after a 14-day trial. The browser records up to 12 seconds as WAV, and `/api/hum` checks it, counts it and sends it on. Defaults: 50 hum searches per day in all, 10 per account and 3 per guest network. See [environment variables](content/docs/env.md#hum-search).

On a PC, people can also download free Kokoro voices that run on their own device (WebAssembly, no server cost). The model comes from a fixed Hugging Face revision and is checked by size and hash. The engine files are copied to `public/vendor/` by `npm install`, so nothing is loaded from a CDN. See the [license page](app/%28site%29/license/page.tsx) for what they are made from.

Puff supports basic playback commands without a model. With Gemini enabled, messages or up to 60 seconds of recorded audio and the player context may go to Google. Free-tier data may be reviewed. People can also use their own Anthropic key or an OpenAI-compatible service. The app calls it straight from the device, and playlists work when the model supports tools. Voice input goes straight to OpenAI or Groq. With Anthropic, Gemini writes down the recording. It is off with other services. The custom speech endpoint accepts a JSON POST with `text` and `lang` and returns audio. Both endpoints must allow the origin Jubeline runs on: the web address, or `https://tauri.localhost` (Windows) and `tauri://localhost` (macOS) in the desktop app. Read the [Puff guide](content/docs/puff.md), [settings guide](content/docs/settings.md) and [shortcuts](content/docs/shortcuts.md).

## Docker

Copy `.env.example` to `.env` and fill in server settings. The image reads public Supabase values at runtime. The build context excludes environment files. Use the checkout to build locally.

```sh
docker compose -f docker/compose.yml up --build -d
```

With access to the published package, run the prebuilt image.

```sh
docker run -p 3000:3000 --env-file .env ghcr.io/sayron123/jubeline:latest
```

The service listens on port 3000 as the non-root Node user. For local-only access bind to `127.0.0.1:3000:3000`. For a shared server use HTTPS. See [self-hosting](content/docs/docker.md).

## Native shells

The apps bundle the player, settings, sign-in and remote screens from `spa` and never load the website. They call the API on the hosted site, which only accepts the app origins listed in [cors.ts](shared/lib/cors.ts). Deploy the site before you distribute an app built from the same version.

Set these in the build shell. They can also come from `.env.local`, except for `APP_URL` on desktop. All of them are public. No provider or service keys belong here.

- `APP_URL`: the hosted site, as one HTTPS origin such as `https://jubeline.vercel.app`
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`: without them the apps have no sign-in or sync

The release workflow reads the same three names from the repository variables.

Run `npm ci` at the repository root first.

| Platform | Requirements | Commands from the repository root |
| --- | --- | --- |
| Windows | Rust stable, MSVC build tools, WebView2 | `npm --prefix desktop ci` then `npm --prefix desktop run build -- --bundles msi,nsis` |
| macOS | Rust stable, Xcode, a Mac | `npm --prefix desktop ci` then `npm --prefix desktop run build -- --bundles dmg` |
| Android | JDK 21, Android SDK 37 and Build Tools 37.0.0 | `npm --prefix mobile ci` then `npm --prefix mobile run sync:android`. Open `mobile/android` in Android Studio. |
| iOS | macOS, Xcode and CocoaPods | `npm --prefix mobile ci` then `npm --prefix mobile run sync:ios`. Open `mobile/ios/App/App.xcworkspace`. |

For the Tauri development shell run `npm --prefix desktop run dev`. It also accepts `APP_URL=http://localhost:3000`, to use a local server. Desktop stores the selected imports directory. Local models and custom voices run through separately configured services. The app does not install or run model binaries.

YouTube only plays embeds that send a web address as the referrer. The macOS and iOS apps can’t, so they play through `/embed.html` on the hosted site. Verify YouTube playback, microphone and sign-in in each app before distribution. The iOS distribution path is [Safari installation](content/docs/install/ios.md). A future TestFlight build needs Apple signing and distribution setup.

## Checks and releases

```sh
npm run typecheck
npm test
npm --prefix desktop test
npm --prefix mobile test
npm run build
npm run build:app
```

[CI](.github/workflows/ci.yml) checks pull requests. [Release](.github/workflows/release.yml) runs on version tags such as `v1.0.0`. Started by hand without a tag, it builds everything and publishes nothing. Before tagging a reviewed revision, configure the repository variable `APP_URL` and Actions secrets `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASS` (the older `ANDROID_KEYSTORE_BASE64`, `ANDROID_STORE_PASSWORD` and `ANDROID_KEY_PASSWORD` also work). Keep a secure backup of the signing key for updates. The website names that key in [assetlinks.json](public/.well-known/assetlinks.json), and Android gives the answer to a Google or GitHub sign-in only to an app signed with it. With another key or app ID, change that file and deploy the site before the release. Permit GitHub Actions to publish packages and releases.

Release jobs build unsigned Windows installers, ad hoc signed macOS images without Developer ID notarization, and a signed Android APK. They check the unsigned iOS build and the container before publishing versioned and latest GHCR tags and attaching installers to GitHub Releases. For a public repository, GitHub also records where each file was built: check one with `gh attestation verify <file> --repo Sayron123/Jubeline`. Asset names and URLs live in [shared/lib/dl.ts](shared/lib/dl.ts). Private repositories and packages require access. Decide how to distribute them before public launch.

### In-app updates

The Windows, macOS and Android apps look for `latest.json` on the newest GitHub release, so the repository must be public. [desktop/manifest.mjs](desktop/manifest.mjs) writes it during a release. Windows and macOS accept only files signed with the update key, for exactly the version announced. Android accepts only an APK with the certificate of the installed app and a higher version code, which is the run number of the release workflow. The pop-up lists what is new: write 1 to 6 short, plain points right under the version’s heading in [CHANGELOG.md](CHANGELOG.md), before its first `###`. A release without them stops. Never rename that workflow file: GitHub would count its runs from 1 again, and Android would refuse every update.

### Update signing key

Do this once. Until the public key is in place, the apps build but don't update themselves, and a tagged release stops with a message.

1. In PowerShell, in the `desktop` folder, run `npm ci`, then create the key and choose a strong password when asked:

   ```powershell
   npx tauri signer generate -w "$HOME\jubeline-update.key"
   ```

2. Back up `jubeline-update.key` and its password in two safe places, such as a password manager and a USB drive. **If you lose either one, installed PC apps can never update again** and everyone has to reinstall by hand. Anyone who has both can send fake updates. Never commit them or paste them in a chat.
3. In the GitHub repository open **Settings > Secrets and variables > Actions > Secrets** and add two:
   - `TAURI_SIGNING_PRIVATE_KEY`: the whole text of `jubeline-update.key`. This copies it: `Get-Content -Raw "$HOME\jubeline-update.key" | Set-Clipboard`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: the password
4. Put the text of `jubeline-update.key.pub` in `plugins.updater.pubkey` in [tauri.conf.json](desktop/src-tauri/tauri.conf.json) and commit that. This half is public.

Fill in the operator name and email in [info.ts](features/legal/info.ts) and review the notices.

## License

Jubeline is under the [MIT License](LICENSE), Copyright (c) 2026 Sayron D. Pabilando. Third-party packages keep their own licenses.
