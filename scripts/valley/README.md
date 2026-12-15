# Valley compilation

Run from the game root. The playable [valley](../../public/art/valley.bin.gz) is already built. These commands reproduce it from the source elevations.

```sh
node scripts/valley/fetch.mjs
python3 scripts/valley/build.py --trial
node scripts/valley/check.mjs --trial
```

The Python build uses NumPy, SciPy and Pillow. The fetcher caches 100 Terrarium PNG tiles in `output/sculpt/relief`. The compiler checks their SHA-256 digests against [the manifest](tiles.sha256). Trial output is written under `output/sculpt/trial`. Omit `--trial` on the last two commands to rebuild the playable file. No part of the game requests a map or other external data.

## Source and changes

Mexico terrain data source: INEGI, Continental relief, 2016. See [INEGI terms of use](https://www.inegi.org.mx/inegi/terminos.html). Distributed through [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), also using USGS SRTM and GMTED2010. See [Tilezen's data and attribution notes](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). All in-game transformations, edits, interpretations and errors are the game's own. INEGI has no role in the game or the reconstruction.

The source is modern. A small rectangular height discontinuity in the tiles is filled from the boundary using a harmonic interpolation. Distances from the precinct contract with radius and vary from about 32% of real scale to about 8% in the far mountains. Vertical relief has a separate scale, exaggerated at long range. The polar mesh has 3,072 sectors in 385 rings. The game derives normals, sunlight visibility, landings, neighborhoods and forest footings from that surface. The separate city, canals and artificial banks are authored for flight.

The [shoreline](shores.py), islets, towns and ecology are invented for the scene. I used [Raúl Montero Quispe's basin map hosted by Yale](https://mavcor.yale.edu/sites/default/files/2024-02/valley_of_mexico_circa_1519_-iib.pdf) and [the UNAM maps of the valley](https://nahuatl.historicas.unam.mx/index.php/ecn/article/download/78228/69183/230858#page=6) for general orientation. The [embankment and waterworks](https://arqueologiamexicana.mx/mexico-antiguo/elementos-hidraulicos-en-el-lago-de-mexico-texcoco-en-el-posclasico), [two beds in the conduit](https://centrohistorico.cdmx.gob.mx/storage/app/media/Km%20cero/KmCero183_Abril2024.pdf#page=15) and [southern approach](https://arqueologiamexicana.mx/mexico-antiguo/el-jardin-de-ltztapalapa) inform the western water supply and the branching causeways. No reference plate is distributed with the game.
