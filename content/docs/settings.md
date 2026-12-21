# Settings

Use the gear at the bottom of the player or [open Settings](/settings).

- **General** uses the system microphone and automatic language detection by default. Allow microphone access if device names are unavailable. **Mic sensitivity** starts at Standard. Raise it if Puff misses quiet speech, lower it in a noisy room. Recording stops by itself when you stop talking.
- **AI** switches Puff and AI replies on or off and sets tone and voice. Add your own AI key (Gemini, or OpenAI, Groq, OpenRouter and Ollama) and a YouTube key to use your own quota instead of the shared allowance. Keys stay on the device and need HTTPS. See [Get your API keys](/docs/keys).
- **Shortcuts** lets you remap or reset the [keyboard controls](/docs/shortcuts).
- **Devices** shows account sessions and when they were last seen. Remove one session or sign out everywhere. Desktop builds also let you change the folder for imported voices and models.
- **Account** lets you switch accounts, sign out or delete your account. Password changes are for email accounts.
- **Customize** sets dark, light or system appearance, accent color, glass strength, motion and your mascot.

## Mascots

Choose Puff, Pengu, Moon or Sun. For Puff, Moon and Sun, pick **Smooth** or **Sprites** and preview every animation: Idle, Happy, Wave, Jump, Left, Right, Sad, Thinking, Waiting and Working. Adjust adjust Simple Puff’s color and accessory or import a Rive file up to 5 MB. To connect a state machine, name its numeric input `state`. Use 0 for idle, 1 for listening, 2 for speaking, 3 for thinking and 4 for resting. The file stays on this device.

## Other AI providers

On desktop, Docker and supported Chromium browsers, choose **OpenAI, Groq, OpenRouter or Ollama** as the AI provider. Pick a service or enter an OpenAI-compatible base URL, type the model name, paste your key if the service needs one, then select **Save service** and test the connection. This mode supports typed requests only. Ollama’s default is `http://localhost:11434/v1`. The service must allow requests from the Jubeline origin. In Docker, localhost in this setting means the device running your browser. This option is hidden on iOS.
