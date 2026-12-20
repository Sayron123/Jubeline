# Settings

Use the gear at the bottom of the player or [open Settings](/settings).

- **General** uses the system microphone and automatic language detection by default. Allow microphone access if device names are unavailable.
- **AI** sets Puff’s tone and voice. Add a personal Gemini or YouTube key to use that provider's own quota instead of the shared allowance. These keys stay on the device between requests. Use HTTPS.
- **Shortcuts** lets you remap or reset the [keyboard controls](/docs/shortcuts).
- **Devices** shows account sessions and when they were last seen. Remove one session or sign out everywhere. Desktop builds also let you change the folder for imported voices and models.
- **Account** lets you switch accounts, sign out or delete your account. Password changes are for email accounts.
- **Customize** sets dark, light or system appearance, accent color, glass strength, motion and your mascot.

## Mascots

Choose Puff, Pengu, Moon or Sun, adjust Simple Puff’s color and accessory or import a Rive file up to 5 MB. To connect a state machine, name its numeric input `state`. Use 0 for idle, 1 for listening, 2 for speaking, 3 for thinking and 4 for resting. The file stays on this device.

## Local model

On desktop, Docker and supported Chromium browsers, enter an OpenAI-compatible base URL and model name, then test the connection. Select **Save model** and enable **Use local model**. Local mode supports typed requests only. Ollama’s default is `http://localhost:11434/v1`. The service must allow requests from the Jubeline origin. In Docker, localhost in this setting means the device running your browser. This option is hidden on iOS.
