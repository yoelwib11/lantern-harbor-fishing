// Every tuning number, species and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on screen size.

export const FIELD = { width: 1280, height: 720, waterY: 336, pierY: 566 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Where the angler stands and the rod tip rests, in logical pixels. */
export const ANGLER = { x: 318, feetY: FIELD.pierY, rodLen: 168 };

export const CAST = {
  minAngle: 14, // degrees above horizontal
  maxAngle: 64,
  aimSpeed: 46, // degrees a second with the arrow keys
  chargeSeconds: 1.05, // hold time from no power to full (then it ping-pongs back down)
  minDist: 6, // metres: a tap cast drops the bobber just off the pier
  maxDist: 30, // metres: a full-power cast reaches the deep lantern boats
  flightSeconds: 0.85,
};

/** Pixel x of a cast of `dist` metres: the water the player can reach, pier edge to right edge. */
export function distToX(dist) {
  const t = (dist - CAST.minDist) / (CAST.maxDist - CAST.minDist);
  return 512 + t * 712;
}
export function xToDist(x) {
  const t = (x - 512) / 712;
  return CAST.minDist + t * (CAST.maxDist - CAST.minDist);
}

export const BITE = {
  minWait: 1.1,
  maxWait: 3.9,
  window: 0.62, // seconds to strike once the bobber plunges (rare fish and storms shrink it)
  nibbleEvery: [0.7, 1.6],
};

export const FIGHT = {
  reelSpeed: 4.8, // metres a second wound in while holding, before the fish's strength resists
  driftSpeed: 0.5, // metres a second the fish takes back while you ease off
  tensionRise: 13.5, // tension a second while holding, before strength and surges
  tensionFall: 48, // tension a second shed while easing off
  safeLow: 22,
  safeHigh: 82,
  slackLimit: 2.6, // seconds of near-zero tension before the hook falls out
  escapeMargin: 13, // metres past the cast point and the fish is gone
  landDist: 1.4,
};

export const COMBO = {
  step: 0.25, // multiplier gained per consecutive catch
  maxMult: 3,
  frenzyAt: 6, // combo that ignites the Lantern Festival frenzy
  frenzySeconds: 22,
};

export const WEATHERS = {
  calm: { label: 'Calm', biteScale: 1, rareScale: 1, fightScale: 1, wind: 0 },
  breeze: { label: 'Sea Breeze', biteScale: 0.9, rareScale: 1.2, fightScale: 1.05, wind: 0.4 },
  rain: { label: 'Rain', biteScale: 0.8, rareScale: 1.45, fightScale: 1.12, wind: 0.6 },
  storm: { label: 'Storm', biteScale: 0.66, rareScale: 1.9, fightScale: 1.3, wind: 1 },
};

/** The three championship stages: a timed round each, targets escalating, weather worsening. */
export const STAGES = [
  {
    name: 'Stage 1 · Calm Harbor',
    short: 'CALM HARBOR',
    seconds: 90,
    targetCatches: 3,
    targetScore: 1500,
    bonus: 500,
    weather: ['calm', 'calm', 'breeze'],
    rareScale: 1,
  },
  {
    name: 'Stage 2 · Storm Night',
    short: 'STORM NIGHT',
    seconds: 90,
    targetCatches: 4,
    targetScore: 4500,
    bonus: 1000,
    weather: ['rain', 'storm', 'rain', 'breeze'],
    rareScale: 1.35,
  },
  {
    name: 'Stage 3 · Lantern Festival',
    short: 'LANTERN FESTIVAL',
    seconds: 90,
    targetCatches: 5,
    targetScore: 5000,
    bonus: 1500,
    weather: ['breeze', 'calm', 'rain'],
    rareScale: 1.7,
  },
];

/**
 * Twelve species, common to legendary. `weight` is the spawn-table weight before distance,
 * weather, stage and frenzy bend it toward the rare end; `strength` 0..1 drives the fight;
 * `body`/`belly`/`fin` paint it, `pattern` is stripes, spots, glow or plain, `shape` stretches
 * the silhouette (1 is a round reef fish, 2 a long ribbon).
 */
export const SPECIES = [
  { id: 'sardine', name: 'Harbor Sardine', rarity: 'common', weight: 100, kg: [0.05, 0.3], points: 10, strength: 0.08, shape: 1.5, body: '#9fb6c9', belly: '#e8f1f5', fin: '#6e8aa3', pattern: 'plain' },
  { id: 'mackerel', name: 'Moonlit Mackerel', rarity: 'common', weight: 82, kg: [0.2, 0.9], points: 25, strength: 0.16, shape: 1.6, body: '#3f7f9e', belly: '#cfe8ef', fin: '#2a5a74', pattern: 'stripes' },
  { id: 'perch', name: 'Pier Perch', rarity: 'common', weight: 70, kg: [0.3, 1.4], points: 40, strength: 0.22, shape: 1.15, body: '#7a9e57', belly: '#e6eec9', fin: '#55703a', pattern: 'stripes' },
  { id: 'snapper', name: 'Coral Snapper', rarity: 'uncommon', weight: 44, kg: [0.8, 2.6], points: 80, strength: 0.34, shape: 1.25, body: '#e2703a', belly: '#ffd9b0', fin: '#b34a24', pattern: 'plain' },
  { id: 'squid', name: 'Lantern Squid', rarity: 'uncommon', weight: 38, kg: [0.5, 1.9], points: 95, strength: 0.3, shape: 1.7, body: '#c86b98', belly: '#f6d3e4', fin: '#9c4a74', pattern: 'glow' },
  { id: 'ribbon', name: 'Silver Ribbonfish', rarity: 'uncommon', weight: 32, kg: [1.0, 3.2], points: 125, strength: 0.4, shape: 2.3, body: '#c9d6e2', belly: '#ffffff', fin: '#e2703a', pattern: 'plain' },
  { id: 'grouper', name: 'Storm Grouper', rarity: 'rare', weight: 17, kg: [3.0, 8.5], points: 220, strength: 0.58, shape: 1.1, body: '#5b4a68', belly: '#a08bb0', fin: '#3d3049', pattern: 'spots' },
  { id: 'ember', name: 'Ember Koi', rarity: 'rare', weight: 14, kg: [1.5, 4.2], points: 260, strength: 0.5, shape: 1.45, body: '#e8e3d8', belly: '#fffaf0', fin: '#d94f30', pattern: 'spots' },
  { id: 'eel', name: 'Glass Eel', rarity: 'rare', weight: 12, kg: [2.0, 5.5], points: 300, strength: 0.62, shape: 2.6, body: '#7fd4c1', belly: '#dffaf2', fin: '#3f9e8a', pattern: 'glow' },
  { id: 'tuna', name: 'Moonshadow Tuna', rarity: 'epic', weight: 6, kg: [8, 22], points: 550, strength: 0.78, shape: 1.55, body: '#274b73', belly: '#d7e6f2', fin: '#17324f', pattern: 'stripes' },
  { id: 'dragon', name: 'Crimson Dragonfish', rarity: 'epic', weight: 4.5, kg: [5, 13], points: 700, strength: 0.85, shape: 2.0, body: '#a31621', belly: '#f2b8a0', fin: '#6e0f16', pattern: 'glow' },
  { id: 'koi', name: 'Golden Lantern Koi', rarity: 'legendary', weight: 2.2, kg: [4, 9.5], points: 1200, strength: 0.92, shape: 1.5, body: '#f2b134', belly: '#ffe9b0', fin: '#d94f30', pattern: 'glow' },
];

export const RARITY = {
  common: { label: 'Common', color: '#b8c7d9', rank: 0 },
  uncommon: { label: 'Uncommon', color: '#7fd4a8', rank: 1 },
  rare: { label: 'Rare', color: '#5ec8e6', rank: 2 },
  epic: { label: 'Epic', color: '#c792ea', rank: 3 },
  legendary: { label: 'Legendary', color: '#ffd166', rank: 4 },
};

export const PALETTE = {
  backdrop: '#070b1e',
  skyTop: '#0a0f2e',
  skyMid: '#16305c',
  horizon: '#2a6f77',
  waterTop: '#14506e',
  waterDeep: '#06203a',
  moon: '#f7ead1',
  lantern: '#ffb347',
  lanternHot: '#ff7847',
  lanternGold: '#ffd166',
  wood: '#6b4a2f',
  woodDark: '#4a3220',
  text: '#f4f1e6',
  muted: '#a9b8cc',
  accent: '#ffd166',
  danger: '#ff5964',
  safe: '#7fd4a8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const DISPLAY_FONT = '"Arial Black", "Arial Narrow Bold", system-ui, sans-serif';

/** Where the best championship score is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-harbor.best';
