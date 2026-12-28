# Settings

Use **Settings** at the bottom of the sidebar, the gear at the bottom of the player in the desktop app, or the one at the top right on a phone, or [open Settings](/settings).

- **General** shows how many new searches you have left today and when they start again. It uses the system microphone and automatic language detection by default. Allow microphone access if device names are unavailable. In the desktop and Android apps, **App version** shows your version and [updates Jubeline](/docs/install/windows#update), also after you pressed **Not now**. **Mic sensitivity** starts at Standard. Raise it if Puff misses quiet speech, lower it in a noisy room. Recording stops by itself when you stop talking.
- **AI** switches Puff on or off. Puff is the main switch: while it is off, AI replies, tone, Puff's voice and the speech URL are off and cannot be changed, and Puff does not speak. Your choices are kept for when you turn Puff on again. With Puff on, AI replies, tone and voice are set here, and **Try it** plays a sample of the voice. It also shows whether AI replies use the built-in key or yours. You need no key of your own when the built-in one is in use. To use your own AI quota, open **Use your own keys (optional)** and add an AI key (Gemini, Anthropic, OpenAI, Groq, OpenRouter and Ollama). Keys stay on the device and need HTTPS. See [Get your AI key](/docs/keys).
- **Shortcuts** lets you remap or reset the [keyboard controls](/docs/shortcuts). It is shown on a computer only, as a phone has no keyboard for them.
- **Devices** shows account sessions and when they were last seen. Remove one session or sign out everywhere. Desktop builds also let you change the folder for imported voices and models.
- **Account** lets you switch accounts, sign out or delete your account. When you switch, you stay signed in until you sign in to another account, and **Cancel** takes you back. Password changes are for email accounts.
- **Customize** sets the background, theme, accent color, glass strength and your mascot.

## Background and accent

The background blends two colors, one at the top of the window and one at the bottom. Pick both, or start from a preset such as Black, Gray or White. **Jubeline** is the dark gray it starts with. The preview shows the result. **Color strength** makes the colors softer or stronger. Turn **Animated background** off to keep the same colors without movement. On phones and tablets the background is always still, so the app runs smoothly there.

The dark theme darkens light colors and the light theme lightens dark ones, so text stays readable. For a true white background, use the light theme.

The whole app follows your background: cards, Settings, pop-ups, text and buttons take its color. Black, Gray and White give a neutral look, and a colored background gives everything its own hue. The preview shows the same colors.

The accent color changes sliders, buttons and selected items. It starts as mango, the second color. The first color follows your background instead. Any other accent stays as it is, whatever the background is.

## Light around the video

The space around the video lights up in the colors of the song's cover and changes with each song. A gray cover gives a gray light. Turn **Light around the video** off in **Customize** to hide it. This choice stays on the device.

## Mascots

Choose Puff, Pengu, Moon or Sun. For Puff, Moon and Sun, pick **Smooth** or **Sprites**, then pick an animation: Idle, Happy, Wave, Jump, Left, Right, Sad, Thinking, Waiting or Working. Pengu has Idle, Chilling, Pillow hug, Good morning, Sleeping, Guitar, Walk and Jump. By default he idles, plays guitar while music plays, says good morning while Puff speaks, hugs a pillow while it thinks and sleeps while it rests. The mascot does your pick on its button and in the chat while you relax or listen. Thinking, speaking and resting keep their own, and **Follow cursor** waits while a pick other than Idle is on, and works for Pengu too. A phone has no cursor, so it has no **Follow cursor**. Adjust Simple Puff’s color and accessory or import a Rive file up to 5 MB. To connect a state machine, name its numeric input `state`. Use 0 for idle, 1 for listening, 2 for speaking, 3 for thinking and 4 for resting. The file stays on this device.

Phones and tablets have their own **Smooth** or **Sprites** choice and start on Sprites, the lighter one. Smooth adds in-between poses there too, but at a slower pace than on a computer, and it uses more battery. Pengu always moves in simpler steps on them.

Turn **Show mascot** off to hide the mascot, also in Puff's chat. The chat itself keeps working.

## Other AI providers

On desktop, Docker and supported Chromium browsers, choose **OpenAI, Groq, OpenRouter or Ollama** as the AI provider. Pick a service or enter an OpenAI-compatible base URL, type the model name, paste your key if the service needs one, then select **Save service** and test the connection. Playlists need a model that can use tools. The microphone works with OpenAI and Groq, and is off with the other services. Ollama’s default is `http://localhost:11434/v1`. The service must allow requests from the Jubeline origin. In Docker, localhost in this setting means the device running your browser. This option is hidden on iOS.
