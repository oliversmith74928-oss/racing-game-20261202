// main.js — the Ember Ridge Grand Prix: game states, the race loop, the
// camera, the title screen, and the demo/autopilot mode used for screenshots.
// The player is Comet, racing Nova, Pip and Bram over 3 laps of the circuit.

import { createRaceAudio } from './audio.js';
import { createCar, drawCar, resetCarToGrid, separateCars, updateCar } from './car.js';
import { createInput } from './input.js';
import {
  AUTOPILOT_DEF,
  RIVAL_DEFS,
  driveInputFor,
  positionOf,
  racePositions,
  rubberBandFor,
} from './opponents.js';
import {
  TOTAL_LAPS,
  drawCountdownOverlay,
  drawPausedOverlay,
  drawRaceHud,
  drawResultsOverlay,
} from './hud.js';
import { TRACK_NAME, WORLD_BOUNDS, drawTrack } from './track.js';

const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 800;
const RACE_ZOOM = 0.85;
const COUNTDOWN_SECONDS = 3.2;

const PLAYER_DEF = {
  name: 'Comet',
  body: '#e8442e',
  accent: '#ffd23e',
  number: 1,
};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createRaceAudio();

const query = new URLSearchParams(window.location.search);
const demoMode = query.get('demo') === '1';
const shotMode = query.get('shot') || '';

const cars = [];
const player = createCar({ ...PLAYER_DEF, gridSlot: 0, isPlayer: true });
cars.push(player);
RIVAL_DEFS.forEach((rival, index) => {
  cars.push(createCar({ ...rival, gridSlot: index + 1, isPlayer: false }));
});

const game = {
  state: 'menu', // menu | howto | countdown | race | paused | finished
  raceTime: 0,
  countdownValue: COUNTDOWN_SECONDS,
  goFlash: 0,
  results: [],
  cameraX: 1300,
  cameraY: 850,
  cameraZoom: 0.42,
  raceStartedAt: 0,
};

function resetRace() {
  cars.forEach((car, index) => resetCarToGrid(car, index));
  game.raceTime = 0;
  game.countdownValue = COUNTDOWN_SECONDS;
  game.goFlash = 0;
  game.results = [];
  player.lapStartTime = 0;
}

function startCountdown() {
  resetRace();
  game.state = 'countdown';
  audio.startEngine();
}

function recordLap(car) {
  const lapTime = game.raceTime - car.lapStartTime;
  car.lapTimes.push(lapTime);
  if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
  car.lapStartTime = game.raceTime;
}

function finishCar(car) {
  car.finished = true;
  car.finishTime = game.raceTime;
}

// One fixed step of the race: drive every car, sort out collisions, count
// laps, and end the race when the player crosses the line for the last time.
function stepRace(dt) {
  game.raceTime += dt;
  const lapsBefore = cars.map((car) => car.lapsDone);
  const playerInput = demoMode
    ? driveInputFor(AUTOPILOT_DEF, player, game.raceTime)
    : input.driveState();
  updateCar(player, playerInput, dt);
  RIVAL_DEFS.forEach((rival, index) => {
    const rivalCar = cars[index + 1];
    const driver = { ...rival, rubberBand: rubberBandFor(rivalCar, player) };
    updateCar(rivalCar, driveInputFor(driver, rivalCar, game.raceTime), dt);
  });
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      separateCars(cars[i], cars[j]);
    }
  }
  cars.forEach((car, index) => {
    if (car.lapsDone > lapsBefore[index] && car.lapsDone <= TOTAL_LAPS) {
      recordLap(car);
    }
  });
  cars.forEach((car) => {
    if (!car.finished && car.lapsDone >= TOTAL_LAPS) finishCar(car);
  });
  if (player.finished && game.state === 'race') {
    game.results = racePositions(cars).map((car) => ({
      car,
      time: car.finishTime ?? null,
    }));
    game.state = 'finished';
    audio.finishFanfare();
    audio.setSkidding(false);
  }
}

// Fast-forward the race without drawing, used by the ?shot=mid and
// ?shot=finish screenshot modes so the picture shows a real race moment.
function fastForward(seconds) {
  const steps = Math.round(seconds * 60);
  for (let step = 0; step < steps; step += 1) {
    if (game.state !== 'race') break;
    stepRace(1 / 60);
  }
}

function update(dt) {
  if (input.consumeRestart() && (game.state === 'race' || game.state === 'paused')) {
    startCountdown();
    return;
  }
  if (game.state === 'menu' || game.state === 'howto') {
    if (input.consumeConfirm()) startCountdown();
    return;
  }
  if (game.state === 'countdown') {
    if (shotMode === 'start') return; // hold the grid for the screenshot
    game.countdownValue -= dt;
    const whole = Math.ceil(game.countdownValue);
    if (whole !== Math.ceil(game.countdownValue + dt) && game.countdownValue > 0) {
      audio.countdownBeep(false);
    }
    if (game.countdownValue <= 0) {
      game.state = 'race';
      game.goFlash = 0.9;
      audio.countdownBeep(true);
    }
    return;
  }
  if (game.state === 'race') {
    if (input.consumePause()) {
      game.state = 'paused';
      audio.setEngineSpeed(0, false);
      return;
    }
    if (game.goFlash > 0) game.goFlash -= dt;
    stepRace(dt);
    audio.setEngineSpeed(Math.abs(player.speed) / 560, true);
    audio.setSkidding(player.skidding);
    return;
  }
  if (game.state === 'paused') {
    if (input.consumePause()) game.state = 'race';
    return;
  }
  if (game.state === 'finished') {
    if (input.consumeRestart()) startCountdown();
  }
}

// --- Camera -----------------------------------------------------------------

function updateCamera(dt) {
  let targetX;
  let targetY;
  let targetZoom;
  if (game.state === 'menu' || game.state === 'howto') {
    targetX = WORLD_BOUNDS.x + WORLD_BOUNDS.width / 2;
    targetY = WORLD_BOUNDS.y + WORLD_BOUNDS.height / 2;
    targetZoom = 0.42;
  } else {
    targetX = player.x + Math.cos(player.angle) * 60;
    targetY = player.y + Math.sin(player.angle) * 60;
    targetZoom = RACE_ZOOM;
  }
  const blend = Math.min(1, dt * 4);
  game.cameraX += (targetX - game.cameraX) * blend;
  game.cameraY += (targetY - game.cameraY) * blend;
  game.cameraZoom += (targetZoom - game.cameraZoom) * blend;
}

function applyCamera() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
  ctx.scale(game.cameraZoom, game.cameraZoom);
  ctx.translate(-game.cameraX, -game.cameraY);
}

// --- Screens ------------------------------------------------------------------

function drawButton(x, y, width, height, label, primary) {
  const hovering = input.isHovering(x, y, width, height);
  ctx.fillStyle = primary ? (hovering ? '#ffd94d' : '#ffcf3f') : (hovering ? '#3a3f4a' : '#262a33');
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = primary ? '#16181d' : '#f5f5f0';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + width / 2, y + height / 2 + 1);
}

function drawMenu() {
  applyCamera();
  drawTrack(ctx);
  cars.forEach((car) => drawCar(ctx, car));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(10, 12, 16, 0.45)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf3f';
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.fillText('EMBER RIDGE', CANVAS_WIDTH / 2, 180);
  ctx.fillStyle = '#f5f5f0';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText('GRAND PRIX', CANVAS_WIDTH / 2, 236);
  ctx.fillStyle = '#d7dbe2';
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillText(`${TRACK_NAME}  ·  3 laps  ·  4 cars  ·  one champion`, CANVAS_WIDTH / 2, 282);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('You are Comet #1. Beat Nova, Pip and Bram — brake early, carry speed out.', CANVAS_WIDTH / 2, 316);
  input.clearButtons();
  drawButton(490, 420, 300, 58, 'START RACE', true);
  input.addButton(490, 420, 300, 58, startCountdown);
  drawButton(490, 492, 300, 58, 'HOW TO PLAY', false);
  input.addButton(490, 492, 300, 58, () => {
    game.state = 'howto';
  });
  ctx.fillStyle = '#9aa1ad';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD to drive  ·  P pause  ·  R restart  ·  M mute', CANVAS_WIDTH / 2, 600);
  ctx.fillText('Tip: the hairpin after the sweeper rewards braking early.', CANVAS_WIDTH / 2, 626);
}

function drawHowTo() {
  applyCamera();
  drawTrack(ctx);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(10, 12, 16, 0.72)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const panelX = 340;
  const panelY = 130;
  ctx.fillStyle = 'rgba(16, 19, 25, 0.95)';
  ctx.beginPath();
  ctx.roundRect(panelX, panelY, 600, 500, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf3f';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('HOW TO PLAY', 640, panelY + 56);
  const lines = [
    ['Drive', 'Up / W accelerate  ·  Down / S brake & reverse'],
    ['Steer', 'Left / Right or A / D — ease off before corners'],
    ['Corners', 'Brake early for the hairpin, carry speed out of the sweeper'],
    ['Off track', 'Grass slows you down and kicks up dust'],
    ['Race', '3 laps around Ember Ridge. First across the line wins.'],
    ['Pause', 'P pauses  ·  R restarts  ·  M mutes the engine'],
  ];
  ctx.textAlign = 'left';
  lines.forEach(([title, text], index) => {
    const y = panelY + 118 + index * 52;
    ctx.fillStyle = '#ffcf3f';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(title, panelX + 40, y);
    ctx.fillStyle = '#e8ebef';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(text, panelX + 150, y);
  });
  input.clearButtons();
  drawButton(520, panelY + 428, 240, 52, 'BACK', true);
  input.addButton(520, panelY + 428, 240, 52, () => {
    game.state = 'menu';
  });
}

function drawPauseButton() {
  drawButton(600, 16, 80, 36, '❚❚ PAUSE', false);
  input.addButton(600, 16, 80, 36, () => {
    game.state = 'paused';
  });
}

function drawFinishedButtons() {
  drawButton(370, 522, 230, 46, 'RACE AGAIN', true);
  input.addButton(370, 522, 230, 46, startCountdown);
  drawButton(640, 522, 200, 46, 'MENU', false);
  input.addButton(640, 522, 200, 46, () => {
    resetRace();
    game.state = 'menu';
  });
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#4d8f43';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  if (game.state === 'menu') {
    drawMenu();
    return;
  }
  if (game.state === 'howto') {
    drawHowTo();
    return;
  }
  applyCamera();
  drawTrack(ctx);
  // Draw the cars furthest back first so the leader sits on top.
  [...cars].sort((a, b) => a.totalProgress - b.totalProgress).forEach((car) => drawCar(ctx, car));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (game.state === 'countdown') {
    input.clearButtons();
    drawRaceHud(ctx, player, positionOf(cars, player), cars.length, game.raceTime, cars);
    drawCountdownOverlay(ctx, game.countdownValue);
  } else if (game.state === 'race') {
    input.clearButtons();
    drawRaceHud(ctx, player, positionOf(cars, player), cars.length, game.raceTime, cars);
    drawPauseButton();
    if (game.goFlash > 0) drawCountdownOverlay(ctx, 0);
  } else if (game.state === 'paused') {
    drawRaceHud(ctx, player, positionOf(cars, player), cars.length, game.raceTime, cars);
    drawPausedOverlay(ctx);
    input.clearButtons();
    drawButton(540, 420, 200, 52, 'RESUME', true);
    input.addButton(540, 420, 200, 52, () => {
      game.state = 'race';
    });
  } else if (game.state === 'finished') {
    drawRaceHud(ctx, player, positionOf(cars, player), cars.length, game.raceTime, cars);
    drawResultsOverlay(ctx, game.results, player);
    input.clearButtons();
    drawFinishedButtons();
  }
}

// --- Main loop ----------------------------------------------------------------

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000 || 0.016);
  lastTimestamp = timestamp;
  update(dt);
  updateCamera(dt);
  render();
  requestAnimationFrame(frame);
}

function stageScreenshot() {
  if (!demoMode) return;
  if (shotMode === 'start') {
    game.state = 'countdown';
    game.countdownValue = 3;
  } else if (shotMode === 'mid') {
    game.state = 'race';
    game.countdownValue = 0;
    fastForward(31);
  } else if (shotMode === 'finish') {
    game.state = 'race';
    game.countdownValue = 0;
    fastForward(400);
    if (game.state !== 'finished') {
      // The autopilot should always finish; if it somehow did not, keep the
      // race live rather than staging a wrong picture.
      game.state = 'race';
    }
  } else {
    startCountdown();
  }
}

function boot() {
  input.attach();
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') audio.setMuted(true);
  });
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  resetRace();
  stageScreenshot();
  requestAnimationFrame(frame);
}

boot();
