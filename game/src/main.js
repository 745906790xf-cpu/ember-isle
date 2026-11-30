// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and game over. The title screen runs the autopilot behind the panel,
// so the island is alive before you start.
//
// ?seed=N fixes the island. ?shot=title|day|night|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  ACTION_ATTACK,
  ACTION_BUILD_FIRE,
  ACTION_BUILD_SHELTER,
  ACTION_CONFIRM,
  ACTION_EAT,
  ACTION_GATHER,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_SELECT_FIRE,
  ACTION_SELECT_SHELTER,
  createInput,
} from './input.js';
import {
  BUILD_BUTTONS,
  EAT_BUTTON,
  EVENT_BUILD,
  EVENT_DAY,
  EVENT_DENIED,
  EVENT_EAT,
  EVENT_GATHER,
  EVENT_HOWL,
  EVENT_HURT,
  EVENT_KILL,
  EVENT_NIGHT,
  EVENT_OVER,
  createWorld,
} from './world.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, 'fire');
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const deviceX = clientX * (canvas.width / rect.width);
    const deviceY = clientY * (canvas.height / rect.height);
    const view = renderer.view;
    return { x: (deviceX - view.x) / view.scale, y: (deviceY - view.y) / view.scale };
  });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let selectedBuild = 'fire';
  let accumulator = 0;
  let last = performance.now();

  // For the automated play test: the live state, read-only from outside.
  window.__ember = {
    state: world.state,
    get screen() {
      return screen;
    },
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood, stone and berries. Build a campfire before night.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.gameOver();
    announce(`Game over. You survived ${world.state.day} days. Score ${world.state.score}. Best ${best}.`);
  }

  function playEventSounds(events) {
    if (events & EVENT_GATHER) audio.chop();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_DENIED) audio.denied();
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_KILL) audio.wolfDie();
    if (events & EVENT_NIGHT) audio.howl();
    if (events & EVENT_DAY) audio.dawn();
  }

  function handleClick(click) {
    if (!click) return null;
    for (const button of BUILD_BUTTONS) {
      if (click.x >= button.x && click.x <= button.x + button.w && click.y >= button.y && click.y <= button.y + button.h) {
        selectedBuild = button.kind;
        return { build: button.kind };
      }
    }
    if (click.x >= EAT_BUTTON.x && click.x <= EAT_BUTTON.x + EAT_BUTTON.w && click.y >= EAT_BUTTON.y && click.y <= EAT_BUTTON.y + EAT_BUTTON.h) {
      return { eat: true };
    }
    return { click };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) audio.toggleMute();
    if (actions & (ACTION_SELECT_FIRE | ACTION_SELECT_SHELTER)) {
      selectedBuild = actions & ACTION_SELECT_FIRE ? 'fire' : 'shelter';
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }

    let worldInput = null;
    if (screen === SCREEN_TITLE) {
      worldInput = null; // autopilot plays the attract mode
    } else if (screen === SCREEN_PLAY) {
      const clickAction = handleClick(click);
      worldInput = {
        move: input.direction(),
        gather: Boolean(actions & ACTION_GATHER),
        attack: input.attackHeld(),
        eat: Boolean(actions & ACTION_EAT) || Boolean(clickAction && clickAction.eat),
        build:
          actions & ACTION_BUILD_FIRE
            ? selectedBuild
            : clickAction && clickAction.build
              ? clickAction.build
              : null,
        click: clickAction && clickAction.click ? clickAction.click : null,
      };
      if (actions & (ACTION_CONFIRM | ACTION_GATHER | ACTION_EAT | ACTION_BUILD_FIRE)) audio.unlock();
    }

    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        const events = world.step(STEP, worldInput, screen === SCREEN_TITLE);
        accumulator -= STEP;
        if (screen === SCREEN_PLAY) playEventSounds(events);
        if (events & EVENT_OVER) {
          endGame();
          break;
        }
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, selectedBuild);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A click anywhere also starts the game from the title or game-over screens.
  canvas.addEventListener('pointerdown', () => {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      audio.unlock();
      startGame();
    }
  });

  announce('Ember Isle. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
