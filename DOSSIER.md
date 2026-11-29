# UPFALL

A voxel sandbox with two sides. Mine a sunlit meadow, find six Dawnshards, and press **F** — you fall up, the camera rolls over, and you land on the underside of the island hanging overhead. The whole world is upside down there, and it still answers to your pick.

## The twist

Gravity is a switch, not a constant. The world is a single volume with a ground world below and an upside-down island floating above it. Each side is fully playable:

- **Groundside** — rolling Sungrass hills, a pond, Emberwood trees, and a tower with an arch. Gravity pulls down.
- **Skyside** — the island's underside: hanging terrain, stalactite roots, inverted Emberwood trees, and a hanging garden. Gravity pulls up.

Pressing **F** reverses the player's gravity. The player falls up against the island's lowest blocks, lands on them, and the camera rolls 180° over half a second so their "floor" is what was the sky. Mining, building, jumping and collision all use the current gravity direction, so on Skyside you dig upward into the island and place blocks that hang below you. Flip again and you fall home.

This changes what a build is: a tower on Groundside is a pit on Skyside, and a safe path on one side can leave nothing to stand on when you turn over. The six Dawnshards are split between the two worlds, so the twist is the route, not a gimmick.

## Goal, failure, restart

- **Goal:** find all six **Dawnshards** — three buried under the ground world, three inside the island — and carry them back to the tower. When the last one is mined, the tower's beacon lights with Glowshard and the run is won. Time is the score and the best time is kept in local storage.
- **Failure:** touching **Gloom**, the dark hazard pool in the hollow east of spawn, ends the run; so does floating off the island's edge into the empty sky.
- **Restart:** click the end screen or press **R** for a fresh world and a fresh clock.

## Controls

| Input | Action |
| --- | --- |
| Mouse | Look (pointer lock) |
| W A S D | Walk (relative to the view, including when upside down) |
| Space | Jump, against the current gravity |
| Shift | Sprint |
| Left click (hold) | Mine the targeted block; cracks grow and debris flies |
| Right click | Place the selected block against the clicked face |
| 1–8 / mouse wheel | Choose a hotbar block |
| F | Flip gravity |
| Esc | Pause (click to resume) |
| R | Restart |

## Blocks

All eight hotbar blocks are original, with procedural textures painted in code:

| Block | Look | Notes |
| --- | --- | --- |
| Sungrass | green turf with a ragged soil fringe | the ground's skin |
| Umbra Dirt | purple-brown soil with grit and roots | |
| Basalt Stone | blue-grey strata and pits | the sturdy builder |
| Emberwood Log | dark bark with glowing seams, ringed end grain | trees and beams |
| Leafweave | two-tone woven leaves | roofs, vines, the island crust |
| Dune Sand | warm rippled sand | lake shores |
| Glowshard | bright teal crystal | emissive, lights the beacon |
| Cloudblock | soft white cloud | piles up airy platforms |

Plus Emberleaf (orange canopy), Dawnshard (the collectible node), Pondwater (translucent) and Gloom (the hazard). Underrock is the unbreakable world floor.

## Tech

Vanilla JavaScript ES modules and raw WebGL 1 — no engine, no library, no CDN, no build step, no network requests. The game is static files under `game/` and runs from any static server.

- **World** (`game/src/world.js`) — a 96×96×96 voxel volume. Seeded value/fractal noise builds the hills, lake basin and island; the demo tower, hanging garden, Emberwood trees (upright and inverted), Gloom hollow and the six shards are placed deterministically.
- **Meshing** (`game/src/mesher.js`) — per-chunk (16³) face culling: only faces that border air, water or gloom are emitted. Editing a block wakes only that chunk and its neighbours, which are rebuilt a few per frame.
- **Rendering** (`game/src/renderer.js`, `game/src/gl.js`) — one atlas texture, directional sun plus ambient, distance fog, frustum-culled opaque chunks, a translucent water pass, mining crack overlay, target outline and debris. A full-screen sky shader draws the day cycle: moving sun with a glow, gradient sky, stars at night. Blocky cloud puffs drift overhead.
- **Textures** (`game/src/textures.js`) — every tile is painted pixel-by-pixel into a 256×128 canvas from seeded painters (speckles, grain, strata, facets, woven leaf), then uploaded as one texture.
- **Player** (`game/src/player.js`) — a box collided axis-by-axis against voxels in small strides, with gravity of either sign, water drag and a DDA block raycast for targeting.
- **Audio** (`game/src/audio.js`) — all WebAudio synthesis: a filtered-noise wind bed, mining ticks that rise with hardness, a wooden thock on place, a whoosh and chime on flip, shard arpeggio, win chord and loss fall. Audio starts on the first click or keypress.
- **HUD** (`game/src/hud.js`, `game/index.html`) — painted hotbar icons, Dawnshard counter, clock, Groundside/Skyside pill, help panel, mining bar and title/end screens.

## Screenshots

The `?shot=` mechanism in `game/src/shots.js` stages a scene without pointer lock, using the real world and renderer, and sets `window.__shotReady` after three painted frames:

- `?shot=overview` — high, wide view showing the ground world and the island above it in one frame.
- `?shot=ground` — eye level in the meadow with the tower, the island above, and a dug hollow plus a built arch in the foreground.
- `?shot=sky` — standing on the island's underside with gravity flipped and the camera rolled 180°, looking along the hanging garden.
- `?shot=sunset` — the golden-hour view from the east, sun low over the tower and island silhouette.

These were rendered from the game's own code in headless Chromium: `node serve.ts` served `game/` on localhost, a playwright-core script opened each scene at 1280×720, waited for `window.__shotReady`, and saved the canvas as a JPEG. No editing, compositing or borrowed imagery.
