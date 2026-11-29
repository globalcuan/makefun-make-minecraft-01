// The player: an axis-aligned box that walks, jumps and falls under gravity of either sign,
// collides against voxels, swims a little in pond water, and casts a block ray for mining.
import { AIR, BLOCKS, EYE, PLAYER, WATER } from './config.js';

export function createPlayer(world) {
  const body = {
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    onGround: false,
    gravity: -1, // -1 falls down (Groundside), +1 falls up (Skyside)
    inWater: false,
    walked: 0,
  };

  function spawnAt(x, y, z) {
    body.x = x;
    body.y = y;
    body.z = z;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.gravity = -1;
    body.onGround = false;
  }

  function collides(px, py, pz) {
    const half = PLAYER.half;
    const x0 = Math.floor(px - half + 1e-5);
    const x1 = Math.floor(px + half - 1e-5);
    const y0 = Math.floor(py + 1e-5);
    const y1 = Math.floor(py + PLAYER.height - 1e-5);
    const z0 = Math.floor(pz - half + 1e-5);
    const z1 = Math.floor(pz + half - 1e-5);
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (world.solid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  function moveX(dx) {
    if (!dx) return;
    const nx = body.x + dx;
    if (!collides(nx, body.y, body.z)) {
      body.x = nx;
      return;
    }
    body.x = dx > 0
      ? Math.floor(nx + PLAYER.half) - PLAYER.half - 1e-4
      : Math.ceil(nx - PLAYER.half) + PLAYER.half + 1e-4;
    body.vx = 0;
  }

  function moveZ(dz) {
    if (!dz) return;
    const nz = body.z + dz;
    if (!collides(body.x, body.y, nz)) {
      body.z = nz;
      return;
    }
    body.z = dz > 0
      ? Math.floor(nz + PLAYER.half) - PLAYER.half - 1e-4
      : Math.ceil(nz - PLAYER.half) + PLAYER.half + 1e-4;
    body.vz = 0;
  }

  function moveY(dy) {
    if (!dy) return;
    const ny = body.y + dy;
    const blocked = collides(body.x, ny, body.z);
    if (!blocked) {
      body.y = ny;
      body.onGround = false;
      return;
    }
    if (dy < 0) {
      body.y = Math.ceil(ny) + 1e-4;
      if (body.gravity < 0) body.onGround = true;
    } else {
      body.y = Math.floor(ny + PLAYER.height) - PLAYER.height - 1e-4;
      if (body.gravity > 0) body.onGround = true;
    }
    body.vy = 0;
  }

  /** Move in small strides so fast falls cannot tunnel through a block. */
  function move(dx, dy, dz) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.18));
    const sx = dx / steps;
    const sy = dy / steps;
    const sz = dz / steps;
    for (let i = 0; i < steps; i += 1) {
      moveX(sx);
      moveZ(sz);
      moveY(sy);
    }
  }

  function inWaterAt(px, py, pz) {
    const half = PLAYER.half * 0.7;
    const y = Math.floor(py + PLAYER.height * 0.5);
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (world.get(Math.floor(px + dx * half), y, Math.floor(pz + dz * half)) === WATER) return true;
      }
    }
    return false;
  }

  function touchingHazard() {
    const half = PLAYER.half;
    const y0 = Math.floor(body.y);
    const y1 = Math.floor(body.y + PLAYER.height);
    for (let y = y0; y <= y1; y += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const id = world.get(Math.floor(body.x + dx * half * 0.8), y, Math.floor(body.z + dz * half * 0.8));
          if (BLOCKS[id].hazard) return true;
        }
      }
    }
    return false;
  }

  /**
   * One step. `controls` holds forward/strafe in -1..1, jump, sprint, and the horizontal
   * right vector of the (possibly rolled) camera so left and right still match the screen.
   */
  function update(dt, controls) {
    const { forward, strafe, jump, sprint, right } = controls;
    const g = body.gravity;
    body.inWater = inWaterAt(body.x, body.y, body.z);
    const half = PLAYER.half;
    const speed = (sprint ? PLAYER.sprint : PLAYER.walk) * (body.inWater ? 0.62 : 1);

    const forwardX = -Math.sin(controls.yaw);
    const forwardZ = -Math.cos(controls.yaw);
    const wishX = forwardX * forward + right[0] * strafe;
    const wishZ = forwardZ * forward + right[2] * strafe;
    const wishLen = Math.hypot(wishX, wishZ);
    const tx = wishLen > 0 ? (wishX / wishLen) * speed : 0;
    const tz = wishLen > 0 ? (wishZ / wishLen) * speed : 0;
    const control = body.onGround ? 1 : 0.34;
    const blend = Math.min(1, PLAYER.accel * control * dt);
    body.vx += (tx - body.vx) * blend;
    body.vz += (tz - body.vz) * blend;

    if (body.inWater) {
      body.vy += g * PLAYER.gravity * 0.18 * dt;
      body.vy *= 1 - Math.min(0.9, 2.4 * dt);
    } else {
      body.vy += g * PLAYER.gravity * dt;
      body.vy = Math.max(-PLAYER.terminal, Math.min(PLAYER.terminal, body.vy));
    }
    if (jump && body.onGround) {
      body.vy = -g * (body.inWater ? PLAYER.jump * 0.7 : PLAYER.jump);
      body.onGround = false;
    } else if (jump && body.inWater) {
      body.vy += -g * 9 * dt;
    }

    // Keep a foot's width away from the exact block plane so ground checks stay stable.
    if (body.onGround && Math.abs(body.vx) + Math.abs(body.vz) > 0.05) body.walked += dt;

    body.onGround = false;
    move(body.vx * dt, body.vy * dt, body.vz * dt);

    // Nudge out of a block that was built or dropped onto the player.
    if (collides(body.x, body.y, body.z)) {
      body.y += g > 0 ? 0.2 : -0.2;
      if (collides(body.x, body.y, body.z)) body.y = Math.round(body.y);
    }
    return body;
  }

  function eye() {
    return { x: body.x, y: body.y + EYE, z: body.z };
  }

  function overlapsBlock(x, y, z) {
    const half = PLAYER.half - 1e-3;
    return (
      x + 1 > body.x - half && x < body.x + half &&
      y + 1 > body.y + 1e-4 && y < body.y + PLAYER.height - 1e-4 &&
      z + 1 > body.z - half && z < body.z + half
    );
  }

  /** DDA voxel ray from the eye; returns the first solid cell and the face normal. */
  function raycast(yaw, pitch, maxDistance) {
    const origin = eye();
    const cp = Math.cos(pitch);
    const dir = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dir[0] > 0 ? 1 : -1;
    const stepY = dir[1] > 0 ? 1 : -1;
    const stepZ = dir[2] > 0 ? 1 : -1;
    const tDeltaX = Math.abs(1 / (dir[0] || 1e-9));
    const tDeltaY = Math.abs(1 / (dir[1] || 1e-9));
    const tDeltaZ = Math.abs(1 / (dir[2] || 1e-9));
    const bound = (o, i, s) => (s > 0 ? i + 1 - o : o - i);
    let tMaxX = bound(origin.x, x, stepX) * tDeltaX;
    let tMaxY = bound(origin.y, y, stepY) * tDeltaY;
    let tMaxZ = bound(origin.z, z, stepZ) * tDeltaZ;
    let normal = [0, 0, 0];
    let t = 0;
    for (let guard = 0; guard < 256; guard += 1) {
      const id = world.get(x, y, z);
      if (id !== AIR && BLOCKS[id].solid && t > 0.0) {
        return { x, y, z, id, normal, distance: t };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        normal = [-stepX, 0, 0];
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        normal = [0, -stepY, 0];
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        normal = [0, 0, -stepZ];
      }
      if (t > maxDistance) return null;
    }
    return null;
  }

  return { body, spawnAt, update, move, eye, overlapsBlock, raycast, touchingHazard, collides };
}
