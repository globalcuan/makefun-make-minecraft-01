// Boot and the frame loop. Builds the atlas, HUD, world and renderer; drives pointer lock,
// the fixed-step simulation, the pause and end screens, and the ?shot= screenshot path.
import { STEP } from './config.js';
import { createAudio } from './audio.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './renderer.js';
import { stageShot } from './shots.js';
import { buildAtlas } from './textures.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261128;

const canvas = document.getElementById('game');
const atlas = buildAtlas();
const hud = createHud(atlas.canvas);
const audio = createAudio();
const game = createGame(seed, audio, hud);
const renderer = createRenderer(canvas, game.world, atlas.canvas);
const input = createInput(canvas);

window.__upfall = { game, renderer, hud };

function paint(dt) {
  renderer.driftClouds(dt);
  const view = game.view();
  renderer.draw({
    camera: { ...game.camera },
    timeOfDay: game.run.day,
    target: view.target,
    debris: view.debris,
  });
  hud.update(game.snapshot());
}

function resumePlay() {
  audio.resume();
  hud.hideSplash();
  hud.hideEnd();
  hud.showHud(true);
  game.run.mode = MODE_PLAY;
  input.requestLock();
}

function startFresh() {
  audio.resume();
  game.start();
  renderer.rebuildAll();
  hud.hideEnd();
  input.release();
  input.requestLock();
}

document.addEventListener('pointerdown', () => audio.resume(), { once: true });
document.addEventListener('keydown', () => audio.resume(), { once: true });

// R starts a fresh run straight from the key event, so pointer lock is allowed to re-engage.
document.addEventListener('keydown', (event) => {
  if (event.code === 'KeyR' && game.run.mode !== MODE_TITLE) {
    event.preventDefault();
    startFresh();
  }
});

document.getElementById('playbutton').addEventListener('click', (event) => {
  event.stopPropagation();
  if (game.run.mode === MODE_TITLE) startFresh();
  else resumePlay();
});

document.getElementById('splash').addEventListener('click', () => {
  if (game.run.mode === MODE_TITLE) startFresh();
  else if (game.run.mode === MODE_PAUSED) resumePlay();
});

document.getElementById('end').addEventListener('click', () => {
  if (game.run.mode === MODE_WON || game.run.mode === MODE_LOST) startFresh();
});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && game.run.mode === MODE_PLAY) {
    game.run.mode = MODE_PAUSED;
    hud.showSplash(true);
    input.release();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.run.mode === MODE_PLAY) {
    game.run.mode = MODE_PAUSED;
    hud.showSplash(true);
    input.release();
    if (document.exitPointerLock) document.exitPointerLock();
  }
});

function run() {
  let last = performance.now();
  let accumulator = 0;
  const heldFrame = { flip: false, place: false, wheel: 0, slot: -1 };

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const look = input.take(game.camera.yaw);

    if (game.run.mode === MODE_PLAY) {
      game.camera.yaw -= look.lookX * 0.0023;
      game.camera.pitch = Math.max(-1.52, Math.min(1.52, game.camera.pitch - look.lookY * 0.0023));
    }

    const running = game.run.mode === MODE_PLAY;
    if (running) {
      accumulator += dt;
      let first = true;
      while (accumulator >= STEP) {
        const stepFrame = first
          ? { ...look, yaw: game.camera.yaw, pitch: game.camera.pitch }
          : { ...heldFrame, ...look, lookX: 0, lookY: 0, yaw: game.camera.yaw, pitch: game.camera.pitch, flip: false, place: false, wheel: 0, slot: -1 };
        game.update(STEP, stepFrame);
        first = false;
        accumulator -= STEP;
      }
      if (game.run.mode === MODE_WON || game.run.mode === MODE_LOST) {
        if (document.exitPointerLock && document.pointerLockElement === canvas) document.exitPointerLock();
        game.camera.yaw = look.yaw;
      }
    } else {
      accumulator = 0;
      game.update(0, { ...heldFrame, forward: 0, strafe: 0, jump: false, sprint: false, right: [1, 0, 0], yaw: game.camera.yaw });
    }

    paint(dt);
  }

  // A first quiet frame so the title screen is already a beautiful view.
  paint(0);
  requestAnimationFrame(frame);
}

if (shotName) {
  stageShot(shotName, game, hud, renderer);
  let painted = 0;
  const paintShot = () => {
    paint(0.016);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paintShot);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paintShot);
} else {
  run();
}
