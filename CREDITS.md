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

