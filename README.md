# Tenochtitlan ⇄ CDMX · 1519 / 2026

Take flight as a Golden Eagle above the canals of Tenochtitlan. Press **T**, right-click the sky or select the year to travel 507 years in either direction. A flight through a gold ring also gives you a burst of speed. The upper left indicator points toward the nearest undiscovered ring. Arrows show which way to turn and whether to climb or descend.

Choose **Vuelo guiado / Guided Rift Tour** for a 45-second trip from the canal to the Templo Mayor, Zócalo, Bellas Artes, Reforma and back to Lake Texcoco. Steer or press **G** to take control at any point. Add `?guided=1&hud=0` to the local URL for a clean capture. Press a key or click to unlock the synthesized soundscape. A fresh autoplay capture starts silently under Chrome's audio policy.

Use recent desktop Chrome with hardware acceleration and WebGPU. The native renderer loads roughly 303 MB of original art and flight data plus 14.73 MB for the new city. It submits both eras before opening the title screen. The default Balanced preset uses compact materials and a 610,000 pixel internal rendering budget. For the original full-resolution texture atlas and higher rendering budgets, launch with `?quality=high` or `?quality=ultra`. The graphics control in the flight guide can change the render budget during play.

Based on [CDMX Eagle by nim442](https://github.com/nim442/cdmx-eagle). See [credits and source terms](CREDITS.md) and [art notes](art/REFERENCES.md).

## First flight

Choose **Take flight**. Bank toward the open water with **A** and **D**. Hold **Shift** to skim, then pull back with **S** to clear the rooftops. Try catching a wall with **E** and jumping away with **Space**.

### Realistic flight

Select **Realistic** on the title screen or in the flight guide, or press **M** while flying. **Arcade** is the original handling and the default for new players. The game remembers your choice in this browser.

For a glide like the film, skim the canal, release **Shift** and pull back with **S**. Let the eagle rise with its wings spread. As it spends speed on the climb the nose will dip, even if you keep pulling back. Tap **Space** for a single wingbeat or hold it to sustain the climb. Push forward with **W** to turn height back into speed. A gentler chase camera follows the bank and opens up over the rooftops.

Both modes use the same flight dynamics across the two eras. In 1519, try the original wall, boat and water moves. In 2026, an automatic pull-up keeps your wings clear of buildings.

| Action | Keys |
| --- | --- |
| Change era | T, right-click, year button or fly through a ring |
| Toggle sound | U |
| Look around | Middle-drag |
| Switch between Arcade and Realistic | M |
| Bank left or right | A / D |
| Climb or dive | S / W |
| Skim, tuck or grab | Shift, E |
| Flap or jump | Space |
| Brake or reverse a slide | Q, or E + Q |
| Slow time | Z |
| Restart, choose a flight or see the guide | R, Esc, Tab |
| Guided flight, photo mode or hide instruments | G, V, H |

## Run from source

Use Node.js 22.12 or newer and npm. The built game art is checked in. A normal build requires no Blender installation or asset downloads from third parties.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. For a production build and a local preview, run `npm run build` followed by `npm run preview`. The web build uses relative URLs so you can serve the contents of `dist/` under a subdirectory on any HTTPS host. Serve the binary packs as ordinary static files.

Run `npm test` to check the game logic. The full suite needs a C++ compiler. Use `node --test test/rift.test.js` for the portal, city alignment, tour and collision tests alone.

## Building the 2026 scene

Both city files are checked in. To regenerate them, run `node scripts/modern.mjs /path/to/atlas-checkout` from the project root. The converter reads landmark models from `web/public/models`, tree placements from `web/public/data/v3/trees.bin`, and `raw/v3_buildings/detail.jsonl` and `raw/base.jsonl`. The converter writes only to `public/modern`.

The Templo Mayor anchor maps to (0, -49) in the original horizontal plane. South increases X and west increases Z, with a 0.062 radian rotation to follow the canal. Distances and heights use 0.245 world units per metre. This aligns the central landmarks with the original artistic reconstruction. The shore and distant districts are approximate. The building selection favors larger footprints and tall structures around the flight corridor, with a northern extension to the Basílica.

The pack stores 16-byte vertices, triangle indices and conservative roof boxes. Meshopt compression precedes gzip. Each of the 60 landmarks has a local 16-bit range on each axis. The pack preserves linear vertex color, octahedrally encoded smooth normals, the signed `_PANEL` code and the model’s glTF material when supplied. The surrounding buildings and streets retain their compact city coordinates.

Both eras share the WebGPU camera, sun, sky, depth buffer, atmospheric lighting and temporal resolve. The city shader uses GGX specular highlights, procedural surface detail and a pair of moving shadow maps blended into a valley shadow. A top-down height map estimates occlusion at street level. At startup the renderer captures three local cubemaps from the packed streets around Bellas Artes, Reforma and Museo Soumaya. Glass and metal combine filtered district reflections with the live sky. The captures exclude moving objects.

See the [before and after comparison](qa_v2/before_after.jpg) and [flight measurements](qa_v2/README.md).

An era change resets temporal history. The collision grid resolves any overlap before the first frame and eases the rest of the climb over a 0.6 second grace interval.

## Inside the game

- [Game entry point](src/native/game.js) and [renderer](src/native/engine.js) use WebGPU and WGSL.
- [City](scripts/scenery/), [character](scripts/people/), [eagle](scripts/raptor/), [terrain](scripts/valley/) and [lighting](scripts/lights/) tools build the world. They include experimental studies and offline tools with their own dependencies.
- [Runtime assets](public/), [source art](art/) and [Blender study](art/Waterfront.blend) are included. Some source importers need the public data and versions listed in their notes.
- [The prompts](prompts/) show how the project evolved. Other cities mentioned there are separate experiments.

## License

The original project is released under the [MIT License](LICENSE). Third-party materials retain [their own licenses and attribution requirements](CREDITS.md). The city compresses distances and invents details for flight. It is an artistic reconstruction.

