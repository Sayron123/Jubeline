# Mascot skins

Puff (built in, drawn in SVG) is always available. To add another character:

1. Make it in Rive and export a `.riv` file.
2. Put the file in this folder.
3. Add it to `manifest.json`:

   ```json
   { "skins": [{ "id": "fox", "name": "Fox", "file": "fox.riv" }] }
   ```

Users can also pick any `.riv` from their computer in the mascot menu. It is saved in the browser only.

## What the Rive file must contain

- A **state machine** (any name; the first one is used).
- A **number input named `state`**: `0` idle, `1` listening to music, `2` speaking.

If the file has no state machine, its first animation plays on a loop and the mascot still works.
If it fails to load, the app falls back to Puff.
