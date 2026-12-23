# Get your API keys

Jubeline works without keys, with shared daily limits. Your own keys lift those limits. Add them in **Settings > AI > Use your own keys (optional)**. They stay on your device.

## YouTube API key

1. Open the [Google Cloud console](https://console.cloud.google.com/) and create a project.
2. Go to **APIs & Services > Library**, search for **YouTube Data API v3** and select **Enable**.
3. Go to **APIs & Services > Credentials**, select **Create credentials > API key**.
4. Under the key's restrictions, limit it to **YouTube Data API v3**.
5. Paste the key into **Settings > AI > Use your own keys (optional) > YouTube API key**.

By default, Google gives your project 100 searches a day, plus 10,000 units a day for playlist and video links. A video link uses 1 unit and a playlist uses up to 4.

## AI API key

Pick the provider in **Settings > AI > Use your own keys (optional) > AI provider**.

**Gemini**

1. Open [Google AI Studio](https://aistudio.google.com/apikey) and sign in.
2. Select **Create API key**.
3. Paste it into the Gemini key field. Keys that start with `AQ.` work too.

A key may hold 10 to 256 letters, numbers, dots, underscores and hyphens, with no spaces. If the form says the key is not valid, check that you copied the whole key and nothing else.

**Anthropic**

1. Choose **Anthropic** as the provider.
2. Create a key in the [Anthropic Console](https://console.anthropic.com/settings/keys) and paste it into the Anthropic key field.
3. Keep the default model or type another model name, then select **Save model**. Use **Test connection** to check it.

Claude can play songs, control the player and make playlists. Claude can't listen to audio, so when you use the microphone, Jubeline's server sends the recording to Google Gemini to turn it into text. That counts toward your daily Gemini limit, or uses your own Gemini key if you saved one. This option is hidden on iOS.

**OpenAI, Groq, OpenRouter or Ollama**

1. Choose **OpenAI, Groq, OpenRouter or Ollama** as the provider.
2. Create a key in your provider: [OpenAI](https://platform.openai.com/api-keys), [Groq](https://console.groq.com/keys) or [OpenRouter](https://openrouter.ai/keys). Ollama needs no key.
3. Pick the service, type the model name from your provider, paste the key and select **Save service**. Use **Test connection** to check it.

Playlists need a model that can use tools. **Test connection** tells you if yours can. A model without tools still does simple commands.

The microphone works with OpenAI and Groq. The recording goes straight from your device to that service, with your key. OpenAI uses the `gpt-transcribe` model and Groq uses `whisper-large-v3-turbo`, so your key needs access to it. The microphone is off with OpenRouter, Ollama and other services.

One AI key is saved for all of these services. Replace it when you change the service, because Puff sends the saved key to the service you choose. This option is hidden on iOS.

Keys need HTTPS. Remove them from Settings before sharing a device.
