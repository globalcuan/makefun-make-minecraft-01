// The DOM HUD: hotbar with painted block icons, Dawnshard counter and clock, a side pill
// that names which world you are in, the help panel, mining bar, toasts and end screens.
import { BLOCKS, HOTBAR, SHARD_GOAL } from './config.js';
import { copyTile } from './textures.js';

const $ = (id) => document.getElementById(id);

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createHud(atlas) {
  const hud = $('hud');
  const splash = $('splash');
  const end = $('end');
  const hotbar = $('hotbar');
  const sidePill = $('sidepill');
  const sideName = $('sidename');
  const sideSub = $('sidesub');
  const shardCount = $('shardcount');
  const clock = $('clock');
  const toastEl = $('toast');
  const mining = $('mining');
  const mineFill = $('minefill');

  const slots = [];
  for (let i = 0; i < HOTBAR.length; i += 1) {
    const id = HOTBAR[i];
    const slot = document.createElement('div');
    slot.className = 'slot';
    const icon = copyTile(atlas, BLOCKS[id].tiles.side);
    icon.width = 64;
    icon.height = 64;
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(i + 1);
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = '0';
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = BLOCKS[id].name;
    slot.append(icon, key, count, tag);
    hotbar.append(slot);
    slots.push({ el: slot, count, last: -1 });
  }

  let toastTimer = 0;
  let lastSide = null;
  let lastShards = -1;
  let lastClock = '';
  let lastSlot = -1;

  function toast(text, seconds = 2.2) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), seconds * 1000);
  }

  function update(run) {
    if (run.side !== lastSide) {
      lastSide = run.side;
      const sky = run.side === 'sky';
      sidePill.classList.toggle('sky', sky);
      sideName.textContent = sky ? 'Skyside' : 'Groundside';
      sideSub.textContent = sky ? 'gravity pulls upward' : 'gravity pulls down';
    }
    if (run.shards !== lastShards) {
      lastShards = run.shards;
      shardCount.textContent = String(run.shards);
    }
    const time = formatTime(run.time);
    if (time !== lastClock) {
      lastClock = time;
      clock.textContent = time;
    }
    if (run.slot !== lastSlot) {
      lastSlot = run.slot;
      slots.forEach((slot, i) => slot.el.classList.toggle('selected', i === run.slot));
    }
    for (let i = 0; i < slots.length; i += 1) {
      const amount = run.inventory[HOTBAR[i]] || 0;
      if (amount !== slots[i].last) {
        slots[i].last = amount;
        slots[i].count.textContent = String(amount);
      }
    }
    if (run.mining > 0) {
      mining.classList.add('show');
      mineFill.style.width = `${Math.round(Math.min(1, run.mining) * 100)}%`;
    } else {
      mining.classList.remove('show');
    }
  }

  function showHud(visible) {
    hud.classList.toggle('hidden', !visible);
  }

  function showSplash(paused) {
    splash.classList.remove('hidden');
    splash.querySelector('.sub').textContent = paused ? 'Paused — the world holds its breath' : 'A two-sided voxel world';
    $('playbutton').textContent = paused ? '▸ Click to resume' : '▸ Click to play';
    splash.querySelector('.blurb').innerHTML = paused
      ? 'Your pick is still warm. The Dawnshards wait where you left them.'
      : 'Mine the sunlit meadow. Find six Dawnshards hidden in the dark. Then press <b style="color:#ffd9a0">F</b> — fall up to the island’s underside, where the whole world hangs upside down and still answers to your pick.';
  }

  function hideSplash() {
    splash.classList.add('hidden');
  }

  function showEnd(run, best) {
    end.classList.remove('hidden');
    const won = run.mode === 'won';
    $('endkicker').textContent = won ? 'Dawn returned' : 'Run over';
    $('endtitle').textContent = won ? 'The Beacon Wakes' : run.death || 'Lost to the dark';
    $('endtext').textContent = won
      ? `Every Dawnshard is set in the tower. Its light spills across the meadow and up onto the island’s underside.${best ? ` Best time ${formatTime(best)}.` : ''}`
      : 'The tower’s beacon is still dark. Try another route — faster, deeper, or upside down.';
    $('endtime').textContent = formatTime(run.time);
    $('endshards').textContent = `${run.shards} / ${SHARD_GOAL}`;
    $('enddug').textContent = String(run.dug);
    $('again').textContent = won ? 'Click or press R to fall again' : 'Click or press R to try again';
  }

  function hideEnd() {
    end.classList.add('hidden');
  }

  return {
    update, toast, showHud, showSplash, hideSplash, showEnd, hideEnd,
    splash, end, hotbar,
  };
}
