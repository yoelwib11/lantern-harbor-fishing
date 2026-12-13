// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and results. Sound is synthesized and
// unlocked on the first gesture.
//
// ?seed=N fixes the fish. ?shot=start|play|trophy|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { ANGLER, BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_CATCH, EVENT_END, EVENT_ESCAPE, EVENT_FRENZY, EVENT_SNAP, EVENT_STAGE,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_FREE, ACTION_LOG, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const EMPTY = { aim: 0, aimAngle: null, hold: false, press: false };

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world);
const audio = createAudio();
window.__world = world; // for play-testing from the console; the game never reads it back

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
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastMouse = { x: -1, y: -1 };
  let mouseAim = false;

  function announce(message) {
    status.textContent = message;
  }

  function startMode(mode) {
    world.reset(mode);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(mode === 'championship'
      ? 'Championship. Stage 1, Calm Harbor. Hold Space to charge a cast.'
      : 'Free fishing. Hold Space to charge a cast.');
  }

  function toTitle() {
    world.reset('attract');
    screen = SCREEN_TITLE;
    announce('Lantern Harbor. Press Space for the championship, F for free fishing.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions === 0) return;
    audio.unlock();
    if (actions & ACTION_MUTE) {
      announce(audio.toggleMute() ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_FREE) startMode('free');
      else if (actions & ACTION_CONFIRM) startMode('championship');
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_RESTART) toTitle();
      else if (actions & ACTION_CONFIRM) startMode('championship');
      else if (actions & ACTION_FREE) startMode('free');
    } else if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_RESTART) startMode(world.state.mode);
      else if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_RESTART) {
        startMode(world.state.mode);
      } else if (actions & ACTION_LOG) {
        world.state.showLog = !world.state.showLog;
      }
    }
  }

  function frameInput() {
    const frame = input.frame();
    const mouse = input.mouse;
    if (mouse.seen && (mouse.x !== lastMouse.x || mouse.y !== lastMouse.y)) {
      mouseAim = true;
      lastMouse = { x: mouse.x, y: mouse.y };
    }
    if (frame.aim !== 0) mouseAim = false;
    if (mouseAim && mouse.seen) {
      const p = renderer.toLogical(mouse.x, mouse.y);
      const dx = p.x - (ANGLER.x + 26);
      const dy = (ANGLER.feetY - 96) - p.y;
      if (dx > 30) frame.aimAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
    }
    return frame;
  }

  function react(events) {
    audio.handle(events);
    const s = world.state;
    if (events & EVENT_CATCH && s.lastCatch) {
      announce(`Caught a ${s.lastCatch.species.name}, ${s.lastCatch.kg.toFixed(2)} kilograms, ${s.lastCatch.points} points. Score ${s.score}.`);
    } else if (events & EVENT_FRENZY) announce('Lantern Festival frenzy! Rare fish are biting fast.');
    else if (events & EVENT_SNAP) announce('The line snapped.');
    else if (events & EVENT_ESCAPE) announce('The fish got away.');
    else if (events & EVENT_STAGE) announce('Stage complete.');
    else if (events & EVENT_END) announce('Championship complete.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    accumulator += frameDt;
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      while (accumulator >= STEP) {
        world.step(STEP, EMPTY);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      const frame = frameInput();
      let first = true;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        // The press edge belongs to the first step of the frame only.
        const events = world.step(STEP, first ? frame : { ...frame, press: false });
        first = false;
        accumulator -= STEP;
        react(events);
        if (world.state.phase === 'results') {
          screen = SCREEN_OVER;
          if (world.state.score > best) {
            best = world.state.score;
            saveBest(best);
          }
          announce(`Results. Score ${world.state.score}. Best ${best}. Press Space to fish again.`);
        }
      }
      audio.frame(frameDt, world.state.reeling, world.state.fight.tension);
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, audio.muted);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  window.addEventListener('pointerdown', () => audio.unlock());
  window.addEventListener('keydown', () => audio.unlock());

  announce('Lantern Harbor: Night Fishing Championship. Press Space or click for the championship, F for free fishing.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
