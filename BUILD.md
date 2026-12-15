# Tenochtitlan · Canelo

This is the complete Island source, including the models, texture sets and light fields packaged in the offline player. It uses the native WebGPU renderer. The world team used Node 22 and the versions in the package lock on macOS.

Run these commands in this directory after extraction.

```sh
npm ci
npm test
npm run live
```

Open `output/live/Tenochtitlan.html` locally in Chrome with WebGPU. It contains the game and all its assets. The low sun is the default. Add `?sun=high` for daylight.

Click Take flight, then Esc, Quayside alley and R. Enter starts level. Pull back with S to climb, press W to dive, bank with A and D, tuck with E and beat the wings or kick off the wall with Space. Hold E and tap Q to reverse a slide.

The verified HTML has SHA-256 `fdd1cedafbd963acbea07c81319b7acd4d054d6c9a0375e9fa0c74383c0f9666`. The other city sources, Blender studies and flight recordings are distributed separately.
