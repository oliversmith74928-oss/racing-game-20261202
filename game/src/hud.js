// hud.js — everything drawn over the road: the lap counter, position, speed,
// lap times, the minimap, countdown numbers and the results table. The HUD
// sits at the edges of the frame so the road itself stays clear.

import { kmhFromSpeed } from './car.js';
import { drawTrackOutline } from './track.js';

export const TOTAL_LAPS = 3;

const PANEL = 'rgba(12, 14, 18, 0.78)';
const PANEL_EDGE = 'rgba(255, 255, 255, 0.16)';
const TEXT = '#f5f5f0';
const MUTED = '#b9bec7';
const ACCENT = '#ffcf3f';

export function formatLapTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function panel(ctx, x, y, width, height) {
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 10);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawLapAndPosition(ctx, player, position, totalCars) {
  panel(ctx, 16, 16, 208, 92);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = MUTED;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 32, 40);
  ctx.fillText('POSITION', 128, 40);
  ctx.fillStyle = TEXT;
  ctx.font = '800 34px system-ui, sans-serif';
  const lapShown = Math.min(player.lap, TOTAL_LAPS);
  ctx.fillText(`${lapShown}/${TOTAL_LAPS}`, 32, 78);
  ctx.fillStyle = ACCENT;
  ctx.fillText(`P${position}`, 128, 78);
  ctx.fillStyle = MUTED;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(`of ${totalCars} cars`, 128, 96);
}

function drawSpeedAndTimes(ctx, player, raceTime) {
  panel(ctx, 1280 - 248, 16, 232, 108);
  ctx.textAlign = 'right';
  ctx.fillStyle = MUTED;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('SPEED', 1280 - 32, 40);
  ctx.fillStyle = TEXT;
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText(`${kmhFromSpeed(player.speed)}`, 1280 - 92, 82);
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = MUTED;
  ctx.fillText('km/h', 1280 - 32, 82);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`RACE  ${formatLapTime(raceTime)}`, 1280 - 232, 108);
  ctx.textAlign = 'right';
  ctx.fillText(`BEST  ${formatLapTime(player.bestLap)}`, 1280 - 32, 108);
}

function drawLastLap(ctx, player) {
  if (player.lapTimes.length === 0) return;
  const last = player.lapTimes[player.lapTimes.length - 1];
  panel(ctx, 16, 120, 208, 40);
  ctx.fillStyle = MUTED;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAST LAP', 32, 137);
  ctx.fillStyle = TEXT;
  ctx.textAlign = 'right';
  ctx.fillText(formatLapTime(last), 208, 137);
}

function drawMinimap(ctx, cars) {
  const x = 1280 - 236;
  const y = 800 - 168;
  const width = 220;
  const height = 140;
  panel(ctx, x - 8, y - 8, width + 16, height + 16);
  ctx.fillStyle = MUTED;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER RIDGE', x, y + 8);
  const mapper = drawTrackOutline(ctx, x, y + 16, width, height - 16);
  for (const car of cars) {
    const [mx, my] = mapper.toMap(car.x, car.y);
    ctx.fillStyle = car.isPlayer ? '#ffcf3f' : car.body;
    ctx.beginPath();
    ctx.arc(mx, my, car.isPlayer ? 6 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawControlsHint(ctx) {
  ctx.fillStyle = 'rgba(12, 14, 18, 0.6)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Arrows / WASD to drive  ·  P pause  ·  R restart', 16, 800 - 16);
}

function drawCountdown(ctx, countdownValue) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = countdownValue > 0 ? String(Math.ceil(countdownValue)) : 'GO!';
  ctx.font = '900 150px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(label, 642, 404);
  ctx.fillStyle = countdownValue > 0 ? ACCENT : '#7ee787';
  ctx.fillText(label, 640, 400);
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10, 12, 16, 0.55)';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textAlign = 'center';
  ctx.fillStyle = TEXT;
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('PAUSED', 640, 330);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = MUTED;
  ctx.fillText('Press P or click Resume to keep racing', 640, 380);
}

function drawResults(ctx, results, player) {
  ctx.fillStyle = 'rgba(10, 12, 16, 0.62)';
  ctx.fillRect(0, 0, 1280, 800);
  const panelX = 340;
  const panelY = 110;
  const panelWidth = 600;
  const panelHeight = 480;
  panel(ctx, panelX, panelY, panelWidth, panelHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = ACCENT;
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText('RACE COMPLETE', 640, panelY + 58);
  ctx.fillStyle = MUTED;
  ctx.font = '600 17px system-ui, sans-serif';
  const playerPlace = results.findIndex((entry) => entry.car === player) + 1;
  ctx.fillText(
    playerPlace === 1
      ? 'You won the Ember Ridge Grand Prix!'
      : `You finished P${playerPlace} of ${results.length} at Ember Ridge.`,
    640,
    panelY + 92,
  );
  ctx.textAlign = 'left';
  ctx.font = '700 19px system-ui, sans-serif';
  const rowsStart = panelY + 140;
  results.forEach((entry, index) => {
    const y = rowsStart + index * 52;
    if (entry.car === player) {
      ctx.fillStyle = 'rgba(255, 207, 63, 0.14)';
      ctx.beginPath();
      ctx.roundRect(panelX + 18, y - 26, panelWidth - 36, 44, 8);
      ctx.fill();
    }
    ctx.fillStyle = entry.car === player ? ACCENT : TEXT;
    ctx.fillText(`P${index + 1}`, panelX + 40, y);
    ctx.fillStyle = entry.car.body;
    ctx.beginPath();
    ctx.arc(panelX + 116, y - 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = TEXT;
    ctx.fillText(entry.car.name, panelX + 136, y);
    ctx.textAlign = 'right';
    ctx.fillText(
      entry.time === null ? `LAP ${Math.min(entry.car.lap, TOTAL_LAPS)}/${TOTAL_LAPS}` : formatLapTime(entry.time),
      panelX + panelWidth - 40,
      y,
    );
    ctx.textAlign = 'left';
    if (index === 0) {
      ctx.fillStyle = MUTED;
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.fillText(`Best lap ${formatLapTime(entry.car.bestLap)}`, panelX + 136, y + 20);
      ctx.font = '700 19px system-ui, sans-serif';
    }
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = MUTED;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Click Race Again for another run, or Menu to return to the title screen.', 640, panelY + panelHeight - 84);
}

// The in-race HUD: lap, position, speed, times and minimap.
export function drawRaceHud(ctx, player, position, totalCars, raceTime, cars) {
  drawLapAndPosition(ctx, player, position, totalCars);
  drawSpeedAndTimes(ctx, player, raceTime);
  drawLastLap(ctx, player);
  drawMinimap(ctx, cars);
  drawControlsHint(ctx);
  if (player.offTrack && Math.abs(player.speed) > 60) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb02e';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText('OFF TRACK — SLOW DOWN ON THE GRASS', 640, 140);
  }
}

export function drawCountdownOverlay(ctx, countdownValue) {
  drawCountdown(ctx, countdownValue);
}

export function drawPausedOverlay(ctx) {
  drawPaused(ctx);
}

export function drawResultsOverlay(ctx, results, player) {
  drawResults(ctx, results, player);
}
