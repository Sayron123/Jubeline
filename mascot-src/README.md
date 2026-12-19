# Mascot sources (Rive CLI)

`puff/` is the Rive version of Puff, written for the [Rive CLI](https://rive.app/cli). It has a state machine named `Puff` with a number input `state` (0 idle, 1 listening, 2 speaking, 3 thinking, 4 resting), the contract the app expects.

## Build puff.riv

```bash
curl -fsSL https://releases.rive.app/cli/install.sh | sh   # once
rive login                                                  # once; building a .riv needs an account
cd mascot-src
rive puff --publish                                         # writes puff/build/puff.riv
cp puff/build/puff.riv ../public/mascots/puff-rive.riv
```

Then add it to `public/mascots/manifest.json`:

```json
{ "skins": [{ "id": "puff-rive", "name": "Puff (Rive)", "file": "puff-rive.riv" }] }
```

Free Rive accounts add the Rive splash screen to published files.

## Make another character

`rive create fox`, edit `scene.rml`, keep the `state` input, publish, and add it to the manifest. Check with `rive fox --verify`, `rive fox --screenshot`, and `rive fox` for a live preview window.
