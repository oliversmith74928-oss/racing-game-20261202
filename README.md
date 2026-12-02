# Ember Ridge Grand Prix

[![Make the best racing game](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/oliversmith74928-oss/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/oliversmith74928-oss/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A complete top-down 2D racing game, built from scratch in plain HTML, CSS and
JavaScript — no libraries, no network requests, no build step. Open `game/` in
any static server (or just open `game/index.html`) and drive.

## The race

You are **Comet #1**, racing **Nova**, **Pip** and **Bram** over **3 laps** of the
**Ember Ridge Circuit** — a hand-drawn loop with a long main straight, a fast
right-hand sweeper, a tight hairpin that rewards braking early, and an S-curve
through the infield. First across the checkered line wins.

## How to play

- **Drive:** Arrow keys or WASD (Up/W accelerate, Down/S brake and reverse,
  Left/Right or A/D steer)
- **Pause:** P or the on-screen Pause button · **Restart:** R · **Mute:** M
- **Menu buttons** are clickable with the mouse.

The HUD shows your lap (1/3, 2/3, 3/3), your position out of 4 cars, your
speed in km/h, race time, last lap and best lap, plus a live minimap of the
circuit. Off the road the grass slows you down and kicks up dust; push too
hard into a corner and the car drifts wide. The three rivals drive with
different pace and temperaments, and a light rubber-band keeps the field
close for the whole race.

## Sound

Engine hum, skid hiss, countdown beeps and a finish fanfare are all
synthesised live with WebAudio — there are no audio files.

## Demo mode

Add `?demo=1` to the URL and the race starts itself with an autopilot driving
your car. `?shot=start|mid|finish` stages a moment for screenshots: the start
grid under the countdown, a mid-race battle on the main straight, or the
results screen after the finish.

## Verification

Built and checked locally with Node 24 and headless Chromium:

- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes
  `out/dossier.json`; two runs produce byte-identical output (`diff -r` clean).
- `game/index.html` loads with no network request: every script is a relative
  file under `game/`, and there are no external fonts, images or sounds.
- Played headlessly in Chromium with `?demo=1`: the countdown, the race, the
  lap counter, the speed readout and the results screen all render, with no
  JavaScript errors on the console.
- Screenshots are real renders of this game's own code, taken with headless
  Chromium at 1280×800, each under the 256 KiB cap.

## Files

- `game/index.html` — the page; everything else is a module under `game/src/`
- `game/src/track.js` — the circuit: spline, kerbs, scenery, minimap outline
- `game/src/car.js` — car physics, lap counting and car drawing
- `game/src/opponents.js` — the AI rivals, the autopilot and race positions
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/hud.js` — lap counter, speed, timers, minimap, results screen
- `game/src/input.js` — keyboard driving and clickable canvas buttons
- `game/src/main.js` — game states, race loop, camera and demo staging
- `main.ts` — copies `game/` and `screenshots/` to the output and writes the
  dossier with the kit's `vendor/makefun-game.ts`
