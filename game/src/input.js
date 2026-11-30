// Keyboard and mouse, read fresh every frame. Movement keys give a direction;
// action keys are edge-triggered (pressed once per keydown) and consumed by the
// loop through takeActions(). A mouse click on the field sets a gather target
// (walk there and gather the nearest node); a click on a HUD build button builds.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_ATTACK = 8;
export const ACTION_EAT = 16;
export const ACTION_BUILD_FIRE = 32;
export const ACTION_BUILD_SHELTER = 64;
export const ACTION_SELECT_FIRE = 128;
export const ACTION_SELECT_SHELTER = 256;
export const ACTION_MUTE = 512;

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_CONFIRM,
  p: ACTION_PAUSE,
  P: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  e: ACTION_GATHER,
  E: ACTION_GATHER,
  q: ACTION_EAT,
  Q: ACTION_EAT,
  b: ACTION_BUILD_FIRE,
  B: ACTION_BUILD_FIRE,
  1: ACTION_SELECT_FIRE,
  2: ACTION_SELECT_SHELTER,
  m: ACTION_MUTE,
  M: ACTION_MUTE,
};

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  W: [0, -1],
  S: [0, 1],
  A: [-1, 0],
  D: [1, 0],
};

export function createInput(canvas, toField) {
  const held = new Set();
  let queued = 0;
  let click = null;
  let clickHandled = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.key);
    const action = KEY_ACTIONS[event.key];
    if (action) {
      queued |= action;
      event.preventDefault();
    }
    if (MOVE_KEYS[event.key]) event.preventDefault();
  }

  function onKeyUp(event) {
    held.delete(event.key);
  }

  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    const point = toField(event.clientX - rect.left, event.clientY - rect.top);
    click = { x: point.x, y: point.y };
    clickHandled = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** Normalised movement direction from the keys currently held. */
    direction() {
      let x = 0;
      let y = 0;
      for (const key of held) {
        const move = MOVE_KEYS[key];
        if (move) {
          x += move[0];
          y += move[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    /** Actions pressed since the last call; each is reported once. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    /** The latest field-space click not yet consumed, or null. */
    takeClick() {
      if (!click || clickHandled) return null;
      clickHandled = true;
      return click;
    },
    /** Space is the attack key: held-down repeats the swing. */
    attackHeld() {
      return held.has(' ');
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
    },
  };
}
