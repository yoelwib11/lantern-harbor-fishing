// Drawing only: the world's state and the current screen in, pixels out. A lantern-lit
// Indonesian harbor at night, all code-drawn shapes: gradient sky and moon, lighthouse beam,
// bobbing boats strung with paper lanterns and their reflections shimmering in the water, a
// wooden pier in the foreground, and the angler whose rod bends with line tension. Broadcast
// HUD on top: stage and weather chips, timer, score, combo flame, tension and power meters,
// lower-third banners, catch cards, the catch log and the podium results. Everything animated
// derives from state.time, so staged screenshot scenes render identically every time.
import {
  ANGLER, CAST, DISPLAY_FONT, FIELD, FIGHT, FONT, PALETTE, RARITY, SPECIES, STAGES, WEATHERS, distToX,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Deterministic pseudo-random from an integer: stars, sparkles and glints never move house. */
function hash(n) {
  let x = (n * 2654435761) >>> 0;
  x ^= x >> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >> 13;
  return (x >>> 0) / 4294967296;
}

const BOATS = [
  { x: 612, y: 352, s: 0.42, flip: 1, hull: '#2c3e57', lanterns: ['#ffb347', '#ff8fab'] },
  { x: 902, y: 346, s: 0.36, flip: -1, hull: '#24344c', lanterns: ['#ffd166'] },
  { x: 1168, y: 356, s: 0.5, flip: -1, hull: '#2c3e57', lanterns: ['#7fd4c1', '#ffb347'] },
  { x: 726, y: 386, s: 0.68, flip: 1, hull: '#3a4a63', lanterns: ['#ff7847', '#ffd166', '#ff8fab'] },
  { x: 1092, y: 420, s: 1.0, flip: -1, hull: '#3b4c63', lanterns: ['#ffd166', '#ff7847', '#7fd4c1', '#ffb347'] },
];

export function createRenderer(canvas, world) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, dpr: 1 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    view.dpr = ratio;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function font(size, display, weight) {
    const key = `${size}|${display ? 'd' : 'b'}|${weight || ''}`;
    if (!fonts.has(key)) {
      fonts.set(key, `${weight || (display ? '' : '600 ')}${size}px ${display ? DISPLAY_FONT : FONT}`);
    }
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, display, weight) {
    ctx.font = font(size, display, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.fillText(value, x, y);
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function glow(x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** A paper lantern: ribbed glowing orb with caps, hanging from (x, yTop). */
  function lantern(x, yTop, r, color, time, flare) {
    const sway = Math.sin(time * 1.3 + x * 0.05) * 2.2;
    const cx = x + sway;
    const cy = yTop + r + 4;
    ctx.strokeStyle = 'rgba(10,14,28,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, yTop);
    ctx.lineTo(cx, cy - r);
    ctx.stroke();
    glow(cx, cy, r * (flare ? 5.2 : 3.6), color, flare ? 0.5 : 0.34);
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.15, cx, cy, r);
    g.addColorStop(0, '#fff6dd');
    g.addColorStop(0.45, color);
    g.addColorStop(1, shade(color, -46));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.92, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,10,0.35)';
    ctx.lineWidth = 1;
    for (const t of [-0.55, -0.28, 0, 0.28, 0.55]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1.5, r * 0.92 * Math.cos(t * Math.PI * 0.5)), r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#3a2a18';
    ctx.fillRect(cx - r * 0.34, cy - r - 3, r * 0.68, 4);
    ctx.fillRect(cx - r * 0.34, cy + r - 1, r * 0.68, 4);
    // Tassel.
    ctx.strokeStyle = '#d94f30';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy + r + 3);
    ctx.lineTo(cx + sway * 0.4, cy + r + 13);
    ctx.stroke();
    return { x: cx, y: cy };
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.max(0, (n >> 16) + amt));
    const g = Math.min(255, Math.max(0, ((n >> 8) & 0xff) + amt));
    const b = Math.min(255, Math.max(0, (n & 0xff) + amt));
    return `rgb(${r},${g},${b})`;
  }

  function drawSky(state) {
    const { time, weather } = state;
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.waterY + 30);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(1, weather === 'storm' ? '#1d4a55' : PALETTE.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.waterY + 30);
    // Stars.
    for (let i = 0; i < 150; i += 1) {
      const x = hash(i * 3 + 1) * FIELD.width;
      const y = hash(i * 3 + 2) * 270;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * (0.6 + hash(i) * 1.4) + i));
      ctx.globalAlpha = tw * (weather === 'storm' || weather === 'rain' ? 0.25 : 0.9) * (1 - y / 340);
      ctx.fillStyle = '#e8f1ff';
      const s = hash(i * 7) < 0.12 ? 2.2 : 1.3;
      ctx.fillRect(x, y, s, s);
    }
    ctx.globalAlpha = 1;
    // Moon with halo, upper right.
    const mx = 1092;
    const my = 96;
    glow(mx, my, 150, '#f7ead1', weather === 'storm' ? 0.1 : 0.22);
    ctx.fillStyle = PALETTE.moon;
    ctx.beginPath();
    ctx.arc(mx, my, 37, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(214,196,160,0.55)';
    for (const [dx, dy, r] of [[-12, -8, 7], [10, 12, 5], [16, -14, 4], [-4, 18, 4]]) {
      ctx.beginPath();
      ctx.arc(mx + dx, my + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Drifting clouds.
    ctx.fillStyle = weather === 'storm' ? 'rgba(16,22,44,0.85)' : 'rgba(24,36,66,0.55)';
    for (let i = 0; i < 6; i += 1) {
      const speed = 4 + hash(i * 11) * 7 + WEATHERS[weather].wind * 26;
      const cx = ((hash(i * 13) * 1500 + time * speed) % 1500) - 110;
      const cy = 36 + hash(i * 17) * 130;
      const w = 130 + hash(i * 19) * 170;
      for (const [ox, oy, r] of [[0, 0, 0.32], [-0.3, 6, 0.24], [0.3, 8, 0.26], [0.08, -12, 0.22]]) {
        ctx.beginPath();
        ctx.ellipse(cx + ox * w, cy + oy, w * r, w * r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Lightning in a storm: a brief sheet flash now and then.
    if (weather === 'storm') {
      const slot = Math.floor(time * 0.55);
      if (hash(slot * 31) > 0.9 && (time * 0.55 - slot) < 0.09) {
        ctx.fillStyle = 'rgba(210,226,255,0.28)';
        ctx.fillRect(0, 0, FIELD.width, FIELD.waterY);
      }
    }
    // Hills, two silhouette layers.
    for (const [base, amp, color, seed] of [[FIELD.waterY + 4, 66, '#13294a', 5], [FIELD.waterY + 6, 40, '#0d1f3a', 9]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, FIELD.waterY + 8);
      for (let x = 0; x <= FIELD.width; x += 32) {
        const y = base - amp * (0.35 + 0.65 * Math.abs(Math.sin(x * 0.004 + seed) * 0.7 + Math.sin(x * 0.011 + seed * 2) * 0.3));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(FIELD.width, FIELD.waterY + 8);
      ctx.closePath();
      ctx.fill();
    }
    drawLighthouse(state);
  }

  function drawLighthouse(state) {
    const { time } = state;
    const x = 128;
    const baseY = FIELD.waterY + 8;
    // Rocks.
    ctx.fillStyle = '#0a1830';
    ctx.beginPath();
    ctx.moveTo(x - 74, baseY);
    ctx.lineTo(x - 38, baseY - 26);
    ctx.lineTo(x + 6, baseY - 34);
    ctx.lineTo(x + 52, baseY - 18);
    ctx.lineTo(x + 84, baseY);
    ctx.closePath();
    ctx.fill();
    // Tower with stripes.
    const topY = baseY - 168;
    for (let i = 0; i < 5; i += 1) {
      const y0 = baseY - 22 - i * 29;
      const w0 = 30 - i * 2.6;
      ctx.fillStyle = i % 2 === 0 ? '#d8dee8' : '#b8433a';
      ctx.beginPath();
      ctx.moveTo(x - w0 / 2, y0);
      ctx.lineTo(x + w0 / 2, y0);
      ctx.lineTo(x + (w0 - 2.6) / 2, y0 - 29);
      ctx.lineTo(x - (w0 - 2.6) / 2, y0 - 29);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#22314d';
    ctx.fillRect(x - 13, topY - 4, 26, 16);
    // Lamp room and rotating beam.
    const lampY = topY - 12;
    const beamA = Math.sin(time * 0.24) * 0.5 + 0.12;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bg = ctx.createLinearGradient(x, lampY, x + Math.cos(beamA) * 620, lampY + Math.sin(beamA) * 620);
    bg.addColorStop(0, 'rgba(255,236,180,0.34)');
    bg.addColorStop(1, 'rgba(255,236,180,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(x, lampY);
    ctx.lineTo(x + Math.cos(beamA - 0.055) * 620, lampY + Math.sin(beamA - 0.055) * 620);
    ctx.lineTo(x + Math.cos(beamA + 0.055) * 620, lampY + Math.sin(beamA + 0.055) * 620);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    glow(x, lampY, 42, '#ffe9b0', 0.65);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(x, lampY, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22314d';
    ctx.beginPath();
    ctx.moveTo(x - 15, topY - 16);
    ctx.lineTo(x, topY - 32);
    ctx.lineTo(x + 15, topY - 16);
    ctx.closePath();
    ctx.fill();
  }

  function drawWater(state) {
    const { time, weather } = state;
    const g = ctx.createLinearGradient(0, FIELD.waterY, 0, FIELD.height);
    g.addColorStop(0, weather === 'storm' ? '#0f4258' : PALETTE.waterTop);
    g.addColorStop(0.35, '#0b3552');
    g.addColorStop(1, PALETTE.waterDeep);
    ctx.fillStyle = g;
    ctx.fillRect(0, FIELD.waterY, FIELD.width, FIELD.height - FIELD.waterY);
    // Horizon light band.
    ctx.fillStyle = 'rgba(127,212,193,0.16)';
    ctx.fillRect(0, FIELD.waterY, FIELD.width, 3);
    // Moon glitter path.
    for (let i = 0; i < 70; i += 1) {
      const row = hash(i * 23);
      const y = FIELD.waterY + 8 + row * 300;
      const spread = 26 + row * 130;
      const x = 1092 + (hash(i * 29 + Math.floor(time * 2.2)) - 0.5) * 2 * spread;
      const w = 8 + hash(i * 31) * 30 * (0.4 + row);
      ctx.globalAlpha = (0.1 + 0.3 * hash(i * 37 + Math.floor(time * 3))) * (1 - row * 0.55);
      ctx.fillStyle = '#f7ead1';
      ctx.fillRect(x - w / 2, y, w, 2);
    }
    ctx.globalAlpha = 1;
    // General sparkles.
    for (let i = 0; i < 170; i += 1) {
      const x = hash(i * 41) * FIELD.width;
      const y = FIELD.waterY + 6 + hash(i * 43) * 360;
      const tw = Math.abs(Math.sin(time * (1 + hash(i) * 2) + i * 1.7));
      ctx.globalAlpha = tw * 0.2;
      ctx.fillStyle = '#bfe6f2';
      ctx.fillRect(x, y, 5 + hash(i * 47) * 12, 1.6);
    }
    ctx.globalAlpha = 1;
    // Wave crests, livelier in wind.
    const wind = WEATHERS[weather].wind;
    ctx.strokeStyle = `rgba(191,230,242,${0.1 + wind * 0.14})`;
    ctx.lineWidth = 1.6;
    for (let row = 0; row < 7; row += 1) {
      const y = FIELD.waterY + 26 + row * 46;
      ctx.beginPath();
      for (let x = 430; x <= FIELD.width; x += 26) {
        const yy = y + Math.sin(x * 0.02 + time * (1.4 + wind * 2) + row * 1.9) * (2 + wind * 3.4);
        if (x === 430) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }

  /** A wobbly vertical reflection streak under a light at (x, y). */
  function reflection(x, y, color, len, alpha, time) {
    for (let i = 0; i < 9; i += 1) {
      const t = i / 9;
      const yy = y + 8 + t * len;
      const w = 16 * (1 - t * 0.55) * (0.7 + hash(i * 53 + Math.floor(time * 3)) * 0.6);
      const xx = x + Math.sin(time * 2.4 + i * 1.3 + x) * 3.4;
      ctx.globalAlpha = alpha * (1 - t) * (0.55 + 0.45 * Math.sin(time * 3.1 + i * 2.2));
      ctx.fillStyle = color;
      ctx.fillRect(xx - w / 2, yy, w, 2.6);
    }
    ctx.globalAlpha = 1;
  }

  function drawBoat(state, boat) {
    const { time } = state;
    const bob = Math.sin(time * 0.9 + boat.x * 0.02) * 2.4 * boat.s;
    const tilt = Math.sin(time * 0.7 + boat.x * 0.03) * 0.016;
    const x = boat.x;
    const y = boat.y + bob;
    const s = boat.s * boat.flip;
    // Reflection first, under the hull.
    reflection(x, boat.y, boat.lanterns[0], 74 * boat.s, 0.4, time);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt * boat.flip);
    ctx.scale(s, boat.s);
    // Hull: a curved Indonesian perahu silhouette with raised prow.
    ctx.fillStyle = boat.hull;
    ctx.beginPath();
    ctx.moveTo(-118, -6);
    ctx.quadraticCurveTo(-126, -34, -104, -44);
    ctx.lineTo(-88, -16);
    ctx.lineTo(84, -16);
    ctx.quadraticCurveTo(112, -20, 122, -52);
    ctx.quadraticCurveTo(128, -30, 112, -4);
    ctx.quadraticCurveTo(60, 20, 0, 20);
    ctx.quadraticCurveTo(-70, 20, -118, -6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade(boat.hull, 26);
    ctx.fillRect(-92, -20, 184, 6);
    // Cabin.
    ctx.fillStyle = shade(boat.hull, 14);
    ctx.fillRect(-38, -52, 66, 34);
    ctx.fillStyle = '#ffd98a';
    ctx.globalAlpha = 0.92;
    ctx.fillRect(-28, -44, 13, 13);
    ctx.fillRect(-6, -44, 13, 13);
    ctx.globalAlpha = 1;
    ctx.fillStyle = shade(boat.hull, -18);
    ctx.beginPath();
    ctx.moveTo(-46, -52);
    ctx.lineTo(-5, -68);
    ctx.lineTo(36, -52);
    ctx.closePath();
    ctx.fill();
    // Mast and furled sail.
    ctx.strokeStyle = '#1d2a42';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(52, -16);
    ctx.lineTo(52, -148);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-72, -16);
    ctx.lineTo(-72, -104);
    ctx.stroke();
    ctx.fillStyle = 'rgba(226,218,196,0.72)';
    ctx.beginPath();
    ctx.moveTo(52, -146);
    ctx.quadraticCurveTo(78, -96, 56, -40);
    ctx.lineTo(52, -40);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Lantern string between the masts (drawn unscaled so the glow stays round).
    const ax = x + 52 * s;
    const ay = y - 148 * boat.s;
    const bx = x - 72 * s;
    const by = y - 104 * boat.s;
    ctx.strokeStyle = 'rgba(10,14,28,0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) + 30 * boat.s, bx, by);
    ctx.stroke();
    const n = boat.lanterns.length;
    for (let i = 0; i < n; i += 1) {
      const t = (i + 1) / (n + 1);
      const lx = ax + (bx - ax) * t;
      const ly = ay + (by - ay) * t + Math.sin(t * Math.PI) * 26 * boat.s;
      lantern(lx, ly, 10 * boat.s + 3, boat.lanterns[i], time, state.frenzy > 0);
    }
    // Prow lantern.
    lantern(x + 118 * s, y - 56 * boat.s, 9 * boat.s + 3, boat.lanterns[0], time, state.frenzy > 0);
  }

  function drawShadowsAndHotspot(state) {
    const { time } = state;
    // The hotspot: a glowing ripple where fish are feeding.
    const hx = state.hotspot.x;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.6);
    glow(hx, FIELD.waterY + 14, 66 + pulse * 16, '#7fd4c1', 0.16 + pulse * 0.1);
    ctx.strokeStyle = `rgba(127,212,193,${0.35 + pulse * 0.3})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i += 1) {
      const r = ((time * 26 + i * 30) % 60) + 8;
      ctx.globalAlpha = 1 - r / 68;
      ctx.beginPath();
      ctx.ellipse(hx, FIELD.waterY + 10, r, r * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Fish shadows cruising under the surface.
    for (const sh of state.shadows) {
      const y = FIELD.waterY + 16 + sh.depth;
      const len = 34 * sh.size;
      const wag = Math.sin(sh.phase) * 4;
      ctx.save();
      ctx.translate(sh.x, y);
      ctx.scale(sh.dir, 1);
      ctx.globalAlpha = 0.34 - sh.depth / 520;
      ctx.fillStyle = '#04182c';
      ctx.beginPath();
      ctx.moveTo(len / 2, 0);
      ctx.quadraticCurveTo(0, -len * 0.22, -len / 2, wag * 0.4);
      ctx.quadraticCurveTo(0, len * 0.22, len / 2, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-len / 2, wag * 0.4);
      ctx.lineTo(-len / 2 - len * 0.3, -len * 0.2 + wag);
      ctx.lineTo(-len / 2 - len * 0.3, len * 0.2 + wag);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawPier(state) {
    const { time } = state;
    const deckY = FIELD.pierY;
    // Posts going down into the water (foreground, darker).
    ctx.fillStyle = '#2e2015';
    for (const px of [36, 168, 300, 432]) {
      ctx.fillRect(px, deckY + 18, 20, FIELD.height - deckY);
      ctx.fillStyle = 'rgba(127,212,193,0.14)';
      ctx.fillRect(px, deckY + 52, 20, 7);
      ctx.fillStyle = '#2e2015';
    }
    // Cross braces.
    ctx.strokeStyle = '#241809';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(46, deckY + 96);
    ctx.lineTo(178, deckY + 30);
    ctx.moveTo(310, deckY + 96);
    ctx.lineTo(442, deckY + 30);
    ctx.stroke();
    // Deck planks.
    const g = ctx.createLinearGradient(0, deckY, 0, deckY + 34);
    g.addColorStop(0, '#7d5a38');
    g.addColorStop(1, PALETTE.woodDark);
    ctx.fillStyle = g;
    ctx.fillRect(-10, deckY, 486, 34);
    ctx.strokeStyle = 'rgba(30,18,8,0.55)';
    ctx.lineWidth = 2;
    for (let x = 8; x < 476; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, deckY + 2);
      ctx.lineTo(x - 4, deckY + 32);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,209,102,0.13)';
    ctx.fillRect(-10, deckY, 486, 3);
    // Edge beam and bollards with rope.
    ctx.fillStyle = '#3d2a18';
    ctx.fillRect(-10, deckY + 30, 486, 10);
    for (const bx of [452, 120]) {
      ctx.fillStyle = '#241809';
      rr(bx, deckY - 22, 16, 24, 4);
      ctx.fill();
      ctx.strokeStyle = '#a98a5f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(bx + 8, deckY - 14, 11, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Crates and a bucket.
    for (const [cx, cy, s] of [[52, deckY - 44, 44], [104, deckY - 36, 36], [66, deckY - 80, 36]]) {
      ctx.fillStyle = '#8a683f';
      ctx.fillRect(cx, cy, s, s);
      ctx.strokeStyle = 'rgba(40,24,10,0.7)';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(cx + 2, cy + 2, s - 4, s - 4);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + s, cy + s);
      ctx.moveTo(cx + s, cy);
      ctx.lineTo(cx, cy + s);
      ctx.stroke();
    }
    ctx.fillStyle = '#37506b';
    ctx.beginPath();
    ctx.moveTo(238, deckY - 30);
    ctx.lineTo(272, deckY - 30);
    ctx.lineTo(267, deckY);
    ctx.lineTo(243, deckY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5b7a99';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(255, deckY - 30, 17, Math.PI, 0);
    ctx.stroke();
    // Coiled rope.
    ctx.strokeStyle = '#a98a5f';
    ctx.lineWidth = 3.4;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(196, deckY - 4 - i * 3, 24 - i * 5, 7 - i * 1.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Lantern posts with a string of lights between them.
    const posts = [[86, deckY - 196], [446, deckY - 210]];
    ctx.fillStyle = '#33220f';
    for (const [px, top] of posts) ctx.fillRect(px - 5, top, 10, deckY - top);
    const [p0, p1] = posts;
    ctx.strokeStyle = 'rgba(10,14,28,0.8)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1] + 6);
    ctx.quadraticCurveTo((p0[0] + p1[0]) / 2, Math.max(p0[1], p1[1]) + 64, p1[0], p1[1] + 6);
    ctx.stroke();
    const bulbColors = ['#ffd166', '#ff8fab', '#7fd4c1', '#ffb347', '#a8c8ff'];
    for (let i = 0; i < 9; i += 1) {
      const t = (i + 0.5) / 9;
      const lx = p0[0] + (p1[0] - p0[0]) * t;
      const ly = (p0[1] + 6) + ((p1[1] + 6) - (p0[1] + 6)) * t + Math.sin(t * Math.PI) * 52;
      const color = bulbColors[i % bulbColors.length];
      glow(lx, ly + 9, state.frenzy > 0 ? 34 : 24, color, state.frenzy > 0 ? 0.5 : 0.34);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(lx, ly + 9, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6dd';
      ctx.beginPath();
      ctx.arc(lx - 1.4, ly + 7.4, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    lantern(p0[0], p0[1] + 2, 15, '#ff7847', time, state.frenzy > 0);
    lantern(p1[0], p1[1] + 2, 16, '#ffd166', time, state.frenzy > 0);
    reflection(p1[0] + 26, FIELD.waterY + 190, '#ffd166', 90, 0.34, time);
  }

  /** Draw a fish facing right, centred on (0,0) after translate; len in pixels. */
  function drawFish(species, len, wag, silhouette) {
    const h = (len / (species.shape ** 1.15)) * 0.66;
    const body = silhouette ? '#16283f' : species.body;
    const belly = silhouette ? '#16283f' : species.belly;
    const fin = silhouette ? '#101f33' : species.fin;
    ctx.save();
    if (species.id === 'squid') {
      // Mantle, fins and tentacles.
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(len * 0.52, 0);
      ctx.quadraticCurveTo(len * 0.3, -h * 0.62, -len * 0.18, -h * 0.4);
      ctx.lineTo(-len * 0.18, h * 0.4);
      ctx.quadraticCurveTo(len * 0.3, h * 0.62, len * 0.52, 0);
      ctx.fill();
      ctx.fillStyle = fin;
      ctx.beginPath();
      ctx.moveTo(len * 0.3, -h * 0.4);
      ctx.quadraticCurveTo(len * 0.05, -h * 0.95, -len * 0.16, -h * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(len * 0.3, h * 0.4);
      ctx.quadraticCurveTo(len * 0.05, h * 0.95, -len * 0.16, h * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = body;
      ctx.lineWidth = Math.max(2, len * 0.045);
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i += 1) {
        const off = (i - 2) * h * 0.17;
        ctx.beginPath();
        ctx.moveTo(-len * 0.18, off);
        ctx.quadraticCurveTo(-len * 0.38, off + Math.sin(wag + i) * h * 0.22, -len * 0.52, off * 1.5 + Math.sin(wag * 1.3 + i * 1.4) * h * 0.3);
        ctx.stroke();
      }
    } else {
      const tailWag = Math.sin(wag) * h * 0.34;
      // Tail fin.
      ctx.fillStyle = fin;
      ctx.beginPath();
      ctx.moveTo(-len * 0.34, 0);
      ctx.quadraticCurveTo(-len * 0.52, -h * 0.62 + tailWag, -len * 0.56, -h * 0.72 + tailWag);
      ctx.quadraticCurveTo(-len * 0.46, tailWag * 0.7, -len * 0.56, h * 0.72 + tailWag);
      ctx.quadraticCurveTo(-len * 0.52, h * 0.62 + tailWag, -len * 0.34, 0);
      ctx.fill();
      // Dorsal fin.
      ctx.beginPath();
      ctx.moveTo(len * 0.12, -h * 0.42);
      ctx.quadraticCurveTo(-len * 0.05, -h * 0.92, -len * 0.3, -h * 0.4);
      ctx.quadraticCurveTo(-len * 0.08, -h * 0.3, len * 0.12, -h * 0.42);
      ctx.fill();
      // Body with a two-tone gradient.
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, shade(body.startsWith('#') ? body : '#888888', silhouette ? 0 : 18));
      g.addColorStop(0.55, body);
      g.addColorStop(1, belly);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(len * 0.52, 0);
      ctx.quadraticCurveTo(len * 0.34, -h * 0.58, -len * 0.05, -h * 0.5);
      ctx.quadraticCurveTo(-len * 0.34, -h * 0.42, -len * 0.4, 0);
      ctx.quadraticCurveTo(-len * 0.34, h * 0.42, -len * 0.05, h * 0.5);
      ctx.quadraticCurveTo(len * 0.34, h * 0.58, len * 0.52, 0);
      ctx.fill();
      // Pattern, clipped to the body.
      if (!silhouette && species.pattern !== 'plain') {
        ctx.save();
        ctx.clip();
        if (species.pattern === 'stripes') {
          ctx.fillStyle = 'rgba(10,26,44,0.4)';
          for (let i = 0; i < 5; i += 1) {
            const x = len * (0.3 - i * 0.15);
            ctx.beginPath();
            ctx.ellipse(x, 0, len * 0.035, h * 0.62, 0.24, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (species.pattern === 'spots') {
          ctx.fillStyle = species.id === 'ember' ? 'rgba(217,79,48,0.85)' : 'rgba(240,230,210,0.5)';
          for (let i = 0; i < 9; i += 1) {
            const x = len * (0.36 - hash(i * 3 + len) * 0.72);
            const y = (hash(i * 7 + len) - 0.5) * h * 0.66;
            ctx.beginPath();
            ctx.arc(x, y, len * (0.03 + hash(i * 11) * 0.045), 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (species.pattern === 'glow') {
          for (let i = 0; i < 7; i += 1) {
            const x = len * (0.38 - i * 0.13);
            const y = Math.sin(i * 1.2) * h * 0.14;
            glow(x, y, len * 0.11, species.id === 'koi' ? '#ffd166' : '#aef2e2', 0.75);
            ctx.fillStyle = '#fffbe8';
            ctx.beginPath();
            ctx.arc(x, y, Math.max(1.6, len * 0.022), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
      // Pectoral fin.
      ctx.fillStyle = fin;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(len * 0.18, h * 0.18);
      ctx.quadraticCurveTo(len * 0.02, h * 0.62 + Math.sin(wag * 1.4) * 3, -len * 0.08, h * 0.34);
      ctx.quadraticCurveTo(len * 0.06, h * 0.2, len * 0.18, h * 0.18);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Gill curve.
      ctx.strokeStyle = 'rgba(10,26,44,0.35)';
      ctx.lineWidth = Math.max(1.4, len * 0.016);
      ctx.beginPath();
      ctx.arc(len * 0.3, 0, h * 0.4, -1.1, 1.1);
      ctx.stroke();
    }
    if (!silhouette) {
      // Eye and mouth.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(len * 0.38, -h * 0.14, Math.max(2.4, len * 0.045), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#10203a';
      ctx.beginPath();
      ctx.arc(len * 0.395, -h * 0.14, Math.max(1.3, len * 0.026), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,26,44,0.55)';
      ctx.lineWidth = Math.max(1.4, len * 0.015);
      ctx.beginPath();
      ctx.arc(len * 0.47, h * 0.06, len * 0.05, 0.4, 2.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAngler(state) {
    const { time, phase } = state;
    const x = ANGLER.x;
    const feet = ANGLER.feetY;
    const fighting = phase === 'fight';
    const tension = fighting ? state.fight.tension / 100 : 0;
    const lean = fighting ? tension * 0.16 : phase === 'charge' ? -0.1 - state.power * 0.12
      : phase === 'cast' ? 0.22 * Math.sin(Math.min(1, state.phaseTime / 0.4) * Math.PI)
        : Math.sin(time * 1.1) * 0.02;
    const hipY = feet - 58;
    const shoulderX = x + Math.sin(lean) * 52;
    const shoulderY = hipY - 50 + Math.abs(lean) * 8;
    // Shadow on the deck.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + 8, feet + 4, 46, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs: front leg braced forward, back leg straight. Sarong-style wrap over trousers.
    ctx.strokeStyle = '#2c3e57';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 2, hipY);
    ctx.lineTo(x - 20, feet - 26);
    ctx.lineTo(x - 24, feet - 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 4, hipY);
    ctx.lineTo(x + 30, feet - 30);
    ctx.lineTo(x + 40, feet - 4);
    ctx.stroke();
    // Boots.
    ctx.fillStyle = '#1d2a42';
    rr(x - 38, feet - 10, 26, 10, 4); ctx.fill();
    rr(x + 28, feet - 10, 28, 10, 4); ctx.fill();
    // Sarong wrap.
    ctx.fillStyle = '#b8433a';
    ctx.beginPath();
    ctx.moveTo(x - 17, hipY - 16);
    ctx.lineTo(x + 19, hipY - 16);
    ctx.lineTo(x + 15, hipY + 22);
    ctx.lineTo(x - 13, hipY + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,209,102,0.5)';
    ctx.fillRect(x - 16, hipY - 4, 34, 4);
    // Torso jacket.
    ctx.save();
    ctx.translate(x, hipY - 12);
    ctx.rotate(lean);
    ctx.fillStyle = '#1f7a72';
    ctx.beginPath();
    ctx.moveTo(-19, 6);
    ctx.quadraticCurveTo(-22, -34, -12, -48);
    ctx.lineTo(14, -48);
    ctx.quadraticCurveTo(24, -30, 20, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#186058';
    ctx.beginPath();
    ctx.moveTo(2, -48);
    ctx.lineTo(14, -48);
    ctx.quadraticCurveTo(24, -30, 20, 6);
    ctx.lineTo(4, 6);
    ctx.closePath();
    ctx.fill();
    // Sash.
    ctx.fillStyle = '#e2703a';
    ctx.save();
    ctx.rotate(0.5);
    ctx.fillRect(-24, -26, 52, 9);
    ctx.restore();
    ctx.restore();
    // Head with conical hat.
    const headX = shoulderX + Math.sin(lean) * 16;
    const headY = shoulderY - 22;
    ctx.fillStyle = '#c98a5e';
    ctx.beginPath();
    ctx.arc(headX, headY, 14.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10203a';
    ctx.beginPath();
    ctx.arc(headX + 7, headY - 1, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,40,20,0.8)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(headX + 6, headY + 5, 4.6, 0.2, 1.7);
    ctx.stroke();
    // Caping hat.
    ctx.fillStyle = '#d9b878';
    ctx.beginPath();
    ctx.moveTo(headX - 34, headY - 8);
    ctx.quadraticCurveTo(headX, headY - 40, headX + 36, headY - 8);
    ctx.quadraticCurveTo(headX, headY + 1, headX - 34, headY - 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,40,0.55)';
    ctx.lineWidth = 1.4;
    for (const t of [-0.6, -0.3, 0, 0.3, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(headX, headY - 33);
      ctx.lineTo(headX + t * 52, headY - 7 + Math.abs(t) * 3);
      ctx.stroke();
    }
    ctx.fillStyle = '#b8433a';
    ctx.beginPath();
    ctx.ellipse(headX, headY - 10, 15, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Arms to the rod handle; the front hand cranks the reel while winding in.
    const tip = world.rodTip();
    const handleX = ANGLER.x + 26;
    const handleY = ANGLER.feetY - 96;
    ctx.strokeStyle = '#1f7a72';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(shoulderX + 6, shoulderY + 6);
    ctx.quadraticCurveTo(shoulderX + 26, shoulderY + 26, handleX + 4, handleY + 8);
    ctx.stroke();
    const crank = state.reeling ? time * 11 : 0.7;
    const handX = handleX - 6 + Math.cos(crank) * (state.reeling ? 9 : 3);
    const handY = handleY + 16 + Math.sin(crank) * (state.reeling ? 9 : 3);
    ctx.beginPath();
    ctx.moveTo(shoulderX + 2, shoulderY + 10);
    ctx.quadraticCurveTo(shoulderX + 14, shoulderY + 38, handX, handY);
    ctx.stroke();
    ctx.fillStyle = '#c98a5e';
    ctx.beginPath();
    ctx.arc(handleX + 4, handleY + 8, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(handX, handY, 5.6, 0, Math.PI * 2);
    ctx.fill();
    // Rod: a tapered curve bending toward the fish as tension climbs.
    const bend = tip.bend;
    const midX = (handleX + tip.x) / 2 + bend * 26;
    const midY = (handleY + tip.y) / 2 + bend * 30;
    ctx.strokeStyle = '#5b3a22';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(handleX - 16, handleY + 14);
    ctx.quadraticCurveTo(midX, midY, tip.x, tip.y);
    ctx.stroke();
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(handleX, handleY);
    ctx.quadraticCurveTo(midX, midY, tip.x, tip.y);
    ctx.stroke();
    // Reel.
    ctx.fillStyle = '#22314d';
    ctx.beginPath();
    ctx.arc(handleX - 4, handleY + 14, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a9b8cc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(handleX - 4, handleY + 14, 6.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(handleX - 4, handleY + 14);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    return tip;
  }

  function drawLineAndBobber(state, tip) {
    const { phase, time } = state;
    if (phase === 'banner' || phase === 'results') return;
    let endX;
    let endY;
    if (phase === 'fight') {
      const f = state.fight;
      endX = distToX(Math.max(CAST.minDist, Math.min(CAST.maxDist, f.dist)));
      const leapT = f.leap > 0 ? Math.sin((1 - f.leap) * Math.PI) : 0;
      endY = FIELD.waterY + 8 - leapT * 74;
      // The fish itself: shadow under the surface, breaking it on a leap.
      const len = 54 + f.kg * 7;
      ctx.save();
      ctx.translate(endX, endY + (f.leap > 0 ? 0 : 20));
      ctx.rotate(f.leap > 0 ? -0.5 + (1 - f.leap) * 0.9 : Math.sin(time * 3) * 0.08);
      ctx.scale(-1, 1);
      if (f.leap > 0) drawFish(f.species, len, time * 16, false);
      else {
        ctx.globalAlpha = 0.78;
        drawFish(f.species, len, time * 10, true);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      if (f.leap <= 0) {
        // Churning white water where the fish fights under the surface.
        const churn = 0.6 + 0.4 * Math.sin(time * 7.3);
        ctx.strokeStyle = `rgba(223,243,250,${0.45 + churn * 0.3})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(endX, FIELD.waterY + 8, 34 + churn * 14, 8 + churn * 2.4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(223,243,250,0.35)';
        ctx.beginPath();
        ctx.ellipse(endX, FIELD.waterY + 9, 18 + churn * 8, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 7; i += 1) {
          const fx = endX + (hash(i * 61 + Math.floor(time * 9)) - 0.5) * 74;
          const fy = FIELD.waterY + 5 + hash(i * 67 + Math.floor(time * 9)) * 9;
          ctx.fillStyle = 'rgba(240,250,253,0.8)';
          ctx.beginPath();
          ctx.arc(fx, fy, 1.8 + hash(i * 71) * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (phase === 'aim' || phase === 'charge') {
      // Aim preview: a dotted arc and a landing marker; while charging it tracks the power.
      const power = phase === 'charge' ? state.power : 0.62;
      const dist = CAST.minDist + power * (CAST.maxDist - CAST.minDist);
      const landX = distToX(dist);
      ctx.save();
      ctx.strokeStyle = phase === 'charge' ? 'rgba(255,209,102,0.85)' : 'rgba(207,232,239,0.4)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([2, 9]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 24; i += 1) {
        const t = i / 24;
        const arc = Math.sin(t * Math.PI) * (90 + power * 150);
        const px = tip.x + (landX - tip.x) * t;
        const py = tip.y + (FIELD.waterY + 6 - tip.y) * t - arc;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      const pulse = 0.5 + 0.5 * Math.sin(time * 4);
      ctx.strokeStyle = `rgba(255,209,102,${0.5 + pulse * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(landX, FIELD.waterY + 8, 20 + pulse * 6, 6 + pulse * 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // Line hangs from the tip with the bobber dangling.
      endX = tip.x + 6;
      endY = tip.y + 44 + Math.sin(time * 1.6) * 3;
    } else {
      endX = state.bobber.x;
      const dipY = state.bobber.dip * 13;
      endY = state.bobber.y + dipY + (phase === 'wait' || phase === 'attract' ? Math.sin(time * 2.1) * 2 : 0);
    }
    // The line, sagging when slack, bar-taut under tension.
    const tension = phase === 'fight' ? state.fight.tension / 100 : 0.12;
    const sag = (1 - tension) * Math.min(120, Math.abs(endX - tip.x) * 0.16);
    ctx.strokeStyle = phase === 'fight' && state.fight.tension > FIGHT.safeHigh
      ? 'rgba(255,120,120,0.95)' : 'rgba(238,244,248,0.85)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + endX) / 2, (tip.y + endY) / 2 + sag, endX, endY);
    ctx.stroke();
    if (phase !== 'fight') {
      // Bobber: red-and-white float with a glowing tip.
      const bobY = endY;
      glow(endX, bobY - 8, 20, '#ffb347', 0.4);
      ctx.fillStyle = '#f4f1e6';
      ctx.beginPath();
      ctx.arc(endX, bobY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d94f30';
      ctx.beginPath();
      ctx.arc(endX, bobY, 7, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#22314d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(endX, bobY - 6);
      ctx.lineTo(endX, bobY - 17);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(endX, bobY - 19, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (phase === 'bite') {
      // The strike cue: a plunging bobber, rings, and a big pulsing mark.
      const bx = state.bobber.x;
      const scale = 1 + Math.sin(time * 18) * 0.14;
      ctx.save();
      ctx.translate(bx, FIELD.waterY - 64);
      ctx.scale(scale, scale);
      ctx.font = font(64, true);
      ctx.textAlign = 'center';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(60,10,10,0.85)';
      ctx.strokeText('!', 0, 0);
      ctx.fillStyle = '#ffd166';
      ctx.fillText('!', 0, 0);
      ctx.restore();
      ctx.textBaseline = 'alphabetic';
      text('STRIKE!', bx, FIELD.waterY - 92, 25, '#ffffff', 'center', true);
    }
  }

  function drawParticles(state) {
    for (const r of state.rings) {
      if (!r.active) continue;
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife) * 0.75;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const p of state.particles) {
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      if (p.kind === 'rain') {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
        ctx.stroke();
      } else if (p.kind === 'spark') {
        ctx.globalAlpha = Math.min(1, t * 1.6);
        glow(p.x, p.y, p.size * 5, p.color, 0.5 * t);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = Math.min(1, t * 1.8) * 0.9;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function chip(x, y, label, value, color) {
    ctx.font = font(15, false, '700 ');
    const w = Math.max(ctx.measureText(label).width, ctx.measureText(value).width) + 26;
    ctx.fillStyle = 'rgba(7,14,32,0.72)';
    rr(x, y, w, 52, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.textBaseline = 'alphabetic';
    text(label, x + 13, y + 20, 12, PALETTE.muted, 'left', false, '700 ');
    text(value, x + 13, y + 43, 20, color || PALETTE.text, 'left', true);
    return w;
  }

  function drawHud(state, muted) {
    const { time } = state;
    ctx.textBaseline = 'alphabetic';
    if (state.mode === 'championship') {
      const stage = STAGES[state.stage];
      const w = chip(18, 16, stage.name.toUpperCase(), `${WEATHERS[state.weather].label}`, '#a9d6e8');
      // Target progress under the stage chip.
      ctx.fillStyle = 'rgba(7,14,32,0.6)';
      rr(18, 74, Math.max(w, 218), 30, 8);
      ctx.fill();
      const metC = state.stageCatches >= stage.targetCatches;
      const metS = state.stageScore >= stage.targetScore;
      text(`Target ${state.stageCatches}/${stage.targetCatches} fish`, 30, 94, 15, metC ? PALETTE.safe : PALETTE.muted, 'left', false, '700 ');
      text(`${state.stageScore.toLocaleString('en-US')}/${stage.targetScore.toLocaleString('en-US')}`, 30 + Math.max(w, 218) - 12, 94, 15, metS ? PALETTE.safe : PALETTE.muted, 'right', false, '700 ');
      // Timer, centre top, with a draining bar.
      const left = Math.max(0, state.stageTimeLeft);
      const mm = Math.floor(left / 60);
      const ss = Math.floor(left % 60);
      const urgent = left < 10 && state.phase !== 'banner';
      ctx.fillStyle = 'rgba(7,14,32,0.72)';
      rr(FIELD.width / 2 - 92, 14, 184, 62, 11);
      ctx.fill();
      ctx.strokeStyle = urgent ? 'rgba(255,89,100,0.8)' : 'rgba(255,209,102,0.4)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      text(`${mm}:${String(ss).padStart(2, '0')}`, FIELD.width / 2, 56, 36, urgent && Math.sin(time * 8) > 0 ? '#ff5964' : PALETTE.text, 'center', true);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      rr(FIELD.width / 2 - 76, 64, 152, 6, 3);
      ctx.fill();
      ctx.fillStyle = urgent ? '#ff5964' : PALETTE.accent;
      rr(FIELD.width / 2 - 76, 64, 152 * Math.min(1, left / stage.seconds), 6, 3);
      ctx.fill();
    } else {
      chip(18, 16, 'FREE FISHING', WEATHERS[state.weather].label, '#a9d6e8');
    }
    // Score and combo, top right.
    const scoreText = state.score.toLocaleString('en-US');
    ctx.font = font(34, true);
    const sw = ctx.measureText(scoreText).width;
    ctx.fillStyle = 'rgba(7,14,32,0.72)';
    rr(FIELD.width - 18 - sw - 150, 14, sw + 150, 62, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.4)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text('SCORE', FIELD.width - 18 - sw - 134, 38, 12, PALETTE.muted, 'left', false, '700 ');
    text(scoreText, FIELD.width - 18 - sw - 134, 68, 30, PALETTE.accent, 'left', true);
    const mult = world.multiplier();
    const flameX = FIELD.width - 66;
    const flameScale = 1 + Math.min(0.5, state.combo * 0.06) + Math.sin(time * 9) * 0.05;
    ctx.save();
    ctx.translate(flameX, 48);
    ctx.scale(flameScale, flameScale);
    ctx.fillStyle = state.combo > 0 ? '#ff7847' : 'rgba(169,184,204,0.4)';
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.quadraticCurveTo(11, -4, 8, 7);
    ctx.quadraticCurveTo(5, 16, 0, 16);
    ctx.quadraticCurveTo(-5, 16, -8, 7);
    ctx.quadraticCurveTo(-11, -4, 0, -17);
    ctx.fill();
    ctx.fillStyle = state.combo > 0 ? '#ffd166' : 'rgba(169,184,204,0.3)';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.quadraticCurveTo(6, 2, 4, 9);
    ctx.quadraticCurveTo(2, 14, 0, 14);
    ctx.quadraticCurveTo(-2, 14, -4, 9);
    ctx.quadraticCurveTo(-6, 2, 0, -6);
    ctx.fill();
    ctx.restore();
    text(`×${mult.toFixed(1)}`, flameX, 92, 19, state.combo > 0 ? '#ffb347' : PALETTE.muted, 'center', true);
    text(`${state.catches} caught · ${state.totalWeight.toFixed(1)} kg`, FIELD.width - 18, 118, 15, PALETTE.muted, 'right', false, '700 ');
    if (state.frenzy > 0) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 7);
      ctx.globalAlpha = pulse;
      text(`LANTERN FESTIVAL FRENZY ${Math.ceil(state.frenzy)}s`, FIELD.width / 2, 108, 21, '#ffd166', 'center', true);
      ctx.globalAlpha = 1;
    }
    if (muted) text('MUTED (M)', FIELD.width - 18, FIELD.height - 16, 13, PALETTE.muted, 'right', false, '700 ');
  }

  function drawMeters(state) {
    const { phase, time } = state;
    ctx.textBaseline = 'alphabetic';
    if (phase === 'charge' || phase === 'aim') {
      // Cast power bar with the hotspot marked: land the bobber on the glow.
      const x = 472;
      const y = FIELD.height - 52;
      const w = 380;
      ctx.fillStyle = 'rgba(7,14,32,0.72)';
      rr(x - 14, y - 30, w + 28, 62, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,209,102,0.35)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      text(phase === 'charge' ? 'RELEASE TO CAST' : 'HOLD SPACE / CLICK TO CHARGE', x, y - 10, 14, PALETTE.muted, 'left', false, '700 ');
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      rr(x, y, w, 16, 8);
      ctx.fill();
      if (phase === 'charge') {
        const grad = ctx.createLinearGradient(x, 0, x + w, 0);
        grad.addColorStop(0, '#7fd4a8');
        grad.addColorStop(0.65, '#ffd166');
        grad.addColorStop(1, '#ff7847');
        ctx.fillStyle = grad;
        rr(x, y, Math.max(10, w * state.power), 16, 8);
        ctx.fill();
      }
      // Hotspot tick: the power that lands on the feeding ripple.
      const hotDist = CAST.minDist + ((state.hotspot.x - 512) / 712) * (CAST.maxDist - CAST.minDist);
      const hotPower = (hotDist - CAST.minDist) / (CAST.maxDist - CAST.minDist);
      if (hotPower > 0.02 && hotPower < 0.99) {
        const hx = x + w * hotPower;
        ctx.fillStyle = '#7fd4c1';
        ctx.beginPath();
        ctx.moveTo(hx, y - 4);
        ctx.lineTo(hx + 7, y + 8);
        ctx.lineTo(hx, y + 20);
        ctx.lineTo(hx - 7, y + 8);
        ctx.closePath();
        ctx.fill();
      }
      text(`${Math.round(CAST.minDist + (phase === 'charge' ? state.power : 0.62) * (CAST.maxDist - CAST.minDist))} m`, x + w, y - 10, 15, PALETTE.accent, 'right', true);
    }
    if (phase === 'fight') {
      const f = state.fight;
      const x = FIELD.width - 64;
      const y = 168;
      const h = 372;
      ctx.fillStyle = 'rgba(7,14,32,0.74)';
      rr(x - 26, y - 44, 72, h + 96, 12);
      ctx.fill();
      ctx.strokeStyle = f.tension > FIGHT.safeHigh ? 'rgba(255,89,100,0.85)' : 'rgba(255,209,102,0.4)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      text('TENSION', x + 10, y - 22, 13, PALETTE.muted, 'center', false, '700 ');
      // Track with slack / safe / danger zones.
      const zone = (from, to, color) => {
        ctx.fillStyle = color;
        const yTop = y + h * (1 - to / 100);
        ctx.fillRect(x, yTop, 20, h * ((to - from) / 100));
      };
      zone(0, FIGHT.safeLow, 'rgba(94,200,230,0.5)');
      zone(FIGHT.safeLow, FIGHT.safeHigh, 'rgba(127,212,168,0.55)');
      zone(FIGHT.safeHigh, 100, 'rgba(255,89,100,0.6)');
      const fillH = h * Math.min(1, f.tension / 100);
      const grad = ctx.createLinearGradient(0, y + h, 0, y);
      grad.addColorStop(0, '#5ec8e6');
      grad.addColorStop(0.45, '#7fd4a8');
      grad.addColorStop(0.8, '#ffd166');
      grad.addColorStop(1, '#ff5964');
      ctx.fillStyle = grad;
      rr(x, y + h - fillH, 20, fillH, 5);
      ctx.fill();
      // Needle.
      const ny = y + h - fillH;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(x - 8, ny);
      ctx.lineTo(x, ny - 6);
      ctx.lineTo(x, ny + 6);
      ctx.closePath();
      ctx.fill();
      text(`${f.dist.toFixed(1)} m`, x + 10, y + h + 30, 17, PALETTE.text, 'center', true);
      text(state.reeling ? 'REELING' : 'EASE OFF', x + 10, y + h + 50, 12, state.reeling ? '#7fd4a8' : '#a9d6e8', 'center', false, '700 ');
      if (f.warnLeft > 0 && Math.sin(time * 16) > -0.2) {
        text('SURGE!', FIELD.width / 2, 150, 30, '#ff5964', 'center', true);
      } else if (f.surgeLeft > 0) {
        text('IT RUNS — EASE OFF!', FIELD.width / 2, 150, 24, '#ffb347', 'center', true);
      }
      if (f.slack > 0.9) {
        text('LINE TOO SLACK!', FIELD.width / 2, 182, 22, '#5ec8e6', 'center', true);
      }
    }
    if (phase === 'wait') {
      text('Wait for the plunge…', FIELD.width / 2, 150, 20, 'rgba(244,241,230,0.85)', 'center', false, '700 ');
    }
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const b = state.banner;
    const inT = Math.min(1, b.age / 0.45);
    const outT = Math.min(1, Math.max(0, (b.dur - b.age) / 0.4));
    const slide = (1 - inT) * -46 + (1 - outT) * 46;
    const y = 470 + slide;
    ctx.save();
    ctx.globalAlpha = Math.min(inT, outT);
    const grad = ctx.createLinearGradient(0, 0, FIELD.width, 0);
    grad.addColorStop(0, 'rgba(7,14,32,0)');
    grad.addColorStop(0.18, 'rgba(7,14,32,0.88)');
    grad.addColorStop(0.82, 'rgba(7,14,32,0.88)');
    grad.addColorStop(1, 'rgba(7,14,32,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, FIELD.width, 104);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(0, y, FIELD.width, 3);
    ctx.fillRect(0, y + 101, FIELD.width, 3);
    ctx.textBaseline = 'alphabetic';
    text(b.title.toUpperCase(), FIELD.width / 2, y + 50, 40, PALETTE.text, 'center', true);
    text(b.sub, FIELD.width / 2, y + 82, 20, '#ffd98a', 'center', false, '700 ');
    ctx.restore();
  }

  function drawMessage(state) {
    if (!state.message) return;
    const m = state.message;
    const t = m.age / m.dur;
    const scale = t < 0.16 ? 0.7 + (t / 0.16) * 0.42 : 1.12 - Math.min(0.12, (t - 0.16) * 0.3);
    ctx.save();
    ctx.translate(FIELD.width / 2, 226);
    ctx.scale(scale, scale);
    ctx.globalAlpha = t > 0.78 ? 1 - (t - 0.78) / 0.22 : 1;
    ctx.font = font(38, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(7,14,32,0.85)';
    ctx.strokeText(m.text, 0, 0);
    ctx.fillStyle = m.color;
    ctx.fillText(m.text, 0, 0);
    ctx.restore();
  }

  function drawCatchCard(state) {
    const c = state.lastCatch;
    if (!c) return;
    const { time } = state;
    const rarity = RARITY[c.species.rarity];
    const rank = rarity.rank;
    const inT = Math.min(1, c.age / 0.32);
    const pop = 0.82 + 0.18 * (1 - (1 - inT) ** 3);
    const cx = FIELD.width / 2 + 90;
    const cy = 330;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pop, pop);
    ctx.globalAlpha = Math.min(1, inT * 1.6);
    // Radiant backdrop for rare fish.
    if (rank >= 2) {
      ctx.save();
      ctx.rotate(time * 0.35);
      ctx.fillStyle = rarity.color;
      ctx.globalAlpha = 0.14 + 0.05 * Math.sin(time * 6);
      for (let i = 0; i < 12; i += 1) {
        ctx.rotate(Math.PI / 6);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(300, -26);
        ctx.lineTo(300, 26);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      glow(0, -30, 240, rarity.color, 0.4);
    }
    // Panel.
    const w = 520;
    const h = 384;
    ctx.fillStyle = 'rgba(8,16,36,0.92)';
    rr(-w / 2, -h / 2, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = rarity.color;
    ctx.lineWidth = rank >= 2 ? 3.4 : 2;
    ctx.stroke();
    ctx.textBaseline = 'alphabetic';
    if (rank >= 3) text('TROPHY CATCH!', 0, -h / 2 + 44, 30, '#ffd166', 'center', true);
    else if (rank === 2) text('RARE CATCH!', 0, -h / 2 + 44, 28, rarity.color, 'center', true);
    else text('CAUGHT!', 0, -h / 2 + 44, 26, PALETTE.text, 'center', true);
    // The fish, big and wagging.
    ctx.save();
    ctx.translate(0, -64);
    const len = 250 + Math.min(90, c.kg * 9);
    drawFish(c.species, len, time * 7, false);
    ctx.restore();
    text(c.species.name, 0, 42, 34, PALETTE.text, 'center', true);
    // Rarity chip.
    ctx.font = font(15, false, '700 ');
    const rw = ctx.measureText(rarity.label.toUpperCase()).width + 28;
    ctx.fillStyle = rarity.color;
    rr(-rw / 2, 54, rw, 26, 13);
    ctx.fill();
    text(rarity.label.toUpperCase(), 0, 72, 15, '#0a1428', 'center', false, '800 ');
    text(`${c.kg.toFixed(2)} kg`, -150, 130, 30, '#a9d6e8', 'center', true);
    text('WEIGHT', -150, 152, 12, PALETTE.muted, 'center', false, '700 ');
    text(`+${c.points.toLocaleString('en-US')}`, 150, 130, 34, PALETTE.accent, 'center', true);
    text(c.mult > 1 ? `POINTS ×${c.mult.toFixed(2).replace(/0$/, '')} COMBO` : 'POINTS', 150, 152, 12, PALETTE.muted, 'center', false, '700 ');
    const badges = [];
    if (c.isNew) badges.push('NEW SPECIES');
    if (c.isBest && !c.isNew) badges.push('PERSONAL BEST');
    if (c.clean) badges.push('CLEAN CATCH +25%');
    if (c.perfect) badges.push('PERFECT HOOK');
    if (badges.length > 0) {
      text(badges.join('  ·  '), 0, h / 2 - 16, 16, '#7fd4a8', 'center', false, '800 ');
    }
    ctx.restore();
  }

  function drawLog(state, x, y, w, compact) {
    const cols = 3;
    const cellW = w / cols;
    const cellH = compact ? 74 : 96;
    ctx.textBaseline = 'alphabetic';
    SPECIES.forEach((species, i) => {
      const cx = x + (i % cols) * cellW;
      const cy = y + Math.floor(i / cols) * cellH;
      const entry = state.log[species.id];
      const caught = entry.count > 0;
      ctx.fillStyle = caught ? 'rgba(20,42,72,0.85)' : 'rgba(10,20,40,0.7)';
      rr(cx + 4, cy + 4, cellW - 8, cellH - 8, 10);
      ctx.fill();
      ctx.strokeStyle = caught ? RARITY[species.rarity].color : 'rgba(120,140,170,0.3)';
      ctx.lineWidth = caught && RARITY[species.rarity].rank >= 2 ? 2.2 : 1.2;
      ctx.stroke();
      ctx.save();
      ctx.translate(cx + cellW / 2, cy + cellH * 0.38);
      drawFish(species, cellW * 0.62, state.time * 4 + i, !caught);
      ctx.restore();
      text(caught ? species.name : '???', cx + cellW / 2, cy + cellH - (compact ? 24 : 30), compact ? 12.5 : 15, caught ? PALETTE.text : PALETTE.muted, 'center', false, '700 ');
      text(caught ? `×${entry.count} · best ${entry.bestKg.toFixed(2)} kg` : RARITY[species.rarity].label,
        cx + cellW / 2, cy + cellH - (compact ? 8 : 11), compact ? 12 : 13,
        caught ? '#a9d6e8' : RARITY[species.rarity].color, 'center', false, '600 ');
    });
    return cellH * 4;
  }

  function drawTitle(state, best) {
    const { time } = state;
    // Soft darkening behind the title block so the type pops over the harbor.
    const grad = ctx.createLinearGradient(0, 0, 0, 470);
    grad.addColorStop(0, 'rgba(5,8,24,0.62)');
    grad.addColorStop(1, 'rgba(5,8,24,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, 470);
    ctx.textBaseline = 'alphabetic';
    // Lantern row over the title.
    for (let i = 0; i < 7; i += 1) {
      const lx = FIELD.width / 2 + (i - 3) * 118;
      const ly = 26 + Math.abs(i - 3) * 7;
      lantern(lx, ly, 13, ['#ff7847', '#ffd166', '#ff8fab', '#7fd4c1'][i % 4], time, false);
    }
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    text('LANTERN HARBOR', FIELD.width / 2, 168, 84, '#ffd166', 'center', true);
    text('NIGHT FISHING CHAMPIONSHIP', FIELD.width / 2, 214, 33, PALETTE.text, 'center', true);
    ctx.restore();
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(FIELD.width / 2 - 260, 232, 520, 3);
    text('Three stages · twelve species · one golden koi', FIELD.width / 2, 264, 20, '#cfe3f2', 'center', false, '600 ');
    const pulse = 0.82 + 0.18 * Math.sin(time * 3.4);
    ctx.fillStyle = 'rgba(7,14,32,0.66)';
    rr(FIELD.width / 2 - 318, 288, 636, 48, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.globalAlpha = pulse;
    text('PRESS SPACE OR CLICK — CHAMPIONSHIP', FIELD.width / 2, 322, 27, '#ffffff', 'center', true);
    ctx.globalAlpha = 1;
    text('F — free fishing', FIELD.width / 2, 354, 19, '#a9d6e8', 'center', false, '700 ');
    if (best > 0) text(`Best championship: ${best.toLocaleString('en-US')} pts`, FIELD.width / 2, 386, 18, '#ffd98a', 'center', false, '700 ');
    // Controls card, lower right over the water.
    const x = FIELD.width - 452;
    const y = 448;
    ctx.fillStyle = 'rgba(7,14,32,0.78)';
    rr(x, y, 420, 238, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.4)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text('HOW TO FISH', x + 24, y + 38, 19, PALETTE.accent, 'left', true);
    const lines = [
      ['Aim', 'Mouse or ← → / A D'],
      ['Cast', 'Hold Space / click, release'],
      ['Hook', 'Press the instant it plunges'],
      ['Reel', 'Hold to wind in, ease off'],
      ['', 'to keep tension in the green'],
      ['Log · Pause · Mute', 'L · P · M'],
    ];
    lines.forEach(([k, v], i) => {
      const ly = y + 72 + i * 27;
      text(k, x + 24, ly, 16.5, '#ffd98a', 'left', false, '700 ');
      text(v, x + 396, ly, 16.5, PALETTE.text, 'right', false, '600 ');
    });
  }

  function drawResults(state, best) {
    const r = state.results;
    if (!r) return;
    const { time } = state;
    ctx.fillStyle = 'rgba(5,8,24,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textBaseline = 'alphabetic';
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    text('CHAMPIONSHIP RESULTS', FIELD.width / 2, 74, 46, '#ffd166', 'center', true);
    ctx.restore();
    // Left panel: the numbers and the grade.
    const px = 36;
    const py = 104;
    ctx.fillStyle = 'rgba(8,16,36,0.9)';
    rr(px, py, 372, 500, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.45)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(r.grade, px + 74, py + 128, 104, r.grade === 'S' ? '#ffd166' : PALETTE.text, 'center', true);
    text('GRADE', px + 74, py + 158, 14, PALETTE.muted, 'center', false, '700 ');
    text(r.score.toLocaleString('en-US'), px + 352, py + 92, 44, PALETTE.accent, 'right', true);
    text('TOTAL SCORE', px + 352, py + 120, 13, PALETTE.muted, 'right', false, '700 ');
    if (best > 0) text(`Best ${best.toLocaleString('en-US')}`, px + 352, py + 146, 16, '#ffd98a', 'right', false, '700 ');
    const rows = [
      ['Fish caught', `${r.catches}`],
      ['Total weight', `${r.weight.toFixed(1)} kg`],
      ['Best combo', `×${Math.min(3, 1 + r.bestCombo * 0.25).toFixed(2).replace(/0$/, '')} (${r.bestCombo} in a row)`],
      ['Perfect hooks', `${state.stats.perfects}`],
      ['Lines snapped', `${state.stats.snaps}`],
      ['Escaped', `${state.stats.escapes}`],
    ];
    rows.forEach(([k, v], i) => {
      const ry = py + 196 + i * 34;
      text(k, px + 24, ry, 17, PALETTE.muted, 'left', false, '600 ');
      text(v, px + 348, ry, 17, PALETTE.text, 'right', false, '700 ');
    });
    state.stageResults.forEach((s, i) => {
      const ry = py + 196 + rows.length * 34 + 16 + i * 32;
      text(s.name, px + 24, ry, 15.5, s.met ? '#7fd4a8' : PALETTE.muted, 'left', false, '700 ');
      text(`${s.catches} fish · ${s.score.toLocaleString('en-US')}${s.met ? ' ✓' : ''}`, px + 348, ry, 15.5, PALETTE.text, 'right', false, '600 ');
    });
    // Centre: podium with the angler and the trophy fish.
    const cx = 640;
    const baseY = 612;
    const steps = [[-150, 74, '#8a93a6'], [0, 118, '#ffd166'], [150, 52, '#c98a5e']];
    for (const [ox, h, color] of steps) {
      ctx.fillStyle = '#22314d';
      rr(cx + ox - 72, baseY - h, 144, h, 6);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillRect(cx + ox - 72, baseY - h, 144, 8);
    }
    text('2', cx - 150, baseY - 22, 34, '#a9b8cc', 'center', true);
    text('1', cx, baseY - 26, 40, '#ffd166', 'center', true);
    text('3', cx + 150, baseY - 16, 30, '#c98a5e', 'center', true);
    // Mini angler on the top step holding the best catch high.
    const ay = baseY - 118;
    ctx.strokeStyle = '#2c3e57';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, ay - 52);
    ctx.lineTo(cx - 14, ay - 4);
    ctx.moveTo(cx, ay - 52);
    ctx.lineTo(cx + 16, ay - 4);
    ctx.stroke();
    ctx.fillStyle = '#1f7a72';
    rr(cx - 17, ay - 102, 34, 54, 9);
    ctx.fill();
    ctx.fillStyle = '#c98a5e';
    ctx.beginPath();
    ctx.arc(cx, ay - 118, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9b878';
    ctx.beginPath();
    ctx.moveTo(cx - 32, ay - 126);
    ctx.quadraticCurveTo(cx, ay - 156, cx + 34, ay - 126);
    ctx.quadraticCurveTo(cx, ay - 117, cx - 32, ay - 126);
    ctx.fill();
    ctx.strokeStyle = '#1f7a72';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx + 12, ay - 92);
    ctx.lineTo(cx + 44, ay - 138);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 12, ay - 92);
    ctx.lineTo(cx - 40, ay - 66);
    ctx.stroke();
    if (r.bestCatch) {
      ctx.save();
      ctx.translate(cx + 96, ay - 150 + Math.sin(time * 2.4) * 4);
      ctx.rotate(-0.32);
      drawFish(r.bestCatch.species, 150, time * 8, false);
      ctx.restore();
      text(`Best catch: ${r.bestCatch.species.name} ${r.bestCatch.kg.toFixed(2)} kg`, cx, baseY + 34, 17, '#ffd98a', 'center', false, '700 ');
    }
    lantern(cx - 210, 150, 15, '#ff7847', time, true);
    lantern(cx + 210, 150, 15, '#ffd166', time, true);
    // Right panel: the catch log — what the day was worth.
    const lx = 872;
    ctx.fillStyle = 'rgba(8,16,36,0.9)';
    rr(lx, py, 372, 500, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.45)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text('CATCH LOG', lx + 186, py + 40, 24, PALETTE.accent, 'center', true);
    drawLog(state, lx + 10, py + 56, 352, true);
    const pulse = 0.72 + 0.28 * Math.sin(time * 3.4);
    ctx.globalAlpha = pulse;
    text('SPACE — FISH AGAIN    ·    R — TITLE', FIELD.width / 2, FIELD.height - 26, 21, '#ffffff', 'center', true);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(5,8,24,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textBaseline = 'alphabetic';
    text('PAUSED', FIELD.width / 2, 330, 56, PALETTE.text, 'center', true);
    text('P or Space to resume · R to restart · M to mute', FIELD.width / 2, 376, 20, PALETTE.muted, 'center', false, '600 ');
  }

  /** Paint one frame: the harbor, then the HUD or panel for the screen the game is on. */
  function draw(state, screen, best, muted) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (hash(Math.floor(state.time * 47)) - 0.5) * state.shake * 2 : 0;
    const shakeY = state.shake > 0 ? (hash(Math.floor(state.time * 53) + 9) - 0.5) * state.shake * 2 : 0;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    // Clip the scene to the playfield so shake never shows the letterbox edge.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, FIELD.width, FIELD.height);
    ctx.clip();
    drawSky(state);
    drawWater(state);
    for (const boat of BOATS) drawBoat(state, boat);
    drawShadowsAndHotspot(state);
    drawPier(state);
    const tip = drawAngler(state);
    drawLineAndBobber(state, tip);
    drawParticles(state);
    // Frenzy: warm light breathing at the edges.
    if (state.frenzy > 0) {
      const pulse = 0.16 + 0.1 * Math.sin(state.time * 5);
      const g = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.42, FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.95);
      g.addColorStop(0, 'rgba(255,160,60,0)');
      g.addColorStop(1, `rgba(255,140,50,${pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    // Vignette.
    const vg = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.52, FIELD.width / 2, FIELD.height / 2, FIELD.height * 1.02);
    vg.addColorStop(0, 'rgba(2,4,14,0)');
    vg.addColorStop(1, 'rgba(2,4,14,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.restore();

    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
    } else if (screen === SCREEN_OVER) {
      drawResults(state, best);
    } else {
      drawHud(state, muted);
      drawMeters(state);
      drawBanner(state);
      drawMessage(state);
      drawCatchCard(state);
      if (state.showLog) {
        ctx.fillStyle = 'rgba(5,8,24,0.55)';
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
        ctx.fillStyle = 'rgba(8,16,36,0.94)';
        rr(FIELD.width / 2 - 330, 92, 660, 520, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,209,102,0.45)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.textBaseline = 'alphabetic';
        text('CATCH LOG', FIELD.width / 2, 138, 30, PALETTE.accent, 'center', true);
        drawLog(state, FIELD.width / 2 - 312, 156, 624, false);
        text('L to close', FIELD.width / 2, 592, 16, PALETTE.muted, 'center', false, '600 ');
      }
      if (screen === SCREEN_PAUSED) drawPaused();
    }
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255,244,214,${Math.min(0.55, state.flash)})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Client (CSS pixel) coordinates to logical playfield coordinates, for mouse aim. */
    toLogical(clientX, clientY) {
      return {
        x: (clientX * view.dpr - view.x) / view.scale,
        y: (clientY * view.dpr - view.y) / view.scale,
      };
    },
  };
}
