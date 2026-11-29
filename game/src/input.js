// Keyboard and mouse, through pointer lock: mouse look, WASD, jump, sprint, the hotbar by
// number key or wheel, and the two mouse buttons. Impulses are taken once per frame.

export function createInput(canvas) {
  const held = new Set();
  let lookX = 0;
  let lookY = 0;
  let wheel = 0;
  let dig = false;
  let place = false;
  let flip = false;
  let restart = false;
  let slot = -1;
  let locked = false;

  const requestLock = () => {
    if (canvas.requestPointerLock) canvas.requestPointerLock();
  };

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (!locked) {
      held.clear();
      dig = false;
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      held.add(event.code);
      return;
    }
    if (/^Digit[1-9]$/.test(event.code)) slot = Number(event.code.slice(5)) - 1;
    if (event.code === 'KeyF') flip = true;
    if (event.code === 'KeyR') restart = true;
    held.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    dig = false;
  });

  document.addEventListener('mousemove', (event) => {
    if (!locked) return;
    lookX += event.movementX || 0;
    lookY += event.movementY || 0;
  });

  document.addEventListener('mousedown', (event) => {
    if (!locked) return;
    if (event.button === 0) dig = true;
    if (event.button === 2) place = true;
  });
  document.addEventListener('mouseup', (event) => {
    if (event.button === 0) dig = false;
  });
  document.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    wheel += Math.sign(event.deltaY);
    event.preventDefault();
  }, { passive: false });

  return {
    requestLock,
    get locked() {
      return locked;
    },
    /** Everything the frame needs, with impulses cleared. */
    take(yaw) {
      const frame = {
        lookX,
        lookY,
        wheel,
        dig,
        place,
        flip,
        restart,
        slot,
        forward: (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0),
        strafe: (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0),
        jump: held.has('Space'),
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        yaw,
      };
      lookX = 0;
      lookY = 0;
      wheel = 0;
      place = false;
      flip = false;
      restart = false;
      slot = -1;
      return frame;
    },
    release() {
      held.clear();
      dig = false;
      place = false;
      flip = false;
      restart = false;
    },
  };
}
