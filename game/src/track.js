// track.js — the Ember Ridge Circuit: its shape, its surface and how it is drawn.
// The circuit is a closed Catmull-Rom spline through hand-placed control points,
// sampled into a dense centreline. Everything else (cars, AI, HUD) asks this
// module where the road is, how far along it a point lies, and how sharp it gets.

export const TRACK_NAME = 'Ember Ridge Circuit';
export const TRACK_WIDTH = 116;
export const HALF_WIDTH = TRACK_WIDTH / 2;

// Control points of the circuit, in world pixels. The loop runs clockwise:
// a long main straight, a fast right-hand sweeper, a tight hairpin, an
// S-curve through the infield, and a short climb back to the start line.
const CONTROL_POINTS = [
  [420, 860],
  [900, 830],
  [1420, 780],
  [1920, 700],
  [2260, 560],
  [2360, 900],
  [2210, 1260],
  [1810, 1460],
  [1500, 1300],
  [1210, 1500],
  [800, 1460],
  [500, 1210],
  [360, 1010],
];

const SUBDIVISIONS_PER_SEGMENT = 48;

// A tiny deterministic generator so the scenery never changes between runs.
function mulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline into a dense centreline and measure it.
function sampleCentreline() {
  const points = [];
  const count = CONTROL_POINTS.length;
  for (let i = 0; i < count; i += 1) {
    const p0 = CONTROL_POINTS[(i - 1 + count) % count];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % count];
    const p3 = CONTROL_POINTS[(i + 2) % count];
    for (let step = 0; step < SUBDIVISIONS_PER_SEGMENT; step += 1) {
      points.push(catmullRomPoint(p0, p1, p2, p3, step / SUBDIVISIONS_PER_SEGMENT));
    }
  }
  const cumulative = [0];
  for (let i = 1; i <= points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i % points.length];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { points, cumulative, length: cumulative[points.length] };
}

const centreline = sampleCentreline();
const SAMPLE_COUNT = centreline.points.length;
const SAMPLE_SPACING = centreline.length / SAMPLE_COUNT;

export const TRACK_LENGTH = centreline.length;
export const WORLD_BOUNDS = { x: 120, y: 120, width: 2500, height: 1520 };

// How sharply the road turns at each sample, used for kerbs and AI braking.
function curvatureAt(index) {
  const i = ((index % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  const before = centreline.points[(i - 6 + SAMPLE_COUNT) % SAMPLE_COUNT];
  const at = centreline.points[i];
  const after = centreline.points[(i + 6) % SAMPLE_COUNT];
  const headingIn = Math.atan2(at[1] - before[1], at[0] - before[0]);
  const headingOut = Math.atan2(after[1] - at[1], after[0] - at[0]);
  let turn = headingOut - headingIn;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return turn;
}

const cornerFlags = centreline.points.map((_, i) => Math.abs(curvatureAt(i)) > 0.045);

// The centreline point at a distance along the lap, with its heading.
export function pointOnTrack(distance) {
  const wrapped = ((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  let low = 0;
  let high = SAMPLE_COUNT;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (centreline.cumulative[mid] < wrapped) low = mid + 1;
    else high = mid;
  }
  const index = Math.max(0, low - 1);
  const next = (index + 1) % SAMPLE_COUNT;
  const segmentLength = centreline.cumulative[index + 1] - centreline.cumulative[index];
  const fraction = segmentLength > 0 ? (wrapped - centreline.cumulative[index]) / segmentLength : 0;
  const a = centreline.points[index];
  const b = centreline.points[next];
  const x = a[0] + (b[0] - a[0]) * fraction;
  const y = a[1] + (b[1] - a[1]) * fraction;
  return { x, y, angle: Math.atan2(b[1] - a[1], b[0] - a[0]), index };
}

// The nearest centreline sample to a world point, searching near a hint index
// so the lookup stays cheap while a car moves along the road.
export function nearestTrackSample(x, y, hintIndex) {
  const window = 48;
  let bestIndex = hintIndex % SAMPLE_COUNT;
  let bestDistance = Infinity;
  for (let offset = -window; offset <= window; offset += 1) {
    const index = (hintIndex + offset + SAMPLE_COUNT) % SAMPLE_COUNT;
    const point = centreline.points[index];
    const distance = Math.hypot(point[0] - x, point[1] - y);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  }
  return { index: bestIndex, distance: bestDistance };
}

export function distanceAlongTrack(index) {
  return centreline.cumulative[index];
}

export function isCorner(index) {
  return cornerFlags[((index % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
}

// The sharpest turn within a lookahead distance, for AI braking decisions.
export function maxCurvatureAhead(index, lookaheadDistance) {
  const samplesAhead = Math.max(4, Math.round(lookaheadDistance / SAMPLE_SPACING));
  let worst = 0;
  for (let step = 0; step <= samplesAhead; step += 1) {
    const turn = Math.abs(curvatureAt(index + step));
    if (turn > worst) worst = turn;
  }
  return worst;
}

// Scenery placed once, clear of the road: trees, tyre stacks and a grandstand.
function buildScenery() {
  const random = mulberry32(20261202);
  const trees = [];
  const tyres = [];
  let guard = 0;
  while (trees.length < 90 && guard < 4000) {
    guard += 1;
    const x = WORLD_BOUNDS.x + random() * WORLD_BOUNDS.width;
    const y = WORLD_BOUNDS.y + random() * WORLD_BOUNDS.height;
    const nearest = nearestTrackSample(x, y, Math.floor(random() * SAMPLE_COUNT));
    if (nearest.distance > HALF_WIDTH + 55) {
      trees.push({ x, y, radius: 13 + random() * 12, shade: random() });
    }
  }
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    if (!cornerFlags[i]) continue;
    if (i % 7 !== 0) continue;
    const point = centreline.points[i];
    const ahead = centreline.points[(i + 2) % SAMPLE_COUNT];
    const angle = Math.atan2(ahead[1] - point[1], ahead[0] - point[0]);
    const side = i % 14 === 0 ? 1 : -1;
    const normalX = -Math.sin(angle) * side;
    const normalY = Math.cos(angle) * side;
    tyres.push({
      x: point[0] + normalX * (HALF_WIDTH + 22),
      y: point[1] + normalY * (HALF_WIDTH + 22),
    });
  }
  return { trees, tyres };
}

const scenery = buildScenery();

function drawStartLine(ctx) {
  const start = pointOnTrack(0);
  const normalX = -Math.sin(start.angle);
  const normalY = Math.cos(start.angle);
  const square = 11;
  const rows = Math.ceil(TRACK_WIDTH / square);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f5f5f0' : '#161616';
      ctx.fillRect(-square + col * square, -TRACK_WIDTH / 2 + row * square, square, square);
    }
  }
  ctx.restore();
  // The gantry over the start line.
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  ctx.fillStyle = '#20242c';
  ctx.fillRect(-8, -HALF_WIDTH - 26, 16, 26);
  ctx.fillRect(-8, HALF_WIDTH, 16, 26);
  ctx.fillStyle = '#ffcf3f';
  ctx.fillRect(-10, -HALF_WIDTH - 30, 20, TRACK_WIDTH + 60);
  ctx.fillStyle = '#16181d';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(0, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('EMBER RIDGE', 0, 0);
  ctx.restore();
  ctx.restore();
  void normalX;
  void normalY;
}

function drawKerbs(ctx) {
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    if (!cornerFlags[i] || i % 2 !== 0) continue;
    const point = centreline.points[i];
    const ahead = centreline.points[(i + 3) % SAMPLE_COUNT];
    const angle = Math.atan2(ahead[1] - point[1], ahead[0] - point[0]);
    const normalX = -Math.sin(angle);
    const normalY = Math.cos(angle);
    ctx.fillStyle = (i / 2) % 2 === 0 ? '#d8443a' : '#f5f5f0';
    ctx.fillRect(
      point[0] + normalX * HALF_WIDTH - 4,
      point[1] + normalY * HALF_WIDTH - 4,
      8,
      8,
    );
    ctx.fillStyle = (i / 2) % 2 === 0 ? '#f5f5f0' : '#d8443a';
    ctx.fillRect(
      point[0] - normalX * HALF_WIDTH - 4,
      point[1] - normalY * HALF_WIDTH - 4,
      8,
      8,
    );
  }
}

function drawScenery(ctx) {
  for (const tree of scenery.trees) {
    ctx.fillStyle = tree.shade > 0.5 ? '#2e6b34' : '#357a3c';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.arc(tree.x - tree.radius * 0.3, tree.y - tree.radius * 0.3, tree.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const tyre of scenery.tyres) {
    ctx.fillStyle = '#1c1e22';
    ctx.beginPath();
    ctx.arc(tyre.x, tyre.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3d44';
    ctx.beginPath();
    ctx.arc(tyre.x, tyre.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grandstand along the main straight, facing the start line.
  const stand = pointOnTrack(TRACK_LENGTH * 0.03);
  ctx.save();
  ctx.translate(stand.x, stand.y - HALF_WIDTH - 78);
  ctx.rotate(stand.angle);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-130, -26, 260, 52);
  ctx.fillStyle = '#e8e2d2';
  for (let row = 0; row < 3; row += 1) {
    ctx.fillRect(-120 + row * 4, -20 + row * 13, 240 - row * 8, 9);
  }
  ctx.fillStyle = '#2b2f38';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GRANDSTAND', 0, 44);
  ctx.restore();
}

export function drawTrack(ctx) {
  // Grass.
  ctx.fillStyle = '#4d8f43';
  ctx.fillRect(WORLD_BOUNDS.x - 260, WORLD_BOUNDS.y - 260, WORLD_BOUNDS.width + 520, WORLD_BOUNDS.height + 520);
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 0; i < 40; i += 1) {
    const x = WORLD_BOUNDS.x + ((i * 613) % WORLD_BOUNDS.width);
    const y = WORLD_BOUNDS.y + ((i * 431) % WORLD_BOUNDS.height);
    ctx.beginPath();
    ctx.ellipse(x, y, 90, 46, (i % 5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  drawScenery(ctx);
  // Asphalt: a wide pale edge, then the road, then a dashed centre line.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  centreline.points.forEach((point, i) => {
    if (i === 0) ctx.moveTo(point[0], point[1]);
    else ctx.lineTo(point[0], point[1]);
  });
  ctx.closePath();
  ctx.strokeStyle = '#e8e6df';
  ctx.lineWidth = TRACK_WIDTH + 12;
  ctx.stroke();
  ctx.strokeStyle = '#3d3f45';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 30]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawKerbs(ctx);
  drawStartLine(ctx);
}

// A scaled-down outline of the circuit, for the minimap.
export function drawTrackOutline(ctx, x, y, width, height) {
  const scaleX = width / (WORLD_BOUNDS.width + 160);
  const scaleY = height / (WORLD_BOUNDS.height + 160);
  const scale = Math.min(scaleX, scaleY);
  const offsetX = x + (width - WORLD_BOUNDS.width * scale) / 2 - WORLD_BOUNDS.x * scale;
  const offsetY = y + (height - WORLD_BOUNDS.height * scale) / 2 - WORLD_BOUNDS.y * scale;
  ctx.save();
  ctx.beginPath();
  centreline.points.forEach((point, i) => {
    const px = offsetX + point[0] * scale;
    const py = offsetY + point[1] * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
  return {
    toMap: (worldX, worldY) => [offsetX + worldX * scale, offsetY + worldY * scale],
  };
}
