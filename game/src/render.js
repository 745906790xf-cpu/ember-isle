// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Everything is flat canvas shapes — no images, no
// fonts beyond the system stack — so the game loads nothing over the network.

import { BUILD, DAY_FRACTION, FIELD, FONT, ISLAND, PALETTE, PLAYER } from './config.js';
import { BUILD_BUTTONS, EAT_BUTTON, darknessAt, isNight, KIND_BUSH, KIND_ROCK, KIND_TREE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // Deterministic decoration: grass tufts and pebbles placed once, so the same
  // seed always paints the same island.
  const speckle = mulberry32(20261130);
  const tufts = [];
  for (let i = 0; i < 260; i += 1) {
    const angle = speckle() * Math.PI * 2;
    const r = Math.sqrt(speckle());
    tufts.push({
      x: ISLAND.cx + Math.cos(angle) * r * (ISLAND.rx - 26),
      y: ISLAND.cy + Math.sin(angle) * r * (ISLAND.ry - 26),
      kind: speckle() < 0.7 ? 'grass' : 'pebble',
      s: 2 + speckle() * 4,
    });
  }
  const waves = [];
  for (let i = 0; i < 14; i += 1) {
    waves.push({ angle: speckle() * Math.PI * 2, r: 1.06 + speckle() * 0.1, len: 0.14 + speckle() * 0.2, speed: 0.4 + speckle() * 0.5 });
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold) {
    const key = size + (bold ? 'b' : '');
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function circle(x, y, r) {
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function drawWater(time) {
    context.fillStyle = PALETTE.waterDeep;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const grad = context.createRadialGradient(ISLAND.cx, ISLAND.cy, 200, ISLAND.cx, ISLAND.cy, 760);
    grad.addColorStop(0, PALETTE.water);
    grad.addColorStop(1, PALETTE.waterDeep);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.strokeStyle = PALETTE.waterLight;
    context.lineWidth = 3;
    context.globalAlpha = 0.5;
    for (const wave of waves) {
      const a0 = wave.angle + Math.sin(time * wave.speed) * 0.06;
      context.beginPath();
      context.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx * wave.r, ISLAND.ry * wave.r, 0, a0, a0 + wave.len);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawIsland() {
    context.fillStyle = PALETTE.sand;
    context.beginPath();
    context.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.sandWet;
    context.beginPath();
    context.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx - 8, ISLAND.ry - 8, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.grass;
    context.beginPath();
    context.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx - 34, ISLAND.ry - 30, 0, 0, Math.PI * 2);
    context.fill();
    for (const tuft of tufts) {
      if (tuft.kind === 'grass') {
        context.fillStyle = PALETTE.grassDark;
        context.fillRect(tuft.x, tuft.y, 2, tuft.s + 3);
        context.fillRect(tuft.x + 3, tuft.y - 1, 2, tuft.s + 3);
      } else {
        context.fillStyle = PALETTE.rockDark;
        circle(tuft.x, tuft.y, tuft.s * 0.6);
      }
    }
  }

  function drawNode(node, time) {
    const shake = node.shakeT > 0 ? Math.sin(node.shakeT * 60) * 3 : 0;
    const x = node.x + shake;
    const y = node.y;
    if (node.kind === KIND_TREE) {
      context.fillStyle = PALETTE.trunk;
      context.fillRect(x - 4, y - 6, 8, 18);
      const sway = Math.sin(time * 1.2 + node.sway) * 3;
      context.fillStyle = PALETTE.treeDark;
      circle(x + sway - 10, y - 22, 15);
      circle(x + sway + 10, y - 22, 15);
      context.fillStyle = PALETTE.tree;
      circle(x + sway, y - 34, 19);
      circle(x + sway - 12, y - 26, 12);
      circle(x + sway + 12, y - 26, 12);
    } else if (node.kind === KIND_ROCK) {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.moveTo(x - 20, y + 8);
      context.lineTo(x - 12, y - 16);
      context.lineTo(x + 8, y - 18);
      context.lineTo(x + 20, y + 8);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(x - 16, y + 6);
      context.lineTo(x - 10, y - 12);
      context.lineTo(x + 6, y - 14);
      context.lineTo(x + 15, y + 6);
      context.closePath();
      context.fill();
    } else {
      context.fillStyle = PALETTE.bush;
      circle(x - 9, y - 4, 11);
      circle(x + 9, y - 4, 11);
      circle(x, y - 12, 12);
      context.fillStyle = PALETTE.berry;
      const berries = Math.max(1, node.hits);
      for (let i = 0; i < berries + 1; i += 1) {
        circle(x - 10 + i * 9, y - 12 + (i % 2) * 8, 3);
      }
    }
    if (node.hits < node.maxHits) {
      context.fillStyle = 'rgba(0,0,0,0.35)';
      context.fillRect(x - 14, y - 52, 28, 5);
      context.fillStyle = PALETTE.fireCore;
      context.fillRect(x - 14, y - 52, 28 * (node.hits / node.maxHits), 5);
    }
  }

  function drawFire(fire, time) {
    const flick = Math.sin(time * 9 + fire.flame) * 2;
    context.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      circle(fire.x + Math.cos(a) * 16, fire.y + Math.sin(a) * 10, 4);
    }
    context.fillStyle = PALETTE.fireEdge;
    context.beginPath();
    context.moveTo(fire.x - 10, fire.y + 4);
    context.quadraticCurveTo(fire.x - 12, fire.y - 14, fire.x + flick, fire.y - 26 - Math.abs(flick));
    context.quadraticCurveTo(fire.x + 12, fire.y - 14, fire.x + 10, fire.y + 4);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(fire.x - 6, fire.y + 4);
    context.quadraticCurveTo(fire.x - 7, fire.y - 8, fire.x + flick * 0.5, fire.y - 17);
    context.quadraticCurveTo(fire.x + 7, fire.y - 8, fire.x + 6, fire.y + 4);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    circle(fire.x + flick * 0.4, fire.y - 4, 4);
  }

  function drawShelter(shelter) {
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(shelter.x, shelter.y + 12, 34, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.shelterRoof;
    context.beginPath();
    context.moveTo(shelter.x - 34, shelter.y + 12);
    context.lineTo(shelter.x, shelter.y - 34);
    context.lineTo(shelter.x + 34, shelter.y + 12);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shelter;
    context.beginPath();
    context.moveTo(shelter.x - 24, shelter.y + 12);
    context.lineTo(shelter.x, shelter.y - 20);
    context.lineTo(shelter.x + 24, shelter.y + 12);
    context.closePath();
    context.fill();
    context.fillStyle = '#241a10';
    context.beginPath();
    context.moveTo(shelter.x - 10, shelter.y + 12);
    context.lineTo(shelter.x, shelter.y - 8);
    context.lineTo(shelter.x + 10, shelter.y + 12);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.trunk;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(shelter.x - 34, shelter.y + 12);
    context.lineTo(shelter.x, shelter.y - 34);
    context.moveTo(shelter.x + 34, shelter.y + 12);
    context.lineTo(shelter.x, shelter.y - 34);
    context.stroke();
  }

  function drawWolf(wolf, time) {
    const dir = wolf.vx >= 0 ? 1 : -1;
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + 12, 20, 6, 0, 0, Math.PI * 2);
    context.fill();
    const bob = Math.sin(time * 10 + wolf.id) * 1.5;
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(wolf.x - dir * 20, wolf.y - 4 + bob);
    context.lineTo(wolf.x - dir * 36, wolf.y - 14 + bob);
    context.lineTo(wolf.x - dir * 34, wolf.y - 2 + bob);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.wolf;
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + bob, 24, 13, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(wolf.x + dir * 22, wolf.y - 7 + bob, 12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(wolf.x + dir * 14, wolf.y - 14 + bob);
    context.lineTo(wolf.x + dir * 19, wolf.y - 26 + bob);
    context.lineTo(wolf.x + dir * 24, wolf.y - 14 + bob);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.wolfEye;
    circle(wolf.x + dir * 27, wolf.y - 9 + bob, 3);
    if (wolf.hp < 2) {
      context.fillStyle = PALETTE.health;
      context.fillRect(wolf.x - 16, wolf.y - 34, 32 * (wolf.hp / 2), 4);
    }
  }

  function drawPlayer(player, time) {
    if (player.hurtT > 0 && Math.floor(player.hurtT * 12) % 2 === 0) return;
    const x = player.x;
    const y = player.y;
    const walk = player.moving ? Math.sin(time * 12) * 3 : 0;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(x, y + 14, 16, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerShirt;
    circle(x, y + 2 + walk * 0.4, 13);
    context.fillStyle = PALETTE.playerSkin;
    circle(x + player.faceX * 3, y - 12 + walk * 0.4, 10);
    context.fillStyle = PALETTE.playerHat;
    context.beginPath();
    context.ellipse(x + player.faceX * 3, y - 16 + walk * 0.4, 14, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(x + player.faceX * 3, y - 17 + walk * 0.4, 7, Math.PI, 0);
    context.fill();
    context.fillStyle = '#241a10';
    circle(x + player.faceX * 5 + 3, y - 12 + walk * 0.4, 1.6);
    circle(x + player.faceX * 5 - 3, y - 12 + walk * 0.4, 1.6);
    if (player.swingT > 0) {
      const progress = 1 - player.swingT / 0.32;
      const angle = Math.atan2(player.faceY, player.faceX) + (progress - 0.5) * 2.4;
      context.strokeStyle = PALETTE.trunk;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + Math.cos(angle) * 40, y + Math.sin(angle) * 40);
      context.stroke();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.arc(x + Math.cos(angle) * 42, y + Math.sin(angle) * 42, 6, 0, Math.PI * 2);
      context.fill();
    }
    if (player.gatherNode) {
      const node = player.gatherNode;
      context.strokeStyle = 'rgba(255,255,255,0.8)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(node.x, node.y - 8, 26 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawParticles(state, time) {
    for (const part of state.parts) {
      const alpha = Math.max(0, part.life / part.maxLife);
      if (part.kind === 'ember') {
        context.fillStyle = `rgba(255, ${140 + Math.floor(80 * alpha)}, 40, ${alpha})`;
        circle(part.x, part.y, part.size * alpha + 1);
      } else if (part.kind === 'leaf') {
        context.fillStyle = `rgba(120, 180, 80, ${alpha * 0.8})`;
        context.fillRect(part.x, part.y, part.size, part.size * 0.6);
      } else if (part.kind === 'rain') {
        context.strokeStyle = `rgba(180, 210, 235, ${alpha * 0.55})`;
        context.lineWidth = 1.5;
        context.beginPath();
        context.moveTo(part.x, part.y);
        context.lineTo(part.x - 3, part.y + part.size);
        context.stroke();
      } else {
        context.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        circle(part.x, part.y, part.size * alpha);
      }
    }
  }

  function drawNight(state) {
    const darkness = darknessAt(state.phase);
    if (darkness <= 0) return;
    context.fillStyle = `rgba(8, 16, 48, ${darkness})`;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.globalCompositeOperation = 'lighter';
    for (const fire of state.fires) {
      const glow = context.createRadialGradient(fire.x, fire.y, 10, fire.x, fire.y, 190);
      glow.addColorStop(0, 'rgba(255, 170, 60, 0.55)');
      glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
      context.fillStyle = glow;
      context.fillRect(fire.x - 190, fire.y - 190, 380, 380);
    }
    const player = state.player;
    const halo = context.createRadialGradient(player.x, player.y, 10, player.x, player.y, 130);
    halo.addColorStop(0, 'rgba(255, 220, 140, 0.28)');
    halo.addColorStop(1, 'rgba(255, 220, 140, 0)');
    context.fillStyle = halo;
    context.fillRect(player.x - 130, player.y - 130, 260, 260);
    context.globalCompositeOperation = 'source-over';
  }

  function drawBar(x, y, w, h, value, color, label, icon) {
    context.fillStyle = PALETTE.panel;
    roundRect(x - 8, y - 6, w + 120, h + 12, 8);
    context.fill();
    text(label, x + 16, y + h - 4, 15, PALETTE.muted, 'left', true);
    const barX = x + 78;
    context.fillStyle = PALETTE.barBack;
    roundRect(barX, y, w, h, 5);
    context.fill();
    context.fillStyle = color;
    if (value > 0) {
      roundRect(barX, y, Math.max(8, w * (value / 100)), h, 5);
      context.fill();
    }
    text(`${Math.round(value)}`, barX + w + 8, y + h - 4, 15, PALETTE.text, 'left', true);
    if (icon) icon(x - 2, y + h / 2);
  }

  function drawHud(state, selectedBuild) {
    const night = isNight(state.phase);
    context.fillStyle = PALETTE.panel;
    roundRect(12, 10, 1256, 56, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    roundRect(12, 10, 1256, 56, 10);
    context.stroke();

    drawBar(24, 18, 150, 16, state.health, PALETTE.health, 'HEALTH', (x, y) => {
      context.fillStyle = PALETTE.health;
      circle(x + 2, y - 2, 4);
      circle(x + 9, y - 2, 4);
      context.beginPath();
      context.moveTo(x - 2, y);
      context.lineTo(x + 13, y);
      context.lineTo(x + 5.5, y + 7);
      context.closePath();
      context.fill();
    });
    drawBar(24, 44, 150, 16, state.hunger, PALETTE.hunger, 'HUNGER', (x, y) => {
      context.fillStyle = PALETTE.berry;
      circle(x + 5, y, 5);
      context.fillStyle = PALETTE.tree;
      context.fillRect(x + 8, y - 7, 5, 3);
    });

    const cx = FIELD.width / 2;
    text(`DAY ${state.day}`, cx, 34, 26, PALETTE.text, 'center', true);
    const dialX = cx + 92;
    const dialY = 38;
    context.fillStyle = PALETTE.barBack;
    circle(dialX, dialY, 20);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(dialX, dialY, 20, 0, Math.PI * 2);
    context.stroke();
    const arc = state.phase * Math.PI * 2 - Math.PI / 2;
    if (night) {
      context.fillStyle = PALETTE.moon;
      circle(dialX + Math.cos(arc) * 11, dialY + Math.sin(arc) * 11, 7);
      context.fillStyle = PALETTE.barBack;
      circle(dialX + Math.cos(arc) * 11 + 3, dialY + Math.sin(arc) * 11 - 2, 6);
      text('NIGHT', dialX + 30, dialY + 6, 15, '#b9c4e8', 'left', true);
    } else {
      context.fillStyle = PALETTE.sun;
      circle(dialX + Math.cos(arc) * 11, dialY + Math.sin(arc) * 11, 7);
      text('DAY', dialX + 30, dialY + 6, 15, PALETTE.sun, 'left', true);
    }
    text(`SCORE ${state.score}`, cx - 92, 34, 16, PALETTE.muted, 'right', true);

    const inv = state.inv;
    const chips = [
      { label: 'WOOD', value: inv.wood, color: '#a4713e' },
      { label: 'STONE', value: inv.stone, color: '#9aa3ab' },
      { label: 'FOOD', value: inv.berry, color: '#c94f5e' },
    ];
    let chipX = 836;
    for (const chip of chips) {
      context.fillStyle = PALETTE.barBack;
      roundRect(chipX, 18, 74, 40, 8);
      context.fill();
      context.fillStyle = chip.color;
      circle(chipX + 14, 38, 7);
      text(chip.label, chipX + 26, 32, 12, PALETTE.muted, 'left', true);
      text(String(chip.value), chipX + 26, 50, 20, PALETTE.text, 'left', true);
      chipX += 80;
    }
    const eat = EAT_BUTTON;
    const canEat = inv.berry > 0 && state.hunger < 100;
    context.fillStyle = canEat ? 'rgba(201, 79, 94, 0.85)' : PALETTE.barBack;
    roundRect(eat.x, eat.y, eat.w, eat.h, 8);
    context.fill();
    context.strokeStyle = canEat ? '#ffd23e' : PALETTE.panelEdge;
    context.lineWidth = 1.5;
    roundRect(eat.x, eat.y, eat.w, eat.h, 8);
    context.stroke();
    text(`EAT  [Q]  ${inv.berry}`, eat.x + eat.w / 2, eat.y + 28, 16, PALETTE.text, 'center', true);

    for (const button of BUILD_BUTTONS) {
      const cost = BUILD[button.kind];
      const afford = inv.wood >= cost.wood && inv.stone >= cost.stone;
      const selected = selectedBuild === button.kind;
      context.fillStyle = afford ? 'rgba(93, 162, 74, 0.85)' : PALETTE.barBack;
      roundRect(button.x, button.y, button.w, button.h, 8);
      context.fill();
      context.strokeStyle = selected ? '#ffd23e' : afford ? '#cfe8b0' : PALETTE.panelEdge;
      context.lineWidth = selected ? 3 : 1.5;
      roundRect(button.x, button.y, button.w, button.h, 8);
      context.stroke();
      text(
        `${cost.key} ${cost.name} · ${cost.wood}W ${cost.stone}S`,
        button.x + button.w / 2,
        button.y + 28,
        15,
        afford ? PALETTE.text : PALETTE.muted,
        'center',
        true,
      );
    }
    text('WASD move · E gather · Space attack · Q eat · 1/2 select · B build · P pause', 24, 652, 14, PALETTE.muted, 'left');
    text(state.raining ? 'Rain — the fire still burns' : '', FIELD.width - 24, 652, 14, '#9fc4e8', 'right');

    let toastY = 78;
    for (const toast of state.toasts) {
      const alpha = Math.min(1, toast.t);
      context.fillStyle = `rgba(16, 26, 20, ${0.82 * alpha})`;
      const w = context.measureText(toast.text).width + 28;
      roundRect(FIELD.width / 2 - w / 2, toastY, w, 30, 8);
      context.fill();
      context.fillStyle = `rgba(255, 233, 168, ${alpha})`;
      context.font = `700 15px ${FONT}`;
      context.textAlign = 'center';
      context.fillText(toast.text, FIELD.width / 2, toastY + 20);
      toastY += 36;
    }
  }

  function drawPanel(title, lines, prompt, blink) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, PANEL.width, height, 14);
    context.stroke();
    text(title, FIELD.width / 2, y + 76, 46, PALETTE.text, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    if (!blink || Math.floor(performance.now() / 500) % 2 === 0) {
      text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.fireCore, 'center', true);
    }
  }

  const TITLE_LINES = [
    'A castaway. One small island. How many dawns can you last?',
    'Gather wood, stone and berries — build a campfire before dark,',
    'a shelter to mend your wounds. At night the wolves come.',
    'WASD move · E gather · Space attack · Q eat · 1/2 + B build',
    '',
  ];
  const PAUSED_LINES = ['The island waits for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the island, then the HUD or a panel for the screen. */
  function draw(state, screen, best, selectedBuild) {
    const time = state.time;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawWater(time);
    drawIsland();
    const sorted = [...state.nodes].sort((a, b) => a.y - b.y);
    for (const node of sorted) drawNode(node, time);
    for (const shelter of state.shelters) drawShelter(shelter);
    for (const fire of state.fires) drawFire(fire, time);
    for (const wolf of state.wolves) drawWolf(wolf, time);
    drawPlayer(state.player, time);
    drawParticles(state, time);
    drawNight(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = best > 0 ? `Best: ${best} points` : 'Your first dawn awaits';
      drawPanel('EMBER ISLE', TITLE_LINES, 'Press Space or click to begin', true);
      return;
    }
    drawHud(state, selectedBuild);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to carry on');
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = `You survived ${state.day} day${state.day === 1 ? '' : 's'} · ${state.kills} wolves driven off`;
      OVER_LINES[1] = `Score ${state.score} · Best ${best}`;
      OVER_LINES[2] = state.day >= 3 ? 'Three dawns — the island almost respects you.' : 'The island claims another castaway.';
      drawPanel('The island wins… this time', OVER_LINES, 'Press Space or click to try again', true);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
