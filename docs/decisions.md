# Decisions

What we chose for Jubeline and why, so nobody has to argue it twice. This page is for people who work on the code. The help for users is in `content/docs`.

**Add one** when a choice would be hard to guess from the code, or when we drop an idea. Copy the last entry, keep it short, and put it under the right heading. Give proof: a file, a PR or a source.

**Change one** in the same PR that changes the choice. Update the date. If an idea is dropped, keep the entry and say why, so it does not come back without a new reason.

**How sure** uses these words:

- **Real phone** or **real computer**: a person or a test used the real app there.
- **Machine**: automatic tests, or a browser that pretends to be the phone or the app.
- **Not tested**: we think so, but nobody has tried it.

## Playing music

### The video stays on screen while music plays

- **Date:** 2026-12-23, phones 2026-12-24, hidden tabs 2026-12-25
- **Chose:** while music plays, the YouTube player must be in sight, at least 200 by 200 pixels, with nothing on top of it. We offer no hidden or sound-only playback.
- **Why:** YouTube's rules. Its [player page](https://developers.google.com/youtube/player_parameters) asks for 200 by 200. Its [developer policies](https://developers.google.com/youtube/terms/developer-policies) forbid background players and splitting the sound from the video.
- **Should work:** the song pauses when the video has no room (`onRoom` in `features/player/lib/phone.ts`). In the desktop app, minimizing turns the window into the mini player (`features/player/lib/away.ts`).
- **On the website:** the song pauses while its tab is hidden and goes on when you come back, unless you paused it yourself (`features/player/lib/tab.ts`). A song asked for from the pop-out mini player or a linked phone waits for the tab.
- **How sure:** real computer for Windows (PR 39). Machine for the website and phones. Not tested on a Mac or an iPhone.

### In full screen the controls go away after 3 seconds

- **Date:** 2026-12-25
- **Chose:** while a song plays and nobody touches anything, our controls fade and the video takes their room (`features/player/hooks/rest.ts`, `styles/full.css`). A press on the video, a key or the mouse at the screen's edge brings them back.
- **Why:** the owner asked for it, as on YouTube. Before, they always showed, because the page can't see the mouse or a finger on YouTube's frame.
- **Should work:** a 6 pixel strip stays free at the edge to notice the mouse. A press on the video is noticed because the frame takes the focus.
- **Will not do:** put a see-through layer over the video to notice the mouse. YouTube allows nothing on top of its player.
- **Does not work:** the mouse pointer stays in sight on the video. Only YouTube's page can hide it there.
- **How sure:** machine, with the real YouTube player. Not tested on a real phone or in the apps.

### The Android floating window is at least 240dp

- **Date:** 2026-12-24
- **Chose:** the window starts at 288 by 240dp (dp is Android's size unit) and can't get smaller than 240dp each way (`AndroidManifest.xml`, `Floating.java`, PR 70). It was 202dp.
- **Why:** Android counts these dp at the phone's factory display size. A Redmi Note 13 set about 5% larger got 193 pixels, so our own 200 pixel rule paused the song.
- **Should work:** Android 11 or later, with a display size up to 20% above factory. Above that the song pauses until you pinch the window larger. On Android 8 to 10 the song pauses when you leave the app.
- **Watch out:** YouTube's rules do not mention floating windows. We keep the size and the "in sight" rule, but YouTube has not said that this is fine (PR 68).
- **How sure:** real phone for the problem. The owner says the new size works on a real phone too, but the text of PR 70 still says "not tested yet".

### The swipe page plays your own songs only

- **Date:** 2026-12-25
- **Chose:** on phones, one song at a time from the queue or the liked songs: swipe up for the next, down for the one before (`features/player/ui/phone/swipe.tsx`). There is no feed of new videos.
- **Why:** the owner asked for something like Reels. A feed would use up the daily searches and copy YouTube itself. Your own songs need no search.
- **In the bottom bar (2026-12-26):** Swipe sits between Search and Library, because nobody found it inside Liked and the Queue. It goes on with the loaded song, or starts the liked songs. Five buttons is the most that fits on a small phone, so nothing else goes there.
- **Also (2026-12-26):** a demo shows both swipes once on each device. It covers the card and never the video. On the last song, a line at the top names the song before it, so nobody is stuck.
- **Layout (2026-12-28):** the song's name is right under the video. A card at the bottom shows the next song with its picture, and a press on it starts that song. The time bar and the buttons share the room between the two. Before, that room was empty. On a low screen the card is one line without a picture, because a smaller picture may not start a song. With shuffle on it says "A random song", as the next one is picked only when it starts. After the last song the card is gone, and **Find more songs** opens Search.
- **With nothing to swipe (2026-12-28):** the video's place is hidden, as on Home, and only **Ask Puff** and **Search** show.
- **Should work:** the card stays under the video. A swipe on the video does nothing, because YouTube's player keeps those touches.
- **How sure:** machine: a browser that pretends to be a phone, with the real YouTube player. Not tested on a real phone.

### The light around the video comes from the cover

- **Date:** 2026-12-28
- **Chose:** a soft light around the video in the colors of the song's cover (`features/player/ui/glow.tsx`, `styles/glow.css`). It fades to the next song's colors and gets weaker on pause. **Light around the video** in Settings turns it off.
- **Why:** the owner asked for a light that follows what is on the screen. A page can't read the picture inside YouTube's player, so that is not possible. The cover is a normal picture that YouTube lets pages read.
- **Should work:** it lies behind the video and never over it. The colors stay as dark or as light as the background, so text on them is readable in both themes. A gray cover gives a gray light.
- **On phones it stands still** between songs, because the phone is busy with the video. On a computer its sides slowly take turns, unless **Animated background** is off or the system asks for less motion.
- **Watch out:** the setting stays on the device, because the database refuses settings it doesn't know.
- **How sure:** machine, in both themes. Not tested on a real phone or in the installed desktop app.

### Small video: built, being removed

- **Date:** 2026-12-24. **Being changed** in PR 73.
- **Chose:** remove the **Small video** button, which made the video 200 by 200 with the song's cover beside it (PR 69).
- **Why:** the wish was a picture instead of a moving video. This still showed the moving video, only smaller.
- **Will not do:** hide or cover a playing video.
- **Idea, not tested:** play the song's album version, whose video is often only a still cover. Nobody has checked how often one exists or whether search finds it.
- **How sure:** machine for the button. Not tested on a real phone.

### Saved song details are asked for again after 25 days

- **Date:** 2026-12-25
- **Chose:** the player asks YouTube again for the title, channel and picture of saved songs, 50 songs for each unit (`features/plist/fresh.ts`). If a video is gone, only its ID stays. Names stay as YouTube gives them, also with "- Topic".
- **Why:** the [developer policies](https://developers.google.com/youtube/terms/developer-policies) let an app keep these details for 30 days. The five days between are for days without internet.
- **Watch out:** it only runs while someone uses Jubeline. The next entry covers accounts nobody opens.
- **How sure:** machine, with pretend YouTube answers. Not tested with a real account.

### Old song details in accounts nobody opens are deleted

- **Date:** 2026-12-25
- **Chose:** a daily job in the database deletes title, channel and picture after 28 days and keeps the video ID (`supabase/migrations/20261225130000_old_songs.sql`). It also deletes search results past their time. The owner chose this over asking YouTube again.
- **Why:** the same 30-day rule. Asking again would use units for people who may never come back, and needs a server job with more parts.
- **Should work:** when the person comes back, the app asks YouTube for the missing names, 50 songs at a time. The job leaves the edit time alone, so a cleaned copy never beats a person's own change. The app also sends no details older than 28 days (`features/plist/age.ts`).
- **Songs without a check time:** apps up to 0.6.0 save none, so the job counts from the row's date, or from the first time it met the song, and deletes after 21 days. Search results can be 7 days old when a song is saved. If somebody changed a playlist before the first run, its older songs look newer than they are, once.
- **Watch out:** release 0.7.0 before running the migration. Older apps can't fill names in again and keep showing "Loading song details". A paused Supabase project runs no jobs.
- **How sure:** machine, in a real Postgres with a pretend scheduler (`features/plist/old-songs.test.ts`). Not run on the real database.

### People agree to the privacy policy first

- **Date:** 2026-12-25
- **Chose:** a card over the player asks people to agree to the Privacy Policy and Terms, once on each device (`features/legal/agree.ts`). The phone remote asks too. The owner chose the card over a page of its own.
- **Why:** the [developer policies](https://developers.google.com/youtube/terms/developer-policies) (III.A.2) ask for it before people can use the app.
- **Should work:** until then the player behind the card is only a picture of itself. It loads no songs, does not sync and asks YouTube nothing. The card has a link to Settings, so somebody who does not agree can still delete their account, also in the apps.
- **Watch out:** raise `VERSION` in that file only when everybody must agree again.
- **How sure:** machine. Not tested in the desktop and Android apps.

### New people pick what they like, then may sign in

- **Date:** 2026-12-28
- **Chose:** after the card above, a new person sees two steps, once: "What do you like?" with at least three of the sixteen kinds, and the sign-in form (`features/welcome`). **Not now** and **Continue without signing in** skip them. Inside Jubeline the kinds are a dropdown beside **Surprise me**.
- **Why:** the owner asked for it. All sixteen buttons took half of the page every time, for a question that people answer once.
- **Should work:** a reload goes on at the same step. People who agreed before this was built are not asked. The player sleeps behind both steps, as behind the card. Somebody who is signed in, or comes from a link to choose a new password, isn't held up.
- **The list pushes the page down** and doesn't float, because nothing may cover YouTube's player.
- **How sure:** machine. Not tested: a real sign-in in the second step, and the keyboard of a real phone over it.

### The tick on a choice is yellow, the button is not

- **Date:** 2026-12-28
- **Chose:** a press on a kind draws a thick yellow tick with a few bubbles, in about 600 ms (`features/start/kind-list.tsx`, `styles/start.css`). The button itself keeps the accent color.
- **Why:** the owner asked for yellow and bubbly. Everything picked in Jubeline has the accent color, which people choose themselves. The accent starts as mango, but only a little of it is mixed into the button, so the yellow tick still shows.
- **Should work:** a dark edge around the yellow keeps it readable on every background and accent (`shared/lib/sky.test.ts`). The choice counts at the press. With reduced motion only the finished tick shows.
- **How sure:** machine.

### A picture that starts a song is at least 120 by 70

- **Date:** 2026-12-25
- **Chose:** 124 by 70 pixels in the phone's song lists (`features/queue/phone-row.tsx`) and in the website's next songs (`NowPanel` in `features/player/ui/web.tsx`).
- **Why:** YouTube's [required functionality](https://developers.google.com/youtube/terms/required-minimum-functionality) asks for it when a press on the picture starts the video.
- **Should work:** pictures that start nothing can stay small, such as in the player bar and in the rows on a PC, where only the Start button starts a song.
- **Watch out:** fewer songs fit. On phones the buttons are under the title, or the title would have no room. On the website the video is up to 28 pixels shorter than before, and a window under about 630 pixels high shows no next songs.
- **How sure:** machine, at 320, 376 and 1000 to 1920 pixels wide. Not tested on a real phone.

### Videos made for kids stay out of History

- **Date:** 2026-12-25
- **Chose:** they play as usual, but no play of them is kept or synced (`withoutKids` in `features/plist/merge.ts`). Likes, the queue and playlists stay, because people make those themselves.
- **Why:** the [developer policies](https://developers.google.com/youtube/terms/developer-policies) (III.E.4.j) ask apps to look up this mark and turn off tracking. History is the only list Jubeline makes by itself.
- **Should work:** a new song is checked about two seconds after it is added. Until then its play is only on the device, so History syncs a few seconds later than likes.
- **Watch out:** plays uploaded before this can be deleted only after `supabase/migrations/20261225120000_history_delete.sql` has run.
- **How sure:** machine, with pretend YouTube answers. Not tested with a real account.

### Follow is Jubeline's own, not a YouTube subscription

- **Date:** 2026-12-27
- **Chose:** a **Follow** button beside the artist's name and a **Following** page with their newest videos (`features/follow`). Everybody can use it, also without an account.
- **Why:** the owner asked for the people someone subscribes to. Reading those needs a Google account and a permission that Google probably has to check first, which can take months. It would also bring in channels that are not about music.
- **Cost:** 2 YouTube units for each artist and 1 for each 10, shared by everybody for 6 hours (`app/api/artists/route.ts`). It uses none of the 100 daily searches. One person can follow 100 artists.
- **Should work:** only videos that can play here and are in YouTube's music category show, 10 for each artist. A channel without music shows what it has. Videos under 90 seconds are left out while there is something longer, as many artists post more Shorts than songs (changed on 2026-12-28).
- **Watch out:** `supabase/migrations/20261227120000_follows.sql` must run before followed artists sync. Until then they stay on the device and everything else syncs. A daily job deletes names and pictures after 28 days, as for songs.
- **"- Topic" channels can't be followed:** YouTube makes them by itself and has no list of their uploads. Five of five answered 404 on 2026-12-27. Signing in doesn't change that.
- **So Follow looks for the artist's own channel (2026-12-28):** a pop-up lists up to four and the person picks, because Jubeline could pick the wrong artist. It looks first through songs that are already on the device, and only then uses one of the 100 daily searches. Before, it opened Search with a message that looked like an error. The pick is remembered for all songs of that "- Topic" channel, on this device only.
- **Signing in is offered once (2026-12-28):** the first time a guest follows somebody on a device, a pop-up says that no account is needed and shows the sign-in form under **Continue without an account**. The artist is followed before it opens.
- **Will not do:** subscribe on YouTube, or tell people about new videos while Jubeline is closed.
- **Idea, not built:** a button that brings in YouTube subscriptions and fills the same page.
- **How sure:** machine, with pretend YouTube answers and a real Postgres. Rick Astley and Queen loaded on the live site.

### Nothing started shows "Find a video", not an empty player

- **Date:** 2026-12-28
- **Chose:** while nothing is started, videos to choose from take the video's place (`features/start`): YouTube's popular music videos in the person's country, Continue, the kinds somebody likes with the newest videos of each and **Surprise me**, and what the person plays. On Home on a phone and in Search on a PC. Search keeps showing them while a song plays.
- **Why:** the owner noticed that new people don't know where to begin, and asked for newest songs of what they like, then for what they always play. Truly random videos could be anything, and finding them costs searches.
- **Not only music:** eight kinds of music, and Games, News & politics, Sports, Comedy, Tech, Learning, Podcasts and Food. The owner noticed that not everybody comes for music. Search by words and the popular list still have music only.
- **Trending first (2026-12-28):** the popular videos were the last row, and on a phone only their edge was in sight. The owner asked for them at the top. They are one line with larger pictures, on a PC too, as two lines there would push the rest off the screen. The row keeps its height while it loads, so that nothing moves away from under a finger. It is the same list for everybody in a country, so somebody who comes only for games sees music first.
- **The channels are chosen by hand** (`features/start/kinds.ts`), as YouTube has no list of new videos for a kind of music. Somebody has to change them over time.
- **News & politics** has only news organizations, and no parties or people who speak for one side, so that Jubeline doesn't take one.
- **Cost:** none of the 100 daily searches. All kinds together are about 260 YouTube units, shared by everybody for 6 hours, so about 1,050 of 10,000 a day at most. Popular costs 1 for each country for 6 hours (`app/api/popular/route.ts`). A guest's daily limit for artists went from 100 to 150 units, so that one person can pick about nine kinds that nobody loaded lately. Kinds that somebody else loaded cost nothing.
- **Should work:** nothing plays without a press, choosing kinds can be skipped, and a list that can't load never hides the others. The choice stays on the device and isn't synced.
- **Counting:** "You play these a lot" counts what Jubeline's own history holds. It uses no numbers from YouTube.
- **Watch out:** titles with words such as "teaser" or "vlog", and videos longer than 15 minutes, are left out while an artist has something else. Channels that aren't about music keep them. It is a guess from the title, so a wrong video can slip in. YouTube changed the source of the popular list in July 2025 ([revision history](https://developers.google.com/youtube/data/revision_history)). The country comes from a header that Vercel adds; other hosts get the list of the United States.
- **Not built:** a "Hits of the year" list. YouTube has a chart of now only, so somebody would have to keep a playlist.
- **How sure:** machine, with pretend YouTube answers. The channels were checked by hand on 2026-12-28.

## Search and keys

### Personal YouTube keys: being removed

- **Date:** 2026-12-24. **Being changed** in PR 72.
- **Chose:** people no longer add their own YouTube key. Personal AI keys stay.
- **Why:** we found no YouTube rule that names this. It is a risk, because the [developer policies](https://developers.google.com/youtube/terms/developer-policies) say that a key belongs to one app, may not be given to others, and that extra projects may not be used to get a higher daily limit (quota).
- **Instead:** share search results between people for longer (`searchCache` in `shared/lib/server.ts`: 24 hours before PR 72, 7 days with it) and ask YouTube for more quota.
- **Watch out:** more quota needs [a check by YouTube](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits), and YouTube can say no.
- **How sure:** not tested. We don't know if the shared limit is enough without personal keys.

### Predictions come only from this device

- **Date:** 2026-12-28
- **Chose:** the field on the Search page predicts from the person's own past searches and from the artists they follow or have songs of (`features/queue/guess.ts`). Their songs already show below while typing.
- **Why:** the owner asked for predictions. These cost no search, need no other company, and what people type stays with them.
- **Will not do:** YouTube's own predictions, because only an undocumented address gives them, and YouTube can close it at any time.
- **Not chosen for now:** an outside music list, such as Apple's. It allows about 20 requests a minute for everybody together, and gets everything people type.
- **Should work:** a new person sees no predictions until they search, follow or save something. The last 30 searches that found something are saved, apart for each account. They do not sync, because the database has no place for them.
- **Watch out:** a press on a prediction searches right away. That counts toward the daily limit, unless somebody searched for the same in the last 7 days.
- **How sure:** machine. Not tested on a real phone.

### Hum search exists but is off

- **Date:** 2026-12-24
- **Chose:** keep the code (PR 63) and hide the button until the three `ACRCLOUD_` settings are set.
- **Why:** the service that recognizes the song, ACRCloud, costs money after a 14-day trial.
- **Should work:** without the settings there is no button, and `/api/hum` answers `{"on":false}`.
- **How sure:** machine, with a pretend ACRCloud. The live site answered "off" on 2026-12-24. Not tested: real humming.

### Only Jubeline's own pages may use the API

- **Date:** 2026-12-25
- **Chose:** `proxy.ts` refuses a request when the browser says that another website sent it (`fromUs` in `shared/lib/cors.ts`). It covers every route, also new ones.
- **Why:** searches and AI calls are shared by everybody, so other websites should not spend them.
- **Should work:** the website, the apps and self-hosted copies pass, also behind another server or without https. Programs without a browser pass too: the daily limits hold those back.
- **How sure:** machine, with a local copy of the website. Not tested in the installed apps.

### Browser protections on every page

- **Date:** 2026-12-29
- **Chose:** `next.config.ts` tells browsers not to show Jubeline inside another website, not to guess file types, and to give other websites only our site's name. The page that ends a sign-in keeps its own, stricter rules.
- **Watch out:** `/embed.html` may be shown inside other pages, because the Mac and iPhone apps play the video through it. It holds only YouTube's player and no account. `shared/lib/guards.test.ts` checks this.
- **Watch out:** never set the referrer policy to `no-referrer` or `same-origin`. YouTube's player refuses to play when it isn't told which site shows it.
- **Not built:** rules for which scripts may run. Next.js puts small scripts in each page, so every page would have to be made anew for each visit.
- **How sure:** machine, with the real YouTube player.

### One account can store 20 MB

- **Date:** 2026-12-25
- **Chose:** 4,000 bytes for a song, 3 MB for a playlist and 20 MB for playlists, pictures and likes together (`supabase/migrations/20261225140000_fair_limits.sql`). History keeps exactly 200 plays.
- **Why:** everybody shares one database, and it is small.
- **Should work:** 20 full playlists of 2,000 songs and 5,000 likes fit. Past the limit, sync stops with a message that says what to do, and the music stays on the device. Deleting a playlist makes room.
- **Watch out:** these are triggers and not table constraints, because a constraint would also stop the daily job for everybody when one row is too big. Apps up to 0.7.0 say only that sync didn't work.
- **How sure:** machine, in a real Postgres (`features/plist/limits.test.ts`). Not run on the real database.

### Google and GitHub sign-in on Android comes back through a checked address

- **Date:** 2026-12-25
- **Chose:** the app opens Chrome's sign-in tab, and the sign-in ends at `/auth/return/` on our website (`SignInPlugin.java`). The website names the app and its signing key in `public/.well-known/assetlinks.json`, and Chrome and Android check that before they hand over the answer.
- **Why:** any app can claim an address like `com.sayron123.jubeline://` and take over the account. Nobody else can sign an app with our key.
- **Should work:** in a browser without a sign-in tab, Android opens the same address in Jubeline (App Links). If both fail, email and password still work. The app takes only the answer to the sign-in it started.
- **Will not do:** a button on the website's page that passes the code on to a phone app. The page can't know which app asked.
- **Watch out:** a new signing key must be in that file before the release, and the release workflow stops when it is not. APKs you build yourself have another key, so there only email works.
- **How sure:** machine, with a pretend Android. Not tested on a real phone. There is no iPhone app to do this for.

### The phone shows your own PCs, and hides the code

- **Date:** 2026-12-26
- **Chose:** the Account tab on a phone shows **Control your PC** only while one of your PCs is open or paired. **Scan QR** and **Type code** are folded away under **Control a PC with a code** (`features/remote/control.tsx`).
- **Why:** with the same account on both, the phone finds the PC by itself. A big QR button looked like something you must do. The code is for a PC with another account or none, such as at a party.
- **Scan QR on the website (2026-12-26):** uses the code reader that Chrome on Android has built in, so no library is added. Browsers without it, such as Safari and Firefox, show only **Type code**. The camera's picture sits in the card and not in a pop-up, because nothing may cover the video.
- **Will not do for now:** a QR code that signs you in, as in Viber. Google and GitHub sign-in already take one press, and people can be tricked into scanning a code that signs a stranger in.
- **Idea, not built:** move the song from the PC to the phone at the same second.
- **How sure:** machine. Not tested on a real phone.

### Removing paired phones gives the PC a new address

- **Date:** 2026-12-29
- **Chose:** after **Remove paired phones**, the PC gets a new random address (`features/remote/address.ts`) and connects again. A PC without an account also drops its guest session, so its next code opens another channel.
- **Why:** Supabase checks who may use a channel only when a phone joins and when its session is renewed. A phone that was connected stayed in for up to an hour. A phone looks for the address it was paired with, so this works for phones with an older Jubeline too.
- **Watch out:** on a PC with an account only the address changes, and the channel keeps its name. Changing that name too needs a database change that phones with an older Jubeline can't follow.
- **Cost:** phones signed in to the same account may ask once which PC to control.
- **How sure:** machine.

## Puff

### An empty chat suggests what to ask

- **Date:** 2026-12-27
- **Chose:** up to four buttons that send a message right away (`features/puff/ideas.ts`), gone after the first message.
- **Why:** the owner saw that people can't tell what Puff can do.
- **Should work:** an idea shows only when it can work: likes only for people who liked songs, the next song only when there is one, and only simple commands when AI is off.
- **Watch out:** the AI ideas count toward a person's daily Puff messages.
- **How sure:** machine.

### Puff may read your own songs, but only when you ask

- **Date:** 2026-12-25
- **Chose:** Puff makes playlists from likes, history and playlists with the `my_music` tool (`features/puff/mine.ts`). The app sends the songs only when the message is about them, and the AI gets only the one list it asks for.
- **Why:** it uses no YouTube search, which is our scarcest limit, and it is something a plain search can't do.
- **Will not do:** train a model on people's songs, send songs with every message, or change a saved playlist without a press on **Save**.
- **Watch out:** YouTube's [developer policies](https://developers.google.com/youtube/terms/developer-policies) ask us to say in the privacy page who gets the data, and we do. We found nothing in them about AI, and we did not read all of them word for word. Their [guide](https://developers.google.com/youtube/terms/developer-policies-guide) forbids new numbers made from YouTube data, so Puff gives no scores or statistics.
- **How sure:** machine, with a pretend AI. How well the real AI chooses is measured with `npm run puff:score` (it needs a Gemini key).

### A person's own Gemini key, and whose limit it is

- **Date:** 2026-12-28
- **Chose:** Puff names the limit that stopped it: Google's limit for the person's own key, or Jubeline's YouTube searches (`features/puff/refusal.ts`). Saving a Gemini key asks Google once if it works. "Try again" sends the last request again (`features/puff/again.ts`).
- **Why:** the owner added a new key, asked Puff to try again and was told about a limit. An own key already skips Jubeline's AI limits, but not the YouTube searches, and Puff did not say which one it was.
- **Will not do:** go on with Jubeline's key when the person's own is used up. That would spend everybody's calls without a word.
- **Watch out:** Google counts per project and not per key, so a new key in the same project changes nothing.
- **How sure:** machine, with a pretend Google. Not tested with a real key.

### More searches on a quiet day

- **Date:** 2026-12-28
- **Chose:** an account gets up to 30 new searches while more than half of everybody's 90 are left, and 10 after that (`searchLimit` in `shared/lib/server.ts`). Guests stay at 5.
- **Why:** with few people, most searches were left over at the end of the day while one person was stopped at 10.
- **Watch out:** somebody who used 20 on a quiet morning has none left once the day gets busy.
- **How sure:** machine.

## How the app is built

### Jubeline is mango on dark gray

- **Date:** 2026-12-28
- **Chose:** the J is mango with a red heart, the accent starts as mango `#ffc43a`, and the background starts as dark gray (`START` in `shared/lib/sky.ts`). The app icons have `#1c1c1e` behind them.
- **Why:** the owner picked it from eight colors. Violet on dark blue looks like many AI-made apps.
- **People keep the colors they picked.** Settings are saved whole, so somebody who still has both old violet values never changed them and gets the new start (`colors()` in `features/settings/safe.ts`). The preset **Violet** is one step away from the old value, so that picking it stays.
- **Should work:** in the light theme mango gets darker, so it is as easy to see as violet was. The mascots and the example covers on the website keep their colors.
- **How sure:** machine. Not tested: the icons on a real phone or computer.

### One shared UI for the website and the apps

- **Date:** 2026-12-22
- **Chose:** screens live in `features/`. `app/` (Next.js website and API) and `spa/` (Vite, for the desktop and phone apps) both use them.
- **Why:** one fix reaches every place. Before, the apps loaded the website, and the logo opened the marketing page (PR 21).
- **Should work:** code in `features/`, `shared/` and `styles/` runs in both. The rules are in `AGENTS.md`.
- **Watch out:** a change goes live on the website with the merge, but reaches the apps only with the next release.
- **How sure:** machine: CI builds both. Real computer for Windows (PR 21).

### The server runs in Singapore, next to the database

- **Date:** 2026-12-27
- **Chose:** `"regions": ["sin1"]` in `vercel.json`.
- **Why:** the database is in Singapore (AWS `ap-southeast-1`), and the server ran in Washington, Vercel's default. Each look at a limit or a saved answer crossed the ocean. One new artist on the Following page needs about 8 of those and took 4 to 9 seconds.
- **Watch out:** if the Supabase project ever moves, move this with it. The free plan allows one region.
- **How sure:** the places are measured. The new speed is not: compare after the deploy.

### No new `useEffect`

- **Date:** 2026-12-22
- **Chose:** no new `useEffect` or `useLayoutEffect`. `AGENTS.md` lists what to use instead.
- **Why:** React says to [avoid effects](https://react.dev/learn/you-might-not-need-an-effect) that only follow other state: they draw twice and are easy to get wrong.
- **Should work:** `shared/effects.test.ts` fails above the limit. Lower the limit when you remove one. Never raise it.
- **How sure:** machine.

### Phones use the simple mascot

- **Date:** 2026-12-24. **Being changed** in PR 75.
- **Chose:** on phones, tablets and narrow pages, Puff, Moon and Sun play the simple drawings (**Sprites**) unless a person chooses **Smooth** (`features/mas/sprite.tsx`). The choice comes with PR 75. Before it, phones have only the simple ones.
- **Why:** older phones are weak. In a browser slowed down to act like one, the app showed 5 to 13 pictures a second. After PR 53 made the mascot, the background and other things lighter, it showed 46 to 61.
- **How sure:** machine. Not tested on a real old phone.

## What we will not build

- **Date:** 2026-12-24
- **Downloads or offline songs:** YouTube's rules forbid storing its videos. The [help page](../content/docs/faq.md) says no too.
- **Ad blocking:** YouTube's rules forbid blocking or changing its ads.
- **Removing vocals:** it needs the sound apart from the video, which YouTube's rules forbid.
- **Lyrics without a licence:** lyrics belong to their writers. With a licence we can talk about it again.
- **How sure:** the first three are in YouTube's [developer policies](https://developers.google.com/youtube/terms/developer-policies). The lyrics rule is the owner's choice. None of the four is in the code.
