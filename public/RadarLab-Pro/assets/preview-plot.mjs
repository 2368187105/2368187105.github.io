// Series positions match lab/index.html. Metadata arriving from the lab is never rendered.
const teal = '#60e4d1', amber = '#ffb66a', white = '#edfaff';
const charts = {
  range:     ['m',   '距离谱', [[0, 'line', teal]]],
  speed:     ['m/s', '径向速度谱，负值靠近，正值远离。青绿为 A 车，橙色为 B 车',
              [[0, 'line', teal], [1, 'line', amber, true]]],
  angle:     ['°',   '青绿为方位角谱，橙色虚线为真实方位',
              [[0, 'line', teal], [1, 'stem', amber, true]]],
  multipath: ['m',   '等效距离。青绿为直达回波，橙色为反射回波',
              [[0, 'stem', teal], [1, 'stem', amber]]],
  cfar:      ['m',   '青绿为回波功率，橙色为自适应门限，白点标出小船',
              [[0, 'line', teal], [2, 'line', amber], [3, 'scatter', white]]],
  breath:    ['s',   '胸口位移。青绿为相位还原，橙色虚线为设定呼吸',
              [[0, 'line', teal], [1, 'line', amber, true]]],
  mapping:   ['m',   '定位误差。青绿为配准，橙色虚线为里程计，白点标出当前读数',
              [[1, 'line', teal], [0, 'line', amber, true], [2, 'scatter', white]]]
};
const pair = a => Array.isArray(a) && Number.isFinite(a[0]) && Number.isFinite(a[1]);
const axis = a => pair(a) && a[1] > a[0] && a[1] - a[0] >= 1e-6 &&
  Math.max(Math.abs(a[0]), Math.abs(a[1])) <= 1e6;
const round = x => Math.round(x * 100) / 100;
const signed = x => String(round(x)).replace('-', '−');

export function previewPlot(id, plot) {
  if (typeof id !== 'string' || !Object.hasOwn(charts, id) ||
      !axis(plot?.x) || !axis(plot.y) || !Array.isArray(plot.series)) return '';
  const [unit, description, layers] = charts[id];
  const [xmin, xmax] = plot.x, [ymin, ymax] = plot.y;
  const X = n => round(10 + 250 * ((n-xmin)/(xmax-xmin)));
  const Y = n => round(45 - 41 * ((n-ymin)/(ymax-ymin)));
  const mid = xmin < 0 && xmax > 0 ? 0 : (xmin+xmax)/2;
  const base = id === 'breath' && ymin < 0 && ymax > 0 ? Y(0) : 45;
  let ink = '';
  for (const [i, type, color, dashed] of layers) {
    const s = plot.series[i];
    if (s?.type !== type || !Array.isArray(s.points) || s.points.length > 8192) continue;
    const dash = dashed ? ' stroke-dasharray="3 2.6"' : '';
    if (type !== 'line') {
      for (const p of s.points) {
        if (!pair(p) || p[0]<xmin || p[0]>xmax || p[1]<ymin || p[1]>ymax) continue;
        const x = X(p[0]), y = Y(p[1]);
        if (type === 'stem') {
          ink += `<path d="M${x} 45V${y}" stroke="${color}" stroke-width="${dashed ? 1.2 : 2}"${dash}/>`;
        }
        ink += `<circle cx="${x}" cy="${y}" r="${dashed ? 2.2 : 2.8}" fill="${color}" stroke="#102b40" stroke-width="1"/>`;
      }
      continue;
    }
    // Retain narrow spectral peaks. Only collapse consecutive horizontal spans.
    const path = [];
    function flush() {
      if (path.length > 1) {
        const d = 'M' + path.map(p=>p.join(' ')).join('L');
        if (color === teal || id === 'speed') {
          ink += `<path d="${d}V${base}H${path[0][0]}Z" fill="${color}" fill-opacity=".105"/>`;
        }
        ink += `<path d="${d}" stroke="${color}" stroke-width="${id === 'cfar' ? 1.3 : 1.65}"${dash}/>`;
      }
      path.length = 0;
    }
    for (const p of s.points) {
      if (!pair(p) || p[0]<xmin || p[0]>xmax) { flush(); continue; }
      const x = X(p[0]), y = Y(Math.max(ymin,Math.min(ymax,p[1])));
      const n = path.length;
      if (n>1 && path[n-2][1]===y && path[n-1][1]===y) path.pop();
      path.push([x,y]);
    }
    flush();
  }
  if (!ink) return '';
  const ticks = [xmin,mid,xmax].map((v,i) => {
    const suffix = unit==='°' ? unit : i===2 ? ' '+unit : '';
    const sign = id==='speed' && v>0 ? '+' : '';
    return `<path d="M${X(v)} 45v3" stroke="#7493a6"/><text x="${[6,X(v),264][i]}" y="61" text-anchor="${['start','middle','end'][i]}">${sign}${signed(v)}${suffix}</text>`;
  }).join('');
  const guide = mid===0 ? `M${X(0)} 4V45` : base!==45 ? `M10 ${base}H260` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 270 65" width="270" height="65" role="img" aria-label="${description}">
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10 45H260${guide}" stroke="#7896ac" stroke-opacity=".42"/>
      ${ink}
    </g>
    <g fill="#acc6d7" font-size="10.5" font-family="system-ui,sans-serif" style="font-variant-numeric:tabular-nums">${ticks}</g>
  </svg>`;
}

