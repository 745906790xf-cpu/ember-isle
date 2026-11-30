// Ember Isle: every tuning number and colour in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. The island is one ellipse inside the field,
// ringed by animated water.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The island ellipse: centre and radii. Everything walkable lives inside it. */
export const ISLAND = { cx: 640, cy: 372, rx: 606, ry: 308 };

export const PLAYER = {
  radius: 16,
  speed: 215,
  gatherRange: 78,
  gatherTime: 0.45,
  swingRange: 74,
  swingArc: 1.9,
  swingTime: 0.32,
  hurtCooldown: 0.9,
};

/** One full day-night cycle, in seconds; the first part of it is daylight. */
export const DAY_LENGTH = 90;
export const DAY_FRACTION = 0.62;

export const NEEDS = {
  hungerDrain: 1.05,
  hungerEat: 34,
  healthStarve: 2.6,
  healthCold: 0.7,
  healthRegen: 0.9,
  regenHungerAbove: 55,
};

export const WOLF = {
  radius: 15,
  speed: 138,
  speedNight: 152,
  hp: 2,
  damage: 11,
  attackCooldown: 1.1,
  biteRange: 34,
  senseRange: 560,
  fireKeepOut: 150,
  shelterKeepOut: 110,
};

export const NODE = {
  treeHits: 3,
  rockHits: 3,
  bushHits: 2,
  woodPerHit: 1,
  stonePerHit: 1,
  berryPerHit: 2,
};

export const BUILD = {
  fire: { wood: 3, stone: 2, name: 'Campfire', key: '1' },
  shelter: { wood: 6, stone: 4, name: 'Shelter', key: '2' },
};

export const SCORE = { perDay: 100, perBuild: 25, perKill: 15, perGather: 1 };

export const PALETTE = {
  backdrop: '#0d1b2e',
  waterDeep: '#123a5c',
  water: '#1b5a86',
  waterLight: '#2f7fb0',
  sand: '#e0c078',
  sandWet: '#c9a85e',
  grass: '#5da24a',
  grassDark: '#4a8a3c',
  grassDry: '#8aa84f',
  tree: '#2f7a33',
  treeDark: '#256228',
  trunk: '#7a5230',
  rock: '#9aa3ab',
  rockDark: '#6f787f',
  berry: '#c94f5e',
  bush: '#3e8a3a',
  player: '#f2a541',
  playerSkin: '#f0c08a',
  playerShirt: '#3f7fb8',
  playerHat: '#b98a3e',
  wolf: '#7d8390',
  wolfDark: '#5b606b',
  wolfEye: '#ff5a4e',
  fireCore: '#ffd23e',
  fireMid: '#ff8c2e',
  fireEdge: '#e5532e',
  shelter: '#a4713e',
  shelterRoof: '#7d5a33',
  text: '#f4efe2',
  muted: '#cfc8b4',
  panel: 'rgba(16, 26, 20, 0.82)',
  panelEdge: '#8a7a52',
  health: '#e5534b',
  hunger: '#f2a541',
  barBack: 'rgba(10, 14, 10, 0.55)',
  toast: '#ffe9a8',
  nightTint: 'rgba(8, 16, 48, 0.5)',
  duskTint: 'rgba(64, 32, 8, 0.22)',
  dawnTint: 'rgba(255, 170, 90, 0.10)',
  moon: '#f2ead0',
  sun: '#ffd23e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'ember-isle.best';
