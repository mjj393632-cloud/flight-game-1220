# Ember Archipelago

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/mjj393632-cloud/flight-game-1220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/mjj393632-cloud/flight-game-1220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

A golden-hour seaplane run over a volcanic island chain, built for the
[make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261220-1200).

Thread 10 glowing rings between dark basalt islands with lava seams, palm
silhouettes and a glittering teal sea — then grease the landing on the lit
runway of the final island. Chase and cockpit views, a full HUD (altitude,
speed and heading tapes, compass, lit instrument cluster, minimap), wind
gusts, stalls, combos, landing grades, and fully procedural WebAudio:
engine hum, wind rush, ring chimes and touchdown thuds. Zero external
assets, zero network requests; everything is drawn and synthesized in code.

## Play

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static file server. Add `?seed=42`
for a different island chain.

## Controls

| Input | Action |
|---|---|
| ↑ ↓ / W S | pitch (pull to climb) |
| ← → / A D | bank and turn |
| Mouse | gentle steer |
| Shift / Ctrl | throttle up / down |
| Space | boost |
| C | cockpit / chase view |
| P | pause |
| R | restart |
| M | mute |
| H | help |

Fly through the gold ring, then the next. Dead-centre hits and fast chains
build your combo multiplier. After ring 10, land on the runway: slow,
wings level, gentle sink, lined up with the strip — graded S to D. Too slow
and you stall; too low and the basalt (or the lagoon) ends the run.

## Layout

- `game/` — the static game (`index.html` + ES modules in `game/src/`:
  `world.js` island/ring generation, `render.js` scene and seaplane,
  `hud.js` instruments and screens, `audio.js` procedural sound,
  `main.js` flight model and loop)
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to
  `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged
- `screenshots/` — real renders of the game; the first is the cover
- `serve.ts` — local static server for play-testing

## License

MIT — see [LICENSE](LICENSE).
