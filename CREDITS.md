# Credits and reuse

The [MIT License](LICENSE) covers the original work by nim442. The third-party material below remains under its respective terms. For historical research, artistic choices and further links see [Art notes](art/REFERENCES.md).

## Land and water

**Mexico terrain data source: INEGI, Continental relief, 2016.** Fuente: INEGI, Relieve continental, 2016. We used [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) incorporating INEGI elevation data and USGS SRTM and GMTED2010. See the [INEGI terms of use](https://www.inegi.org.mx/inegi/terminos.html), [Tilezen attribution notes](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) and [tile checksums and reconstruction details](scripts/valley/README.md).

For this game, the authors interpolated missing or discontinuous terrain, shortened distances, exaggerated relief, adjusted the water level and invented the shoreline, islands and settlements. These changes and interpretations are by the game authors. INEGI has no role in producing or endorsing this reconstruction.

## Art

- [Poly Haven](https://polyhaven.com/license) textures, foliage and skies are CC0. The sky is [Kloofendal 38d Partly Cloudy Pure Sky](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky) by Greg Zaal and Jarod Guest. The [Island Tree 03](https://polyhaven.com/a/island_tree_03) leaf study informed the generated foliage. [Additional surface sources](scripts/materials/README.md) list the scans, creators and map processing.
- [MakeHuman Community](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) and [MPFB2](https://github.com/makehumancommunity/mpfb2/blob/3dd4b202ab5c2f1ac47e391d89302e0258ca3803/LICENSE.md) core data are CC0. [Character sources](art/mh/README.md) include individual URLs, versions, hashes and the distinction between data and software.
- [LivePBR](https://livepbr.com/textures/fair-natural-pore-human-skin/) provided the [skin height map](art/skin/Height.png) under [CC0](art/skin/LICENSE-CC0.txt).
- The cover image is a frame from the game.

## Type and software

Cinzel and Manrope are distributed through Fontsource under the SIL Open Font License 1.1. Keep the [Cinzel](notices/cinzel.txt) and [Manrope](notices/manrope.txt) notices with the font files. Code and tools use [gl-matrix](notices/gl-matrix.txt), [Three.js](notices/three.txt) and [meshoptimizer](notices/meshoptimizer.txt) under MIT licenses. The playable renderer uses WebGPU directly. Dependency versions and additional package licenses are recorded in [package-lock.json](package-lock.json).

## Tenochtitlan ⇄ CDMX

The 1519 world, Golden Eagle, flight model, WebGPU engine and original interface come from [CDMX Eagle by nim442](https://github.com/nim442/cdmx-eagle), distributed under the included MIT license. This edition adds a second era, a linked flight route, portals, new interface elements and synthesized sound.

The 2026 scene is an interpretation of Mexico City using extracts from Atlas CDMX. The year identifies the destination in the game. Survey dates and model accuracy vary.

- **Atlas CDMX** contributed 303 Hero V2 landmark models, their placements and the prepared city layers. The landmark geometry retains the terms of the Atlas CDMX source project. We decoded the Meshopt models, transformed them to the island frame and repacked them with vertex colors, normals, panel codes and available glTF materials. The game adds facade shading, simplified tree crowns, traffic, the flag and an aircraft.
- **Fuente INEGI**. Elevations and building heights derived from the 1.5 m and 5 m elevation products. See [Términos de libre uso de la información del INEGI](https://www.inegi.org.mx/inegi/terminos.html). The authors selected, scaled and simplified this information for gameplay. INEGI does not endorse this adaptation.
- **Gobierno de la Ciudad de México**. Cadastral information via [Datos Abiertos CDMX](https://datos.cdmx.gob.mx/) and Atlas CDMX.
- **Overture Maps Foundation** and its contributors. Building footprints and supplementary heights via Atlas CDMX. See [Overture Maps attribution and licenses](https://docs.overturemaps.org/attribution/).
- **© OpenStreetMap contributors**. Street, landscape and other map data via Atlas CDMX. [OpenStreetMap copyright and attribution](https://www.openstreetmap.org/copyright). OpenStreetMap data and ODbL-derived database layers remain available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

The conversion code in [scripts/modern.mjs](scripts/modern.mjs) documents the selection, projection, exclusions, triangulation, colors and packing. The urban fabric, landmark models and third-party data retain their source terms.
