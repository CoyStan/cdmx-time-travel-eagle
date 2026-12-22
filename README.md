# CDMX Time-Travel Eagle

[Play in your browser](https://coystan.github.io/cdmx-time-travel-eagle/) with WebGPU enabled in desktop Chrome or Edge.

Fly as a Golden Eagle over the canals of **1519 Tenochtitlan**. Press **T** mid-flight to jump instantly across 500 years to **2026 Mexico City**. Press it again to return, or fly through any of six glowing Time Gates to change eras. For a guided first flight, press **G**.

| 1519 · Tenochtitlan | 2026 · Mexico City |
| --- | --- |
| ![Flight over the canals](docs/tenochtitlan-1519.png) | ![Flight over central Mexico City](docs/cdmx-2026.png) |

## Controls

| Key | Action |
| --- | --- |
| W / S | Dive / climb |
| A / D | Bank left / right |
| Space | Flap or jump |
| Shift | Skim or tuck |
| E | Grab a surface |
| Q | Brake |
| Z | Slow time |
| T | Time travel between 1519 and 2026 |
| M | Switch between Arcade and Realistic flight |
| G | Start the guided Time-Rift Tour |
| U | Toggle audio |
| V | Toggle photo mode |
| H | Hide or show the HUD |

## Run locally

With Node.js 22 installed, run `npm ci` and then `npm run dev`. Open the local URL printed by Vite. Use `npm run build` for a production build.

## Credits

Based on [nim442/cdmx-eagle](https://github.com/nim442/cdmx-eagle), released under the [MIT License](LICENSE).

The modern city uses open data from INEGI, Overture Maps, OpenStreetMap contributors and Atlas CDMX. See [credits and data licenses](CREDITS.md) and [third-party notices](notices/).
