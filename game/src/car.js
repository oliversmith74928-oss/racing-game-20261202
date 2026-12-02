// car.js — one race car: arcade physics on the circuit and how it is drawn.
// A car has a heading, a speed along that heading, and a place on the track
// measured by the nearest centreline sample, which is how laps are counted.

import {
  HALF_WIDTH,
  TRACK_LENGTH,
  distanceAlongTrack,
  nearestTrackSample,
  pointOnTrack,
} from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

const TOP_SPEED = 560; // world pixels per second, about 250 km/h on the dial
const ENGINE_ACCEL = 340;
const BRAKE_DECEL = 620;
const REVERSE_SPEED = 120;
const DRAG = 0.35;
const GRASS_DRAG = 2.6;
const GRASS_TOP_SPEED = 210;
const STEER_RATE = 2.6;

export function kmhFromSpeed(speed) {
  return Math.round((Math.abs(speed) / TOP_SPEED) * 248);
}

// A car is built from a name, a colour scheme and a grid slot. The grid puts
// the four cars in two rows just behind the start line.
export function createCar({ name, body, accent, number, gridSlot, isPlayer }) {
  const gridRow = Math.floor(gridSlot / 2);
  const gridSide = gridSlot % 2 === 0 ? -1 : 1;
  const start = pointOnTrack(-46 - gridRow * 62);
  const normalX = -Math.sin(start.angle);
  const normalY = Math.cos(start.angle);
  return {
    name,
    body,
    accent,
    number,
    isPlayer: Boolean(isPlayer),
    x: start.x + normalX * gridSide * 30,
    y: start.y + normalY * gridSide * 30,
    angle: start.angle,
    speed: 0,
    steer: 0,
    trackIndex: 0,
    trackDistance: -46 - gridRow * 62,
    lap: 1,
    lapsDone: 0,
    finished: false,
    finishTime: null,
    lapTimes: [],
    lapStartTime: 0,
    bestLap: null,
    offTrack: false,
    skidding: false,
    dust: [],
    totalProgress: -46 - gridRow * 62,
    collisionCooldown: 0,
  };
}

export function resetCarToGrid(car, gridSlot) {
  const fresh = createCar({
    name: car.name,
    body: car.body,
    accent: car.accent,
    number: car.number,
    gridSlot,
    isPlayer: car.isPlayer,
  });
  Object.assign(car, fresh);
}

// Drive the car one step. input is { throttle, brake, steer } with steer in
// -1..1. Returns nothing; the car's fields are updated in place.
export function updateCar(car, input, dt) {
  if (car.finished) {
    car.speed = Math.max(0, car.speed - BRAKE_DECEL * dt);
  } else if (input.throttle) {
    car.speed += ENGINE_ACCEL * dt;
  } else if (input.brake) {
    if (car.speed > 20) car.speed -= BRAKE_DECEL * dt;
    else car.speed -= ENGINE_ACCEL * 0.45 * dt;
  }

  const onGrass = car.offTrack;
  const topSpeed = onGrass ? GRASS_TOP_SPEED : TOP_SPEED;
  if (car.speed > topSpeed) {
    car.speed -= (car.speed - topSpeed) * Math.min(1, (onGrass ? GRASS_DRAG : DRAG) * dt * 3);
  }
  if (car.speed < -REVERSE_SPEED) car.speed = -REVERSE_SPEED;
  if (!input.throttle && !input.brake) {
    car.speed -= car.speed * 0.55 * dt;
    if (Math.abs(car.speed) < 4) car.speed = 0;
  }

  // Steering bites harder at speed, and a hard turn at speed is a drift:
  // the car slides wide instead of gripping, which is what braking early avoids.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 260);
  const grip = onGrass ? 0.55 : 1;
  const targetSteer = input.steer * STEER_RATE * speedFactor * grip;
  car.steer += (targetSteer - car.steer) * Math.min(1, 10 * dt);
  car.skidding = Math.abs(input.steer) > 0.75 && Math.abs(car.speed) > 380 && !onGrass;
  const turn = car.steer * dt * (car.skidding ? 0.82 : 1);
  car.angle += turn * (car.speed >= 0 ? 1 : -1);

  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  let slideX = 0;
  let slideY = 0;
  if (car.skidding) {
    const slide = car.speed * 0.16;
    slideX = -Math.sin(car.angle) * slide * input.steer * dt;
    slideY = Math.cos(car.angle) * slide * input.steer * dt;
  }
  car.x += forwardX * car.speed * dt + slideX;
  car.y += forwardY * car.speed * dt + slideY;

  const nearest = nearestTrackSample(car.x, car.y, car.trackIndex);
  car.trackIndex = nearest.index;
  car.offTrack = nearest.distance > HALF_WIDTH + 4;
  if (car.offTrack && Math.abs(car.speed) > 120) {
    car.dust.push({ x: car.x - forwardX * 20, y: car.y - forwardY * 20, age: 0 });
  }
  for (const speck of car.dust) speck.age += dt;
  car.dust = car.dust.filter((speck) => speck.age < 0.6);

  // Lap counting: follow the centreline distance, wrapping at the start line.
  // A finished car keeps its place and stops counting laps.
  if (!car.finished) {
    const centreDistance = distanceAlongTrack(car.trackIndex);
    let delta = centreDistance - car.trackDistance;
    const halfLap = TRACK_LENGTH / 2;
    if (delta < -halfLap) delta += TRACK_LENGTH;
    if (delta > halfLap) delta -= TRACK_LENGTH;
    // Ignore jumps while the car is far off the road; they are recovery snaps.
    if (Math.abs(delta) < 220) {
      car.trackDistance += delta;
      car.totalProgress += delta;
      if (car.trackDistance >= TRACK_LENGTH) {
        car.trackDistance -= TRACK_LENGTH;
        car.lapsDone += 1;
        car.lap += 1;
      } else if (car.trackDistance < -TRACK_LENGTH) {
        car.trackDistance += TRACK_LENGTH;
      }
    }
  }
  if (car.collisionCooldown > 0) car.collisionCooldown -= dt;
}

// Push two overlapping cars apart so the field cannot drive through itself.
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  const minDistance = 40;
  if (distance >= minDistance || distance === 0) return;
  const push = (minDistance - distance) / 2;
  const nx = dx / distance;
  const ny = dy / distance;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  if (a.collisionCooldown <= 0 && Math.abs(a.speed - b.speed) > 60) {
    a.speed *= 0.96;
    b.speed *= 0.96;
    a.collisionCooldown = 0.4;
    b.collisionCooldown = 0.4;
  }
}

// Draw one car as a top-down silhouette: body, nose, cockpit, spoiler, number.
export function drawCar(ctx, car) {
  for (const speck of car.dust) {
    const alpha = 0.5 * (1 - speck.age / 0.6);
    ctx.fillStyle = `rgba(214, 196, 150, ${alpha})`;
    ctx.beginPath();
    ctx.arc(speck.x, speck.y, 4 + speck.age * 16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, CAR_LENGTH / 2 + 3, CAR_WIDTH / 2 + 3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#141519';
  ctx.fillRect(-15, -CAR_WIDTH / 2 - 3, 12, 6);
  ctx.fillRect(9, -CAR_WIDTH / 2 - 3, 12, 6);
  ctx.fillRect(-15, CAR_WIDTH / 2 - 3, 12, 6);
  ctx.fillRect(9, CAR_WIDTH / 2 - 3, 12, 6);
  // Body.
  ctx.fillStyle = car.body;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 8);
  ctx.fill();
  // Nose stripe and cockpit.
  ctx.fillStyle = car.accent;
  ctx.fillRect(CAR_LENGTH / 2 - 12, -CAR_WIDTH / 2 + 3, 6, CAR_WIDTH - 6);
  ctx.fillStyle = '#101418';
  roundRect(ctx, -6, -8, 16, 16, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,210,235,0.85)';
  roundRect(ctx, -3, -6, 8, 12, 3);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = car.accent;
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 2, 5, CAR_WIDTH + 4);
  // Number roundel on the roof.
  ctx.fillStyle = '#f5f5f0';
  ctx.beginPath();
  ctx.arc(-2, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16181d';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -2, 0.5);
  ctx.restore();
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.arcTo(x + width, y, x + width, y + radius, radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo(x + radius, y + height);
  ctx.arcTo(x, y + height, x, y + height - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}
