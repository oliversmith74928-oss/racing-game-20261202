// opponents.js — the three AI rivals and the autopilot that drives the player
// car in demo mode. Each driver chases a point ahead on the centreline, brakes
// for corners it can see coming, and has its own pace so the field stays close.

import {
  HALF_WIDTH,
  TRACK_LENGTH,
  maxCurvatureAhead,
  pointOnTrack,
} from './track.js';

const TOP_SPEED = 560;

// The three rivals, each with a different temperament. Nova is the quickest
// but brakes late and slides; Pip is steady and rarely makes a mistake;
// Bram is the slowest on the straights but tidy through the corners.
export const RIVAL_DEFS = [
  {
    name: 'Nova',
    body: '#1fa8a0',
    accent: '#e8f5f2',
    number: 7,
    topSpeed: 0.985,
    accel: 1.0,
    cornerCaution: 0.82,
    wobble: 0.05,
    lineOffset: -14,
  },
  {
    name: 'Pip',
    body: '#e8b93c',
    accent: '#2b2f38',
    number: 21,
    topSpeed: 0.945,
    accel: 0.97,
    cornerCaution: 1.0,
    wobble: 0.02,
    lineOffset: 12,
  },
  {
    name: 'Bram',
    body: '#7a5fd0',
    accent: '#f5e9ff',
    number: 33,
    topSpeed: 0.905,
    accel: 0.94,
    cornerCaution: 1.12,
    wobble: 0.03,
    lineOffset: 0,
  },
];

// The autopilot that drives the player car in demo mode: quick, clean, and
// a touch slower than Nova so the demo race stays a contest.
export const AUTOPILOT_DEF = {
  name: 'Comet',
  topSpeed: 0.96,
  accel: 1.0,
  cornerCaution: 1.0,
  wobble: 0.015,
  lineOffset: 0,
};

function angleDifference(target, current) {
  let difference = target - current;
  while (difference > Math.PI) difference -= 2 * Math.PI;
  while (difference < -Math.PI) difference += 2 * Math.PI;
  return difference;
}

// Work out what a driver should do this step: throttle, brake, or steer.
// `driver` is one of the defs above (or AUTOPILOT_DEF); `car` is its car;
// `raceTime` feeds the wobble so no two laps look identical.
export function driveInputFor(driver, car, raceTime) {
  const speed = Math.abs(car.speed);
  const lookahead = 90 + speed * 0.55;
  const targetDistance = car.trackDistance + lookahead;
  const target = pointOnTrack(targetDistance);

  // Each driver holds its own line through the corner, with a little weave.
  const normalX = -Math.sin(target.angle);
  const normalY = Math.cos(target.angle);
  const weave = Math.sin(raceTime * 1.7 + driver.lineOffset) * driver.wobble * HALF_WIDTH;
  const aimX = target.x + normalX * (driver.lineOffset + weave);
  const aimY = target.y + normalY * (driver.lineOffset + weave);
  const desiredAngle = Math.atan2(aimY - car.y, aimX - car.x);
  const steerError = angleDifference(desiredAngle, car.angle);
  const steer = Math.max(-1, Math.min(1, steerError * 2.4));

  // Brake when the road ahead bends: the sharper the bend, the earlier.
  const bendAhead = maxCurvatureAhead(car.trackIndex, lookahead + 160);
  const bendSpeed = 560 - bendAhead * 5200 * driver.cornerCaution;
  const allowedSpeed = Math.max(150, bendSpeed);
  const myTopSpeed = TOP_SPEED * driver.topSpeed * driver.accel;

  // A little rubber-banding keeps the field together for a whole race:
  // a rival a long way behind the player finds a little extra pace.
  let pace = myTopSpeed;
  if (typeof driver.rubberBand === 'number') pace *= driver.rubberBand;

  const throttle = speed < Math.min(pace, allowedSpeed);
  const brake = speed > allowedSpeed + 25 && bendAhead > 0.02;
  return { throttle, brake, steer };
}

// Rank the cars by how far they have raced: laps, then distance along the lap.
// A finished car keeps its finishing order.
export function racePositions(cars) {
  const ranked = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  return ranked;
}

export function positionOf(cars, car) {
  return racePositions(cars).indexOf(car) + 1;
}

// Keep the field honest: measure the gap between a rival and the player and
// hand back a small pace factor that closes a big gap and opens a small one.
export function rubberBandFor(rival, player) {
  const gap = player.totalProgress - rival.totalProgress;
  if (gap > TRACK_LENGTH * 0.35) return 1.06;
  if (gap < -TRACK_LENGTH * 0.35) return 0.94;
  return 1.0;
}
