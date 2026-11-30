// The screenshot scenes behind ?shot=title|day|night|end. Each one plays the
// real rules forward from a fresh world, steered by the autopilot (or, for the
// end scene, by the doomed pilot that never eats, fights or builds), so the
// frame is what a real game looks like and the same seed always gives the same
// frame.

import { DAY_FRACTION, STEP } from './config.js';
import { autopilotInput, doomedInput, isNight } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 9;
const DAY_LIMIT_SECONDS = 150;
const NIGHT_LIMIT_SECONDS = 260;
const END_LIMIT_SECONDS = 600;

function simulate(world, inputFn, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, inputFn(world.state), false);
    if (events & 1) return true;
  }
  return world.state.over;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best score to show. Unknown names stage the title.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    for (let index = 0; index < DAY_LIMIT_SECONDS / STEP; index += 1) {
      world.step(STEP, autopilotInput(world.state), false);
      const state = world.state;
      if (state.fires.length > 0 && state.player.gatherNode && state.phase > 0.25 && state.phase < 0.5) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    for (let index = 0; index < NIGHT_LIMIT_SECONDS / STEP; index += 1) {
      world.step(STEP, autopilotInput(world.state), false);
      const state = world.state;
      if (isNight(state.phase) && state.wolves.length >= 2 && state.fires.length > 0) {
        const near = state.wolves.some(
          (wolf) => Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y) < 430,
        );
        if (near) break;
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    simulate(world, doomedInput, END_LIMIT_SECONDS);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  simulate(world, autopilotInput, TITLE_SECONDS);
  return { screen: SCREEN_TITLE, best: 0 };
}

export { DAY_FRACTION };
