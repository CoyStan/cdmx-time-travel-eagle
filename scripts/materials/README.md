# Extra surface maps

All eight scans are from [Poly Haven, CC0](https://polyhaven.com/license). Each material includes diffuse color, OpenGL tangent-space normals and an AO/roughness/metalness texture. These were compressed locally for the offline release. The renderer retains the red and green normal components, roughness and cavity. The hillside projections use an enlarged texture scale for ridges and scattered ground detail.

| Scan | Artist | Width |
| --- | --- | --- |
| [Aerial Rocks 04](https://polyhaven.com/a/aerial_rocks_04) | Rob Tuytel | 80 m |
| [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) | Amal Kumar | 90 m |
| [Gravel Ground 01](https://polyhaven.com/a/gravel_ground_01) | Rob Tuytel | 3 m |
| [Stacked Stone Wall](https://polyhaven.com/a/stacked_stone_wall) | Dimitrios Savva | 2 m |
| [Red Plaster Weathered](https://polyhaven.com/a/red_plaster_weathered) | Amal Kumar | 2 m |
| [Brown Mud Dry](https://polyhaven.com/a/brown_mud_dry) | Rob Tuytel | 1.3 m |
| [Brown Mud 02](https://polyhaven.com/a/brown_mud_02) | Rob Tuytel | 1.3 m |
| [Dark Rock 02](https://polyhaven.com/a/dark_rock_02) | Amal Kumar | 2 m |

The compiled textures are included with the game. To regenerate them from the project root, download the source data once and bake the set using Node.

```sh
node scripts/materials/source.mjs --maps aerial_rocks_04 rocky_terrain_02 gravel_ground_01 stacked_stone_wall red_plaster_weathered brown_mud_dry brown_mud_02 dark_rock_02
node scripts/materials/bake.mjs
```

Both the remote checksums and [this snapshot of SHA-256 checksums](manifest.sha256) are verified before packing. Source images stay in `output/sculpt/quarry`.
