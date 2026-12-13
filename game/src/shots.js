// The screenshot scenes behind ?shot=start|play|trophy|end. Each one plays the real rules
// forward from a fresh world, steered by an autopilot that aims at the feeding hotspot,
// strikes the instant the bobber plunges, and works the tension meter like a careful player,
// so every frame is what a real game looks like and the same seed always gives the same frame.
import { CAST, RARITY, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const EMPTY = { aim: 0, aimAngle: null, hold: false, press: false };

/** The cast power that lands on the hotspot, kept far enough out for the good fish. */
function targetPower(state) {
  const hotDist = CAST.minDist + ((state.hotspot.x - 512) / 712) * (CAST.maxDist - CAST.minDist);
  const hotPower = (hotDist - CAST.minDist) / (CAST.maxDist - CAST.minDist);
  if (hotPower >= 0.45 && hotPower <= 0.97) return hotPower;
  return 0.88;
}

function autopilot(state) {
  const input = { aim: 0, aimAngle: 44, hold: false, press: false };
  switch (state.phase) {
    case 'aim':
      input.press = true;
      input.hold = true;
      break;
    case 'charge': {
      const target = targetPower(state);
      const rising = state.powerDir > 0;
      input.hold = state.phaseTime < 2.4 && !(rising && state.power >= target) && !(!rising && state.power <= target);
      break;
    }
    case 'bite':
      input.press = true;
      break;
    case 'fight': {
      const f = state.fight;
      if (f.surgeLeft > 0) input.hold = f.tension < 48;
      else if (f.warnLeft > 0) input.hold = f.tension < 58;
      else input.hold = f.tension < 76;
      break;
    }
    case 'caught':
      input.press = state.lastCatch.age > 0.75;
      break;
    default:
      break;
  }
  return input;
}

function playUntil(world, done, limitSeconds) {
  const limit = Math.floor(limitSeconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    world.step(STEP, autopilot(world.state));
    if (done(world.state)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play, trophy or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    world.reset('championship');
    // A mid-fight frame with the tension meter working: prefer a frenzy or a later stage,
    // settle for any good fight if the fish are uncooperative.
    const good = (s) => s.phase === 'fight' && s.fight.time > 1.5
      && s.fight.tension > 40 && s.fight.tension < 72 && s.fight.dist < 19.5
      && (s.frenzy > 0 || s.stage >= 1 || RARITY[s.fight.species.rarity].rank >= 1);
    if (!playUntil(world, good, 320)) {
      playUntil(world, (s) => s.phase === 'fight' && s.fight.tension > 38 && s.fight.tension < 74, 120);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'trophy') {
    world.reset('championship');
    // A rare-or-better catch card, caught in the first flush of its flash.
    const trophy = (s) => s.phase === 'caught' && RARITY[s.lastCatch.species.rarity].rank >= 2
      && s.lastCatch.age > 0.3;
    if (!playUntil(world, trophy, 700)) {
      playUntil(world, (s) => s.phase === 'caught' && s.lastCatch.age > 0.3, 300);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    world.reset('championship');
    playUntil(world, (s) => s.phase === 'results', 700);
    for (let i = 0; i < 1.1 / STEP; i += 1) world.step(STEP, EMPTY);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  world.reset('attract');
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, EMPTY);
  return { screen: SCREEN_TITLE, best: 0 };
}
