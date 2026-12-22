# Flight checks

These images come from the production build in hardware-accelerated Windows Chrome on Aspire. The browser used a dedicated profile, the NVIDIA GPU and native WebGPU. Playwright connected over Chrome DevTools Protocol. The viewport was 1440 × 900 at device scale 1. The Balanced preset uses temporal antialiasing and scales its internal render target to fit a 610,000 pixel budget.

## Reproduce the views

1. Serve the build on localhost with `npm run preview`. Wait for the title, then try both era previews and return to 1519.
2. Choose **Vuelo guiado / Guided Rift Tour**. The first second frames the canal. The first ring crosses the flight path at 11.9 seconds. The guide flies over the Zócalo around 13.3 seconds, passes the Palacio de Bellas Artes ring at 18.5 seconds and enters the Reforma towers around 34.3 seconds. It returns to the lake at 40 seconds and hands over control at 45 seconds.
3. For footage, start a fresh page at `/?guided=1&hud=0`. Start recording when `window.game?.status?.guide` becomes true. End when it becomes false. The interactive title and loading phase are outside the timed route.

| Capture | View |
| --- | --- |
| [01](01_title_screen.png) | Title, era preview, handling and launch controls |
| [02](02_1519_tenochtitlan_canal.png) | Golden Eagle approaching Templo Mayor |
| [03](03_time_rift_transition.png) | The first portal, shockwave and discovery |
| [04](04_2026_zocalo_bellas_artes.png) | Zócalo and Catedral with Torre Latinoamericana in the distance |
| [05](05_2026_reforma_skyline.png) | Reforma tower corridor |
| [06](06_portal_ring_hud.png) | Portal above Bellas Artes and the first discovery recorded |

## Test coverage

The automated tests in [rift.test.js](../test/rift.test.js) check the ruins and canal anchors, landmark count, the 37 m Museo Jumex, free-air momentum, the 140 ms slowdown, wing clearance, grace interval, six swept portal planes in both directions, repeat discovery, tour timing at 24, 60 and 144 Hz, all 60 landmark bounds and every guided city position at 60 Hz.

The browser checks exercise T, right-click, the year button, steering and flapping, audio mute, photo mode, HUD visibility, flight mode and a second portal. For a repeatable low-altitude collision check, reset the eagle at world coordinates (344, 7, 1037), switch into 2026 and compare the first destination altitude with Torre Reforma's roof at 61.47 world units. Test coordinates use the same scale as the original island.

## Measured performance

The HUD-free tour started from a fresh page with the browser cache disabled. The 1440 × 900 viewport used a 988 × 617 internal color buffer. Chrome reported an NVIDIA GeForce GTX 1660 Ti through the Windows graphics stack. Initial loading and shader compilation took 46.1 seconds on the local test server. The timed flight began after both scenes had rendered.

The game recorded the interval between animation callbacks and the destination era for each frame. Each average is the number of frames divided by their accumulated duration.

| Segment | Frames | Mean fps | 95th percentile | Longest interval |
| --- | ---: | ---: | ---: | ---: |
| 1519 | 997 | 59.05 | 16.8 ms | 50.1 ms |
| 2026 | 1,686 | 60.00 | 16.8 ms | 17.7 ms |
| Whole tour | 2,683 | 59.64 | 16.8 ms | 50.1 ms |

All eleven intervals over 20 ms occurred in the first 2.01 seconds. The 1519 to 2026 frame interval was 16.6 ms at 11.90 seconds. The return interval was 15.6 ms at 40.00 seconds. The HUD had zero opacity and the flight ended at (70, 18, 873) in 1519. The flight and WebGPU error lists were empty.

## Manual switches and gates

Two sets of twelve T presses were sent about 715 ms apart during free flight. A capture-phase listener timed the key event through the next game frame submission and then awaited `device.queue.onSubmittedWorkDone()`. The first run submitted the destination frame in 4.7 to 34.3 ms. GPU completion callbacks took 18.7 to 84.1 ms. The second run submitted in 3.5 to 25.5 ms with GPU completion callbacks in 13.1 to 58.6 ms. Long callbacks occurred on returns to 1519. These are browser timings. They cannot establish the moment pixels reached the display or guarantee sub-50 ms presentation on every jump.

An additional pass initialized the eagle seven world units before each gate along its normal, at speed 25. All six crossings switched eras and the discovery counter reached 6/6. The tower test placed the bird at Y 64.79 by the first sample after switching. Chrome logged a warning about a zero-instance foot contact draw in the remote lake test. It reported no validation errors, page exceptions or device losses. The build emitted Vite advisories about the shared Meshopt decoder import and the size of the engine bundle.
