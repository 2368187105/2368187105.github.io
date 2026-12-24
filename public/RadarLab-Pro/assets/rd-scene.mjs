// Original RadarLab Pro car and antenna SVG helpers from lab/index.html, isolated
// from the legacy window.labObjects global so the preview can render independently.
const prefix = (kind, id) => 'lo-' + kind + '-' + Array.from(String(id),
  c => /[a-zA-Z0-9-]/.test(c) ? c : '_' + c.codePointAt(0).toString(16) + '_').join('') + '-';
const paint = p => key => 'url(#' + p + key + ')';
function gradient(id, stops, direction = 'x2="1" y2="0"') {
  return '<linearGradient id="' + id + '" ' + direction + '>' + stops.map((stop, i) => {
    const [color, at = i / (stops.length - 1)] = stop.split(':');
    return '<stop offset="' + at + '" stop-color="' + color + '"/>';
  }).join('') + '</linearGradient>';
}
const vertical = 'x2="0" y2="1"', diagonal = 'x2=".75" y2="1"';
const metal = id => gradient(id, ['#69839b', '#ecfcff:.16', '#abc2d4:.45', '#425a73:.84', '#9ab2c9'], diagonal);
const shadow = id => `<radialGradient id="${id}"><stop stop-color="#000711" stop-opacity=".96"/>
  <stop offset=".7" stop-color="#000813" stop-opacity=".68"/><stop offset="1" stop-color="#010916" stop-opacity="0"/></radialGradient>`;

function car(id, color) {
  const p = prefix('car', id), ink = paint(p), warm = color === 'orange';
  const [shine, light, base, dark, shade] = warm
    ? ['#fff3bc', '#ffcc71', '#ff912d', '#ad3b10', '#6c281b']
    : ['#cefff8', '#64f2e2', '#12baaf', '#006862', '#063d47'];
  const sides = draw => [1, -1].map(s => `<g transform="scale(1 ${s})">${draw(s)}</g>`).join('');
  return `<g stroke-linecap="round" stroke-linejoin="round">
    <defs>
      ${gradient(p+'body', [dark, light+':.068', shine+':.108', base+':.2', light+':.38', base+':.66', dark+':.86', base+':.91', shade], vertical)}
      ${gradient(p+'roof', [base, shine+':.085', light+':.25', base+':.76', dark], vertical)}
      ${gradient(p+'glass', ['#061625', '#2e5065:.2', '#618499:.39', '#19394e:.415', '#081723:.8', '#355063'], 'x1=".3" y1="0" x2=".72" y2="1"')}
      ${gradient(p+'lamp', ['#80cfea', '#ffffff', '#d8ffff'], diagonal)}
      ${metal(p+'chrome')}${shadow(p+'shade')}
    </defs>
    <ellipse rx="63" ry="26.4" cy="2.5" fill="${ink('shade')}"/>
    <rect x="-60" y="-22" width="121" height="46.5" rx="12" fill="#020b17" opacity=".72"/>
    ${sides(() => [-40, 39].map(x => `<g transform="translate(${x} -22)">
      <rect x="-11" y="-3.3" width="22" height="7" rx="2.5" fill="#020810" stroke="#526678" stroke-width=".65"/>
      <path d="M-9-1.8H9" stroke="#748697" stroke-dasharray="1 2.5" stroke-width="1.9"/>
    </g>`).join(''))}
    <path d="M-61 0Q-62-16-57-20C-50-25-37-24-28-23L25-22.6C39-24 53-23.5 58-17Q62-12 62 0Q62 12 58 17C53 23.5 39 24 25 22.6L-28 23Q-51 25-57 20Q-62 16-61 0Z"
      fill="${ink('body')}" stroke="${light}" stroke-width=".7"/>
    <path d="M-57-18Q-60-9-59 0T-57 18M59-10Q61 0 59 10" stroke="${shade}" stroke-width="2.3" fill="none"/>
    <path d="M60-9Q62 0 60 9" stroke="${ink('chrome')}" stroke-width="1.2" fill="none"/>
    <path d="M-47-14Q-52 0-47 14M-55-8V8" stroke="${dark}" opacity=".66" stroke-width=".95" fill="none"/>
    <path d="M-44-12Q-49 0-44 12C-39 15-24 20-9 20H11Q23 20 32 15Q37 0 32-15Q22-20 11-20H-9C-24-20-39-15-44-12Z"
      fill="#061523" stroke="${ink('chrome')}" stroke-width="1.35"/>
    <path d="M-42-11Q-46 0-42 11L-25 14Q-28 0-25-14ZM15-14L30-16Q36 0 30 16L15 14Q19 0 15-14Z" fill="${ink('glass')}"/>
    <path d="M23-14L32-8L33-2L17-12Z" fill="#dbf8ff" opacity=".18"/>
    <path d="M-24-13Q-27 0-24 13Q-3 15 15 13Q18 0 15-13Q-3-15-24-13Z" stroke="${light}" stroke-width=".7" fill="${ink('roof')}"/>
    <path d="M-13-11Q0-12 11-11Q14 0 11 11Q0 12-13 11Q-15 0-13-11Z" fill="${ink('glass')}" stroke="${shade}" stroke-width="1.3"/>
    <path d="M-13-9H10M-23-12H-17M-36-14L-22-18" stroke="#e9ffff" opacity=".63" fill="none"/>
    ${sides(s => `<path d="M-31-16Q-20-19-7-19V-15L-21-14.5ZM-4-19H11Q21-18.8 27-16L14-14.7H-4Z" fill="${ink('glass')}"/>
      <path d="M-32-20.6L23-20M34-17Q45-16 56-12M33-15L42-14L55-11" stroke="${s === 1 ? shine : dark}" stroke-width=".95" fill="none" opacity=".77"/>
      <path d="M-7-19L-8-22M-31-17L-34-22M27-17L29-22" stroke="${shade}" stroke-width=".58"/>
      <path d="M-25-21.4H-20M-2-21H3" stroke="${ink('chrome')}" stroke-width="1.6"/>
      <path d="M19-18L16-26L20-27L22-18" fill="#061422"/>
      <path d="M15-28Q21-29 21-23L16-23Z" fill="${s === 1 ? light : base}" stroke="${shade}" stroke-width=".9"/>
      <path d="M17-27L19-26" stroke="${shine}"/>
      <path d="M45-20Q57-20 59-11L55-12L51-16Z" fill="#142732"/>
      <path d="M49-19Q56-18 58-12L55-13L52-16Z" fill="${ink('lamp')}" stroke="#dfffff" stroke-width=".86"/>
      <path d="M-57-7Q-62-19-48-21L-54-17Z" fill="#d51d32" stroke="#791e27" stroke-width="1.2"/>
      <path d="M-57.7-12Q-58-18-51-19.5" stroke="#ffafa0" stroke-width="1.25" fill="none"/>
    `)}
    <path d="M54-1.6L57 0L54 1.6Z" fill="${ink('chrome')}" stroke="#425970" stroke-width=".6"/>
  </g>`;
}

function radar(id) {
  const p = prefix('radar', id), ink = paint(p);
  const repeat = (n, draw) => Array.from({length: n}, (_, i) => draw(i)).join('');
  return `<g stroke-linejoin="round" stroke-linecap="round">
    <defs>
      ${gradient(p+'case', ['#d8ebfa', '#607b96:.12', '#142237:.73', '#66819d:.9', '#2a4054'], diagonal)}
      ${gradient(p+'board', ['#335973', '#13334b:.3', '#061728:.8', '#25445a'], diagonal)}
      ${gradient(p+'gold', ['#fff7c7', '#ffbf4c:.48', '#d57117:.92', '#ffab38'], diagonal)}
      ${metal(p+'metal')}
    </defs>
    <rect x="-34" y="-47" width="69" height="96" rx="8" fill="#020d19"/>
    <rect x="-33" y="-49" width="66" height="95" rx="7" fill="${ink('case')}" stroke="#9fbcce"/>
    <rect x="-29" y="-45" width="59" height="87" rx="4.5" fill="${ink('board')}" stroke="#adc7d8"/>
    <path d="M-25-34V-39H-17L-14-42H17M-24 29V35H-12L-8 39H19" fill="none" stroke="#7a9abc" stroke-width=".68"/>
    <rect x="-35" y="-15" width="11" height="27" rx="2" fill="${ink('metal')}" stroke="#daeaf5"/>
    <rect x="-34" y="-12" width="6" height="21" rx="1.3" fill="#0a1b2c"/>
    ${repeat(6,i => `<path d="M-33 ${-10+i*3.4}h3" stroke="#ffbe56" stroke-width="1.5"/>`)}
    <rect x="-22" y="-32" width="46" height="61" rx="2" fill="#092d3e" stroke="#9a7944" stroke-width=".92"/>
    ${repeat(4, i => `<g transform="translate(${i*11-15.5} -26)">
      <path d="M0 0V55H${(1.5-i)*11}" stroke="#e8a037" stroke-width="1.4" fill="none"/>
      ${repeat(6, j => `<rect x="-3.5" y="${j*9.8-3.65}" width="7" height="7.3" rx=".66" fill="${ink('gold')}" stroke="#ffdc7b" stroke-width=".62"/>`)}
    </g>`)}
    <path d="M1 29V34H-20L-24 30V8M1 34H11V37H17" fill="none" stroke="#e8aa49" stroke-width="1.3"/>
    <rect x="-10" y="31.5" width="13" height="6.5" rx="1" fill="#07192a" stroke="#7b9eb6"/>
    <path d="M-8 34.8H1" stroke="#f9aa35" stroke-width="2" stroke-dasharray="1.15 2.35"/>
    <path d="M-14-37H-6M-2-37H3" stroke="#65ffe5" stroke-width="2.8"/>
    ${[-23,24].map(x => [-39,36].map(y => `<g transform="translate(${x} ${y})">
      <circle r="3.8" fill="#071824"/><circle r="3" fill="${ink('metal')}"/>
      <path d="M-1.2-1.2L1.2 1.2M-1.2 1.2L1.2-1.2" stroke="#294055" stroke-width="1.2"/>
    </g>`).join('')).join('')}
    <rect x="29.5" y="-32" width="5" height="61" rx="2.4" fill="${ink('gold')}" stroke="#ffe8a0"/>
    <path d="M31-27V23" stroke="#fff4bc" stroke-width="1.45"/>
  </g>`;
}

const clip = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const first = 236, pixelsPerMetre = 44, mid = 159;
const position = r => first + (clip(r, 1, 13) - 1) * pixelsPerMetre;
const centerY = { a:117, b:201 };
const tint = { a:'#68f7e2', b:'#ffbf76' };
let sceneId = 0;

// The caller owns rounding to the control step. The two lanes share one range axis.
export function distance(x) {
  return clip(1 + (x - first) / pixelsPerMetre, 1, 13);
}

function road(id) {
  const ticks = Array.from({length:13}, (_, i) => {
    const x = position(i+1);
    return `<path d="M${x} 49v${i%2 ? -5 : -10}" stroke="#a9c6d8" stroke-width="1.6"/>
      ${i%2 ? '' : `<text x="${x}" y="31">${i+1} m</text>`}`;
  }).join('');
  return `<defs>
    <pattern id="${id}-mesh" width="44" height="32" patternUnits="userSpaceOnUse" x="16" y="-1">
      <path d="M44 0H0V32" fill="none" stroke="#77c7d8" opacity=".12"/>
      <circle r="1.4" fill="#81d8e8" opacity=".2"/>
    </pattern>
    ${gradient(id+'-pave',['#12283b','#203a4f:.36','#1e364a:.63','#10293d'],vertical)}
    <linearGradient id="${id}-fan">
      <stop stop-color="#33ead1" stop-opacity=".36"/><stop offset="1" stop-color="#1bdac9" stop-opacity=".008"/>
    </linearGradient>
    <linearGradient id="${id}-lamps">
      <stop stop-color="#d3faff" stop-opacity=".7"/><stop offset="1" stop-color="#d3faff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="860" height="312" fill="url(#${id}-mesh)"/>
  <path d="M147 51H860V267H147Z" fill="url(#${id}-pave)"/>
  <path d="M147 52H860M147 266H860" stroke="#a7c0cf" stroke-width="2.6"/>
  <path d="M147 56H860M147 262H860" stroke="#66829a" opacity=".44"/>
  <path d="M148 159H860" stroke="#c3d2da" stroke-opacity=".75" stroke-width="2.5" stroke-dasharray="26 18"/>
  <path d="M149 274H860" stroke="#598199" stroke-width="4" stroke-linecap="round" stroke-dasharray="18 26"/>
  <g font-size="18" text-anchor="middle" fill="#cadeeb" font-weight="550">${ticks}</g>
  <path d="M83 159L453 52H860V266H453Z" fill="url(#${id}-fan)"/>
  <path d="M453 52L83 159L453 266" stroke="#78ffe5" stroke-opacity=".22" stroke-width="1.3" fill="none"/>`;
}

function callout(k,x,r,v) {
  // Separate strips keep both readouts legible even when the two ranges coincide.
  const center = clip(x,296,696), y = k==='a' ? 75 : 244;
  const direction = v>0 ? '远离' : v<0 ? '靠近' : '静止';
  const velocity = v ? (v<0 ? '−' : '+') + Math.abs(v).toFixed(1) : '0.0';
  const c = tint[k];
  return `<g transform="translate(${center} ${y})" font-size="21" font-weight="600" fill="#f3fbff">
    <circle cx="-127" r="13.2" fill="${c}"/>
    <text x="-127" y="7" font-size="18" fill="#092537" text-anchor="middle" font-weight="780">${k.toUpperCase()}</text>
    <text x="-104" y="7">${r.toFixed(1)} m</text>
    <path d="M-24-9V9" stroke="#9ab7c9" stroke-width="1.5" opacity=".65"/>
    <text x="-8" y="7" fill="${c}">${direction}</text>
    <text x="44" y="7">${velocity} m/s</text>
  </g>`;
}

function vehicle(id,k,r,v) {
  const x=position(r), y=centerY[k], dir=v<0 ? -1 : 1, c=tint[k];
  const detail = v ? `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M57-15l31-10v18l-31-4ZM57 15l31 10V7l-31 4Z" fill="url(#${id}-lamps)"/>
    <path d="M-87-18h22M-80-9h16M-87 18h22M-80 9h16" stroke="${c}" opacity=".2" stroke-width="2"/>
    <path data-rd-tail="${k}" d="M-87-18h22M-80-9h16M-87 18h22M-80 9h16" stroke="${c}" stroke-dasharray="9 10" stroke-width="2.4"/>
    <path d="M67 0h18M77-8l8 8-8 8" stroke="${c}" stroke-width="3.2"/>
  </g>` : '';
  return `<g data-car="${k}" cursor="grab" style="touch-action:none" transform="translate(${x} ${y})">
    <rect x="-74" y="-34" width="148" height="68" rx="14" fill="transparent"/>
    <g transform="scale(${dir} 1)" pointer-events="none">
      ${detail}
      ${car(id+'-'+k,k==='b'?'orange':'teal')}
    </g>
  </g>`;
}

function wavePhase(t,i) { return (t*.46+i*.25)%1; }
function ringPosition(u) {
  return `translate(${106+u*126} ${mid}) scale(${.66+.49*u} ${.58+.92*u})`;
}
function beam(k,r) {
  const x=position(r), y=centerY[k], c=tint[k];
  return `<path d="M105 ${mid}L${x} ${y}" stroke="${c}" stroke-width="1.7" stroke-opacity=".62" stroke-dasharray="5 6"/>
    <circle data-rd-dot="${k}" cx="${105+(x-105)*.28}" cy="${mid+(y-mid)*.28}" r="3.1" fill="${c}" stroke="white" stroke-width=".8"/>`;
}

// Return only scene contents. All paint references are scoped to this instance.
export function scene(p) {
  const id='rd'+(++sceneId);
  const rings=Array.from({length:4},(_,i)=>{
    const u=wavePhase(.25,i);
    return `<path data-rd-wave="" d="M0-26Q18 0 0 26" stroke="#8cffe8" stroke-width="2.2" fill="none" opacity="${.8*Math.sin(Math.PI*u)}" transform="${ringPosition(u)}"/>`;
  }).join('');
  return `${road(id)}
    ${beam('a',p.ra)}${beam('b',p.rb)}
    ${rings}
    <g transform="translate(70 159)">${radar(id+'-radar')}</g>
    <text x="70" y="237" text-anchor="middle" font-size="19" font-weight="600" fill="#c8e0ed">雷达</text>
    ${callout('a',position(p.ra),p.ra,p.va)}${callout('b',position(p.rb),p.rb,p.vb)}
    ${vehicle(id,'a',p.ra,p.va)}${vehicle(id,'b',p.rb,p.vb)}`;
}

// Speeds control only the wheel streaks. Position stays locked to the distance input.
export function animate(svg,p,time) {
  svg.querySelectorAll('[data-rd-wave]').forEach((wave,i)=>{
    const u=wavePhase(time,i);
    wave.setAttribute('transform',ringPosition(u));
    wave.setAttribute('opacity',.8*Math.sin(Math.PI*u));
  });
  for (const k of ['a','b']) {
    const speed=Math.abs(p['v'+k]), x=position(p['r'+k]);
    svg.querySelector('[data-rd-tail="'+k+'"]')?.setAttribute('stroke-dashoffset', -(time*(17+6*speed)%19));
    const dot=svg.querySelector('[data-rd-dot="'+k+'"]');
    if (!dot) continue;
    const u=(time*236/(x-105))%1;
    dot.setAttribute('cx',105+(x-105)*(1-u));
    dot.setAttribute('cy',mid+(centerY[k]-mid)*(1-u));
    dot.setAttribute('opacity',Math.sin(Math.PI*u));
  }
}

