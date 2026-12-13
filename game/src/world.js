// The game's rules and state, with no drawing and no browser in it: the cast-charge-wait-hook
// loop, the reel-in tension fight, twelve species, combo multiplier and Lantern Festival
// frenzy, weather that turns between casts, and the three-stage championship. step() advances
// one fixed step given the player's input and returns what happened as bit flags, so the caller
// can play sound and announce without the world knowing about screens. Particles and rings are
// pooled here (not in the renderer) so a staged screenshot scene is fully deterministic.
import {
  ANGLER, BITE, CAST, COMBO, FIELD, FIGHT, RARITY, SPECIES, STAGES, WEATHERS, distToX,
} from './config.js';

export const EVENT_CAST = 1;
export const EVENT_SPLASH = 2;
export const EVENT_NIBBLE = 4;
export const EVENT_BITE = 8;
export const EVENT_HOOK = 16;
export const EVENT_SNAP = 32;
export const EVENT_ESCAPE = 64;
export const EVENT_CATCH = 128;
export const EVENT_TROPHY = 256;
export const EVENT_FRENZY = 512;
export const EVENT_STAGE = 1024;
export const EVENT_END = 2048;
export const EVENT_WEATHER = 4096;
export const EVENT_TARGET = 8192;

const PARTICLE_POOL = 260;
const RING_POOL = 48;
const SHADOW_FISH = 14;
const FREE_WEATHER = ['calm', 'breeze', 'calm', 'rain', 'breeze', 'storm'];

export function createWorld(random) {
  const particles = [];
  for (let i = 0; i < PARTICLE_POOL; i += 1) {
    particles.push({ active: false, kind: 'drop', x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff' });
  }
  const rings = [];
  for (let i = 0; i < RING_POOL; i += 1) {
    rings.push({ active: false, x: 0, y: 0, r: 0, vr: 0, life: 0, maxLife: 1, width: 2, color: '#cfe8ef' });
  }
  const shadows = [];
  for (let i = 0; i < SHADOW_FISH; i += 1) {
    shadows.push({ x: 0, depth: 0, speed: 0, dir: 1, size: 1, phase: 0, scatter: 0 });
  }
  const log = {};
  for (const s of SPECIES) log[s.id] = { count: 0, bestKg: 0 };

  const state = {
    time: 0,
    mode: 'attract', // 'attract' | 'championship' | 'free'
    phase: 'aim', // aim | charge | cast | wait | bite | fight | caught | banner | results
    phaseTime: 0,
    stage: 0,
    stageTimeLeft: 0,
    stageCatches: 0,
    stageScore: 0,
    stageResults: [],
    score: 0,
    catches: 0,
    totalWeight: 0,
    combo: 0,
    bestCombo: 0,
    frenzy: 0,
    weather: 'calm',
    aimAngle: 38,
    power: 0,
    powerDir: 1,
    castDist: 0,
    bobber: { x: 0, y: 0, fromX: 0, fromY: 0, toX: 0, dip: 0 },
    hotspot: { x: 900, timer: 8 },
    bite: { wait: 0, window: 0, windowLeft: 0, nibbleIn: 1, species: null, kg: 0, perfect: false },
    fight: {
      species: null, kg: 0, dist: 0, maxDist: 0, tension: 0, stamina: 1,
      surgeIn: 2, surgeLeft: 0, warnLeft: 0, slack: 0, redTime: 0, leap: 0, leapIn: 3, time: 0,
    },
    lastCatch: null,
    banner: null,
    message: null,
    shake: 0,
    flash: 0,
    slowmo: 0,
    showLog: false,
    reeling: false,
    stats: { casts: 0, hooks: 0, snaps: 0, escapes: 0, perfects: 0 },
    results: null,
    particles,
    rings,
    shadows,
    log,
  };

  function multiplier() {
    return Math.min(COMBO.maxMult, 1 + state.combo * COMBO.step);
  }

  function rodTip() {
    const bend = state.phase === 'fight' ? state.fight.tension / 100 : state.phase === 'charge' ? state.power * 0.35 : 0.06;
    const ang = (state.aimAngle * Math.PI) / 180;
    return {
      x: ANGLER.x + 26 + Math.cos(ang) * ANGLER.rodLen * (1 - bend * 0.16),
      y: ANGLER.feetY - 96 - Math.sin(ang) * ANGLER.rodLen + bend * 34,
      bend,
    };
  }

  function spawnParticle(kind, x, y, vx, vy, life, size, color) {
    for (const p of particles) {
      if (p.active) continue;
      p.active = true; p.kind = kind; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.life = life; p.maxLife = life; p.size = size; p.color = color;
      return;
    }
  }

  function spawnRing(x, y, vr, life, width, color) {
    for (const r of rings) {
      if (r.active) continue;
      r.active = true; r.x = x; r.y = y; r.r = 4; r.vr = vr;
      r.life = life; r.maxLife = life; r.width = width; r.color = color;
      return;
    }
  }

  function splash(x, strength, color) {
    const drops = Math.round(10 + strength * 26);
    for (let i = 0; i < drops; i += 1) {
      const a = -Math.PI / 2 + (random() - 0.5) * 1.5;
      const v = 60 + random() * 190 * strength;
      spawnParticle('drop', x + (random() - 0.5) * 14, FIELD.waterY + 4,
        Math.cos(a) * v * 0.55, Math.sin(a) * v, 0.45 + random() * 0.4, 1.6 + random() * 2.4, color || '#dff3fa');
    }
    spawnRing(x, FIELD.waterY + 6, 46 + strength * 60, 0.9, 2.4, '#cfe8ef');
    spawnRing(x, FIELD.waterY + 6, 26 + strength * 34, 1.2, 1.6, '#9fd0e0');
  }

  function fireworks(n) {
    const colors = ['#ffd166', '#ff7847', '#7fd4c1', '#ff8fab', '#a8c8ff'];
    for (let b = 0; b < n; b += 1) {
      const cx = 240 + random() * 840;
      const cy = 70 + random() * 150;
      const color = colors[Math.floor(random() * colors.length)];
      for (let i = 0; i < 42; i += 1) {
        const a = (i / 42) * Math.PI * 2 + random() * 0.2;
        const v = 90 + random() * 130;
        spawnParticle('spark', cx, cy, Math.cos(a) * v, Math.sin(a) * v, 0.9 + random() * 0.7, 2.2, color);
      }
    }
  }

  function setMessage(text, color, dur) {
    state.message = { text, color: color || '#f4f1e6', age: 0, dur: dur || 1.6 };
  }

  function setBanner(title, sub, dur, next) {
    state.banner = { title, sub, age: 0, dur, next };
    state.phase = 'banner';
    state.phaseTime = 0;
  }

  function rollWeather() {
    const list = state.mode === 'championship' ? STAGES[state.stage].weather : FREE_WEATHER;
    const next = list[Math.floor(random() * list.length)];
    if (next !== state.weather) {
      state.weather = next;
      return true;
    }
    return false;
  }

  function maybeWeatherTurn() {
    if (random() < 0.34 && rollWeather()) {
      setMessage(`Weather turns: ${WEATHERS[state.weather].label}`, '#a9d6e8', 1.8);
      return EVENT_WEATHER;
    }
    return 0;
  }

  /** Pick the fish that will bite: distance, weather, stage, frenzy and hotspots bend the table. */
  function rollFish() {
    const distT = (state.castDist - CAST.minDist) / (CAST.maxDist - CAST.minDist);
    const nearHotspot = Math.abs(state.bobber.x - state.hotspot.x) < 78;
    let rareScale = WEATHERS[state.weather].rareScale * (0.6 + distT * 1.1);
    if (state.mode === 'championship') rareScale *= STAGES[state.stage].rareScale;
    if (state.frenzy > 0) rareScale *= 2.0;
    if (nearHotspot) rareScale *= 1.5;
    let total = 0;
    const weights = SPECIES.map((s) => {
      const rank = RARITY[s.rarity].rank;
      // The exponent is damped so a legendary stays legendary even in the festival stage.
      const w = s.weight * (rank === 0 ? 1 : rareScale ** (rank * 0.62));
      total += w;
      return w;
    });
    let roll = random() * total;
    let species = SPECIES[0];
    for (let i = 0; i < SPECIES.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) { species = SPECIES[i]; break; }
    }
    // Weight skews small; storms and frenzy pull bigger specimens.
    const skew = 0.62 - (state.weather === 'storm' ? 0.14 : 0) - (state.frenzy > 0 ? 0.1 : 0);
    const t = random() ** Math.max(0.3, skew) ;
    const kg = species.kg[0] + (species.kg[1] - species.kg[0]) * (1 - t);
    return { species, kg, nearHotspot };
  }

  function breakCombo() {
    state.combo = 0;
  }

  function endCastToAim() {
    state.phase = 'aim';
    state.phaseTime = 0;
    state.power = 0;
  }

  function startStage(index) {
    state.stage = index;
    state.stageTimeLeft = STAGES[index].seconds;
    state.stageCatches = 0;
    state.stageScore = 0;
    rollWeather();
    setBanner(STAGES[index].name, `Target: ${STAGES[index].targetCatches} catches · ${STAGES[index].targetScore.toLocaleString('en-US')} pts`, 2.4, 'aim');
  }

  function finishStage() {
    const stage = STAGES[state.stage];
    const met = state.stageCatches >= stage.targetCatches && state.stageScore >= stage.targetScore;
    if (met) {
      state.score += stage.bonus;
      state.stageScore += stage.bonus;
    }
    state.stageResults.push({
      name: stage.short, catches: state.stageCatches, score: state.stageScore, met, bonus: met ? stage.bonus : 0,
    });
    if (state.stage >= STAGES.length - 1) {
      const grade = state.score >= 22000 ? 'S' : state.score >= 15000 ? 'A' : state.score >= 9500 ? 'B' : state.score >= 5500 ? 'C' : 'D';
      let bestCatch = null;
      for (const s of SPECIES) {
        if (log[s.id].count > 0 && (bestCatch === null || s.points > bestCatch.species.points)) {
          bestCatch = { species: s, kg: log[s.id].bestKg };
        }
      }
      state.results = {
        score: state.score, catches: state.catches, weight: state.totalWeight,
        bestCombo: state.bestCombo, grade, bestCatch,
      };
      setBanner('Championship Complete', `Grade ${grade} · ${state.score.toLocaleString('en-US')} pts`, 2.2, 'results');
      fireworks(5);
      return EVENT_END | (met ? EVENT_TARGET : 0);
    }
    setBanner(`${stage.short} Complete`, met ? `Target met! +${stage.bonus} bonus` : 'Target missed — the next stage awaits', 2.4, 'nextStage');
    return EVENT_STAGE | (met ? EVENT_TARGET : 0);
  }

  function landFish() {
    const f = state.fight;
    const species = f.species;
    const kgFrac = (f.kg - species.kg[0]) / (species.kg[1] - species.kg[0]);
    const clean = f.redTime < 0.45;
    const mult = multiplier();
    const points = Math.round(species.points * (0.7 + 0.65 * kgFrac) * mult * (clean ? 1.25 : 1));
    const entry = log[species.id];
    const isNew = entry.count === 0;
    const isBest = f.kg > entry.bestKg;
    entry.count += 1;
    if (isBest) entry.bestKg = f.kg;
    state.score += points;
    state.stageScore += points;
    state.catches += 1;
    state.stageCatches += 1;
    state.totalWeight += f.kg;
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    const rank = RARITY[species.rarity].rank;
    state.lastCatch = {
      species, kg: f.kg, points, mult, clean, isNew, isBest, age: 0,
      dur: rank >= 2 ? 3.4 : 2.5, perfect: state.bite.perfect,
    };
    state.phase = 'caught';
    state.phaseTime = 0;
    splash(ANGLER.x + 120, 1.1, '#ffe9b0');
    let events = EVENT_CATCH;
    if (rank >= 2) {
      events |= EVENT_TROPHY;
      state.slowmo = 0.95;
      state.flash = 0.55;
      state.shake = Math.max(state.shake, rank >= 3 ? 9 : 5);
      if (rank >= 3) fireworks(3);
    }
    if (state.combo >= COMBO.frenzyAt && state.frenzy <= 0) {
      state.frenzy = COMBO.frenzySeconds;
      events |= EVENT_FRENZY;
      fireworks(4);
      setMessage('LANTERN FESTIVAL FRENZY!', '#ffd166', 2.4);
    }
    return events;
  }

  function loseFish(kind) {
    breakCombo();
    if (kind === 'snap') {
      state.stats.snaps += 1;
      setMessage('Line snapped!', '#ff5964', 1.8);
      state.shake = Math.max(state.shake, 6);
      splash(state.bobber.x, 0.9);
    } else {
      state.stats.escapes += 1;
      setMessage('It got away…', '#a9b8cc', 1.8);
      splash(state.bobber.x, 0.6);
    }
    endCastToAim();
    return (kind === 'snap' ? EVENT_SNAP : EVENT_ESCAPE) | maybeWeatherTurn();
  }

  function reset(mode) {
    state.mode = mode;
    state.time = 0;
    state.stage = 0;
    state.stageResults = [];
    state.score = 0;
    state.catches = 0;
    state.totalWeight = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.frenzy = 0;
    state.weather = 'calm';
    state.aimAngle = 38;
    state.power = 0;
    state.banner = null;
    state.message = null;
    state.lastCatch = null;
    state.results = null;
    state.shake = 0;
    state.flash = 0;
    state.slowmo = 0;
    state.showLog = false;
    state.stats = { casts: 0, hooks: 0, snaps: 0, escapes: 0, perfects: 0 };
    for (const s of SPECIES) { log[s.id].count = 0; log[s.id].bestKg = 0; }
    for (const p of particles) p.active = false;
    for (const r of rings) r.active = false;
    for (const sh of shadows) {
      sh.x = 480 + random() * 760;
      sh.depth = 18 + random() * 120;
      sh.speed = 14 + random() * 30;
      sh.dir = random() < 0.5 ? -1 : 1;
      sh.size = 0.6 + random() * 1.1;
      sh.phase = random() * Math.PI * 2;
      sh.scatter = 0;
    }
    state.hotspot.x = 640 + random() * 560;
    state.hotspot.timer = 10;
    if (mode === 'championship') {
      startStage(0);
    } else {
      state.phase = 'aim';
      state.phaseTime = 0;
      if (mode === 'attract') {
        // The title backdrop: a bobber already soaking, rings rising now and then.
        state.castDist = 15;
        state.bobber.x = distToX(15);
        state.bobber.y = FIELD.waterY + 6;
        state.phase = 'attract';
      }
    }
  }

  function updateAmbient(dt, realDt) {
    for (const sh of shadows) {
      const boost = sh.scatter > 0 ? 3.2 : 1;
      if (sh.scatter > 0) sh.scatter -= dt;
      sh.x += sh.dir * sh.speed * boost * dt;
      sh.phase += dt * (2 + sh.speed * 0.04) * boost;
      if (sh.x < 452) { sh.x = 452; sh.dir = 1; }
      if (sh.x > 1252) { sh.x = 1252; sh.dir = -1; }
    }
    state.hotspot.timer -= dt;
    if (state.hotspot.timer <= 0) {
      state.hotspot.x = 600 + random() * 600;
      state.hotspot.timer = 9 + random() * 7;
    }
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      if (p.kind === 'drop') p.vy += 620 * dt;
      else if (p.kind === 'spark') { p.vy += 190 * dt; p.vx *= 0.985; p.vy *= 0.99; }
      else if (p.kind === 'rain') { /* constant velocity */ }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'rain' && p.y > FIELD.waterY + 8) {
        p.active = false;
        if (random() < 0.3) spawnRing(p.x, FIELD.waterY + 6, 18, 0.5, 1, '#9fd0e0');
      }
    }
    for (const r of rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) { r.active = false; continue; }
      r.r += r.vr * dt;
    }
    // Rain and storm streaks.
    if (state.weather === 'rain' || state.weather === 'storm') {
      const rate = state.weather === 'storm' ? 150 : 80;
      let n = rate * dt;
      while (n > 0) {
        if (n >= 1 || random() < n) {
          const wind = WEATHERS[state.weather].wind;
          spawnParticle('rain', random() * (FIELD.width + 200) - 100, -10,
            -140 * wind - 40, 640 + random() * 160, 1.4, 1.4, 'rgba(174,214,232,0.55)');
        }
        n -= 1;
      }
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - realDt * 26);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - realDt * 1.4);
    if (state.message) {
      state.message.age += realDt;
      if (state.message.age >= state.message.dur) state.message = null;
    }
  }

  /**
   * One fixed step. `input` is { aim: -1|0|1, aimAngle: degrees|null, hold: bool, press: bool }
   * where press is the edge (button went down) and hold is the level. Returns EVENT_* flags.
   */
  function step(realDt, input) {
    let events = 0;
    const slow = state.slowmo > 0;
    if (slow) state.slowmo = Math.max(0, state.slowmo - realDt);
    const dt = slow ? realDt * 0.32 : realDt;
    state.time += dt;
    state.phaseTime += dt;
    if (state.frenzy > 0) state.frenzy = Math.max(0, state.frenzy - dt);

    updateAmbient(dt, realDt);

    // The championship clock runs while the player is fishing, not over cards and banners.
    const timed = state.mode === 'championship'
      && (state.phase === 'aim' || state.phase === 'charge' || state.phase === 'cast'
        || state.phase === 'wait' || state.phase === 'bite' || state.phase === 'fight');
    if (timed) {
      state.stageTimeLeft -= dt;
      if (state.stageTimeLeft <= 0) {
        state.stageTimeLeft = 0;
        if (state.phase !== 'fight' && state.phase !== 'bite') {
          events |= finishStage();
          return events;
        }
        // Grace: a hooked fish (or a plunging bobber) plays out before the stage closes.
      }
    }

    const aimInput = input || { aim: 0, aimAngle: null, hold: false, press: false };
    state.reeling = state.phase === 'fight' && aimInput.hold;

    switch (state.phase) {
      case 'attract': {
        state.bobber.dip = Math.max(0, state.bobber.dip - dt * 2);
        if (random() < dt * 0.5) {
          spawnRing(state.bobber.x, FIELD.waterY + 6, 30, 1.1, 1.6, '#9fd0e0');
          state.bobber.dip = 0.5;
        }
        if (random() < dt * 0.22) {
          const x = 560 + random() * 640;
          splash(x, 0.55);
        }
        break;
      }
      case 'banner': {
        state.banner.age += realDt;
        if (state.banner.age >= state.banner.dur) {
          const next = state.banner.next;
          state.banner = null;
          if (next === 'nextStage') { startStage(state.stage + 1); events |= EVENT_STAGE; }
          else if (next === 'results') { state.phase = 'results'; state.phaseTime = 0; }
          else endCastToAim();
        }
        break;
      }
      case 'results': {
        if (random() < dt * 0.8) fireworks(1);
        break;
      }
      case 'aim':
      case 'charge': {
        if (aimInput.aimAngle !== null && aimInput.aimAngle !== undefined) {
          state.aimAngle = Math.min(CAST.maxAngle, Math.max(CAST.minAngle, aimInput.aimAngle));
        } else if (aimInput.aim !== 0) {
          state.aimAngle = Math.min(CAST.maxAngle, Math.max(CAST.minAngle, state.aimAngle + aimInput.aim * CAST.aimSpeed * dt));
        }
        if (state.phase === 'aim') {
          if (aimInput.press) {
            state.phase = 'charge';
            state.phaseTime = 0;
            state.power = 0;
            state.powerDir = 1;
          }
        } else {
          state.power += state.powerDir * (dt / CAST.chargeSeconds);
          if (state.power >= 1) { state.power = 1; state.powerDir = -1; }
          if (state.power <= 0) { state.power = 0; state.powerDir = 1; }
          if (!aimInput.hold) {
            // Release: the cast flies.
            state.castDist = CAST.minDist + state.power * (CAST.maxDist - CAST.minDist);
            const tip = rodTip();
            state.bobber.fromX = tip.x;
            state.bobber.fromY = tip.y;
            state.bobber.toX = distToX(state.castDist);
            state.bobber.x = tip.x;
            state.bobber.y = tip.y;
            state.phase = 'cast';
            state.phaseTime = 0;
            state.stats.casts += 1;
            events |= EVENT_CAST;
          }
        }
        break;
      }
      case 'cast': {
        const t = Math.min(1, state.phaseTime / CAST.flightSeconds);
        const arc = Math.sin(t * Math.PI) * (90 + state.power * 150);
        state.bobber.x = state.bobber.fromX + (state.bobber.toX - state.bobber.fromX) * t;
        state.bobber.y = state.bobber.fromY + (FIELD.waterY + 6 - state.bobber.fromY) * t - arc;
        if (t >= 1) {
          state.bobber.y = FIELD.waterY + 6;
          state.bobber.dip = 0;
          splash(state.bobber.x, 0.5 + state.power * 0.5);
          for (const sh of shadows) {
            if (Math.abs(sh.x - state.bobber.x) < 90) sh.scatter = 0.8;
          }
          const rolled = rollFish();
          state.bite.species = rolled.species;
          state.bite.kg = rolled.kg;
          state.bite.perfect = false;
          const w = WEATHERS[state.weather];
          state.bite.wait = (BITE.minWait + random() * (BITE.maxWait - BITE.minWait))
            * w.biteScale * (state.frenzy > 0 ? 0.42 : 1) * (rolled.nearHotspot ? 0.45 : 1);
          state.bite.nibbleIn = 0.6 + random() * 0.8;
          state.phase = 'wait';
          state.phaseTime = 0;
          events |= EVENT_SPLASH;
        }
        break;
      }
      case 'wait': {
        state.bobber.dip = Math.max(0, state.bobber.dip - dt * 2.4);
        state.bite.wait -= dt;
        state.bite.nibbleIn -= dt;
        if (state.bite.nibbleIn <= 0 && state.bite.wait > 0.35) {
          state.bite.nibbleIn = BITE.nibbleEvery[0] + random() * (BITE.nibbleEvery[1] - BITE.nibbleEvery[0]);
          state.bobber.dip = 0.45;
          spawnRing(state.bobber.x, FIELD.waterY + 6, 26, 0.8, 1.4, '#9fd0e0');
          events |= EVENT_NIBBLE;
        }
        if (aimInput.press) {
          setMessage('Too soon!', '#a9b8cc', 1.2);
          endCastToAim();
          events |= maybeWeatherTurn();
        } else if (state.bite.wait <= 0) {
          const rank = RARITY[state.bite.species.rarity].rank;
          state.bite.window = BITE.window * (1 - rank * 0.07) * (state.weather === 'storm' ? 0.85 : 1);
          state.bite.windowLeft = state.bite.window;
          state.bobber.dip = 1;
          splash(state.bobber.x, 0.75);
          state.phase = 'bite';
          state.phaseTime = 0;
          events |= EVENT_BITE;
        }
        break;
      }
      case 'bite': {
        state.bite.windowLeft -= dt;
        if (aimInput.press) {
          const f = state.fight;
          f.species = state.bite.species;
          f.kg = state.bite.kg;
          f.dist = state.castDist;
          f.maxDist = state.castDist + FIGHT.escapeMargin;
          f.tension = 34;
          f.stamina = 1;
          f.surgeIn = 1.6 + random() * 1.6;
          f.surgeLeft = 0;
          f.warnLeft = 0;
          f.slack = 0;
          f.redTime = 0;
          f.leap = 0;
          f.leapIn = 2 + random() * 2;
          f.time = 0;
          state.bite.perfect = state.bite.window - state.bite.windowLeft < 0.18;
          if (state.bite.perfect) {
            state.stats.perfects += 1;
            f.stamina = 0.82;
            setMessage('PERFECT HOOK!', '#ffd166', 1.4);
          }
          state.stats.hooks += 1;
          state.phase = 'fight';
          state.phaseTime = 0;
          splash(state.bobber.x, 1);
          events |= EVENT_HOOK;
        } else if (state.bite.windowLeft <= 0) {
          events |= loseFish('escape');
        }
        break;
      }
      case 'fight': {
        const f = state.fight;
        const strength = f.species.strength;
        const w = WEATHERS[state.weather];
        f.time += dt;
        // Surge cycle: warn, then surge, then rest. Stronger fish surge oftener and longer,
        // but every surge and every second on the reel tires the fish out.
        if (f.surgeLeft > 0) {
          f.surgeLeft -= dt;
          f.stamina = Math.max(0.1, f.stamina - dt * 0.1);
        } else if (f.warnLeft > 0) {
          f.warnLeft -= dt;
          if (f.warnLeft <= 0) f.surgeLeft = 0.6 + strength * 0.65 + random() * 0.25;
        } else {
          f.surgeIn -= dt;
          if (f.surgeIn <= 0) {
            f.warnLeft = 0.45;
            f.surgeIn = (2.9 - strength * 1.2) + random() * 1.6;
          }
        }
        const surging = f.surgeLeft > 0;
        const surgePower = surging ? (0.35 + 0.65 * f.stamina) : 0;
        if (aimInput.hold) {
          const reel = FIGHT.reelSpeed * (1 - 0.38 * strength) * (surging ? 0.35 : 1);
          f.dist -= reel * dt;
          f.tension += FIGHT.tensionRise * (0.72 + strength) * w.fightScale * (surging ? 1 + 1.5 * surgePower : 1) * dt;
          f.stamina = Math.max(0.1, f.stamina - dt * 0.06);
        } else {
          f.tension -= FIGHT.tensionFall * (surging ? 0.5 : 1) * dt;
          if (!surging) f.dist += FIGHT.driftSpeed * (0.6 + strength) * dt;
        }
        if (surging) f.dist += (0.7 + 1.5 * strength) * surgePower * (aimInput.hold ? 0.35 : 1) * dt;
        f.tension = Math.max(0, f.tension);
        if (f.tension > FIGHT.safeHigh) f.redTime += dt;
        if (f.tension < 4) f.slack += dt;
        else f.slack = Math.max(0, f.slack - dt * 2);
        // The fish shows itself: splashes at the surface, leaps when close and surging.
        f.leapIn -= dt;
        if (f.leap > 0) f.leap = Math.max(0, f.leap - dt * 1.5);
        else if (f.leapIn <= 0) {
          f.leapIn = 1.8 + random() * 2.2;
          if (f.dist < 11 && (surging || random() < 0.4)) {
            f.leap = 1;
            splash(distToX(Math.max(CAST.minDist, f.dist)), 0.8);
          } else if (random() < 0.6) {
            spawnRing(distToX(Math.max(CAST.minDist, f.dist)), FIELD.waterY + 6, 40, 0.8, 2, '#cfe8ef');
          }
        }
        state.bobber.x = distToX(Math.max(CAST.minDist, Math.min(CAST.maxDist, f.dist)));
        state.bobber.y = FIELD.waterY + 6;
        if (f.tension >= 100) events |= loseFish('snap');
        else if (f.dist > f.maxDist || f.slack > FIGHT.slackLimit) events |= loseFish('escape');
        else if (f.dist <= FIGHT.landDist) events |= landFish();
        break;
      }
      case 'caught': {
        state.lastCatch.age += realDt;
        const dismiss = state.lastCatch.age > 0.55 && aimInput.press;
        if (state.lastCatch.age >= state.lastCatch.dur || dismiss) {
          state.lastCatch = null;
          if (state.mode === 'championship' && state.stageTimeLeft <= 0) events |= finishStage();
          else {
            endCastToAim();
            events |= maybeWeatherTurn();
          }
        }
        break;
      }
      default:
        break;
    }
    return events;
  }

  reset('attract');
  return { state, reset, step, rodTip, multiplier };
}
