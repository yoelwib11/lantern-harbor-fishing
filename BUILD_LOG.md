# Build log — Lantern Harbor: Night Fishing Championship

Bounty: make.fun "Make the best fishing game" (`best-fishing-game-20261213-1200`),
$100, 50 paid places, free entry, deadline 2026-12-14 19:00 WIB.
Built 2026-12-13 night from the competition kit starter (same layout as the soccer
entry: `main.ts` + unchanged `vendor/makefun-game.ts` + `game/` ES modules).

## What was built

A complete original fishing game, all code-drawn, no assets, no network:

- **Core loop**: mouse/arrow aim with dotted trajectory preview, hold-to-charge cast
  (power bar marks the feeding hotspot), bobber wait with nibbles, strike window on
  the plunge (Perfect Hook bonus), and a reel-in tension fight — hold to wind in,
  ease off through telegraphed surges, keep tension in the green zone; snap at 100,
  escape on slack line or too much line taken. Fish tire as they surge and are reeled.
- **12 species** (common → legendary Golden Lantern Koi), each with rarity, weight
  range, points, fight strength and its own drawn silhouette/pattern (stripes, spots,
  glow dots, squid tentacles). Spawn odds bend with cast distance, weather, stage,
  frenzy and hotspot proximity. Catch log with counts and best weights (`L` overlay
  and on the results screen).
- **Systems**: combo multiplier to ×3, Lantern Festival frenzy at a 6-catch combo
  (faster bites, rare fish, fireworks, flaring lanterns), weather that turns between
  casts (calm / sea breeze / rain / storm with rain streaks and lightning), clean-catch
  +25% bonus, personal-best and new-species badges, best championship score saved.
- **Structure**: 3-stage championship, 90 s per stage (Calm Harbor → Storm Night →
  Lantern Festival), escalating catch/score targets with completion bonuses, podium
  results with grade (D–S), stats and catch log. Untimed free-fishing mode (`F`).
- **Presentation**: broadcast HUD (stage/weather chips, timer, score, combo flame),
  tension and power meters, lower-third stage banners, catch cards with rarity rays,
  slow-motion flash and screen shake on trophy catches, splash/foam particles, rings,
  lighthouse beam, lantern boats with water reflections, moon glitter. Synthesized
  WebAudio throughout (cast, splash, bite alarm, reel clicks, jingles, waves, bell).
- **Controls**: mouse aim; hold Space/click to charge, release to cast; press to hook;
  hold/release to manage tension; ← →/A D aim; L log; P/Esc pause; R restart; M mute;
  F free fishing. Shown on the title screen.

## Tuning notes

First balance pass made fights unwinnable-by-attrition (surge pull ≈ reel progress,
~65 s fights, one fish ate a whole stage). Rebalanced reel speed, tension rates,
surge pull and stamina drain; then toned down multiplier (×5 → ×3) and rarity
scaling after perfect-play simulation scored ~100k. Final autopilot (perfect hooks,
hotspot casts, never loses a fish) across 6 seeds: championship ≈ 310–330 s sim,
19–24 catches, fights 4–22 s, scores ≈ 20k–34k. Stage targets (1,500 / 4,500 /
5,000) and grades (S ≥ 22,000) are set so good human play meets them and perfect
play exceeds them. Free mode sim: 14 catches in 180 s.

## Screenshots

Four real renders (1280×720 JPEG, 84–127 KB each), staged by `game/src/shots.js`
autopilot playing the real rules from seed 7, captured via headless Chromium over CDP:

1. `1-start.jpg` — title over the harbor, controls card.
2. `2-play.jpg` — mid-fight with a Moonshadow Tuna, tension meter in the green.
3. `3-trophy.jpg` — epic trophy catch card (+752 pts, badges, fireworks).
4. `4-end.jpg` — grade-S podium results with the catch log.

VM note: this Chromium build refuses to start without a Hatch WebGL domain policy.
The working incantation is a policy file containing `hatch-webgl-all-origins-v1`
plus its SHA-256, passed as `--hatch-webgl-allowed-domains-file` and
`--hatch-webgl-allowed-domains-sha256`; then CDP + `file://` URLs with
`--allow-file-access-from-files` work. The driver lives outside the repo at
`../tools/shots.mjs` (`node tools/shots.mjs shots|smoke|all`).

## Verification

- `MAKEFUN_OUTPUT_DIR=/tmp/out-test node main.ts` exits 0; run twice, outputs
  byte-identical. `dossier.json` is 700,934 bytes (cap 1,572,864).
- CDP smoke test with real dispatched key events: title → championship → charge/cast
  → hook → tension fight → caught (score 0 → 16) → stage advance → results →
  restart. Zero console errors, zero non-`file://` network requests across both the
  screenshot scenes and the smoke run.
- `grep` of `game/` for `http(s)://`, `fetch(`, `XMLHttpRequest`, `WebSocket`,
  dynamic `import(`: none.
- `vendor/makefun-game.ts` byte-identical to the kit starter.
- Source total ≈ 118 KB (dossier text cap 163,840 bytes).

## Known limitations

- The autopilot never loses a fish, so screenshot scores/grades are perfect-play
  numbers; human scores will be lower (targets are set accordingly).
- Audio is synthesized and starts on the first user gesture; there is no music track.
- The fight fish is a silhouette until it leaps or is landed (by design — the catch
  card is the reveal).
- No touch-specific controls beyond pointer hold/release, which works for cast/hook/reel.
