# Puff

Select **Puff** in the sidebar, or the mascot above the player in the desktop app, to chat. If **Show mascot** is off in **Settings → Customize**, a chat icon stands in for the mascot’s picture in the menu and the chat has no picture. Everything else works the same. Try **next**, **pause**, **resume**, **louder** or **volume 40**. These typed commands work without a Gemini call. Type **play** or **queue** followed by a title for a search.

A new chat shows a few things to ask. Press one to send it right away. They are gone after your first message. With **AI replies** off, only simple commands show.

## Ask for a mood

Make sure **AI replies** is on in **Settings → AI** and try “Find some quiet piano for reading.” Puff can search YouTube and act on the results. A single request may take several Gemini calls. If Puff rests, use the simple commands or paste a link into search.

## Ask for a playlist

With AI on, ask “Make me a 90s rock playlist” or “A playlist for a rainy evening.” Puff shows the playlist as a card in the chat. Rename it, remove songs you don't want, then press **Save**. Nothing is saved until you do, and **Cancel** drops it. Puff never changes a playlist you already have: if the name is taken, it saves as “90s Rock (2)”. The saved playlist works like any other, offline, synced and as a folder.

Searches are scarce, so one request makes at most two real searches and uses up to 10 songs from each. A cached search costs nothing. When searches are used up, or few songs turn up, Puff says so and offers what it found.

### From songs you already have

Puff can also make a playlist from your own music: “A calm playlist from my likes”, “Songs I played, but only the loud ones” or “A short mix from my Gym playlist.” This uses none of your searches, because Puff picks from your songs instead of looking for new ones. It looks at your newest 100 likes, your newest 100 played songs, or up to 100 songs of a playlist. You can ask it to play or queue them too.

Puff chooses by title and channel. It can't hear the songs, so check the card before you save it. Your song titles go to the AI only when your message is about your own music. See [Privacy](/privacy).

## Talk to Puff

Choose your microphone in **Settings → General**. With AI on, press the microphone, allow access and speak. Your words land in the chat box so you can edit them before you send them. The round arrow button appears once there is text, and Enter sends too. Press Stop to finish early. Recording stops after 60 seconds or when you go quiet.

Jubeline sends the recording and player context to the server for Google Gemini. Free-tier submissions may be reviewed or used to improve Google products. Keep private information out of chat and recordings. See [Privacy](/privacy).

If you use your own OpenAI or Groq key, the recording goes straight from your device to that service. With Anthropic, Google Gemini turns the recording into text and Claude answers. With OpenRouter, Ollama and other services, the microphone is off. See [Get your AI key](/docs/keys).

## Have a voice chat

If the site owner turned it on, a Talk button sits next to the microphone. Press it, allow the microphone, and talk with Puff out loud, back and forth. Puff can do the same things as in typed chat: play, queue, change the volume and suggest a playlist card that you save yourself. Talk over Puff to cut it off. The music gets quieter while either of you talks and comes back to the same volume.

Press **Stop** at any time. The chat also ends when you close Puff's chat, open Settings in the browser, switch to the mini player, hide the window or tab, after 3 minutes, or on an error. The microphone is released each time. What you and Puff said shows in the chat as text and is gone when you reload.

Live audio goes straight from your device to Google Gemini. See [Privacy](/privacy).

## Change the voice

Choose a tone and **Puff's voice** in **Settings → AI**, then press **Try it** to hear a sample. The voices marked “natural” sound most like a person. They show when the site owner turned them on, or when you add your own Gemini key. Google gets the text of each reply to read it aloud. When a natural voice can't answer, or its limit for the day is used up, Puff uses the best voice on your device for that reply. Below the natural voices are your device's own voices, with the best ones for your language first.

### Free voices on your PC

On a Windows, Mac or Linux computer you can download three natural English voices: Heart, Bella and Michael. Go to **Settings → AI**, press **Download** under **Puff's voice**, then choose one and press **Try it**. The download is about 94 MB in the desktop app and 128 MB in a browser, and it happens only when you press the button. After that the voices are free, work offline and send nothing anywhere to read a reply aloud. **Delete download** frees the space.

While a voice is loaded it uses about 600 MB of memory, which is freed after a few quiet minutes. The first reply after a pause takes a few seconds longer to start. If a voice can't answer in time, or your language in **Settings → General** is not English, Puff uses the best voice on your device. With Auto-detect, replies in another language are read with an English accent, so choose your language there. Phones don't have these voices. The voices are [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M).

Puff stops talking when a new reply comes, when you close the chat, turn Puff off or start a voice chat.

If you configure a custom speech service, use an endpoint you trust with Puff’s replies. Use HTTPS or a local loopback address without credentials or query parameters. The endpoint receives a JSON POST containing `text` and `lang` and must return audio. It is used instead of Puff's voice. Clear the address and set **Puff's voice** to Off to keep Puff silent. Turn Puff off in **Settings → AI** to switch off its chat, AI replies and voice together. Your tone and voice choices wait for you. If a song you ask for is already in the queue, Puff says so and does not add it twice.
