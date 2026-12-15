# Character art sources

Game development uses a subset of the [MakeHuman Community's CC0 core assets](https://www.makehumancommunity.org/about/license.html). Mesh hm08, joint cubes, game rig weights and morph targets come from [MPFB2](https://github.com/makehumancommunity/mpfb2/tree/3dd4b202ab5c2f1ac47e391d89302e0258ca3803/src/mpfb/data). The exact downloads are listed in [sources.txt](sources.txt). The hair, eye, brow and skin maps and fitting tables come from the [CC0 system pack](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). Its SHA-256 is b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107. The subset is included locally. To restore it from that archive use `python3 scripts/people/sources.py PATH_TO_ZIP`. No MakeHuman or MPFB program code is bundled. See the [CC0 1.0 dedication](https://creativecommons.org/publicdomain/zero/1.0/).

The original fitted hairstyles remain in the authoring folder for comparison. The current game generates its own hair via [scalp.mjs](../../scripts/people/scalp.mjs), [groom.mjs](../../scripts/people/groom.mjs) and [filaments.mjs](../../scripts/people/filaments.mjs).

The names of source files reflect their publisher's categories. This game combines shapes and newly authored garments to create fictional individuals. It makes no claim that those categories identify historical Mexica people. The dimensions, hairstyles, colours and specific patterns are artistic interpretations.

## Faces in the direct WebGPU cast

[MPFB2's license](https://github.com/makehumancommunity/mpfb2/blob/3dd4b202ab5c2f1ac47e391d89302e0258ca3803/LICENSE.md) dedicates the data to CC0. The [individual URLs and git IDs](portrait-sources.txt) identify the 116 additional target files in `portrait.bin.gz`. This stores the signed displacements in a compact table. `node scripts/people/morph-source.mjs` obtains and checks the remote data for a fresh import. A normal build uses the included table. Expressions are reconstructed before simplification, and the game interpolates the strongest six position and normal differences per sample.

The pore map [../skin/Height.png](../skin/Height.png) comes from [LivePBR](https://livepbr.com/textures/fair-natural-pore-human-skin/), [CC0](../skin/LICENSE-CC0.txt), [1K source archive](https://cdn.livepbr.com/recipes/fair-natural-pore-human-skin/fair-natural-pore-human-skin_1k_pbr.zip) SHA-256 `3f19a7eaa791f8af87f4ce589511ac2d9dcba7b67d8b14b30989ec30783d7711`. Used as a height field under the drawn skin folds, pigment and roughness of `scripts/people/dermis.mjs`.

