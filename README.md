# CDMX Eagle

Fly over an imagined Tenochtitlan in 1519. Skim the main canal, thread the alleys and launch off a wall with your talons. Pull up above the temples to see the lake and the mountains beyond the city.

[**Play in your browser**](https://nim442.github.io/cdmx-eagle/) · [Design prompts](prompts/) · [120 fps film recipe](capture/) · [Art and historical references](art/REFERENCES.md) · [Credits](CREDITS.md)

[![An eagle flying low down the main canal in Tenochtitlan](docs/canal.jpg)](https://nim442.github.io/cdmx-eagle/)

Use a recent desktop Chrome with hardware acceleration and WebGPU. The first visit downloads about 305 MB of city geometry, lighting and art. The opening screen shows download progress while the renderer prepares the first view. There is no audio.

Macs use the compact material shader from the flight film. It keeps the city, controls and flight physics intact while reducing the load on the Metal shader compiler. If graphics startup fails, try [compatibility mode](https://nim442.github.io/cdmx-eagle/?materials=portable). The game can restart once after a graphics interruption. If that fails, use the retry button or expand **Technical details** to see the error.

## First flight

Choose **Take flight**. Bank toward the open water with **A** and **D**. Hold **Shift** to skim, then pull back with **S** to clear the rooftops. Try catching a wall with **E** and jumping away with **Space**.

### [Try Realistic flight](https://nim442.github.io/cdmx-eagle/?flight=realistic)

Select **Realistic** on the title screen or in the flight guide, or press **M** while flying. **Arcade** is the original handling and the default for new players. The game remembers your choice in this browser.

For a glide like the film, skim the canal, release **Shift** and pull back with **S**. Let the eagle rise with its wings spread. As it spends speed on the climb the nose will dip, even if you keep pulling back. Tap **Space** for a single wingbeat or hold it to sustain the climb. Push forward with **W** to turn height back into speed. A gentler chase camera follows the bank and opens up over the rooftops.

The film uses a scripted path. Here you fly the route yourself. Both modes share the city's wind, close-quarters assists and contact moves.

| Action | Keys |
| --- | --- |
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

Run `npm test` to check the game logic. Run `npm run live` for the self-contained HTML version. [Build notes](BUILD.md) include the reference checksum and a daylight option.

## Inside the game

- [Game entry point](src/native/game.js) and [renderer](src/native/engine.js) use WebGPU and WGSL.
- [City](scripts/scenery/), [character](scripts/people/), [eagle](scripts/raptor/), [terrain](scripts/valley/) and [lighting](scripts/lights/) tools build the world. They include experimental studies and offline tools with their own dependencies.
- [Runtime assets](public/), [source art](art/) and [Blender study](art/Waterfront.blend) are included. Some source importers need the public data and versions listed in their notes.
- [The prompts](prompts/) show how the project evolved. Other cities mentioned there are separate experiments.

## License

The original project is released under the [MIT License](LICENSE). Third-party materials retain [their own licenses and attribution requirements](CREDITS.md). The city compresses distances and invents details for flight. It is an artistic reconstruction.

