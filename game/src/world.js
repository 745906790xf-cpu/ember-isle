// The rules of Ember Isle: one castaway on a small island, a day-night cycle,
// gathering (wood, stone, berries), building (campfire, shelter), hunger and
// health, and wolves that hunt at night. Pure data in, pure data out: the
// renderer only reads state, and the loop only feeds input. Seeded, so the
// same seed and the same inputs always play the same game.

import {
  BUILD,
  DAY_FRACTION,
  DAY_LENGTH,
  FIELD,
  ISLAND,
  NEEDS,
  NODE,
  PLAYER,
  SCORE,
  STEP,
  WOLF,
} from './config.js';
import { randomInt } from './random.js';

export const EVENT_OVER = 1;
export const EVENT_HURT = 2;
export const EVENT_GATHER = 4;
export const EVENT_BUILD = 8;
export const EVENT_EAT = 16;
export const EVENT_KILL = 32;
export const EVENT_DAY = 64;
export const EVENT_NIGHT = 128;
export const EVENT_DENIED = 256;
export const EVENT_HOWL = 512;

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';

const INITIAL_NODES = [
  [KIND_TREE, 11],
  [KIND_ROCK, 7],
  [KIND_BUSH, 7],
];
const MAX_NODES = { tree: 16, rock: 11, bush: 12 };
const DAWN_SPROUT = [
  [KIND_TREE, 2],
  [KIND_ROCK, 1],
  [KIND_BUSH, 2],
];

/** 0 = full daylight, 1 = deep night. Smooth through dawn and dusk. */
export function darknessAt(phase) {
  if (phase < DAY_FRACTION) {
    const t = phase / DAY_FRACTION;
    if (t < 0.06) return 0.55 * (1 - t / 0.06);
    if (t > 0.94) return 0.55 * ((t - 0.94) / 0.06);
    return 0;
  }
  const t = (phase - DAY_FRACTION) / (1 - DAY_FRACTION);
  if (t < 0.08) return 0.55 * (t / 0.08);
  if (t > 0.92) return 0.55 * (1 - (t - 0.92) / 0.08);
  return 0.55;
}

export function isNight(phase) {
  return phase >= DAY_FRACTION;
}

/** Screen-space rectangles of the HUD build buttons (field coordinates). */
export const BUILD_BUTTONS = [
  { kind: 'fire', x: 470, y: 664, w: 150, h: 44 },
  { kind: 'shelter', x: 630, y: 664, w: 150, h: 44 },
];
export const EAT_BUTTON = { x: 1072, y: 14, w: 194, h: 44 };

function insideIsland(x, y, margin) {
  const dx = (x - ISLAND.cx) / (ISLAND.rx - margin);
  const dy = (y - ISLAND.cy) / (ISLAND.ry - margin);
  return dx * dx + dy * dy <= 1;
}

function randomIslandPoint(random, margin) {
  for (let tries = 0; tries < 40; tries += 1) {
    const x = ISLAND.cx + (random() * 2 - 1) * (ISLAND.rx - margin);
    const y = ISLAND.cy + (random() * 2 - 1) * (ISLAND.ry - margin);
    if (insideIsland(x, y, margin)) return { x, y };
  }
  return { x: ISLAND.cx, y: ISLAND.cy };
}

export function createWorld(random) {
  const state = {
    day: 1,
    phase: 0.12,
    time: 0,
    health: 100,
    hunger: 100,
    score: 0,
    kills: 0,
    builds: 0,
    gathered: 0,
    inv: { wood: 0, stone: 0, berry: 0 },
    player: {
      x: ISLAND.cx,
      y: ISLAND.cy + 60,
      faceX: 0,
      faceY: -1,
      swingT: 0,
      hurtT: 0,
      gatherT: 0,
      gatherNode: null,
      moveTarget: null,
      moving: false,
    },
    nodes: [],
    fires: [],
    shelters: [],
    wolves: [],
    parts: [],
    toasts: [],
    wolvesToSpawn: 0,
    wolfSpawnT: 0,
    rainT: 0,
    raining: false,
    over: false,
  };

  let nextNodeId = 1;
  let nextWolfId = 1;

  function toast(text) {
    state.toasts.push({ text, t: 4 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function addNode(kind) {
    const point = randomIslandPoint(random, 46);
    const hits = kind === KIND_BUSH ? NODE.bushHits : kind === KIND_ROCK ? NODE.rockHits : NODE.treeHits;
    state.nodes.push({
      id: nextNodeId,
      kind,
      x: point.x,
      y: point.y,
      hits,
      maxHits: hits,
      shakeT: 0,
      sway: random() * Math.PI * 2,
    });
    nextNodeId += 1;
  }

  function spawnNodes() {
    for (const [kind, count] of INITIAL_NODES) {
      for (let i = 0; i < count; i += 1) addNode(kind);
    }
  }

  function nearestNode(x, y, kind, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const node of state.nodes) {
      if (kind && node.kind !== kind) continue;
      const dist = Math.hypot(node.x - x, node.y - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = node;
      }
    }
    return best;
  }

  function nearestFire(x, y) {
    let best = Infinity;
    for (const fire of state.fires) best = Math.min(best, Math.hypot(fire.x - x, fire.y - y));
    return best;
  }

  function nearestShelter(x, y) {
    let best = Infinity;
    for (const shelter of state.shelters) best = Math.min(best, Math.hypot(shelter.x - x, shelter.y - y));
    return best;
  }

  function burst(x, y, kind, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      state.parts.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 20,
        life: 0.5 + random() * 0.5,
        maxLife: 1,
        kind,
        size: 3 + random() * 4,
      });
    }
    if (state.parts.length > 220) state.parts.splice(0, state.parts.length - 220);
  }

  function spawnWolf() {
    const angle = random() * Math.PI * 2;
    const x = ISLAND.cx + Math.cos(angle) * (ISLAND.rx - 30);
    const y = ISLAND.cy + Math.sin(angle) * (ISLAND.ry - 30);
    state.wolves.push({ id: nextWolfId, x, y, hp: WOLF.hp, attackCd: 0, howlT: 0.4, vx: 0, vy: 0 });
    nextWolfId += 1;
    return true;
  }

  function tryBuild(kind) {
    const cost = BUILD[kind];
    const player = state.player;
    if (state.inv.wood < cost.wood || state.inv.stone < cost.stone) return EVENT_DENIED;
    if (!insideIsland(player.x, player.y, 60)) return EVENT_DENIED;
    const list = kind === 'fire' ? state.fires : state.shelters;
    for (const placed of list) {
      if (Math.hypot(placed.x - player.x, placed.y - player.y) < 90) return EVENT_DENIED;
    }
    state.inv.wood -= cost.wood;
    state.inv.stone -= cost.stone;
    list.push({ x: player.x, y: player.y, flame: random() * Math.PI * 2 });
    state.builds += 1;
    state.score += SCORE.perBuild;
    burst(player.x, player.y, 'build', 14, 90);
    if (kind === 'fire') toast('Campfire built — its light keeps the wolves back');
    else toast('Shelter built — rest near it to mend your wounds');
    return EVENT_BUILD;
  }

  function tryEat() {
    if (state.inv.berry <= 0) return EVENT_DENIED;
    if (state.hunger >= 100) return EVENT_DENIED;
    state.inv.berry -= 1;
    state.hunger = Math.min(100, state.hunger + NEEDS.hungerEat);
    burst(state.player.x, state.player.y - 10, 'eat', 6, 40);
    return EVENT_EAT;
  }

  function gatherTick(dt) {
    const player = state.player;
    const node = player.gatherNode;
    if (!node || node.hits <= 0) {
      player.gatherNode = null;
      player.gatherT = 0;
      return 0;
    }
    const dist = Math.hypot(node.x - player.x, node.y - player.y);
    if (dist > PLAYER.gatherRange + 14) {
      player.gatherT = 0;
      return 0;
    }
    player.faceX = (node.x - player.x) / (dist || 1);
    player.faceY = (node.y - player.y) / (dist || 1);
    player.gatherT += dt;
    if (player.gatherT < PLAYER.gatherTime) return 0;
    player.gatherT = 0;
    node.hits -= 1;
    node.shakeT = 0.25;
    let gained = 0;
    let kind = 'wood';
    if (node.kind === KIND_TREE) {
      state.inv.wood += NODE.woodPerHit;
      gained = NODE.woodPerHit;
      kind = 'wood';
    } else if (node.kind === KIND_ROCK) {
      state.inv.stone += NODE.stonePerHit;
      gained = NODE.stonePerHit;
      kind = 'stone';
    } else {
      state.inv.berry += NODE.berryPerHit;
      gained = NODE.berryPerHit;
      kind = 'berry';
    }
    state.gathered += gained;
    state.score += SCORE.perGather * gained;
    burst(node.x, node.y - 8, kind, 8, 70);
    if (node.hits <= 0) {
      state.nodes = state.nodes.filter((n) => n !== node);
      player.gatherNode = null;
    }
    return EVENT_GATHER;
  }

  function swingHit() {
    const player = state.player;
    let events = 0;
    for (const wolf of state.wolves) {
      const dx = wolf.x - player.x;
      const dy = wolf.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > PLAYER.swingRange + WOLF.radius) continue;
      const dot = (dx * player.faceX + dy * player.faceY) / (dist || 1);
      if (dot < Math.cos(PLAYER.swingArc)) continue;
      wolf.hp -= 1;
      wolf.x += (dx / (dist || 1)) * 46;
      wolf.y += (dy / (dist || 1)) * 46;
      burst(wolf.x, wolf.y, 'hit', 10, 110);
      if (wolf.hp <= 0) {
        state.wolves = state.wolves.filter((w) => w !== wolf);
        state.kills += 1;
        state.score += SCORE.perKill;
        state.inv.berry += 1;
        toast('Wolf driven off — you take its meat (+1 food)');
        events |= EVENT_KILL;
      }
    }
    return events;
  }

  function stepWolves(dt) {
    const player = state.player;
    let events = 0;
    if (state.wolvesToSpawn > 0) {
      state.wolfSpawnT -= dt;
      if (state.wolfSpawnT <= 0) {
        state.wolfSpawnT = 3;
        state.wolvesToSpawn -= 1;
        if (spawnWolf()) events |= EVENT_HOWL;
      }
    }
    for (const wolf of state.wolves) {
      if (wolf.howlT > 0) wolf.howlT -= dt;
      if (wolf.attackCd > 0) wolf.attackCd -= dt;
      const dx = player.x - wolf.x;
      const dy = player.y - wolf.y;
      const dist = Math.hypot(dx, dy) || 1;
      const fireDist = nearestFire(wolf.x, wolf.y);
      const shelterDist = nearestShelter(wolf.x, wolf.y);
      let mx = dx / dist;
      let my = dy / dist;
      if (fireDist < WOLF.fireKeepOut) {
        const fire = state.fires.reduce((a, b) => (Math.hypot(a.x - wolf.x, a.y - wolf.y) < Math.hypot(b.x - wolf.x, b.y - wolf.y) ? a : b));
        const fx = (wolf.x - fire.x) / (Math.hypot(wolf.x - fire.x, wolf.y - fire.y) || 1);
        const fy = (wolf.y - fire.y) / (Math.hypot(wolf.x - fire.x, wolf.y - fire.y) || 1);
        mx = fx * 0.8 + mx * 0.2;
        my = fy * 0.8 + my * 0.2;
      } else if (shelterDist < WOLF.shelterKeepOut) {
        const shelter = state.shelters.reduce((a, b) => (Math.hypot(a.x - wolf.x, a.y - wolf.y) < Math.hypot(b.x - wolf.x, b.y - wolf.y) ? a : b));
        const sx = (wolf.x - shelter.x) / (Math.hypot(wolf.x - shelter.x, wolf.y - shelter.y) || 1);
        const sy = (wolf.y - shelter.y) / (Math.hypot(wolf.x - shelter.x, wolf.y - shelter.y) || 1);
        mx = sx * 0.8 + mx * 0.2;
        my = sy * 0.8 + my * 0.2;
      }
      const speed = isNight(state.phase) ? WOLF.speedNight : WOLF.speed;
      wolf.x += mx * speed * dt;
      wolf.y += my * speed * dt;
      wolf.vx = mx;
      wolf.vy = my;
      if (dist < WOLF.biteRange + PLAYER.radius && wolf.attackCd <= 0 && player.hurtT <= 0) {
        wolf.attackCd = WOLF.attackCooldown;
        player.hurtT = PLAYER.hurtCooldown;
        state.health -= WOLF.damage;
        player.x += (dx / dist) * -26;
        player.y += (dy / dist) * -26;
        burst(player.x, player.y, 'hurt', 10, 100);
        events |= EVENT_HURT;
      }
    }
    return events;
  }

  function reset() {
    state.day = 1;
    state.phase = 0.12;
    state.time = 0;
    state.health = 100;
    state.hunger = 100;
    state.score = 0;
    state.kills = 0;
    state.builds = 0;
    state.gathered = 0;
    state.inv.wood = 0;
    state.inv.stone = 0;
    state.inv.berry = 0;
    state.player.x = ISLAND.cx;
    state.player.y = ISLAND.cy + 60;
    state.player.faceX = 0;
    state.player.faceY = -1;
    state.player.swingT = 0;
    state.player.hurtT = 0;
    state.player.gatherT = 0;
    state.player.gatherNode = null;
    state.player.moveTarget = null;
    state.player.moving = false;
    state.nodes = [];
    state.fires = [];
    state.shelters = [];
    state.wolves = [];
    state.parts = [];
    state.toasts = [];
    state.wolvesToSpawn = 0;
    state.wolfSpawnT = 0;
    state.rainT = 6 + random() * 20;
    state.raining = false;
    state.starveWarned = false;
    state.over = false;
    nextNodeId = 1;
    nextWolfId = 1;
    spawnNodes();
  }

  /**
   * Advance the world one fixed step. `input` is { move:{x,y}, gather, attack,
   * eat, build:'fire'|'shelter'|null, click:{x,y}|null }; null input means the
   * autopilot plays (title attract mode and screenshot staging).
   */
  function step(dt, input, attract) {
    if (state.over) return EVENT_OVER;
    const effective = input || autopilotInput(state);
    const player = state.player;
    let events = 0;

    const wasNight = isNight(state.phase);
    state.phase += dt / DAY_LENGTH;
    state.time += dt;
    if (state.phase >= 1) {
      state.phase -= 1;
      state.day += 1;
      state.score += SCORE.perDay;
      events |= EVENT_DAY;
      toast(`Day ${state.day} — the island is calm again`);
      for (const [kind, count] of DAWN_SPROUT) {
        const have = state.nodes.filter((n) => n.kind === kind).length;
        for (let i = 0; i < count && have + i < MAX_NODES[kind]; i += 1) addNode(kind);
      }
    }
    if (!wasNight && isNight(state.phase)) {
      state.wolvesToSpawn = Math.min(1 + state.day, 4);
      state.wolfSpawnT = 1.5;
      events |= EVENT_NIGHT;
      toast('Night falls — something howls in the dark…');
    }

    // Hunger and health.
    state.hunger = Math.max(0, state.hunger - NEEDS.hungerDrain * dt);
    const nearFire = nearestFire(player.x, player.y) < 280;
    const nearShelter = nearestShelter(player.x, player.y) < 150;
    if (state.hunger <= 0) {
      state.health -= NEEDS.healthStarve * dt;
      if (!state.starveWarned) {
        state.starveWarned = true;
        toast('Starving! Eat berries (Q)');
      }
    } else if (state.hunger > 5) {
      state.starveWarned = false;
    }
    if (isNight(state.phase) && !nearFire) {
      state.health -= NEEDS.healthCold * dt;
    }
    if (state.hunger > NEEDS.regenHungerAbove && (nearShelter || nearFire) && player.hurtT <= 0) {
      state.health = Math.min(100, state.health + NEEDS.healthRegen * dt);
    }
    if (player.hurtT > 0) player.hurtT -= dt;
    if (player.swingT > 0) player.swingT -= dt;

    // Weather: rain comes and goes in slow spells.
    state.rainT -= dt;
    if (state.rainT <= 0) {
      state.raining = !state.raining;
      state.rainT = state.raining ? 6 + random() * 8 : 14 + random() * 26;
    }

    // Mouse click: a node becomes a walk-and-gather target, anywhere else a walk target.
    if (effective.click) {
      const node = nearestNode(effective.click.x, effective.click.y, null, 46);
      if (node) {
        player.gatherNode = node;
        player.moveTarget = { x: node.x, y: node.y };
      } else {
        player.gatherNode = null;
        player.moveTarget = { x: effective.click.x, y: effective.click.y };
      }
    }

    // Movement: keys win over a click target.
    let mx = effective.move ? effective.move.x : 0;
    let my = effective.move ? effective.move.y : 0;
    if (mx === 0 && my === 0 && player.moveTarget) {
      const dx = player.moveTarget.x - player.x;
      const dy = player.moveTarget.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 8) {
        player.moveTarget = null;
      } else {
        mx = dx / dist;
        my = dy / dist;
      }
    }
    if (mx !== 0 || my !== 0) {
      player.moving = true;
      player.faceX = mx;
      player.faceY = my;
      const nx = player.x + mx * PLAYER.speed * dt;
      const ny = player.y + my * PLAYER.speed * dt;
      if (insideIsland(nx, player.y, 34)) player.x = nx;
      if (insideIsland(player.x, ny, 34)) player.y = ny;
    } else {
      player.moving = false;
    }

    // Gathering: E, or standing at a click target node.
    if (effective.gather && !player.gatherNode) {
      player.gatherNode = nearestNode(player.x, player.y, null, PLAYER.gatherRange);
    }
    if (player.gatherNode) events |= gatherTick(dt);

    // Attack: Space (or held) swings when ready.
    if (effective.attack && player.swingT <= 0) {
      player.swingT = PLAYER.swingTime;
      events |= swingHit();
    }

    // Build and eat.
    if (effective.build) events |= tryBuild(effective.build);
    if (effective.eat) events |= tryEat();

    events |= stepWolves(dt);

    // Particles: fire embers, drifting leaves, rain.
    for (const fire of state.fires) {
      if (random() < 0.5) {
        state.parts.push({
          x: fire.x + (random() * 2 - 1) * 10,
          y: fire.y - 4,
          vx: (random() * 2 - 1) * 12,
          vy: -34 - random() * 30,
          life: 0.6 + random() * 0.5,
          maxLife: 1.1,
          kind: 'ember',
          size: 2 + random() * 3,
        });
      }
    }
    if (random() < 0.06) {
      state.parts.push({
        x: random() * FIELD.width,
        y: -6,
        vx: 12 + random() * 20,
        vy: 26 + random() * 20,
        life: 6,
        maxLife: 6,
        kind: 'leaf',
        size: 3 + random() * 3,
      });
    }
    if (state.raining && random() < 0.7) {
      state.parts.push({
        x: random() * FIELD.width,
        y: -8,
        vx: -30,
        vy: 420,
        life: 1.6,
        maxLife: 1.6,
        kind: 'rain',
        size: 9,
      });
    }
    for (let i = state.parts.length - 1; i >= 0; i -= 1) {
      const part = state.parts[i];
      part.life -= dt;
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      if (part.life <= 0) state.parts.splice(i, 1);
    }
    for (const node of state.nodes) if (node.shakeT > 0) node.shakeT -= dt;
    for (let i = state.toasts.length - 1; i >= 0; i -= 1) {
      state.toasts[i].t -= dt;
      if (state.toasts[i].t <= 0) state.toasts.splice(i, 1);
    }

    if (state.health <= 0) {
      state.health = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}

/**
 * The autopilot: plays the game by simple rules, used for the title screen's
 * attract mode and for staging screenshots. It gathers what it needs, builds
 * a campfire before night, shelters after, eats when hungry, flees wolves it
 * cannot fight and swings at any wolf in range.
 */
export function autopilotInput(state) {
  const player = state.player;
  const input = { move: { x: 0, y: 0 }, gather: false, attack: false, eat: false, build: null, click: null };
  if (state.over) return input;

  if (state.hunger < 42 && state.inv.berry > 0) {
    input.eat = true;
    return input;
  }

  const nearestWolf = state.wolves.length
    ? state.wolves.reduce((a, b) => (Math.hypot(a.x - player.x, a.y - player.y) < Math.hypot(b.x - player.x, b.y - player.y) ? a : b))
    : null;
  const wolfDist = nearestWolf ? Math.hypot(nearestWolf.x - player.x, nearestWolf.y - player.y) : Infinity;
  const fireDist = state.fires.length
    ? Math.min(...state.fires.map((f) => Math.hypot(f.x - player.x, f.y - player.y)))
    : Infinity;

  if (nearestWolf && wolfDist < PLAYER.swingRange + WOLF.radius + 6) {
    input.attack = true;
    const d = Math.max(wolfDist, 1);
    input.move = { x: (nearestWolf.x - player.x) / d, y: (nearestWolf.y - player.y) / d };
    return input;
  }
  if (nearestWolf && wolfDist < 130 && fireDist > 170) {
    const d = Math.max(wolfDist, 1);
    if (state.fires.length) {
      const fire = state.fires[0];
      const fd = Math.max(Math.hypot(fire.x - player.x, fire.y - player.y), 1);
      input.move = { x: (fire.x - player.x) / fd, y: (fire.y - player.y) / fd };
    } else {
      input.move = { x: -(nearestWolf.x - player.x) / d, y: -(nearestWolf.y - player.y) / d };
    }
    return input;
  }

  if (state.fires.length === 0 && state.inv.wood >= BUILD.fire.wood && state.inv.stone >= BUILD.fire.stone) {
    input.build = 'fire';
    return input;
  }
  if (
    state.fires.length > 0 &&
    state.shelters.length === 0 &&
    state.inv.wood >= BUILD.shelter.wood &&
    state.inv.stone >= BUILD.shelter.stone
  ) {
    input.build = 'shelter';
    return input;
  }

  let wantKind = KIND_BUSH;
  if (state.fires.length === 0) {
    wantKind = state.inv.wood < BUILD.fire.wood ? KIND_TREE : KIND_ROCK;
  } else if (state.shelters.length === 0) {
    wantKind = state.inv.wood < BUILD.shelter.wood ? KIND_TREE : KIND_ROCK;
  } else if (state.inv.berry < 6) {
    wantKind = KIND_BUSH;
  } else {
    wantKind = state.inv.wood < 8 ? KIND_TREE : KIND_ROCK;
  }
  let target = null;
  let bestDist = Infinity;
  for (const node of state.nodes) {
    if (node.kind !== wantKind) continue;
    const dist = Math.hypot(node.x - player.x, node.y - player.y);
    if (dist < bestDist) {
      bestDist = dist;
      target = node;
    }
  }
  if (!target) return input;
  if (bestDist <= PLAYER.gatherRange) {
    input.gather = true;
    player.gatherNode = target;
    return input;
  }
  const d = Math.max(bestDist, 1);
  input.move = { x: (target.x - player.x) / d, y: (target.y - player.y) / d };
  return input;
}

/** A reckless autopilot for the game-over shot: never eats, never fights, never builds. */
export function doomedInput(state) {
  return { move: { x: 0, y: 0 }, gather: false, attack: false, eat: false, build: null, click: null };
}

export { STEP };
