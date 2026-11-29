// Face-culled voxel meshing. A chunk only emits the faces that border air, water,
// gloom or another see-through cell, so the ground's buried core costs nothing.
// Each vertex carries position, atlas UV, face normal and a baked shade tint.
import { AIR, BLOCKS, CHUNK, WATER } from './config.js';
import { tileUv } from './textures.js';

// Corners run counter-clockwise seen from outside, so back-face culling can stay on.
const FACES = [
  { n: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], part: 'side', shade: 0.82 },
  { n: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], part: 'side', shade: 0.7 },
  { n: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], part: 'top', shade: 1.0 },
  { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], part: 'bottom', shade: 0.62 },
  { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], part: 'side', shade: 0.9 },
  { n: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], part: 'side', shade: 0.76 },
];

const CORNER_UV = [[0, 1], [1, 1], [1, 0], [0, 0]];

function seesThrough(id) {
  return id === AIR || !BLOCKS[id].opaque;
}

/** Is the face of `id` toward `neighbour` worth drawing? */
function faceVisible(id, neighbour) {
  if (neighbour === AIR) return true;
  const other = BLOCKS[neighbour];
  if (other.opaque) return false;
  if (id === neighbour) return false;
  return true;
}

const uvCache = new Map();
function faceUv(tileIndex) {
  let cached = uvCache.get(tileIndex);
  if (!cached) {
    cached = tileUv(tileIndex);
    uvCache.set(tileIndex, cached);
  }
  return cached;
}

/** Build a chunk's opaque and water triangle arrays (either may be null). */
export function buildChunk(world, cx, cy, cz) {
  const solid = [];
  const liquid = [];
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  const z0 = cz * CHUNK;
  const x1 = Math.min(world.width, x0 + CHUNK);
  const y1 = Math.min(world.height, y0 + CHUNK);
  const z1 = Math.min(world.depth, z0 + CHUNK);
  for (let y = y0; y < y1; y += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let x = x0; x < x1; x += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const block = BLOCKS[id];
        if (!block.tiles) continue;
        const verts = id === WATER ? liquid : solid;
        const glow = 1 + (block.emissive || 0) * 1.25;
        for (let f = 0; f < FACES.length; f += 1) {
          const face = FACES[f];
          const nx = x + face.n[0];
          const ny = y + face.n[1];
          const nz = z + face.n[2];
          if (!faceVisible(id, world.get(nx, ny, nz))) continue;
          const uv = faceUv(block.tiles[face.part]);
          const shade = face.shade * glow;
          for (let tri = 0; tri < 6; tri += 1) {
            const cornerIndex = tri < 3 ? tri : [0, 2, 3][tri - 3];
            const p = face.corners[cornerIndex];
            const cuv = CORNER_UV[cornerIndex];
            verts.push(
              x + p[0], y + p[1], z + p[2],
              cuv[0] === 0 ? uv.u0 : uv.u1,
              cuv[1] === 0 ? uv.v0 : uv.v1,
              face.n[0], face.n[1], face.n[2],
              shade, shade, shade,
            );
          }
        }
      }
    }
  }
  return {
    solid: solid.length ? new Float32Array(solid) : null,
    liquid: liquid.length ? new Float32Array(liquid) : null,
  };
}

/** A single block's faces as a small mesh, used for the crack overlay and debris. */
export function buildBlockMesh(blockId, x, y, z, tileOverride) {
  const verts = [];
  const block = BLOCKS[blockId];
  const glow = 1 + (block.emissive || 0) * 1.25;
  for (let f = 0; f < FACES.length; f += 1) {
    const face = FACES[f];
    const uv = faceUv(tileOverride ?? block.tiles[face.part]);
    for (let tri = 0; tri < 6; tri += 1) {
      const cornerIndex = tri < 3 ? tri : [0, 2, 3][tri - 3];
      const p = face.corners[cornerIndex];
      const cuv = CORNER_UV[cornerIndex];
      verts.push(
        x + p[0], y + p[1], z + p[2],
        cuv[0] === 0 ? uv.u0 : uv.u1,
        cuv[1] === 0 ? uv.v0 : uv.v1,
        face.n[0], face.n[1], face.n[2],
        glow, glow, glow,
      );
    }
  }
  return new Float32Array(verts);
}

/** One camera-facing quad of a block's side texture, for breaking debris. */
export function debrisQuad(tile, cx, cy, cz, size, right, up) {
  const uv = faceUv(tile);
  const rx = right[0] * size;
  const ry = right[1] * size;
  const rz = right[2] * size;
  const ux = up[0] * size;
  const uy = up[1] * size;
  const uz = up[2] * size;
  const corners = [
    [cx - rx - ux, cy - ry - uy, cz - rz - uz, uv.u0, uv.v1],
    [cx + rx - ux, cy + ry - uy, cz + rz - uz, uv.u1, uv.v1],
    [cx + rx + ux, cy + ry + uy, cz + rz + uz, uv.u1, uv.v0],
    [cx - rx + ux, cy - ry + uy, cz - rz + uz, uv.u0, uv.v0],
  ];
  return [corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]];
}

export { FACES, seesThrough };
