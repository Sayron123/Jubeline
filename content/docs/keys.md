# Get your AI key

Jubeline works without a key, with daily limits. Your own AI key lifts the AI limits. Add it in **Settings > AI > Use your own keys (optional)**. It stays on your device.

You can't add a YouTube key. YouTube searches use Jubeline's own key, with [daily limits](/docs/faq) shared by everyone. A YouTube key you added before is deleted from your device when you open Jubeline 0.7.0 or newer.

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
