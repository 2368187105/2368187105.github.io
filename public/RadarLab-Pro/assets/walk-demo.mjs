// 人体行走教学仿真。用关节几何生成散射点示意，不含实测数据或人体扫描。
// 48 frames at 16 Hz, 104 points per frame. Even the CSV fits the 5,000-row importer.
const FPS = 16, FRAMES = 48, TAU = 2 * Math.PI;
const stride = 1.12, stance = 10 / FPS;
const heading = 0.745, cos = Math.cos(heading), sin = Math.sin(heading);
const round = x => Math.round(x * 10000) / 10000;

function pose(frame) {
  const points = [];
  const phase = (frame % FPS) / FPS;
  const travel = (frame - (FRAMES - 1) / 2) * stride / FPS;
  // Local axes: forward along the path, left, up. The radar is at (0,0,0).
  function add(forward, left, z) {
    const x = round((travel + forward) * cos - (2.2 + left) * sin);
    const y = round((travel + forward) * sin + (2.2 + left) * cos);
    z = round(z);
    points.push({x, y, z, range: Math.hypot(x, y, z)});
  }
  // Fixed samples along each limb stay attached to it as the joints move.
  function bone(a, b, count, width) {
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const offset = (i % 2 ? 1 : -1) * width * Math.sin(Math.PI * t);
      add(a[0] + (b[0] - a[0]) * t + offset,
          a[1] + (b[1] - a[1]) * t - offset * .55,
          a[2] + (b[2] - a[2]) * t);
    }
  }
  const hip = .948 - .035 * Math.cos(2 * TAU * (phase - .0625));
  const sway = .026 * Math.cos(TAU * (phase - stance / 2));
  const twist = .037 * Math.cos(TAU * (phase - .0625));

  // Head including a forward nose, neck, four chest/waist rings and pelvis.
  add(.078, sway, hip + .79);
  for (const [height, radius] of [[.715, .096], [.633, .079]]) {
    for (let i = 0; i < 4; i++) {
      add(.078 + radius * Math.cos(i * TAU / 4),
          sway + radius * Math.sin(i * TAU / 4), hip + height);
    }
  }
  add(.19, sway, hip + .665);
  add(.069, sway, hip + .589);
  add(.055, sway, hip + .541);
  for (const [height, depth, width] of [[.49,.085,.211],[.37,.127,.191],
                                       [.235,.112,.153],[.115,.101,.146],[.01,.111,.17]]) {
    for (let i = 0; i < 6; i++) {
      const theta = TAU * i / 6;
      add(.105 * height + depth * Math.cos(theta) - twist * Math.sin(theta) * (4 * height - 1),
          sway + width * Math.sin(theta), hip + height);
    }
  }
  for (const side of [1, -1]) {
    const u = (phase + (side === 1 ? 0 : .5)) % 1;
    // Both feet have a brief double-support interval. In stance the forward
    // term cancels travel exactly, so the shoe remains fixed on the ground.
    const q = Math.max(0, (u - stance) / (1 - stance));
    const step = q * q * (3 - 2 * q);
    const lift = Math.sin(Math.PI * q) * (.129 + .041 * Math.cos(Math.PI * q));
    const ankle = [stride * (stance / 2 - u + step), side * .088, .082 + lift];
    const socket = [side * twist * .5, sway + side * .098, hip];
    // Two equal 46 cm segments. Bend forward in the sagittal plane, with
    // the knee halfway between the lateral positions of hip and ankle.
    const dx = ankle[0] - socket[0], dy = ankle[1] - socket[1], dz = ankle[2] - socket[2];
    const d = Math.hypot(dx, dz);
    const bend = Math.sqrt(Math.max(0, .46 ** 2 - (d * d + dy * dy) / 4)) / d;
    const knee = [socket[0] + dx / 2 - dz * bend, socket[1] + dy / 2, hip + dz / 2 + dx * bend];
    add(...socket);
    bone(socket, knee, 7, .043);
    bone(knee, ankle, 6, .027);
    const pitch = -.16 * Math.sin(Math.PI * q) - .32 * Math.sin(TAU * q);
    for (const [f, z] of [[-.063,-.079],[.016,-.079],[.105,-.079],[.169,-.069],[.123,-.03]]) {
      add(ankle[0] + f * Math.cos(pitch) - z * Math.sin(pitch), ankle[1],
          ankle[2] + z * Math.cos(pitch) + f * Math.sin(pitch));
    }

    // The arm on the advancing leg's side swings back.
    const swing = Math.cos(TAU * (u - .0625));
    const shoulder = [.052 - side * twist, sway + side * .215, hip + .483];
    const upper = -.08 - .51 * swing, lower = upper + .35 - .14 * swing;
    const elbow = [shoulder[0] + .30 * Math.sin(upper), sway + side * .253,
                   shoulder[2] - .30 * Math.cos(upper)];
    const wrist = [elbow[0] + .261 * Math.sin(lower), sway + side * .244,
                   elbow[2] - .261 * Math.cos(lower)];
    add(...shoulder);
    bone(shoulder, elbow, 4, .028);
    bone(elbow, wrist, 4, .021);
    for (const t of [.033, .074, .112]) {
      add(wrist[0] + t * Math.sin(lower), wrist[1] - side * t * .14,
          wrist[2] - t * Math.cos(lower));
    }
  }
  return points;
}

/** Ready for setCloud(data, data.label), with the same geometry fields as cloudData(). */
export function walkDemo() {
  const frames = Array.from({length: FRAMES}, (_, i) => i);
  const map = new Map();
  let count = 0, radius = 0;
  for (const frame of frames) {
    const points = pose(frame);
    map.set(frame, points);
    count += points.length;
    for (const p of points) radius = Math.max(radius, p.range);
  }
  return {frames, map, count, skipped: 0, radius, gaps: 0,
          demo: 'walk', simulated: true, label: '人体行走 · 教学仿真', fps: FPS};
}

/** The final column keeps the simulation label in the exported file. */
export function walkCsv() {
  const rows = ['frame,x,y,z,simulated'];
  for (const [frame, points] of walkDemo().map) {
    for (const {x, y, z} of points) rows.push([frame, x, y, z, 1].join(','));
  }
  return rows.join('\n');
}

