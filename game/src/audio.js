// Synthesized sound, no audio files: WebAudio oscillators and filtered noise for the cast
// whoosh, splashes, bite alarm, reel clicks, catch jingles and a quiet wash of harbor waves
// underneath. The context is created on the first user gesture (browser autoplay rules) and
// every entry point is guarded, so a browser without audio simply plays silently.
import {
  EVENT_BITE, EVENT_CAST, EVENT_CATCH, EVENT_END, EVENT_ESCAPE, EVENT_FRENZY, EVENT_HOOK,
  EVENT_NIBBLE, EVENT_SNAP, EVENT_SPLASH, EVENT_STAGE, EVENT_TARGET, EVENT_TROPHY, EVENT_WEATHER,
} from './world.js';

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let reelTimer = 0;
  let bellTimer = 9;

  function unlock() {
    if (ctx !== null) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.85;
      master.connect(ctx.destination);
      startWaves();
    } catch {
      ctx = null;
    }
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      // Slightly brown noise: softer than white, closer to water.
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  function startWaves() {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(4);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.028;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    lfo.start();
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, filterType, freqFrom, freqTo, vol, delay) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(Math.max(0.1, dur));
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqFrom, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + dur + 0.05);
  }

  function bell(delay) {
    tone(659, 2.4, 'sine', 0.05, null, delay);
    tone(1318, 1.6, 'sine', 0.022, null, delay);
    tone(1975, 0.9, 'sine', 0.01, null, delay);
  }

  function jingle(big) {
    const notes = big ? [523, 659, 784, 1046, 1318, 1568] : [523, 659, 784, 1046];
    notes.forEach((n, i) => tone(n, 0.5, 'triangle', 0.14, null, i * 0.09));
    if (big) bell(0.55);
  }

  /** React to one step's event flags. */
  function handle(events) {
    if (!ctx || events === 0) return;
    if (events & EVENT_CAST) noise(0.38, 'bandpass', 380, 1900, 0.16);
    if (events & EVENT_SPLASH) noise(0.32, 'lowpass', 1400, 300, 0.22);
    if (events & EVENT_NIBBLE) tone(720, 0.09, 'sine', 0.05, 540);
    if (events & EVENT_BITE) { tone(880, 0.12, 'square', 0.07); tone(1318, 0.16, 'square', 0.07, null, 0.1); }
    if (events & EVENT_HOOK) { tone(230, 0.18, 'sine', 0.2, 85); noise(0.25, 'lowpass', 1200, 320, 0.18); }
    if (events & EVENT_SNAP) { noise(0.09, 'highpass', 2400, 5200, 0.3); tone(620, 0.3, 'square', 0.08, 140, 0.03); }
    if (events & EVENT_ESCAPE) tone(520, 0.42, 'sine', 0.1, 190);
    if (events & EVENT_CATCH) jingle(Boolean(events & EVENT_TROPHY));
    if (events & EVENT_FRENZY) { [392, 523, 659, 784, 1046].forEach((n, i) => tone(n, 0.6, 'triangle', 0.13, null, i * 0.08)); bell(0.45); }
    if (events & EVENT_TARGET) jingle(true);
    if (events & (EVENT_STAGE | EVENT_END)) { tone(392, 0.7, 'triangle', 0.12); tone(523, 0.7, 'triangle', 0.12, null, 0.14); tone(659, 0.9, 'triangle', 0.12, null, 0.28); }
    if (events & EVENT_WEATHER) noise(1.1, 'bandpass', 300, 700, 0.05);
  }

  /** Per-frame: reel clicks while winding in, and a distant harbor bell now and then. */
  function frame(dt, reeling, tension) {
    if (!ctx) return;
    if (reeling) {
      reelTimer -= dt * (1 + tension / 55);
      if (reelTimer <= 0) {
        reelTimer = 0.085;
        noise(0.03, 'bandpass', 2600, 3400, 0.05 + tension / 1400);
      }
    } else {
      reelTimer = 0;
    }
    bellTimer -= dt;
    if (bellTimer <= 0) {
      bellTimer = 13 + Math.random() * 12;
      bell(0);
    }
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.85;
    return muted;
  }

  return { unlock, handle, frame, toggleMute, get muted() { return muted; } };
}
