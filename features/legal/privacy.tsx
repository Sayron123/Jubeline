import { Link } from "@/shared/nav";
import { legal } from "./info";

/** The privacy text. The website page and the pop-up in the player both show it, so it lives only here. */
export default function PrivacyBody() {
  return (
    <>
      <p>
        Last updated {legal.date}. If you use a self-hosted copy of Jubeline, its operator controls that server and its
        configuration.
      </p>

      <h2>On this device</h2>
      <p>
        Jubeline uses localStorage for the queue, current track, volume, shuffle, repeat, playlists and their
        pictures, likes, followed artists, history and settings. Guests keep their library here. Signing in can merge guest library data with the account. Supabase
        also keeps sign-in session data in browser storage. Before you first use the player or the phone remote, Jubeline
        asks you to agree to this policy and the terms, and remembers your answer on this device. If you sign out without uploading changes, a library cache can remain on this device under your account ID.
      </p>
      <p>
        The last 30 searches that found something also stay here, to predict what you type. They are not synced. The{" "}
        <strong>Search</strong> page lists the newest ones, where you can remove one or clear all. Signing out removes
        those of your account.
      </p>
      <p>
        Imported Rive characters stay in IndexedDB. A service worker caches the app shell. YouTube and sign-in providers
        may use cookies, local storage and similar technologies under their own policies.
      </p>

      <h2>Account and remote</h2>
      <p>
        Supabase handles sign-in using your email or a Google or GitHub identity. With an account, Jubeline syncs
        playlists, likes, followed artists, recent history and preferences such as language, shortcuts, appearance and Puff’s tone.
        Device-specific choices such as your microphone, endpoint URLs and local model name stay in local settings. Song
        records include YouTube video IDs, titles, channel names, channel IDs and thumbnail references.
      </p>
      <p>
        When you follow an artist, Jubeline saves the ID, name and picture address of their YouTube channel. Following
        happens only in Jubeline: it does not subscribe you on YouTube, and YouTube is not told who follows. After you
        press Unfollow, the channel ID stays with a note that you stopped, so that your other devices stop too.
      </p>
      <p>
        When you choose a picture for a playlist, your device makes a small square copy of it. Only this copy is saved
        on the device and, with an account, synced through Supabase. The original file is not uploaded, and the copy
        leaves out its name and hidden details such as the place a photo was taken.
      </p>
      <p>
        To manage access, Jubeline records session IDs, device names, platforms and last-seen times. Phone pairing uses
        one-time codes, guest sessions, links between devices and failed-attempt records. Supabase Realtime relays
        commands, playback position, player settings, the current track and a queue preview to connected remotes.
      </p>
      <p>
        While the player is open on a PC with a session, it also shares a short name such as “Windows app” and a random
        device ID, so your phone can tell your PCs apart. Phones you paired with a code can receive these too. The ID
        and the PC you chose last are kept in local storage. <strong>Scan QR</strong>, in the phone app and in browsers
        that can read codes, opens the camera after your phone asks for permission. The picture is read on your phone
        and is not saved or sent. Only the code
        in it is used.
      </p>

      <h2>YouTube and search</h2>
      <p>
        Jubeline uses YouTube API Services. Search terms and video or playlist IDs pass through the server to YouTube as
        needed. The server can cache queries and results in memory and Supabase, without who searched. Shared search
        results have a 7-day cache lifetime. Playlists and the newest videos of an artist have six hours. Expired ones are deleted daily.
        Matches from your own library are found on your device.
      </p>
      <p>
        To help you find a song, Jubeline shows music videos that are popular in your country. Our hosting provider, Vercel, works
        out the country from your network address. The server sends YouTube only the country code, and keeps the list for six hours
        without who asked for it.
      </p>
      <p>
        The kinds of videos you pick stay on this device. To show new videos, your device sends our server the channel IDs of the
        channels for those kinds, and of up to five you play most. The server asks YouTube about them without saying who
        asked, and keeps the videos for six hours without who asked for them.
      </p>
      <p>
        The titles, channel names and thumbnail references of your saved songs come from YouTube. While you use
        Jubeline, it asks YouTube for them again after 25 days. If a video is no longer on YouTube, Jubeline removes
        those details and keeps only the video ID. If you do not open Jubeline for about four weeks, it deletes those
        details from your account and keeps the video IDs. They are loaded again when you come back. The names and pictures of
        artists you follow are deleted after the same time, unless you opened Following in between.
      </p>
      <p>
        The same answer says whether a video is made for kids. Jubeline does not keep those in your history: a play can
        show there for a few seconds until YouTube has answered, and is not sent to your account. A like, or a song you
        put in the queue or a playlist, stays until you remove it.
      </p>
      <p>
        Your device contacts Google to load thumbnails and the YouTube player, which can serve ads. These requests
        reveal network and browser information such as your IP address. See the{" "}
        <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a> and{" "}
        <a href="https://policies.google.com/privacy">Google Privacy Policy</a>.
      </p>
      <p>
        Google sign-in identifies you to Jubeline. Playback does not require granting access to your private YouTube
        library. You can revoke a Google connection in{" "}
        <a href="https://security.google.com/settings/security/permissions">Google Account permissions</a> or a GitHub
        connection under <a href="https://github.com/settings/applications">Authorized OAuth Apps</a>. Revoking access
        is separate from deleting your Jubeline account.
      </p>

      <h2>Puff and voice input</h2>
      <p>
        Puff normally sends typed commands and player context to Jubeline’s server, even with AI off. Simple typed
        commands can run without Gemini. For Gemini requests, the server sends your message or voice recording, the
        current song title and channel, play or pause state, queue size, volume, shuffle and repeat settings, and your
        tone and language preferences. Song searches can also send search results, including video IDs, titles and
        channels, back to Gemini.
      </p>
      <p>
        When a message is about your own songs, such as “a playlist from my likes”, the app also sends your newest likes
        and history and your playlists to Jubeline’s server: names, video IDs, titles and channels, at most 100 songs per
        list. The server passes Gemini only the list Puff asks for and stores none of it. Other messages don’t send your
        songs. In a voice chat, your device sends the list Puff asks for straight to Gemini.
      </p>
      <p>
        Showing microphones in General settings briefly checks permission without uploading audio. Pressing the
        microphone button in Puff chat with permission starts a recording. It stops after 60 seconds or when you stop
        it. The browser sends the actual encoded sound clip, including any background speech, through Jubeline’s server
        for Gemini to interpret. With your own OpenAI or Groq service, the clip goes straight from your device to that
        service instead. The app does not save recordings to your library.
      </p>
      <p>
        A voice chat with Puff starts only when you press Talk. While it runs, your device streams microphone sound
        straight to Google Gemini, and Gemini streams Puff’s voice back, until you press Stop, close the chat, hide the
        app, reach the time limit or hit an error. Jubeline’s server only hands out a short-lived, single-use pass for
        that chat with the player context above; it never receives or keeps the sound. Gemini’s written version of what
        you and Puff said shows in the chat on your device and is gone when you reload. Song searches during a voice
        chat go through Jubeline’s server as usual.
      </p>
      <p>
        Puff reads replies aloud only if you choose a voice or a speech service in Settings. With a natural voice,
        Jubeline’s server sends the text of each reply, up to 280 characters, and its tone to Google Gemini, which sends
        the sound back. This includes replies to simple commands, also with AI replies off, replies from a local model,
        and the short sample from Try it. The request asks Google not to store it, and Jubeline does not keep the text
        or the sound. If the natural voice can’t answer, your device’s own voice reads that reply.
      </p>
      <p>
        On a PC you can also download voices that run on the device itself. With one of them, no text is sent anywhere to
        read a reply aloud. Nothing is downloaded until you press Download. The files then come from Hugging Face, which sees the
        request, including your network address, but none of your messages. They stay in the browser’s or app’s storage
        until you delete the download.
      </p>
      <p>
        Google may use free-tier prompts, audio and replies to improve its products. Human reviewers may see them. Avoid
        sharing private information. Read the <a href="https://ai.google.dev/gemini-api/terms">Gemini API terms</a>.
        Turn off AI replies in Settings for basic typed commands.
      </p>
      <p>
        With your own AI service, such as Anthropic, OpenAI, Groq or a local model, that service receives your requests,
        player context, tone and language directly from your device when a model is needed. It also receives the search
        results it asks for: video IDs, titles and channels, and in the same way the list of your own songs it asks for. Song searches still use Jubeline and YouTube. The connection
        test sends a short test prompt. Anthropic can’t read sound, so with it, voice recordings go through Jubeline’s
        server to Gemini, and only the words go to Anthropic after you send them. Voice input is off with OpenRouter,
        Ollama and other services. Each service has its own rules for the data it gets. A custom text-to-speech service
        receives Puff’s replies and language. Your device’s voices may use a network service from the maker of your browser or system.
        Only choose services you trust.
      </p>

      <h2>Hum search</h2>
      <p>
        If this server offers hum search, a recording starts only when you press Hum a song and allow the microphone. It
        lasts at most 12 seconds, with any background sound, and stops sooner when you press Search now or Cancel, leave
        the page or hide the app. A cancelled recording is not sent. Otherwise it goes through Jubeline’s server to
        ACRCloud, a music recognition service, which answers with the songs it may be. Jubeline does not keep or log the
        recording, and does not send ACRCloud your name, account or IP address.
      </p>
      <p>
        ACRCloud’s public documentation and privacy policy do not say how long it keeps the recordings it gets, or what
        else it uses them for. Don’t say private things while you record. See the{" "}
        <a href="https://www.acrcloud.com/privacy-policy/">ACRCloud Privacy Policy</a>. When you pick a song, its video
        ID, or its title and artist, go to YouTube as described above.
      </p>

      <h2>Keys and usage limits</h2>
      <p>
        Personal Gemini keys are stored in web localStorage or the desktop operating system’s secure store.
        Jubeline sends them in HTTPS request headers to its server for the call to Gemini. The app excludes
        these keys from settings sync, server storage and application logs. Keys for other AI services are stored the same
        way, and go only from your device to the service you chose, never to Jubeline’s server. On a shared device,
        remove them before giving someone else access. Jubeline no longer uses personal YouTube keys. One saved by an
        older version is deleted from the device when a newer version opens.
      </p>
      <p>
        Daily counters use account IDs for signed-in listeners and a hash of the network IP address for guests. Guest
        counters do not store the raw IP address. Hosting and network providers still receive it when serving requests.
      </p>

      <h2>App updates</h2>
      <p>
        The Windows, macOS and Android apps ask GitHub for the newest version when they start and when you check in
        Settings. An update is downloaded from GitHub only when you press Update. GitHub receives your IP address, as
        with any download, but nothing about your account or library. See the{" "}
        <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
          GitHub Privacy Statement
        </a>
        .
      </p>

      <h2 id="delete">Delete your data</h2>
      <p>
        Open <Link href="/settings">Settings</Link> → Account → Delete account and type DELETE to confirm. This
        permanently removes the Supabase account and its library, preferences, device records, pairing links and account
        counters. The app also tries to remove saved API keys on this device. Shared caches and data held by external
        providers are separate.
      </p>
      <p>
        To remove remaining local copies, remove your personal keys in Settings → AI, then clear Jubeline site data on
        each device. Account deletion cannot remotely clear other browsers. Guests can clear site data to erase their
        local library.
      </p>
      <h2 id="contact">Contact</h2>
      <p>
        For privacy questions or deletion help, email <a href={"mailto:" + legal.email}>{legal.email}</a>.
      </p>
    </>
  );
}
