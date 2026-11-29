// All of UPFALL's art is painted here, pixel by pixel, into one 256x128 atlas.
// No image files and no network: each tile is a tiny seeded painter (speckles, grain,
// strata, facets, woven leaf, glowing seams) that is composed into a canvas at boot.
import { T } from './config.js';
import { createRandom, hash2 } from './random.js';

export const TILE = 32;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 3;

function tileCanvas(seed, painter) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(TILE, TILE);
  const px = image.data;
  const rnd = createRandom(seed);
  const put = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
    const i = (y * TILE + x) * 4;
    px[i] = r;
    px[i + 1] = g;
    px[i + 2] = b;
    px[i + 3] = a;
  };
  const get = (x, y) => {
    const i = (Math.max(0, Math.min(TILE - 1, y)) * TILE + Math.max(0, Math.min(TILE - 1, x))) * 4;
    return [px[i], px[i + 1], px[i + 2], px[i + 3]];
  };
  painter(put, rnd, get);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));

/** Fill every pixel with a base colour nudged by fine grain. */
function grain(put, rnd, base, amount = 12, y0 = 0, y1 = TILE) {
  for (let y = y0; y < y1; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const n = (rnd() - 0.5) * 2 * amount;
      put(x, y, clamp255(base[0] + n), clamp255(base[1] + n), clamp255(base[2] + n));
    }
  }
}

function sprinkle(put, rnd, count, color, size = 1, y0 = 0, y1 = TILE) {
  for (let i = 0; i < count; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = y0 + Math.floor(rnd() * (y1 - y0));
    const [r, g, b] = color;
    for (let dy = 0; dy < size; dy += 1) {
      for (let dx = 0; dx < size; dx += 1) {
        const k = 0.75 + rnd() * 0.45;
        put(x + dx, y + dy, clamp255(r * k), clamp255(g * k), clamp255(b * k));
      }
    }
  }
}

function grassTop(put, rnd) {
  grain(put, rnd, [104, 146, 70], 16);
  // Clumps of brighter and duller blades.
  for (let i = 0; i < 60; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    const bright = rnd() > 0.45;
    const color = bright ? [132, 176, 92] : [76, 116, 54];
    for (let dy = 0; dy < 2 + Math.floor(rnd() * 3); dy += 1) put(x, y + dy, color[0], color[1], color[2]);
  }
  sprinkle(put, rnd, 22, [165, 196, 108], 1);
  sprinkle(put, rnd, 14, [58, 92, 44], 2);
}

function grassSide(put, rnd) {
  grain(put, rnd, [92, 66, 46], 13);
  // Dirt grit and small stones.
  sprinkle(put, rnd, 34, [66, 45, 32], 2);
  sprinkle(put, rnd, 16, [124, 96, 68], 1);
  for (let x = 0; x < TILE; x += 1) {
    const lip = 6 + Math.floor(hash2(11, x, 3) * 4);
    for (let y = 0; y < lip; y += 1) {
      const edge = y === lip - 1 && hash2(5, x, 9) > 0.55;
      if (edge) continue;
      const k = y < 2 ? 78 : 60 + hash2(2, x, y) * 40;
      put(x, y, clamp255(84 + k * 0.4), clamp255(126 + k * 0.3), clamp255(56 + k * 0.15));
    }
  }
  // Roots dangling into the dirt.
  for (let i = 0; i < 7; i += 1) {
    const x = Math.floor(rnd() * TILE);
    for (let y = 6 + Math.floor(rnd() * 4); y < 13 + rnd() * 5; y += 1) put(x, Math.floor(y), 74, 56, 38);
  }
}

function umbraDirt(put, rnd) {
  grain(put, rnd, [74, 56, 62], 12);
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    const len = 2 + Math.floor(rnd() * 5);
    const dark = rnd() > 0.5;
    for (let d = 0; d < len; d += 1) {
      if (dark) put(x + d, y, 50, 38, 44);
      else put(x, y + d, 96, 74, 80);
    }
  }
  sprinkle(put, rnd, 18, [58, 44, 50], 2);
  sprinkle(put, rnd, 12, [112, 92, 96], 1);
}

function basalt(put, rnd) {
  grain(put, rnd, [88, 94, 104], 11);
  // Cooling strata.
  for (let y = 2; y < TILE; y += 1) {
    const band = Math.sin(y * 0.33 + hash2(3, 0, y) * 2) * 8 + (hash2(4, 1, y) - 0.5) * 6;
    for (let x = 0; x < TILE; x += 1) {
      if (hash2(9, x, y) > 0.82) continue;
      const k = band * (0.5 + hash2(7, x, y) * 0.5);
      put(x, y, clamp255(88 + k), clamp255(94 + k), clamp255(104 + k));
    }
  }
  for (let i = 0; i < 16; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    const w = 1 + Math.floor(rnd() * 3);
    for (let d = 0; d < w; d += 1) put(x + d, y, 54, 58, 66);
  }
  sprinkle(put, rnd, 20, [126, 132, 142], 1);
}

function emberlogSide(put, rnd) {
  grain(put, rnd, [64, 44, 38], 10);
  // Bark ridges run vertically.
  for (let x = 0; x < TILE; x += 1) {
    const ridge = hash2(21, x, 0) > 0.5 ? 1 : -1;
    for (let y = 0; y < TILE; y += 1) {
      const k = Math.sin(x * 0.9 + y * 0.08) * 7 * ridge;
      put(x, y, clamp255(64 + k), clamp255(44 + k * 0.7), clamp255(38 + k * 0.5));
    }
  }
  // Ember seams glowing between the ridges.
  for (let i = 0; i < 5; i += 1) {
    let x = 3 + Math.floor(rnd() * 26);
    let y = Math.floor(rnd() * 10);
    const len = 8 + Math.floor(rnd() * 14);
    for (let d = 0; d < len; d += 1) {
      const glow = d % 5 === 0 ? 1 : 0.55;
      put(x, y + d, clamp255(196 * glow + 50), clamp255(104 * glow + 30), clamp255(46 * glow + 18));
      x += rnd() > 0.86 ? (rnd() > 0.5 ? 1 : -1) : 0;
    }
  }
  sprinkle(put, rnd, 10, [104, 70, 52], 1);
}

function emberlogTop(put, rnd) {
  grain(put, rnd, [70, 48, 40], 9);
  const cx = 15.5;
  const cy = 15.5;
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const d = Math.hypot(x - cx, y - cy);
      const ring = Math.sin(d * 1.5) * 0.5 + 0.5;
      const glow = Math.max(0, 1 - d / 11);
      const r = 66 + ring * 26 + glow * 150;
      const g = 46 + ring * 16 + glow * 84;
      const b = 38 + ring * 10 + glow * 34;
      put(x, y, clamp255(r), clamp255(g), clamp255(b));
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const a = rnd() * Math.PI * 2;
    for (let d = 5; d < 15; d += 1) put(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d), 46, 32, 28);
  }
}

function leafweave(put, rnd) {
  // Two-tone woven basket of leaves.
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const weave = ((x + y) % 8 < 4) === ((y % 8) < 4);
      const base = weave ? [96, 132, 74] : [118, 152, 84];
      const k = 10 + hash2(31, x, y) * 22;
      put(x, y, clamp255(base[0] + k - 10), clamp255(base[1] + k), clamp255(base[2] + k * 0.6 - 8));
    }
  }
  // Fibre strokes across the weave.
  for (let i = 0; i < 22; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    const len = 3 + Math.floor(rnd() * 5);
    const color = rnd() > 0.5 ? [146, 178, 104] : [70, 104, 58];
    for (let d = 0; d < len; d += 1) put(x + d, y + (d >> 1), color[0], color[1], color[2]);
  }
  sprinkle(put, rnd, 10, [166, 190, 120], 1);
}

function duneSand(put, rnd, get) {
  grain(put, rnd, [214, 186, 130], 12);
  for (let y = 0; y < TILE; y += 1) {
    const rip = Math.sin(y * 0.55 + hash2(51, 0, y) * 0.8) * 9;
    for (let x = 0; x < TILE; x += 1) {
      const k = rip * (0.6 + hash2(52, x, y) * 0.4);
      const [r, g, b] = get(put, x, y);
      put(x, y, clamp255(r + k), clamp255(g + k), clamp255(b + k * 0.8));
    }
  }
  sprinkle(put, rnd, 30, [188, 158, 106], 1);
  sprinkle(put, rnd, 16, [238, 214, 166], 1);
}

function glowshard(put, rnd) {
  // A cut crystal: dark facet seams over a bright teal body.
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const facet = Math.abs(((x * 0.7 + y * 0.4) % 14) - 7);
      const sheen = 0.6 + hash2(61, x, y) * 0.4;
      const core = 1 - Math.hypot(x - 12, y - 20) / 34;
      put(
        x, y,
        clamp255(58 + facet * 2 + core * 60),
        clamp255(190 + sheen * 40 - facet * 3),
        clamp255(188 + sheen * 44 - facet * 2),
      );
    }
  }
  for (let i = 0; i < 4; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    for (let d = 0; d < 10; d += 1) put(x + d, y + Math.floor(d * 0.8), 30, 118, 132);
  }
  // Bright glints.
  for (let i = 0; i < 12; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    put(x, y, 214, 255, 250);
    put(x + 1, y, 168, 244, 238);
  }
}

function cloudblock(put, rnd, get) {
  grain(put, rnd, [232, 238, 246], 6);
  for (let i = 0; i < 16; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    const r = 3 + Math.floor(rnd() * 6);
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (dx * dx + dy * dy > r * r) continue;
        const k = 1 - Math.hypot(dx, dy) / r;
        const [cr, cg, cb] = get(put, x + dx, y + dy);
        put(x + dx, y + dy, clamp255(cr - k * 16), clamp255(cg - k * 12), clamp255(cb - k * 6));
      }
    }
  }
  for (let y = 0; y < TILE; y += 1) for (let x = 0; x < TILE; x += 1) {
    const [r, g, b] = get(put, x, y);
    const shade = 232 + Math.sin(x * 0.25 + y * 0.18) * 6;
    put(x, y, clamp255((r + shade) / 2), clamp255((g + shade) / 2), clamp255((b + shade) / 2));
  }
}

function water(put, rnd) {
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const wave = Math.sin(x * 0.4 + y * 0.2 + hash2(71, 0, y) * 2) * 10;
      const sparkle = hash2(72, x, y) > 0.985 ? 26 : 0;
      put(x, y, clamp255(40 + wave + sparkle), clamp255(104 + wave * 0.8 + sparkle), clamp255(136 + wave * 0.7 + sparkle), 208);
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const y = Math.floor(rnd() * TILE);
    for (let x = 0; x < TILE; x += 2) put(x, y + Math.round(Math.sin(x * 0.5) * 1.5), 96, 176, 198, 210);
  }
}

function bedrock(put, rnd) {
  grain(put, rnd, [44, 48, 58], 10);
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    const w = 2 + Math.floor(rnd() * 5);
    const h = 2 + Math.floor(rnd() * 4);
    const shade = rnd() > 0.5 ? 26 : 66;
    for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) put(x + dx, y + dy, shade, shade + 3, shade + 8);
  }
}

function emberleaf(put, rnd) {
  grain(put, rnd, [186, 92, 48], 16);
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    const color = rnd() > 0.4 ? [222, 132, 64] : [140, 66, 38];
    for (let d = 0; d < 4; d += 1) {
      put(x + d, y, color[0], color[1], color[2]);
      put(x + 2, y + d - 2, color[0], color[1], color[2]);
    }
  }
  sprinkle(put, rnd, 16, [248, 176, 92], 1);
  sprinkle(put, rnd, 14, [104, 46, 30], 1);
}

function glownode(put, rnd) {
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const d = Math.hypot(x - 15.5, y - 15.5) / 21;
      const core = Math.max(0, 1 - d);
      const rays = Math.abs(Math.sin(Math.atan2(y - 15.5, x - 15.5) * 3)) * 0.25 + 0.75;
      put(
        x, y,
        clamp255(250 * core * rays + 84),
        clamp255(226 * core * rays + 60),
        clamp255(168 * core * rays + 28),
      );
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const a = rnd() * Math.PI * 2;
    for (let d = 4; d < 15; d += 1) {
      put(Math.round(15.5 + Math.cos(a) * d), Math.round(15.5 + Math.sin(a) * d), 120, 74, 30);
    }
  }
  for (let i = 0; i < 8; i += 1) {
    const x = 8 + Math.floor(rnd() * 16);
    const y = 8 + Math.floor(rnd() * 16);
    put(x, y, 255, 252, 232);
  }
}

function gloom(put, rnd) {
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const swirl = Math.sin(x * 0.35 + Math.sin(y * 0.22) * 3) * 0.5 + 0.5;
      const n = hash2(91, x, y) * 10;
      put(x, y, clamp255(24 + swirl * 16 + n), clamp255(14 + swirl * 8 + n * 0.4), clamp255(36 + swirl * 20 + n));
    }
  }
  for (let i = 0; i < 9; i += 1) {
    const x = 3 + Math.floor(rnd() * 26);
    const y = 3 + Math.floor(rnd() * 26);
    const r = 1 + Math.floor(rnd() * 2);
    for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
      if (dx * dx + dy * dy <= r * r) put(x + dx, y + dy, 62, 38, 76);
    }
    put(x, y, 112, 72, 132);
  }
}

/** Mining cracks: stage 0..3, transparent except dark fissures. */
function crack(stage) {
  return (put, rnd) => {
    const branches = 1 + stage;
    for (let b = 0; b < branches; b += 1) {
      let x = 8 + Math.floor(rnd() * 16);
      let y = 8 + Math.floor(rnd() * 16);
      const len = 6 + stage * 9;
      let angle = rnd() * Math.PI * 2;
      for (let d = 0; d < len; d += 1) {
        put(x, y, 24, 20, 18, 190);
        put(x + 1, y, 60, 54, 44, 90);
        if (rnd() > 0.72) angle += (rnd() - 0.5) * 1.2;
        x = Math.round(x + Math.cos(angle));
        y = Math.round(y + Math.sin(angle));
        if (x < 0 || y < 0 || x >= TILE || y >= TILE) break;
      }
    }
  };
}

/** Compose every tile into one atlas canvas, in tile-index order. */
export function buildAtlas() {
  const tiles = new Map();
  const add = (index, canvas) => tiles.set(index, canvas);
  add(T.grassTop, tileCanvas(1001, grassTop));
  add(T.grassSide, tileCanvas(1002, grassSide));
  add(T.umbra, tileCanvas(1003, umbraDirt));
  add(T.basalt, tileCanvas(1004, basalt));
  add(T.emberSide, tileCanvas(1005, emberlogSide));
  add(T.emberTop, tileCanvas(1006, emberlogTop));
  add(T.leafweave, tileCanvas(1007, leafweave));
  add(T.sand, tileCanvas(1008, duneSand));
  add(T.glowshard, tileCanvas(1009, glowshard));
  add(T.cloud, tileCanvas(1010, cloudblock));
  add(T.water, tileCanvas(1011, water));
  add(T.bedrock, tileCanvas(1012, bedrock));
  add(T.emberleaf, tileCanvas(1013, emberleaf));
  add(T.glownode, tileCanvas(1014, glownode));
  add(T.gloom, tileCanvas(1015, gloom));
  add(T.crack0, tileCanvas(1016, crack(0)));
  add(T.crack1, tileCanvas(1017, crack(1)));
  add(T.crack2, tileCanvas(1018, crack(2)));
  add(T.crack3, tileCanvas(1019, crack(3)));

  const canvas = document.createElement('canvas');
  canvas.width = TILE * ATLAS_COLS;
  canvas.height = TILE * ATLAS_ROWS;
  const ctx = canvas.getContext('2d');
  for (const [index, tile] of tiles) {
    ctx.drawImage(tile, (index % ATLAS_COLS) * TILE, Math.floor(index / ATLAS_COLS) * TILE);
  }
  return { canvas, tiles };
}

/** Where a tile sits in the atlas, in UV space. UVs are inset half a texel to avoid bleeding. */
export function tileUv(index) {
  const col = index % ATLAS_COLS;
  const row = Math.floor(index / ATLAS_COLS);
  const inset = 0.5 / TILE;
  const u0 = (col * TILE) / (TILE * ATLAS_COLS) + inset / ATLAS_COLS;
  const v0 = (row * TILE) / (TILE * ATLAS_ROWS) + inset / ATLAS_ROWS;
  const u1 = ((col + 1) * TILE) / (TILE * ATLAS_COLS) - inset / ATLAS_COLS;
  const v1 = ((row + 1) * TILE) / (TILE * ATLAS_ROWS) - inset / ATLAS_ROWS;
  return { u0, v0, u1, v1 };
}

/** Draw a single tile into a small canvas, for hotbar icons. */
export function copyTile(atlas, index) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(atlas, (index % ATLAS_COLS) * TILE, Math.floor(index / ATLAS_COLS) * TILE, TILE, TILE, 0, 0, TILE, TILE);
  return canvas;
}
