# makefun-physics-sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/risto5604-droid/makefun-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/risto5604-droid/makefun-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

SpanLab — Bridge Stress Sandbox: a complete original 2D physics sandbox game. Build beams, struts, motor wheels and balls across a river gap with mouse and keyboard, then prove the build in Stress Test: beams glow green → amber → red as they strain, a load crate is dropped on the bridge, and the score is the heaviest load the structure survives. Structures can also collapse, and wheeled vehicles can be driven with the arrow keys.

## Run it

```sh
node --experimental-strip-types main.ts
```

Or serve the game directly: any static server over `game/` (for example `npx serve game`), then open `game/index.html` in desktop Chrome. No network requests, no build step.

## Play

- Tools (keys 1–7): Beam, Strut, Wheel, Ball, Anchor, Grab, Eraser
- Modes: Build, Stress Test (live stress colours + Drop Load), Drive (arrow keys spin the wheels)
- Space drops the load, C clears, M mutes
- Demo scenes: `game/index.html?demo=bridge`, `?demo=collapse`, `?demo=vehicle`, `?demo=build`

## Layout

- `main.ts` — entrypoint: copies `game/` + `screenshots/` to the output dir and writes `dossier.json`
- `game/index.html` — page, toolbar and HUD
- `game/src/physics.js` — verlet points, links, ground/river collision, wheel motors
- `game/src/builder.js` — build tools, demo scenes, bridge challenge + scoring
- `game/src/render.js` — canvas drawing, live stress colours
- `game/src/sound.js` — synthesised WebAudio effects
- `game/src/main.js` — game loop, input, toolbar wiring
- `screenshots/` — real renders of the game running in Chrome

---

<sub>Entered on [make.fun](https://make.fun/?ref=38hw3qgw&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
