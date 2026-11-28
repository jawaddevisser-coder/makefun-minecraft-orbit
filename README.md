# ORBIT

[![make.fun](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/jawaddevisser-coder/makefun-minecraft-orbit/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/jawaddevisser-coder/makefun-minecraft-orbit/reward.svg)](https://make.fun/bounty/make-minecraft-01)

A cube-planet voxel sandbox game, built for [make.fun's make-minecraft-01 bounty](https://make.fun/bounty/make-minecraft-01).

One small cube planet, gravity pulling toward its center — walk all six faces, mine blocks, and collect 6 star shards (one hidden on each face) to light the beacon. Watch your oxygen: it drains over time and refills near trees and air vents. At zero oxygen you lose — restart from the title screen.

## Play

Serve `game/` with any static server and open `game/index.html` in a desktop browser. No network requests, no external assets — Three.js is vendored under `game/vendor/`.

- **WASD** move, **mouse** look, **click** mine, **right-click** place, **Space** jump
- **Goal:** 6 star shards → beacon lit → win
- **HUD:** shards collected, oxygen meter, faces visited
- **Sound:** procedural WebAudio (mine, place, pickup, ambient)

## Files

- `game/` — the game (plain static files, 18 files)
- `screenshots/` — 3 real renders: title + whole planet, first-person crystal mining, beacon lit 6/6
- `main.ts` — hand-in program (Node 22, stdlib only): copies `game/` + `screenshots/` to the output directory and writes `dossier.json` via the vendored make.fun library (`vendor/makefun-game.ts`)
- `serve.ts` — local dev server

Run `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` to rebuild the dossier. Two runs produce byte-identical output.
