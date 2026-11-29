// UPFALL — every tuning number and every block kind in one place.
// Units: one block = one world unit. The world is twice as tall as it is wide because
// it holds two sides: the ground world below and the upside-down island above it.

/** Fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** Voxel world dimensions (x, y, z). */
export const WORLD = { sx: 96, sy: 96, sz: 96 };
/** Chunk edge length; chunks are meshed independently so an edit costs little. */
export const CHUNK = 16;
/** Eye height above the feet. */
export const EYE = 1.62;
/** How far a block can be mined or placed from the eye. */
export const REACH = 6.2;
/** Seconds for one full day cycle. */
export const DAY_LENGTH = 240;
/** Where the day starts: 0 is midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset. */
export const START_TIME = 0.34;
export const BEST_KEY = 'upfall-best';

export const AIR = 0;
export const SUNGRASS = 1;
export const UMBRA = 2;
export const BASALT = 3;
export const EMBERLOG = 4;
export const LEAFWEAVE = 5;
export const DUNESAND = 6;
export const GLOWSHARD = 7;
export const CLOUDBLOCK = 8;
export const WATER = 9;
export const BEDROCK = 10;
export const EMBERLEAF = 11;
export const GLOWNODE = 12;
export const GLOOM = 13;

/** Atlas tile indices, laid out 8 per row. */
export const T = {
  grassTop: 0, grassSide: 1, umbra: 2, basalt: 3, emberSide: 4, emberTop: 5, leafweave: 6, sand: 7,
  glowshard: 8, cloud: 9, water: 10, bedrock: 11, emberleaf: 12, glownode: 13, gloom: 14,
  crack0: 15, crack1: 16, crack2: 17, crack3: 18,
};

/**
 * Block kinds. `hard` is seconds of holding the mouse to mine it; `emissive` brightens its
 * baked face colour so Glowshard and Emberleaf glow through the dark.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, opaque: false, hard: 0, tiles: null },
  { name: 'Sungrass', solid: true, opaque: true, hard: 0.34, tiles: { top: T.grassTop, side: T.grassSide, bottom: T.umbra } },
  { name: 'Umbra Dirt', solid: true, opaque: true, hard: 0.36, tiles: { top: T.umbra, side: T.umbra, bottom: T.umbra } },
  { name: 'Basalt Stone', solid: true, opaque: true, hard: 0.62, tiles: { top: T.basalt, side: T.basalt, bottom: T.basalt } },
  { name: 'Emberwood Log', solid: true, opaque: true, hard: 0.7, tiles: { top: T.emberTop, side: T.emberSide, bottom: T.emberTop } },
  { name: 'Leafweave', solid: true, opaque: true, hard: 0.24, tiles: { top: T.leafweave, side: T.leafweave, bottom: T.leafweave } },
  { name: 'Dune Sand', solid: true, opaque: true, hard: 0.3, tiles: { top: T.sand, side: T.sand, bottom: T.sand } },
  { name: 'Glowshard', solid: true, opaque: true, hard: 0.85, emissive: 1, tiles: { top: T.glowshard, side: T.glowshard, bottom: T.glowshard } },
  { name: 'Cloudblock', solid: true, opaque: true, hard: 0.2, emissive: 0.5, tiles: { top: T.cloud, side: T.cloud, bottom: T.cloud } },
  { name: 'Pondwater', solid: false, opaque: false, liquid: true, hard: 0, tiles: { top: T.water, side: T.water, bottom: T.water } },
  { name: 'Underrock', solid: true, opaque: true, hard: Infinity, tiles: { top: T.bedrock, side: T.bedrock, bottom: T.bedrock } },
  { name: 'Emberleaf', solid: true, opaque: true, hard: 0.22, emissive: 0.55, tiles: { top: T.emberleaf, side: T.emberleaf, bottom: T.emberleaf } },
  { name: 'Dawnshard', solid: true, opaque: true, hard: 0.95, emissive: 1.35, tiles: { top: T.glownode, side: T.glownode, bottom: T.glownode } },
  { name: 'Gloom', solid: false, opaque: false, hazard: true, hard: 0, tiles: { top: T.gloom, side: T.gloom, bottom: T.gloom } },
];

/** Hotbar order (keys 1-8, mouse wheel). */
export const HOTBAR = [SUNGRASS, UMBRA, BASALT, EMBERLOG, LEAFWEAVE, DUNESAND, GLOWSHARD, CLOUDBLOCK];

/** How many Dawnshards the tower beacon needs. */
export const SHARD_GOAL = 6;

export const PLAYER = {
  half: 0.32,
  height: 1.72,
  walk: 4.7,
  sprint: 7.6,
  accel: 34,
  jump: 8.2,
  gravity: 25,
  terminal: 42,
  waterDrag: 0.55,
  spawnX: 48,
  spawnZ: 48,
};
