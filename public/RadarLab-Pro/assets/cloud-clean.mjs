// Processing order matters: an out-of-range return cannot support a neighbour,
// and two nearby observations must be tested before voxel thinning.
const neighbourRadius = 0.3;
const cellSize = 0.16;

function withNeighbours(points) {
  if (points.length < 2) return [];
  // A cell's diagonal is < 0.3 m. Only singleton cells need a search, so
  // even a very dense cell is scanned by at most 5³ nearby singleton cells.
  const grid = new Map();
  for (const p of points) {
    const x = Math.floor(p.x / cellSize), y = Math.floor(p.y / cellSize), z = Math.floor(p.z / cellSize);
    if (!grid.has(x)) grid.set(x, new Map());
    const plane = grid.get(x);
    if (!plane.has(y)) plane.set(y, new Map());
    const line = plane.get(y);
    if (!line.has(z)) line.set(z, []);
    line.get(z).push(p);
  }
  return points.filter(p => {
    const x = Math.floor(p.x / cellSize), y = Math.floor(p.y / cellSize), z = Math.floor(p.z / cellSize);
    if (grid.get(x).get(y).get(z).length > 1) return true;
    // Allow for rounding when subtracting two coordinates on the boundary.
    const magnitude = Math.max(1, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
    for (let i = x - 2; i <= x + 2; i++) {
      const plane = grid.get(i);
      if (!plane) continue;
      for (let j = y - 2; j <= y + 2; j++) {
        const line = plane.get(j);
        if (!line) continue;
        for (let k = z - 2; k <= z + 2; k++) {
          const cell = line.get(k);
          if (!cell || (i === x && j === y && k === z)) continue;
          for (const q of cell) {
            const tolerance = Number.EPSILON * 2 * Math.max(magnitude, Math.abs(q.x), Math.abs(q.y), Math.abs(q.z));
            if ((p.x-q.x)**2 + (p.y-q.y)**2 + (p.z-q.z)**2 <= (neighbourRadius + tolerance)**2) return true;
          }
        }
      }
    }
    return false;
  });
}

function thinVoxels(points, size) {
  const groups = new Map(), keep = new Uint8Array(points.length);
  // All supported sizes have integer reciprocals. Multiply to avoid
  // misclassifying exact decimal boundaries such as 0.3 / 0.1.
  const scale = 1 / size;
  for (const [i, p] of points.entries()) {
    const key = [Math.floor(p.x * scale), Math.floor(p.y * scale), Math.floor(p.z * scale)].join(',');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  }
  for (const indices of groups.values()) {
    let best = indices[0];
    // Two points are equidistant from their centroid. Ties keep the earlier row.
    if (indices.length > 2) {
      const base = points[best];
      let x = 0, y = 0, z = 0, nearest = Infinity;
      // Accumulate offsets relative to the first point to avoid adding large
      // absolute coordinates when the voxel is far from the origin.
      for (const i of indices) {
        const p = points[i];
        x += p.x - base.x;
        y += p.y - base.y;
        z += p.z - base.z;
      }
      x /= indices.length;
      y /= indices.length;
      z /= indices.length;
      // Decimal input can round in opposite directions on either side of
      // the centroid. Compare distances at the precision of the input.
      const tolerance = 4 * Number.EPSILON * Math.max(size, Math.abs(base.x), Math.abs(base.y), Math.abs(base.z));
      for (const i of indices) {
        const p = points[i];
        const distance = Math.hypot(p.x-base.x-x, p.y-base.y-y, p.z-base.z-z);
        if (distance + tolerance < nearest) {
          best = i;
          nearest = distance;
        }
      }
    }
    keep[best] = 1;
  }
  return points.filter((_, i) => keep[i]);
}

/** Filter individual frames of a cloudData result, preserving source points and frame IDs. */
export function prepareCloud(data, {limit = Infinity, voxel = 0, isolated = false} = {}) {
  if (!(limit === Infinity || (Number.isFinite(limit) && limit >= 0))) {
    throw new RangeError('最大距离须为非负数，单位为米。');
  }
  if (![0, 0.05, 0.1, 0.2, 0.5].includes(voxel)) {
    throw new RangeError('体素边长须为 0、0.05、0.1、0.2 或 0.5 米。');
  }
  if (typeof isolated !== 'boolean') throw new TypeError('去孤立点须设为开启或关闭。');
  const frames = [...data.frames], map = new Map(), removed = {range: 0, isolated: 0, voxel: 0};
  let total = 0, count = 0, radius = 0;
  for (const frame of frames) {
    const source = data.map.get(frame);
    total += source.length;
    if (total > 100000) throw new RangeError('点云处理最多支持 100,000 点，请分段导入。');
    let points = source.filter(p => {
      // Keep grid indices finite and safely incrementable even for manual inputs.
      if (!Number.isFinite(p.range) || p.range < 0 || p.range > 1e8 ||
          !(Math.abs(p.x) <= 1e8 && Math.abs(p.y) <= 1e8 && Math.abs(p.z) <= 1e8)) {
        throw new RangeError('点云坐标或距离无效，请检查数据后重新导入。');
      }
      return p.range <= limit;
    });
    removed.range += source.length - points.length;
    if (isolated && points.length) {
      const before = points.length;
      points = withNeighbours(points);
      removed.isolated += before - points.length;
    }
    if (voxel && points.length > 1) {
      const before = points.length;
      points = thinVoxels(points, voxel);
      removed.voxel += before - points.length;
    }
    map.set(frame, points);
    count += points.length;
    for (const p of points) radius = Math.max(radius, p.range);
  }
  return {...data, map, frames, count, radius, removed};
}

/** Export only actual observations. Empty frames stay in memory, never as fabricated CSV rows. */
export function fullCloudCSV(data) {
  const simulation = !!(data.demo || data.pair || data.simulated);
  let speed = false, snr = false, simulated = false;
  for (const frame of data.frames) {
    for (const p of data.map.get(frame)) {
      speed ||= Number.isFinite(p.speed);
      snr ||= Number.isFinite(p.snr);
      simulated ||= simulation || p.simulated === 1;
    }
  }
  const columns = ['frame', 'x', 'y', 'z', 'range_m'];
  if (speed) columns.push('speed_m_s');
  if (snr) columns.push('snr_dB');
  if (simulated) columns.push('simulated');
  const rows = [];
  for (const frame of data.frames) {
    for (const p of data.map.get(frame)) {
      const row = [frame, p.x, p.y, p.z, p.range];
      if (speed) row.push(Number.isFinite(p.speed) ? p.speed : '');
      if (snr) row.push(Number.isFinite(p.snr) ? p.snr : '');
      if (simulated) row.push(simulation || p.simulated === 1 ? 1 : '');
      rows.push(row.join(','));
    }
  }
  return columns.join(',') + '\n' + rows.join('\n');
}
