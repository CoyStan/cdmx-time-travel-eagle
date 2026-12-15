# CDMX — a single flight above Tenochtitlan

This 34-second silent shot uses the Canelo / Volo 10 game’s actual 3D city, eagle rig, boats, walkers, water contacts and atmospheric lighting. The flight and camera are scripted for the film. The controller follows a faster, steeper climb than normal gameplay. The renderer runs offline at one new simulation and render per 1/120 second. No frames are interpolated.

## Flight

| Approximate time | Motion |
| --- | --- |
| 0–4.5 s | Descend through warm cross-light. Skim the main canal and pass under the bridge. |
| 4.5–9 s | Lift off the water and cross the plaza as the temple fills the frame. |
| 9–14 s | Climb the steps, pass between the two shrines and clear the roofline. |
| 14–23 s | Climb into the sunlight with the mountains and lake visible. |
| 23–28 s | Bank right as the camera arcs behind the eagle to rediscover the city. |
| 28–34 s | Hold the island in view, leveling the wings as the light catches the feathers. |

Open `flight.mjs` to adjust the trajectory, lens, roll, flap envelopes or bank. The clock starts at spline time 0.825 s after 84 preroll frames. Position uses cubic splines. The heading follows the velocity vector and the camera follows an independent angle and distance curve. The flight uses the game’s normal animation and drawing pipeline through its review interface.

## Reproduce

Tested on Apple silicon with Metal, Node 22, FFmpeg 9 with libx264, FFprobe and Python 3. The capture uses the game’s portable material shader. It renders directly to an offscreen WebGPU texture. It opens no window or audio device. Output uses Rec. 709 and H.264 High Profile, with a fixed 120,000-unit track timescale.

From the repository root, build the self-contained game and enter the capture directory. The exact SHA-256 is `fdd1cedafbd963acbea07c81319b7acd4d054d6c9a0375e9fa0c74383c0f9666`. The capture loader runs JavaScript from that game. Use a trusted local copy.

~~~sh
npm ci
npm run live
cd capture
npm ci
export CANELO_HTML="../output/live/Tenochtitlan.html"
export EAGLE_MATERIALS=portable
CANELO_PROOF=1 node --max-old-space-size=8192 capture.mjs proof
python3 verify.py proof/Proof.mp4
node --max-old-space-size=8192 capture.mjs render
sh social.sh render/CDMX.mp4 render/CDMX-60fps.mp4
python3 verify.py render/CDMX.mp4 render/CDMX-60fps.mp4
~~~

For an independently rebuilt trusted copy of the same game, set `CANELO_HTML` to its path and `CANELO_SHA256` to its verified digest. Code or GPU differences can change the pixels. The flight expects the same world coordinates and review interface.

The full render records the camera, bird pose and a SHA-256 hash of each raw frame in `render/CDMX-frames.ndjson`. Repeated images stop the render. The verifier checks presentation times, duration, stream count and the hash of every decoded frame. The distributed master uses the name `CDMX-120fps.mp4`. The 60 fps version retains every other frame from the master.

The loader is adapted from Canelo’s `scripts/headless/player.mjs`. It selects the Metal backend, passes numeric shader constants to Dawn and verifies the complete standalone against its digest. The installed game and its source remain untouched.
