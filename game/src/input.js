// Keyboard and pointer input. The world wants four things each step — an aim direction, an
// optional mouse aim angle, whether the cast/reel button is held, and whether it was just
// pressed — plus one-shot actions (pause, restart, mute, log, free mode) queued as bit flags
// and taken once by the loop, so a press between two frames is never lost or counted twice.

export const ACTION_PAUSE = 1;
export const ACTION_RESTART = 2;
export const ACTION_MUTE = 4;
export const ACTION_LOG = 8;
export const ACTION_FREE = 16;
export const ACTION_CONFIRM = 32;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

export function createInput(target) {
  let left = false;
  let right = false;
  let keyHold = false;
  let mouseHold = false;
  let pressed = false;
  let actions = 0;
  const mouse = { x: -1, y: -1, seen: false };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (event.code === 'Space') event.preventDefault();
      return;
    }
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (event.code === 'Space') {
      keyHold = true;
      pressed = true;
      actions |= ACTION_CONFIRM;
    } else if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyR') actions |= ACTION_RESTART;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'KeyL') actions |= ACTION_LOG;
    else if (event.code === 'KeyF') actions |= ACTION_FREE;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (event.code === 'Space') keyHold = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    keyHold = false;
    mouseHold = false;
  });
  target.addEventListener('pointermove', (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    mouse.seen = true;
  });
  target.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    mouse.seen = true;
    mouseHold = true;
    pressed = true;
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  });
  window.addEventListener('pointerup', () => {
    mouseHold = false;
  });
  target.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    mouse,
    /** The world's input for one step; `aimAngle` is filled in by the caller from the mouse. */
    frame() {
      const input = {
        aim: (right ? 1 : 0) - (left ? 1 : 0),
        aimAngle: null,
        hold: keyHold || mouseHold,
        press: pressed,
      };
      pressed = false;
      return input;
    },
    /** The one-shot actions since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
