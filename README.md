# Lantern Harbor: Night Fishing Championship

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/yoelwib11/lantern-harbor-fishing/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/yoelwib11/lantern-harbor-fishing/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

An original fishing game built for make.fun's **"Make the best fishing game"** bounty.
Cast from a lantern-lit Indonesian harbor pier at night, hook on the plunge, and win the
reel-in fight by holding and easing off to keep line tension in the safe zone.

![Title screen](screenshots/1-start.jpg)

## The game

- **Core loop** — aim with the mouse or arrow keys, hold Space/click to charge the cast
  (the power bar marks the feeding hotspot), release to cast, wait for the bobber to
  plunge, strike in the window, then fight: hold to wind in, ease off when the fish
  surges, and keep tension in the green. Too much snaps the line; too little and the
  hook falls out. A strike in the first instant is a **Perfect Hook**.
- **Twelve species** — from Harbor Sardine and Pier Perch through Coral Snapper,
  Lantern Squid and Glass Eel to the epic Moonshadow Tuna, Crimson Dragonfish and the
  legendary **Golden Lantern Koi**. Far casts, storms, hotspots and later stages all
  bend the odds toward the rare end. Every catch is weighed, scored and entered in the
  **catch log** (press `L`).
- **Combo & frenzy** — consecutive catches build a score multiplier up to ×3. At a
  six-catch combo the **Lantern Festival frenzy** ignites: lanterns flare, fireworks
  go up, rare fish bite fast. A snapped line or an escape breaks the chain.
- **Weather** — calm, sea breeze, rain and storm turn between casts. Storms bring
  bigger fish, faster bites and harder fights, with rain streaks and lightning.
- **Championship** — three timed stages (Calm Harbor → Storm Night → Lantern
  Festival), each with catch and score targets and a completion bonus, ending on a
  podium results screen with grade, stats and the full catch log. **Free fishing**
  (`F`) is untimed.
- **Presentation** — code-drawn harbor at night: lighthouse beam, bobbing boats strung
  with paper lanterns and their reflections, string lights on the pier, a rod that
  bends with tension, splash particles, screen shake and a slow-motion flash on trophy
  catches. All sound is synthesized with WebAudio — cast whoosh, splashes, reel
  clicks, catch jingles and harbor waves. No assets, no network.

## Controls

| Action | Input |
| --- | --- |
| Aim | Mouse, or ← → / A D |
| Cast | Hold Space or mouse button to charge, release to cast |
| Hook | Press Space/click the instant the bobber plunges |
| Reel | Hold to wind in, release to ease off |
| Catch log | L |
| Pause | P or Esc |
| Restart | R |
| Mute | M |
| Free fishing | F (on the title screen) |

## Run it

Static files, no build step, works offline:

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` in a desktop browser. `?seed=N` fixes the fish;
`?shot=start|play|trophy|end&seed=N` stages the screenshot scenes (an autopilot plays
the real rules forward to each frame).

Hand in with `MAKEFUN_OUTPUT_DIR=out node main.ts`, which copies `game/` and
`screenshots/` to `out/` and writes `out/dossier.json` with the vendored make.fun
library.

## Layout

- `main.ts` — entry program (Node 22, standard library only)
- `vendor/makefun-game.ts` — make.fun kit library, unchanged
- `game/index.html`, `game/src/` — the game: `config.js` (species, stages, tuning),
  `world.js` (rules and state, no drawing), `render.js` (all drawing), `input.js`,
  `audio.js` (synthesized sound), `shots.js` (screenshot scenes), `main.js` (loop)
- `screenshots/` — four real renders: title, mid-fight, trophy catch, results
- `shots.json` — the screenshot scenes and seeds

MIT licensed. All art, names and sounds are original.

---

<sub>Entered on [make.fun](https://make.fun/?ref=yoelwib11&utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards · Bounty: [Make the best fishing game](https://make.fun/bounty/best-fishing-game-20261213-1200)</sub>
