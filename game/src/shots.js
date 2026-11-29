// Screenshot scenes, staged with the real world and renderer and never pointer-locked.
// ?shot=title|ground|overview|sky|sunset paints one frame and sets window.__shotReady.
import { AIR, BASALT, DUNESAND, GLOWSHARD, LEAFWEAVE, SUNGRASS, UMBRA } from './config.js';
import { ISLAND } from './world.js';

function groundHeight(world, x, z) {
  return world.heightAt(x, z);
}

/** A little excavation and a two-block arch, so the ground shot shows edits. */
function dressGround(world) {
  const spawn = world.state.spawn;
  const bx = Math.floor(spawn.x) + 5;
  const bz = Math.floor(spawn.z) - 4;
  const gy = groundHeight(world, bx, bz);
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let y = gy + 1; y <= gy + 2; y += 1) world.set(bx + dx, y, bz + dz, AIR);
    }
  }
  world.set(bx - 1, gy, bz - 1, AIR);
  world.set(bx + 1, gy, bz - 1, AIR);
  world.set(bx, gy, bz - 1, DUNESAND);
  // A small arch of basalt and leaf on the meadow.
  const ax = Math.floor(spawn.x) + 3;
  const az = Math.floor(spawn.z) - 7;
  const ay = groundHeight(world, ax, az);
  for (let h = 1; h <= 3; h += 1) {
    world.set(ax - 2, ay + h, az, BASALT);
    world.set(ax + 2, ay + h, az, BASALT);
  }
  for (let dx = -2; dx <= 2; dx += 1) world.set(ax + dx, ay + 4, az, LEAFWEAVE);
  world.set(ax - 1, ay + 4, az, BASALT);
  world.set(ax + 1, ay + 4, az, BASALT);
  world.set(ax, ay + 1, az, GLOWSHARD);
  world.set(ax - 3, ay + 1, az + 1, UMBRA);
  world.set(ax + 3, ay + 1, az + 1, SUNGRASS);
}

/**
 * Put the game into one named screenshot scene. Returns the camera the renderer should use.
 */
export function stageShot(name, game, hud, renderer) {
  document.body.classList.add('shot');
  game.reset();
  hud.showHud(true);
  hud.hideEnd();
  hud.hideSplash();
  const camera = game.camera;
  const spawn = game.spawnPoint();
  game.run.day = 0.35;

  const setPose = (x, y, z, yaw, pitch, roll = 0, fov = 1.24) => {
    camera.x = x;
    camera.y = y;
    camera.z = z;
    camera.yaw = yaw;
    camera.pitch = pitch;
    camera.roll = roll;
    camera.fov = fov;
  };

  if (name === 'title') {
    game.run.mode = 'title';
    hud.showHud(false);
    hud.showSplash(false);
    game.run.day = 0.33;
    setPose(spawn.x, spawn.y + 1.62, spawn.z + 3.5, 0.06, 0.34, 0, 1.34);
  } else if (name === 'overview') {
    game.run.day = 0.42;
    setPose(104, 50, 92, 0.72, -0.10, 0, 1.16);
  } else if (name === 'sky') {
    game.run.mode = 'play';
    game.run.side = 'sky';
    game.player.body.gravity = 1;
    game.run.day = 0.46;
    setPose(56.5, 26, 58.5, 0.40, 0.40, Math.PI, 1.28);
  } else if (name === 'sunset') {
    game.run.day = 0.745;
    const sx = 64;
    const sz = 46;
    const gy = groundHeight(game.world, sx, sz);
    setPose(sx + 0.5, gy + 2.1, sz + 0.5, 0.85, 0.10, 0, 1.26);
  } else {
    // ground: eye level in the meadow with the tower and the island above.
    game.run.day = 0.36;
    dressGround(game.world);
    const gy = groundHeight(game.world, Math.floor(spawn.x), Math.floor(spawn.z));
    setPose(spawn.x, gy + 2.1, spawn.z + 2.5, 0.11, 0.22, 0, 1.28);
    hud.toast('Left click mines · right click builds', 60);
  }

  renderer.rebuildAll();
  hud.update(game.snapshot());
}
