// The rules of a run: mining with a progress crack, placing against the clicked face,
// gravity that flips the player and rolls the camera, six Dawnshards to find across both
// worlds, hazards, a lit beacon as the goal, and the clock that scores the run.
import {
  AIR, BASALT, BEST_KEY, BLOCKS, DAY_LENGTH, GLOWNODE, GLOWSHARD, HOTBAR, PLAYER,
  REACH, SHARD_GOAL, START_TIME, STEP,
} from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const START_INVENTORY = {
  [HOTBAR[0]]: 12,
  [HOTBAR[1]]: 16,
  [HOTBAR[2]]: 20,
  [HOTBAR[3]]: 8,
  [HOTBAR[4]]: 12,
  [HOTBAR[5]]: 10,
  [HOTBAR[6]]: 4,
  [HOTBAR[7]]: 6,
};

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

export function createGame(seed, audio, hud) {
  const world = createWorld(seed);
  const player = createPlayer(world);
  const spawn = world.state.spawn;
  player.spawnAt(spawn.x, spawn.y, spawn.z);
  const camera = { yaw: 0.16, pitch: 0.16, roll: 0, fov: 1.22, x: spawn.x, y: spawn.y + 1.62, z: spawn.z };
  const run = {
    mode: MODE_TITLE,
    time: 0,
    day: START_TIME,
    shards: 0,
    shardSpots: [],
    slot: 0,
    inventory: { ...START_INVENTORY },
    dug: 0,
    placed: 0,
    mining: 0,
    side: 'ground',
    death: '',
    best: readBest(),
  };
  const state = {
    target: null,
    mineKey: '',
    mineProgress: 0,
    mineTick: 0,
    flipCooldown: 0,
    winDelay: -1,
    debris: [],
    stepTimer: 0,
    wasInWater: false,
    glisten: 0,
  };

  function spawnPoint() {
    const p = world.state.spawn;
    return { x: p.x, y: p.y, z: p.z };
  }

  /** Look from spawn toward the tower, with the island hanging overhead. */
  function faceSpawnView() {
    camera.yaw = 0.16;
    camera.pitch = 0.16;
    camera.roll = 0;
  }

  function reset() {
    const generated = world.generate();
    const spawn = spawnPoint();
    player.spawnAt(spawn.x, spawn.y, spawn.z);
    run.mode = MODE_PLAY;
    run.time = 0;
    run.day = START_TIME;
    run.shards = 0;
    run.shardSpots = generated.shards.slice();
    run.slot = 0;
    run.inventory = { ...START_INVENTORY };
    run.dug = 0;
    run.placed = 0;
    run.mining = 0;
    run.side = 'ground';
    run.death = '';
    Object.assign(state, {
      target: null, mineKey: '', mineProgress: 0, mineTick: 0, flipCooldown: 0,
      winDelay: -1, debris: [], stepTimer: 0, wasInWater: false,
    });
    faceSpawnView();
  }

  function lose(reason) {
    if (run.mode !== MODE_PLAY) return;
    run.mode = MODE_LOST;
    run.death = reason;
    audio.lose();
    hud.showEnd(run, run.best);
  }

  function win() {
    run.mode = MODE_WON;
    if (!run.best || run.time < run.best) {
      run.best = Math.floor(run.time);
      try {
        window.localStorage.setItem(BEST_KEY, String(run.best));
      } catch {
        // Storage can be off; the best time then lasts this visit.
      }
    }
    audio.win();
    hud.showEnd(run, run.best);
  }

  function lightBeacon() {
    const beacon = world.state.tower && world.state.tower.beacon;
    if (!beacon) return;
    for (let y = beacon.y; y <= beacon.y + 2; y += 1) world.set(beacon.x, y, beacon.z, GLOWSHARD);
  }

  function spawnDebris(x, y, z, id, count) {
    const tile = BLOCKS[id].tiles.side;
    for (let i = 0; i < count; i += 1) {
      state.debris.push({
        x: x + 0.15 + Math.random() * 0.7,
        y: y + 0.15 + Math.random() * 0.7,
        z: z + 0.15 + Math.random() * 0.7,
        vx: (Math.random() - 0.5) * 4.2,
        vy: (Math.random() - 0.2) * 4.6,
        vz: (Math.random() - 0.5) * 4.2,
        life: 0.55 + Math.random() * 0.5,
        size: 0.06 + Math.random() * 0.07,
        tile,
        spin: Math.random() * 6,
      });
    }
    if (state.debris.length > 220) state.debris.splice(0, state.debris.length - 220);
  }

  function flipGravity() {
    if (state.flipCooldown > 0) return;
    state.flipCooldown = 0.35;
    player.body.gravity *= -1;
    player.body.vy = player.body.gravity * 1.6;
    player.body.onGround = false;
    run.side = player.body.gravity > 0 ? 'sky' : 'ground';
    audio.flip();
    hud.toast(player.body.gravity > 0 ? 'Gravity flips — falling up to Skyside' : 'Gravity rights itself — falling home', 2.0);
  }

  function breakBlock(spot) {
    const id = world.dig(spot.x, spot.y, spot.z);
    if (id === AIR) return;
    run.dug += 1;
    spawnDebris(spot.x, spot.y, spot.z, id, id === GLOWNODE ? 22 : 12);
    audio.breakBlock(BLOCKS[id].hard);
    if (id === GLOWNODE) {
      run.shards += 1;
      audio.shard();
      hud.toast(run.shards >= SHARD_GOAL ? 'The last Dawnshard answers the tower' : `Dawnshard ${run.shards} of ${SHARD_GOAL}`, 2.4);
      if (run.shards >= SHARD_GOAL) {
        lightBeacon();
        state.winDelay = 2.4;
      }
    } else {
      run.inventory[id] = Math.min(99, (run.inventory[id] || 0) + 1);
    }
  }

  function tryPlace(spot) {
    const id = HOTBAR[run.slot];
    if (!id || (run.inventory[id] || 0) <= 0) {
      hud.toast(`No ${BLOCKS[id].name} left — mine more`, 1.4);
      audio.dig(0.2);
      return;
    }
    const x = spot.x + spot.normal[0];
    const y = spot.y + spot.normal[1];
    const z = spot.z + spot.normal[2];
    if (player.overlapsBlock(x, y, z)) return;
    if (!world.place(x, y, z, id)) return;
    run.inventory[id] -= 1;
    run.placed += 1;
    audio.place();
  }

  function mine(dt, spot) {
    const key = `${spot.x},${spot.y},${spot.z}`;
    if (key !== state.mineKey) {
      state.mineKey = key;
      state.mineProgress = 0;
      state.mineTick = 0;
    }
    const hardness = BLOCKS[spot.id].hard;
    if (!Number.isFinite(hardness)) return;
    state.mineProgress += dt;
    state.mineTick -= dt;
    if (state.mineTick <= 0) {
      state.mineTick = 0.19;
      audio.dig(hardness);
      spawnDebris(spot.x + spot.normal[0] * 0.42, spot.y + spot.normal[1] * 0.42, spot.z + spot.normal[2] * 0.42, spot.id, 2);
    }
    run.mining = Math.min(1, state.mineProgress / hardness);
    if (state.mineProgress >= hardness) {
      breakBlock(spot);
      state.mineProgress = 0;
      state.mineKey = '';
      run.mining = 0;
    }
  }

  /** One fixed step of play. */
  function update(dt, frame) {
    state.flipCooldown = Math.max(0, state.flipCooldown - dt);
    // Camera roll eases toward the gravity it belongs to.
    const rollTarget = player.body.gravity > 0 ? Math.PI : 0;
    const rollStep = Math.min(1, dt * 6.5);
    camera.roll += (rollTarget - camera.roll) * rollStep;
    if (Math.abs(camera.roll - rollTarget) < 0.004) camera.roll = rollTarget;
    camera.fov += ((player.body.gravity > 0 ? 1.29 : 1.22) - camera.fov) * Math.min(1, dt * 3);

    if (run.mode !== MODE_PLAY) {
      updateDebris(dt);
      return;
    }

    run.time += dt;
    run.day = (run.day + dt / DAY_LENGTH) % 1;
    run.shards = Math.max(0, Math.min(SHARD_GOAL, run.shards));

    if (frame.flip) flipGravity();
    if (frame.wheel) run.slot = (run.slot + frame.wheel + HOTBAR.length) % HOTBAR.length;
    if (frame.slot >= 0 && frame.slot < HOTBAR.length) run.slot = frame.slot;

    const beforeWater = player.body.inWater;
    // Screen-right follows the camera's roll, so strafing stays intuitive upside down.
    const rollFlip = Math.cos(camera.roll) < 0 ? -1 : 1;
    const right = [Math.cos(camera.yaw) * rollFlip, 0, -Math.sin(camera.yaw) * rollFlip];
    player.update(dt, {
      forward: frame.forward,
      strafe: frame.strafe,
      jump: frame.jump,
      sprint: frame.sprint,
      yaw: camera.yaw,
      right,
    });
    if (player.body.inWater && !beforeWater) audio.splash();

    const pose = player.eye();
    camera.x = pose.x;
    camera.y = pose.y;
    camera.z = pose.z;

    // Footsteps, scaled by speed.
    const moving = Math.hypot(player.body.vx, player.body.vz) > 0.8 && player.body.onGround;
    state.stepTimer -= dt;
    if (moving && state.stepTimer <= 0) {
      state.stepTimer = frame.sprint ? 0.3 : 0.42;
      audio.step();
    }

    const spot = player.raycast(camera.yaw, camera.pitch, REACH);
    state.target = spot;
    if (spot && frame.dig) mine(dt, spot);
    else {
      state.mineProgress = 0;
      run.mining = 0;
      state.mineKey = '';
    }
    if (spot && frame.place) tryPlace(spot);

    if (player.touchingHazard()) {
      lose('The Gloom took you');
    } else if (run.side === 'sky' && player.body.y > 78) {
      lose('Lost to the empty sky');
    } else if (player.body.y < -4) {
      lose('Lost to the empty sky');
    }

    if (state.winDelay > 0) {
      state.winDelay -= dt;
      if (state.winDelay <= 0) win();
    }

    updateDebris(dt);
  }

  function updateDebris(dt) {
    const g = player.body.gravity;
    for (let i = state.debris.length - 1; i >= 0; i -= 1) {
      const bit = state.debris[i];
      bit.life -= dt;
      if (bit.life <= 0) {
        state.debris.splice(i, 1);
        continue;
      }
      bit.vy += g * 22 * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.z += bit.vz * dt;
      bit.spin += dt * 3;
    }
  }

  function start() {
    reset();
    hud.hideSplash();
    hud.hideEnd();
    hud.showHud(true);
  }

  /** Everything the HUD needs, as a plain snapshot. */
  function snapshot() {
    return {
      mode: run.mode, time: run.time, shards: run.shards, slot: run.slot,
      inventory: run.inventory, mining: run.mining, side: run.side,
    };
  }

  /** Presentation target for the renderer: aimed block plus mining stage. */
  function view() {
    let target = null;
    if (state.target && run.mode === MODE_PLAY) {
      target = {
        ...state.target,
        stage: run.mining > 0 ? Math.min(3, Math.floor(run.mining * 4)) : -1,
      };
    }
    return { target, debris: state.debris };
  }

  return {
    world, player, run, camera, state, reset, start, update, snapshot, view, flipGravity,
    spawnPoint, faceSpawnView,
    setPosition(x, y, z) {
      player.spawnAt(x, y, z);
    },
  };
}
