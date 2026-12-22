# Flight checks for the 2026 lighting update

[Compare all six views](before_after.jpg) with the [previous production build](../qa/README.md) at commit `4422af9`. The two columns follow the same route and capture times. Live wingbeats, particles, traffic and camera jitter can differ by a few frames. Each screenshot is an unedited 1440 × 900 browser capture.

| View | Guided flight time | What to inspect |
| --- | ---: | --- |
| [Title](01_title_screen.png) | Before flight | Launch controls and both era selectors |
| [Canal](02_1519_tenochtitlan_canal.png) | 0.95 s | Water reflections, sunlight, eagle and temples |
| [First rift](03_time_rift_transition.png) | 11.93 s | Cyan wave, spectral separation and discovery toast |
| [Zócalo](04_2026_zocalo_bellas_artes.png) | 13.33 s | Catedral edges, flag, paving and directional shadows |
| [Reforma](05_2026_reforma_skyline.png) | 34.25 s | Tower cladding, distinct windows and light on the curved facade |
| [Bellas Artes gate](06_portal_ring_hud.png) | 18.50 s | Torre Latinoamericana reflections, roof detail and portal count |

[Four additional close views](materials.jpg) show Museo Soumaya, the Ángel, the Bellas Artes dome and Torre Reforma. The district captures use the static city and a live sky. Reflected geometry is approximate away from each capture point. Trees retain the simplified crown meshes and most background buildings use procedural windows. The metal and masonry assignments combine original panel codes with landmark and pigment rules.

## Geometry and storage

Both packs were decoded with Meshopt. A landmark triangle counted as collapsed when the integer cross product of its two edge vectors was exactly zero. The comparison covers all 60 original LOD0 batches. Of 926,395 triangles, 190,216 collapsed in the previous pack and 112 in this one. The new pack restores 190,104 triangles and has a maximum axis step of 4.5582 mm in model coordinates. All 12 panel values and 44 supplied glTF material records survive. The 16 remaining landmarks use defaults.

The compressed binary occupies 14,693,033 bytes. The manifest occupies 41,075 bytes. Together they total 14,734,108 bytes on disk. GPU memory also holds the decoded buffers, shadows and three 256 × 256 cubemaps with six mip levels each.

## Manual checks

Two sets of twelve T presses about 715 ms apart switched the active world on every keydown. Thirteen of these jumps entered 2026 and eleven returned to 1519. A gate can also trigger between presses. A capture listener started each timer. A second listener read the era after the game handled the event. The next callback checked that the renderer had submitted a new frame, then awaited `GPUQueue.onSubmittedWorkDone()`.

| From keydown to | Minimum | Median | Maximum | Under 20 ms |
| --- | ---: | ---: | ---: | ---: |
| Era change | 2.0 ms | 2.6 ms | 4.2 ms | 24/24 |
| Destination frame submission | 4.2 ms | 8.85 ms | 28.3 ms | 16/24 |
| GPU completion callback | 20.0 ms | 41.05 ms | 87.8 ms | 0/24 |

The slowest submissions were returns to 1519. Queue completion includes work already pending and browser scheduling. These timings cannot establish display latency or guarantee a visible switch in under 20 ms.

Right-click, the era button, flight controls, photo mode, audio, HUD visibility and handling toggles were exercised. All six portal crossings changed eras and the discovery indicator reached 6/6. A switch from (344, 7, 1037) placed the eagle at Y 64.79 at the first sample, above Torre Reforma’s roof at Y 61.47.

## Guided route on Aspire

Windows Chrome 159 ran the production build in headless mode with hardware WebGPU on the NVIDIA GeForce GTX 1660 Ti. Chrome reported the NVIDIA Turing adapter. The Balanced preset used a 988 × 617 color buffer for a 1440 × 900 viewport. Playwright connected through the Chrome DevTools Protocol. The game served both worlds from localhost. The benchmark used a fresh page with browser caching disabled and no screenshot capture. Startup, including both warm-up renders, took 49.38 seconds.

Open `/?guided=1&hud=0` and observe `window.game.status.guide`. During the 45-second route, collect the latest `game.intervals` value and `game.pilot.state.modern` on each animation callback. Mean fps is the sample count divided by the total sampled seconds. The HUD opacity was zero and the route ended at (70, 18, 873) over the lake in 1519.

| Segment | Samples | Mean fps | 95th percentile interval | Longest interval |
| --- | ---: | ---: | ---: | ---: |
| 1519 | 955 | 56.55 | 16.9 ms | 83.3 ms |
| 2026 | 1,685 | 59.96 | 16.8 ms | 33.3 ms |
| Whole tour | 2,640 | 58.68 | 16.8 ms | 83.3 ms |

The first destination callback at 11.91 seconds had a 16.7 ms interval. The return at 40.01 seconds took 16.6 ms. Of 44 intervals over 20 ms, 40 occurred in the first 4.5 seconds. The longest interval occurred 0.61 seconds into the flight. The single long interval in 2026 occurred three frames after the first switch. The final production checks logged no application console errors, WebGPU validation failures, page exceptions or device losses.

## Trailer take

For the second take, the same tab stayed open after the initial tour. In free flight, press **R**, allow about three seconds of live rendering, then press **G**. The HUD remained hidden. The browser recorded 2,700 samples and no interval above 20 ms. The two switch frames took 16.7 and 16.6 ms. Averages slightly above 60 reflect the sampled window and timestamp precision.

| Segment | Samples | Mean fps | 95th percentile interval | Longest interval |
| --- | ---: | ---: | ---: | ---: |
| 1519 | 1,014 | 60.05 | 16.8 ms | 18.1 ms |
| 2026 | 1,686 | 60.00 | 16.8 ms | 17.5 ms |
| Whole tour | 2,700 | 60.02 | 16.8 ms | 18.1 ms |

Both timed runs excluded video encoding. The host ran concurrent workloads and load varied between runs. These are browser frame intervals on Aspire at the stated resolution.

The production build passed with two Vite advisories about the shared Meshopt import and bundle size. All 618 tests passed with zero skips.
