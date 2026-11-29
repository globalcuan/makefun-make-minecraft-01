// The two-sided voxel world. Generation makes a rolling ground world with a lake,
// Emberwood trees and a sunken gloom hollow, and above it an island whose underside is
// a second, fully mineable landscape: hanging terrain, inverted trees and a garden.
// Two scripted builds (a tower with an arch on the ground, a hanging garden on the island)
// are placed at fixed points so the spawn view shows what building is for.
import {
  AIR, BASALT, BEDROCK, BLOCKS, CHUNK, DUNESAND, EMBERLEAF, EMBERLOG, GLOOM, GLOWNODE,
  GLOWSHARD, LEAFWEAVE, SUNGRASS, UMBRA, WATER, WORLD,
} from './config.js';
import { fbm, hash2 } from './random.js';

const { sx, sy, sz } = WORLD;

/** Island geometry, shared so the renderer and shots can frame it. */
export const ISLAND = { x: 45, z: 30, radius: 22, top: 52 };

export function createWorld(seed) {
  const cells = new Uint8Array(sx * sy * sz);
  const islandBottom = new Int16Array(sx * sz).fill(-1);
  const heights = new Int16Array(sx * sz);
  const dirty = new Set();
  const state = { seed, shards: [], tower: null, garden: null, spawn: { x: 0, y: 0, z: 0 }, pond: null, gloom: null };

  const index = (x, y, z) => (y * sz + z) * sx + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;
  const get = (x, y, z) => (inside(x, y, z) ? cells[index(x, y, z)] : AIR);
  const solid = (x, y, z) => BLOCKS[get(x, y, z)].solid;

  function mark(x, y, z) {
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const cz = Math.floor(z / CHUNK);
    dirty.add(`${cx},${cy},${cz}`);
    for (const [dx, dy, dz] of [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (inside(nx, ny, nz)) dirty.add(`${Math.floor(nx / CHUNK)},${Math.floor(ny / CHUNK)},${Math.floor(nz / CHUNK)}`);
    }
  }

  function set(x, y, z, id) {
    if (!inside(x, y, z)) return;
    cells[index(x, y, z)] = id;
    mark(x, y, z);
  }

  /** Set without waking the mesher (used during initial generation). */
  function put(x, y, z, id) {
    if (inside(x, y, z)) cells[index(x, y, z)] = id;
  }

  const hIndex = (x, z) => z * sx + x;
  const heightAt = (x, z) => heights[hIndex(
    Math.max(0, Math.min(sx - 1, Math.floor(x))),
    Math.max(0, Math.min(sz - 1, Math.floor(z))),
  )];

  function buildTerrain() {
    const spawnX = 48;
    const spawnZ = 48;
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        const rolling = fbm(seed + 11, x * 0.028, z * 0.028, 4);
        const detail = fbm(seed + 29, x * 0.11, z * 0.11, 2);
        const crest = fbm(seed + 47, x * 0.014, z * 0.014, 3);
        let h = 22 + (rolling - 0.5) * 12 + (detail - 0.5) * 2.4 + Math.max(0, crest - 0.58) * 24;
        // A soft meadow bowl at spawn.
        const ds = Math.hypot(x - spawnX, z - spawnZ);
        if (ds < 11) h = h * (ds / 11) + 23 * (1 - ds / 11) + (ds < 5 ? 0 : 0);
        heights[hIndex(x, z)] = Math.round(h);
      }
    }
    // Lake basin west of spawn.
    const pond = { x: 28, z: 61, radius: 10.5, level: 0 };
    const edgeHeight = heightAt(pond.x + pond.radius + 2, pond.z);
    pond.level = Math.round(Math.min(edgeHeight, heightAt(pond.x, pond.z + pond.radius + 2)) - 1);
    for (let z = -14; z <= 14; z += 1) {
      for (let x = -14; x <= 14; x += 1) {
        const px = pond.x + x;
        const pz = pond.z + z;
        if (px < 0 || pz < 0 || px >= sx || pz >= sz) continue;
        const d = Math.hypot(x, z) / pond.radius + (fbm(seed + 61, px * 0.18, pz * 0.18, 2) - 0.5) * 0.35;
        if (d >= 1) continue;
        const depth = Math.round((1 - d * d) * 4) + 1;
        heights[hIndex(px, pz)] = pond.level - depth;
      }
    }
    state.pond = pond;

    // Fill columns.
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        const h = heights[hIndex(x, z)];
        const nearWater = Math.hypot(x - pond.x, z - pond.z) < pond.radius + 2.5;
        const sandEdge = nearWater && h >= pond.level - 1;
        for (let y = 0; y <= h; y += 1) {
          let id = BASALT;
          if (y === 0) id = BEDROCK;
          else if (y === h) id = sandEdge ? DUNESAND : SUNGRASS;
          else if (y === h - 1 && sandEdge) id = DUNESAND;
          else if (y >= h - 3) id = UMBRA;
          put(x, y, z, id);
        }
        if (h < pond.level) for (let y = h + 1; y <= pond.level; y += 1) put(x, y, z, WATER);
        // A few sand shelves at the water line.
        if (nearWater && h === pond.level) put(x, h, z, DUNESAND);
      }
    }
    // Boulder clusters on the meadow.
    for (let i = 0; i < 22; i += 1) {
      const bx = 6 + Math.floor(hash2(seed + 71, i, 1) * (sx - 12));
      const bz = 6 + Math.floor(hash2(seed + 71, i, 2) * (sz - 12));
      if (Math.hypot(bx - 48, bz - 48) < 8 || Math.hypot(bx - pond.x, bz - pond.z) < pond.radius + 2) continue;
      const h = heightAt(bx, bz);
      const r = 1 + Math.floor(hash2(seed + 72, i, 3) * 2);
      for (let dz = -r; dz <= r; dz += 1) for (let dx = -r; dx <= r; dx += 1) {
        if (dx * dx + dz * dz > r * r) continue;
        put(bx + dx, h + 1, bz + dz, BASALT);
        if (hash2(seed + 73, bx + dx, bz + dz) > 0.5) put(bx + dx, h + 2, bz + dz, BASALT);
      }
    }
  }

  /** A sunken pool of Gloom on the ground side: the fall hazard. */
  function buildGloomHollow(x, z) {
    const h = heightAt(x, z);
    for (let dz = -5; dz <= 5; dz += 1) for (let dx = -5; dx <= 5; dx += 1) {
      const d = Math.hypot(dx, dz);
      if (d > 5) continue;
      const depth = Math.round((1 - d / 5) * 5);
      for (let y = h - depth + 1; y <= h + 2; y += 1) put(x + dx, y, z + dz, AIR);
      put(x + dx, h - depth, z + dz, d < 3.6 ? GLOOM : BASALT);
      for (let y = h - depth; y <= h; y += 1) {
        if (d > 4.2 && get(x + dx, y, z + dz) === AIR) put(x + dx, y, z + dz, d > 4.8 ? UMBRA : BASALT);
      }
    }
    heights[hIndex(x, z)] = h - 3;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      set(Math.round(x + Math.cos(a) * 6), heightAt(x + Math.round(Math.cos(a) * 6), z + Math.round(Math.sin(a) * 6)) + 1, Math.round(z + Math.sin(a) * 6), GLOWSHARD);
    }
  }

  function buildTree(x, z, upward) {
    const base = upward ? heightAt(x, z) + 1 : islandBottom[hIndex(x, z)] - 1;
    if (base < 2 || base > sy - 2) return;
    const dir = upward ? 1 : -1;
    const tall = 4 + Math.floor(hash2(seed + 83, x, z) * 3);
    for (let i = 0; i < tall; i += 1) put(x, base + i * dir, z, EMBERLOG);
    const crown = base + tall * dir;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const d = Math.abs(dx) + Math.abs(dz) + Math.abs(dy) * 0.8;
          if (d > 3.1 + hash2(seed + 84, x + dx + dy, z + dz) * 0.9) continue;
          const yy = crown + dy * dir;
          if (get(x + dx, yy, z + dz) === AIR) put(x + dx, yy, z + dz, EMBERLEAF);
        }
      }
    }
    // A glowing knot where the trunk splits.
    if (hash2(seed + 85, x, z) > 0.45) put(x, crown - dir, z, EMBERLOG);
  }

  function plantGroundTrees() {
    let planted = 0;
    for (let attempt = 0; attempt < 260 && planted < 16; attempt += 1) {
      const x = 4 + Math.floor(hash2(seed + 91, attempt, 1) * (sx - 8));
      const z = 4 + Math.floor(hash2(seed + 91, attempt, 2) * (sz - 8));
      if (Math.hypot(x - 48, z - 48) < 12) continue;
      if (Math.hypot(x - state.pond.x, z - state.pond.z) < state.pond.radius + 3) continue;
      if (state.tower && Math.hypot(x - state.tower.x, z - state.tower.z) < 8) continue;
      if (Math.hypot(x - state.gloom.x, z - state.gloom.z) < 8) continue;
      const h = heightAt(x, z);
      if (get(x, h, z) !== SUNGRASS || get(x, h + 1, z) !== AIR) continue;
      // Reject steep ground.
      if (Math.abs(heightAt(x + 2, z) - h) > 2 || Math.abs(heightAt(x, z + 2) - h) > 2) continue;
      buildTree(x, z, true);
      planted += 1;
    }
  }

  /** The floating island: a meadow on top and hanging terrain on the underside. */
  function buildIsland() {
    const { x: ix, z: iz, radius } = ISLAND;
    const grown = new Map();
    for (let z = Math.max(0, iz - radius - 6); z <= Math.min(sz - 1, iz + radius + 6); z += 1) {
      for (let x = Math.max(0, ix - radius - 6); x <= Math.min(sx - 1, ix + radius + 6); x += 1) {
        const d = Math.hypot(x - ix, z - iz);
        const wobble = (fbm(seed + 101, x * 0.07, z * 0.07, 3) - 0.5) * 9;
        const edge = d + wobble;
        if (edge > radius) continue;
        const t = Math.max(0, 1 - edge / radius);
        const under = Math.round(46 - Math.pow(t, 1.35) * 7 + (fbm(seed + 111, x * 0.16, z * 0.16, 2) - 0.5) * 3.2);
        const cap = Math.round(under + 5 + fbm(seed + 121, x * 0.13, z * 0.13, 2) * 3);
        for (let y = under; y <= cap; y += 1) {
          let id = BASALT;
          if (y === under) id = LEAFWEAVE;
          else if (y <= under + 2) id = UMBRA;
          else if (y === cap) id = LEAFWEAVE;
          put(x, y, z, id);
        }
        let floor = under;
        if (under < 44) {
          const depth = Math.round((44 - under) * 0.55);
          for (let d2 = 1; d2 <= depth; d2 += 1) put(x, under - d2, z, d2 === depth ? UMBRA : BASALT);
          floor = under - depth;
        }
        islandBottom[hIndex(x, z)] = floor;
        grown.set(hIndex(x, z), { under: floor, cap });
      }
    }
    // Hanging stalactite roots around the rim.
    for (const [key, { under }] of grown) {
      const x = key % sx;
      const z = Math.floor(key / sx);
      if (hash2(seed + 131, x, z) > 0.93) {
        const len = 2 + Math.floor(hash2(seed + 132, x, z) * 6);
        for (let d = 1; d <= len; d += 1) put(x, under - d, z, d === len ? UMBRA : BASALT);
        islandBottom[key] = under - len;
      }
    }
    // The island's top meadow gets a few trees and boulders.
    for (let i = 0; i < 90; i += 1) {
      const x = Math.round(ix + (hash2(seed + 141, i, 1) - 0.5) * radius * 1.5);
      const z = Math.round(iz + (hash2(seed + 141, i, 2) - 0.5) * radius * 1.5);
      if (x < 1 || z < 1 || x >= sx - 1 || z >= sz - 1) continue;
      const info = grown.get(hIndex(x, z));
      if (!info) continue;
      if (hash2(seed + 142, x, z) > 0.5) put(x, info.cap + 1, z, EMBERLEAF);
    }
    return grown;
  }

  function buildTower(x, z) {
    const half = 2;
    // Sit the tower on the highest ground of its apron so it never ends up in a pit.
    let base = heightAt(x, z);
    for (let dz = -4; dz <= 4; dz += 1) for (let dx = -4; dx <= 4; dx += 1) base = Math.max(base, heightAt(x + dx, z + dz));
    const top = base + 13;
    // Flatten a little apron.
    for (let dz = -4; dz <= 4; dz += 1) for (let dx = -4; dx <= 4; dx += 1) {
      const h = heightAt(x + dx, z + dz);
      for (let y = base + 1; y <= h + 2; y += 1) put(x + dx, y, z + dz, AIR);
      for (let y = Math.min(h, base - 1); y < base; y += 1) put(x + dx, y, z + dz, UMBRA);
      put(x + dx, base, z + dz, SUNGRASS);
      heights[hIndex(x + dx, z + dz)] = base;
    }
    for (let y = base + 1; y <= top; y += 1) {
      for (let dz = -half; dz <= half; dz += 1) {
        for (let dx = -half; dx <= half; dx += 1) {
          const edge = Math.abs(dx) === half || Math.abs(dz) === half;
          if (!edge) continue;
          const corner = Math.abs(dx) === half && Math.abs(dz) === half;
          put(x + dx, y, z + dz, corner ? EMBERLOG : BASALT);
        }
      }
    }
    // The arch: a 3-wide, 5-tall opening on the south face, with a chiselled shoulder.
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let y = base + 1; y <= base + 5; y += 1) put(x + dz, y, z + half, AIR);
    }
    for (let dx = -1; dx <= 1; dx += 1) {
      put(x + dx, base + 6, z + half, EMBERLOG);
      put(x + dx, base + 7, z + half, BASALT);
    }
    for (let y = base + 1; y <= base + 4; y += 1) {
      put(x - 2, y, z + half, GLOWSHARD);
      put(x + 2, y, z + half, GLOWSHARD);
    }
    // Windows and a warm top room.
    for (const [dx, dz] of [[-half, -1], [-half, 1], [half, -1], [half, 1], [-1, -half], [1, -half]]) {
      put(x + dx, base + 8, z + dz, GLOWSHARD);
      put(x + dx, base + 10, z + dz, GLOWSHARD);
    }
    // Wall-walk crown and roof.
    for (let dz = -half - 1; dz <= half + 1; dz += 1) {
      for (let dx = -half - 1; dx <= half + 1; dx += 1) {
        put(x + dx, top + 1, z + dz, Math.abs(dx) === half + 1 || Math.abs(dz) === half + 1 ? LEAFWEAVE : AIR);
      }
    }
    for (let dz = -half; dz <= half; dz += 1) for (let dx = -half; dx <= half; dx += 1) put(x + dx, top + 2, z + dz, BASALT);
    // Beacon cage on the roof, unlit until every Dawnshard is found.
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(x + dx, top + 3, z + dz, EMBERLOG);
    put(x, top + 3, z, AIR);
    // Hanging banner strips by the door.
    for (let y = base + 1; y <= base + 5; y += 1) {
      put(x - 3, y, z + half + 1, LEAFWEAVE);
      put(x + 3, y, z + half + 1, LEAFWEAVE);
    }
    state.tower = { x, z, base, top, beacon: { x, y: top + 3, z } };
  }

  function buildHangingGarden(grown) {
    const gx = ISLAND.x + 7;
    const gz = ISLAND.z + 6;
    const key = hIndex(gx, gz);
    if (!grown.has(key)) return;
    const bottom = islandBottom[key];
    const floorY = bottom - 1;
    // Terraced deck of Leafweave held by Emberwood beams.
    for (let dz = -3; dz <= 3; dz += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        if (Math.abs(dx) + Math.abs(dz) > 6) continue;
        put(gx + dx, floorY, gz + dz, LEAFWEAVE);
        if (Math.abs(dx) === 4 || Math.abs(dz) === 3) put(gx + dx, floorY, gz + dz, EMBERLOG);
      }
    }
    for (const [dx, dz] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) {
      for (let d = 1; d <= 3; d += 1) put(gx + dx, floorY - d, gz + dz, EMBERLOG);
      put(gx + dx, floorY - 4, gz + dz, GLOWSHARD);
    }
    // An arch of woven leaf over the deck.
    for (let dx = -3; dx <= 3; dx += 1) {
      const y = floorY + 3 + Math.round(Math.cos((dx / 3) * Math.PI * 0.5) * 2);
      put(gx + dx, y, gz - 3, dx % 2 === 0 ? LEAFWEAVE : EMBERLOG);
      if (Math.abs(dx) >= 2) for (let d = 1; d < y - floorY; d += 1) put(gx + dx, floorY + d, gz - 3, d % 2 ? LEAFWEAVE : EMBERLOG);
    }
    // Vines and lamps hanging into the sky.
    for (let i = 0; i < 22; i += 1) {
      const x = gx - 4 + Math.floor(hash2(seed + 151, i, 1) * 9);
      const z = gz - 3 + Math.floor(hash2(seed + 151, i, 2) * 7);
      const start = floorY - 1;
      const len = 1 + Math.floor(hash2(seed + 152, i, 3) * 4);
      for (let d = 0; d < len; d += 1) put(x, start - d, z, LEAFWEAVE);
      if (hash2(seed + 153, i, 4) > 0.72) put(x, start - len, z, GLOWSHARD);
    }
    // Planters with emberleaf flowers.
    for (let dz = -2; dz <= 2; dz += 2) {
      for (let dx = -3; dx <= 3; dx += 3) {
        put(gx + dx, floorY + 1, gz + dz, EMBERLOG);
        put(gx + dx, floorY + 2, gz + dz, EMBERLEAF);
      }
    }
    state.garden = { x: gx, y: floorY, z: gz };
  }

  function scatterShards(grown) {
    const spots = [];
    // Three under the meadow, each marked by a crystal outcrop at the surface.
    for (let i = 0; i < 3; i += 1) {
      const x = 12 + Math.floor(hash2(seed + 161, i, 1) * (sx - 24));
      const z = 12 + Math.floor(hash2(seed + 161, i, 2) * (sz - 24));
      if (Math.hypot(x - 48, z - 48) < 6) continue;
      const h = heightAt(x, z);
      const y = h - 4 - Math.floor(hash2(seed + 162, i, 3) * 4);
      put(x, y, z, GLOWNODE);
      put(x, h, z, GLOWSHARD);
      put(x, h + 1, z, GLOWSHARD);
      spots.push([x, y, z]);
    }
    // Three hanging in the island's underside, glowing on its skin.
    const islandSpots = [[-8, 4], [6, -9], [14, 9]];
    for (const [dx, dz] of islandSpots) {
      const x = ISLAND.x + dx;
      const z = ISLAND.z + dz;
      const key = hIndex(x, z);
      if (!grown.has(key)) continue;
      const y = grown.get(key).under;
      put(x, y, z, GLOWNODE);
      spots.push([x, y, z]);
    }
    state.shards = spots;
  }

  function generate() {
    cells.fill(AIR);
    islandBottom.fill(-1);
    heights.fill(0);
    dirty.clear();
    buildTerrain();
    state.gloom = { x: 70, z: 68 };
    buildGloomHollow(70, 68);
    buildTower(53, 33);
    plantGroundTrees();
    const grown = buildIsland();
    // Inverted Emberwoods hang from the island's underside.
    for (const [dx, dz] of [[-12, 6], [-2, -10], [13, 2], [-16, -8]]) {
      const x = ISLAND.x + dx;
      const z = ISLAND.z + dz;
      if (grown.has(hIndex(x, z))) buildTree(x, z, false);
    }
    buildHangingGarden(grown);
    scatterShards(grown);
    for (const [cx, cy, cz] of chunkKeys()) dirty.add(`${cx},${cy},${cz}`);

    const spawnX = 48;
    const spawnZ = 48;
    state.spawn = { x: spawnX + 0.5, y: heightAt(spawnX, spawnZ) + 1.01, z: spawnZ + 0.5 };
    return state;
  }

  function chunkKeys() {
    const keys = [];
    for (let cy = 0; cy < sy / CHUNK; cy += 1) {
      for (let cz = 0; cz < sz / CHUNK; cz += 1) {
        for (let cx = 0; cx < sx / CHUNK; cx += 1) keys.push([cx, cy, cz]);
      }
    }
    return keys;
  }

  /** Break a block; returns the id that was removed (grass and leaves keep their own id). */
  function dig(x, y, z) {
    const id = get(x, y, z);
    if (!inside(x, y, z) || id === AIR || id === BEDROCK || BLOCKS[id].liquid || BLOCKS[id].hazard) return AIR;
    set(x, y, z, AIR);
    return id;
  }

  /** Place a block if the cell is empty; returns true when it went in. */
  function place(x, y, z, id) {
    if (!inside(x, y, z) || get(x, y, z) !== AIR) return false;
    set(x, y, z, id);
    return true;
  }

  /** Highest solid ground below yLimit (used for spawning on the ground side). */
  function groundAt(x, z, yLimit = 30) {
    for (let y = Math.min(sy - 1, yLimit); y >= 0; y -= 1) if (solid(x, y, z)) return y;
    return 0;
  }

  generate();

  return {
    seed, state, get, set, solid, dig, place, generate, heightAt, groundAt,
    islandBottom, dirty, width: sx, height: sy, depth: sz,
    blockAt: (x, y, z) => BLOCKS[get(x, y, z)],
  };
}
