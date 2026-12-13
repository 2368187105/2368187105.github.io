import {mathBlock} from './math-render.mjs';
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),rad=t=>t*Math.PI/180;
function rng(seed=73){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return(s+.5)/4294967296}}
const normal=r=>Math.sqrt(-2*Math.log(r()))*Math.cos(2*Math.PI*r());
export function eigen(A){const n=A.length,B=A.map(r=>r.slice()),V=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)));const scale=Math.max(1,...B.flat().map(Math.abs));for(let it=0;it<100;it++){let p=0,q=1,max=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(B[i][j])>max){max=Math.abs(B[i][j]);p=i;q=j}if(max<1e-13*scale)break;const a=B[p][p],b=B[q][q],c=B[p][q],phi=.5*Math.atan2(2*c,b-a),x=Math.cos(phi),y=Math.sin(phi);for(let k=0;k<n;k++)if(k!==p&&k!==q){const u=B[k][p],v=B[k][q];B[k][p]=B[p][k]=x*u-y*v;B[k][q]=B[q][k]=y*u+x*v}B[p][p]=x*x*a-2*x*y*c+y*y*b;B[q][q]=y*y*a+2*x*y*c+x*x*b;B[p][q]=B[q][p]=0;for(let k=0;k<n;k++){const u=V[k][p],v=V[k][q];V[k][p]=x*u-y*v;V[k][q]=y*u+x*v}}return Array.from({length:n},(_,i)=>({value:B[i][i],vector:V.map(r=>r[i])})).sort((a,b)=>b.value-a.value)}
export function fit(points,weights=null){if(!points.length)return null;const n=points[0].u.length,H=Array.from({length:n},()=>Array(n).fill(0)),b=Array(n).fill(0);if(points.length<n)return null;points.forEach((p,k)=>{const w=weights?weights[k]:1;for(let i=0;i<n;i++){b[i]-=w*p.u[i]*p.d;for(let j=0;j<n;j++)H[i][j]+=w*p.u[i]*p.u[j]}});const e=eigen(H),hi=e[0].value,lo=e.at(-1).value;if(lo<=Math.max(1e-12,hi*1e-10))return null;const v=Array(n).fill(0),inv=Array.from({length:n},()=>Array(n).fill(0));for(const {value,vector}of e){const a=dot(vector,b)/value;for(let i=0;i<n;i++){v[i]+=vector[i]*a;for(let j=0;j<n;j++)inv[i][j]+=vector[i]*vector[j]/value}}const cov=inv.map((row,i)=>row.map((_,j)=>points.reduce((s,p,k)=>s+dot(inv[i],p.u)*dot(inv[j],p.u)*(weights?weights[k]:1)**2*p.sigma**2,0)));return{v,cov,condition:Math.sqrt(hi/lo)}}
const wls=p=>fit(p,p.map(q=>1/q.sigma**2)),res=(p,v)=>(p.d+dot(p.u,v))/p.sigma;
export function simulate({dim=2,az=55,el=15,dyn=.2,noise=.06,alias=0,seed=73}={}){const r=rng(seed),truth=[.35,1.15,.2].slice(0,dim),shift=[1.2,-.6,.35].slice(0,dim),points=Array.from({length:100},(_,i)=>{const theta=(2*r()-1)*az,eps=dim===3?(2*r()-1)*el:0,u=[Math.cos(rad(eps))*Math.sin(rad(theta)),Math.cos(rad(eps))*Math.cos(rad(theta)),Math.sin(rad(eps))].slice(0,dim),sigma=noise*(i%2===0?1:2),dynamic=r()<dyn;let d=-dot(u,truth)+(dynamic?dot(u,shift):0)+sigma*normal(r);if(alias>0)d=((d+alias)%(2*alias)+2*alias)%(2*alias)-alias;return{u,d,sigma,theta,eps,dynamic}});return{points,truth}}
export function estimate(points,gate=2.5){const ls=fit(points),w=wls(points);let huber=w;for(let k=0;k<15&&huber;k++){const f=fit(points,points.map(p=>Math.min(1,1.5/Math.max(1e-12,Math.abs(res(p,huber.v))))/p.sigma**2));if(!f){huber=null;break}const change=Math.hypot(...f.v.map((v,i)=>v-huber.v[i]));huber=f;if(change<1e-7)break}
const random=rng(499),d=points[0].u.length;let best=null;for(let k=0;k<250;k++){const ids=new Set();while(ids.size<d)ids.add(Math.floor(random()*points.length));const h=wls([...ids].map(i=>points[i]));if(!h||h.condition>80)continue;const subset=points.filter(p=>Math.abs(res(p,h.v))<=gate),cost=subset.reduce((s,p)=>s+res(p,h.v)**2,0);if(!best||subset.length>best.subset.length||subset.length===best.subset.length&&cost<best.cost)best={subset,cost}}let robust=best?wls(best.subset):null;for(let k=0;k<2&&robust;k++)robust=wls(points.filter(p=>Math.abs(res(p,robust.v))<=gate));return {LS:ls,WLS:w,Huber:huber,RANSAC:robust}}
export function monte(config,trials=300){const {points,truth}=simulate({...config,dyn:0,alias:0}),r=rng(321),shift=[1.2,-.6,.35].slice(0,truth.length);return [0,.3].map(contam=>{let coverage=0,count=0,err=0;for(let k=0;k<trials;k++){const p=points.map(p=>({...p,d:-dot(p.u,truth)+p.sigma*normal(r)+(r()<contam?dot(p.u,shift):0)})),f=wls(p);if(!f)continue;const x=f.v[0]-truth[0],y=f.v[1]-truth[1],a=f.cov[0][0],b=f.cov[0][1],c=f.cov[1][1],det=a*c-b*b;if(det<=0)continue;coverage+=(c*x*x-2*b*x*y+a*y*y)/det<=5.991?1:0;err+=x*x+y*y;count++}return{contam,count,coverage:count?coverage/count:null,rmse:count?Math.sqrt(err/count):null}})}

const svgNamespace = 'http://www.w3.org/2000/svg';
const colors = {
  static: '#36657c', dynamic: '#a05a32', estimate: '#245a46', truth: '#59645e',
  grid: '#dce2d9', axis: '#768276', ellipse: '#dceade',
};

function svgAdd(parent, tag, attributes, text) {
  const element = document.createElementNS(svgNamespace, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

function svgText(svg, x, y, text, extra = {}) {
  return svgAdd(svg, 'text', {x, y, class: 'chart-text', ...extra}, text);
}

function svgLine(svg, x1, y1, x2, y2, stroke, extra = {}) {
  svgAdd(svg, 'line', {x1, y1, x2, y2, stroke, ...extra});
}

function resetPlot(svg, width, height, title) {
  svg.replaceChildren();
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svgText(svg, 18, 25, title, {class: 'chart-title'});
}

const ticksAround = (center, step) => [-2, -1, 0, 1, 2].map(n => center + n * step);
const signedTick = (value, decimals) => String(Number(value.toFixed(decimals))).replace('-', '−');

function drawAxes(svg, {left, right, top, bottom}, xTicks, yTicks, xLabel, yLabel, formatX, formatY) {
  const x = value => left + (value - xTicks[0]) * (right - left) / (xTicks.at(-1) - xTicks[0]);
  const y = value => bottom - (value - yTicks[0]) * (bottom - top) / (yTicks.at(-1) - yTicks[0]);
  for (const tick of xTicks) {
    const px = x(tick);
    svgLine(svg, px, top, px, bottom, colors.grid);
    svgText(svg, px, bottom + 18, formatX(tick), {'text-anchor': 'middle'});
  }
  for (const tick of yTicks) {
    const py = y(tick);
    svgLine(svg, left, py, right, py, colors.grid);
    svgText(svg, left - 8, py + 4, formatY(tick), {'text-anchor': 'end'});
  }
  svgLine(svg, left, bottom, right, bottom, colors.axis);
  svgLine(svg, left, top, left, bottom, colors.axis);
  svgText(svg, (left + right) / 2, bottom + 37, xLabel, {'text-anchor': 'middle'});
  svgText(svg, left, top - 11, yLabel);
  return {x, y};
}

function plotPoints(svg, points, x, y, outlier = () => false) {
  for (const point of points) {
    const color = point.dynamic ? colors.dynamic : colors.static;
    svgAdd(svg, 'circle', {cx: x(point), cy: y(point), r: 3.4, stroke: color,
      fill: outlier(point) ? '#fffefa' : color, 'stroke-width': 1.35, opacity: .88});
  }
}

function curve(svg, points, stroke, extra = {}) {
  svgAdd(svg, 'polyline', {points: points.map(p => p.join(',')).join(' '), fill: 'none',
    stroke, 'stroke-width': 2.25, 'stroke-linejoin': 'round', ...extra});
}

function dotLegend(svg, x, y, color, label) {
  svgAdd(svg, 'circle', {cx: x, cy: y - 4, r: 4, fill: color});
  svgText(svg, x + 10, y, label);
}

function strokeLegend(svg, x, y, color, label, dashed) {
  svgLine(svg, x, y - 4, x + 18, y - 4, color, {'stroke-width': 2, 'stroke-dasharray': dashed ? '5 4' : 'none'});
  svgText(svg, x + 24, y, label);
}

function drawExperimentPlots(elements, data, fitResult, config) {
  const {points, truth} = data;
  const {profile, residual, coverage, ellipse} = elements;
  const width = window.matchMedia('(max-width: 540px)').matches ? 385 : 680;
  const plot = {left: 58, right: width - 26, top: 61, bottom: 232};
  const azimuth = [-90, -45, 0, 45, 90];
  const angleTick = value => signedTick(value, 0) + '°';
  const magnitude = Math.max(2, ...points.map(point => Math.abs(point.d)), Math.hypot(...truth.slice(0, 2)),
    fitResult ? Math.hypot(...fitResult.v.slice(0, 2)) : 0);
  const speedStep = Math.ceil(magnitude / 2 * 2) / 2;
  resetPlot(profile, width, 328, '径向速度拟合');
  const speed = drawAxes(profile, plot, azimuth, ticksAround(0, speedStep), '方位角（°）', '径向速度（m/s）', angleTick, v => signedTick(v, 2));
  for (const [velocity, color, dashed] of [[truth, colors.truth, true], [fitResult?.v, colors.estimate, false]]) {
    if (!velocity) continue;
    const samples = Array.from({length: 181}, (_, index) => {
      const angle = index - 90;
      return [speed.x(angle), speed.y(-velocity[0] * Math.sin(rad(angle)) - velocity[1] * Math.cos(rad(angle)))];
    });
    curve(profile, samples, color, {'stroke-dasharray': dashed ? '6 4' : 'none'});
  }
  plotPoints(profile, points, p => speed.x(p.theta), p => speed.y(p.d),
    p => fitResult && Math.abs(res(p, fitResult.v)) > config.gate);
  dotLegend(profile, 56, 293, colors.static, '静态点');
  dotLegend(profile, 145, 293, colors.dynamic, '动态点');
  strokeLegend(profile, 52, 313, colors.truth, '真值切片', true);
  strokeLegend(profile, 151, 313, colors.estimate, '估计切片', false);

  resetPlot(residual, width, 325, '标准化残差分布');
  if (fitResult) {
    const step = Math.ceil(Math.max(config.gate, ...points.map(p => Math.abs(res(p, fitResult.v)))) / 2);
    const r = drawAxes(residual, plot, azimuth, ticksAround(0, step), '方位角（°）', '标准化残差（无量纲）', angleTick, v => signedTick(v, 1));
    for (const gate of [-config.gate, config.gate]) {
      svgLine(residual, plot.left, r.y(gate), plot.right, r.y(gate), colors.dynamic, {'stroke-dasharray': '6 4'});
    }
    plotPoints(residual, points, p => r.x(p.theta), p => r.y(res(p, fitResult.v)),
      p => Math.abs(res(p, fitResult.v)) > config.gate);
    dotLegend(residual, 56, 295, colors.static, '静态点');
    dotLegend(residual, 145, 295, colors.dynamic, '动态点');
    strokeLegend(residual, 54, 314, colors.dynamic, `门限 ±${config.gate}`, true);
  } else {
    svgText(residual, width / 2, 151, '所选方法没有可用解，无法计算残差。', {'text-anchor': 'middle'});
  }

  resetPlot(coverage, width, 313, '观测方向覆盖');
  const angles = drawAxes(coverage, plot, azimuth, [-45, -22.5, 0, 22.5, 45], '方位角（°）', '俯仰角（°）', angleTick, v => signedTick(v, 1));
  plotPoints(coverage, points, p => angles.x(p.theta), p => angles.y(p.eps));
  dotLegend(coverage, 56, 295, colors.static, '静态点');
  dotLegend(coverage, 145, 295, colors.dynamic, '动态点');

  resetPlot(ellipse, width, 370, '水平速度 95% 条件椭圆');
  if (!fitResult) {
    svgText(ellipse, width / 2, 164, '秩不足或无有效共识，无法绘制椭圆。', {'text-anchor': 'middle'});
    return;
  }
  const covariance = fitResult.cov.slice(0, 2).map(row => row.slice(0, 2));
  const axes = eigen(covariance);
  const radius = axes.map(axis => Math.sqrt(Math.max(0, 5.991 * axis.value)));
  const [vx, vy] = fitResult.v;
  const extent = Math.max(.02, ...radius, Math.abs(truth[0] - vx), Math.abs(truth[1] - vy));
  const quantum = 10 ** Math.floor(Math.log10(extent / 2));
  const spacing = Math.ceil(extent * .56 / quantum) * quantum;
  const side = 220;
  const square = {left: (width - side) / 2 + 12, right: (width + side) / 2 + 12, top: 61, bottom: 61 + side};
  const position = drawAxes(ellipse, square, ticksAround(vx, spacing), ticksAround(vy, spacing),
    '侧向 vₓ（m/s）', '前向 vᵧ（m/s）', v => signedTick(v, 3), v => signedTick(v, 3));
  const boundary = Array.from({length: 181}, (_, index) => {
    const phase = index * Math.PI / 90;
    const x = vx + radius[0] * Math.cos(phase) * axes[0].vector[0] + radius[1] * Math.sin(phase) * axes[1].vector[0];
    const y = vy + radius[0] * Math.cos(phase) * axes[0].vector[1] + radius[1] * Math.sin(phase) * axes[1].vector[1];
    return [position.x(x), position.y(y)];
  });
  curve(ellipse, boundary, colors.estimate, {fill: colors.ellipse});
  svgAdd(ellipse, 'circle', {cx: position.x(truth[0]), cy: position.y(truth[1]), r: 5, fill: colors.truth});
  svgAdd(ellipse, 'circle', {cx: position.x(vx), cy: position.y(vy), r: 3, fill: '#fffefa', stroke: colors.estimate, 'stroke-width': 2});
  dotLegend(ellipse, 58, 347, colors.truth, '真实水平速度');
  dotLegend(ellipse, 186, 347, colors.estimate, '估计中心');
}

function setupReading() {
  const toggle = document.getElementById('chapterToggle');
  const toc = document.getElementById('lessonToc');
  const progress = document.getElementById('readingProgress');
  const article = document.getElementById('lesson-content');
  const narrow = window.matchMedia('(max-width: 950px)');
  const setOpen = open => {
    toc.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '收起本课目录' : '展开本课目录';
  };
  toggle.hidden = false;
  setOpen(!narrow.matches);
  narrow.addEventListener('change', () => setOpen(!narrow.matches));
  toggle.addEventListener('click', () => setOpen(toc.hidden));
  toc.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || !narrow.matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const heading = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (!heading) return;
    setOpen(false);
    // The browser updates the hash and scrolls after the collapsed menu is laid out.
    if (event.detail === 0) toggle.focus({preventScroll: true});
  });

  function updateReading() {
    const rect = article.getBoundingClientRect();
    const articleStart = rect.top + window.scrollY;
    const scrollLength = Math.max(1, rect.height - window.innerHeight + 34);
    progress.value = Math.max(0, Math.min(100, 100 * (window.scrollY - articleStart + 24) / scrollLength));
    const sections = [...article.querySelectorAll(':scope > section')];
    const activationLine = narrow.matches ? 120 : 105;
    const current = sections.filter(section => section.getBoundingClientRect().top <= activationLine).at(-1) ?? sections[0];
    for (const link of toc.querySelectorAll('a')) {
      if (link.hash === `#${current.id}`) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  let pending = false;
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; updateReading(); });
  };
  window.addEventListener('scroll', schedule, {passive: true});
  window.addEventListener('resize', schedule);
  window.addEventListener('hashchange', schedule);
  new ResizeObserver(schedule).observe(article);
  updateReading();
}

function init() {
  const byId = id => document.getElementById(id);
  for (const element of document.querySelectorAll('[data-tex]')) {
    element.replaceWith(mathBlock(element.dataset.tex, element.textContent));
  }
  setupReading();
  const elements = Object.fromEntries(['profile', 'residual', 'coverage', 'ellipse'].map(id => [id, byId(id)]));
  const fields = ['dim', 'az', 'el', 'dyn', 'noise', 'gate', 'alias'];
  const methods = byId('method');
  let config, data, estimates;

  function draw() {
    const {points, truth} = data;
    const selectedMethod = methods.value;
    const chosen = estimates[selectedMethod];
    drawExperimentPlots(elements, data, chosen, config);

    const rows = byId('results');
    rows.replaceChildren();
    for (const [name, fitted] of Object.entries(estimates)) {
      const row = document.createElement('tr');
      row.classList.toggle('is-method', name === selectedMethod);
      const rate = (dynamic, keep) => {
        const subset = points.filter(point => point.dynamic === dynamic);
        return subset.length ? `${(100 * subset.filter(p => (Math.abs(res(p, fitted.v)) <= config.gate) === keep).length / subset.length).toFixed(0)}%` : '—';
      };
      const values = [name, fitted ? fitted.v.map(v => v.toFixed(3)).join(', ') : '不可解',
        fitted ? Math.hypot(...fitted.v.map((v, i) => v - truth[i])).toFixed(3) : '—',
        fitted ? fitted.condition.toFixed(2) : '—', fitted ? `${rate(false, true)} / ${rate(true, false)}` : '—'];
      values.forEach((value, i) => {
        const cell = document.createElement(i ? 'td' : 'th');
        if (!i) cell.scope = 'row';
        cell.textContent = value;
        row.append(cell);
      });
      rows.append(row);
    }
    const message = byId('labConclusion');
    if (!chosen) {
      byId('stats').textContent = `真值 (${truth.join(', ')}) m/s · ${selectedMethod} 当前不可解`;
      message.textContent = config.dim === 3 && config.el === 0
        ? '所有方向的俯仰都是 0°，观测方程没有垂直分量。将维度改为二维，或增大俯仰半视场，再比较结果。'
        : '当前观测几何或内点支持不足。先检查角度覆盖，再尝试降低动态点比例、关闭折叠，或者切换方法。';
      return;
    }
    const error = Math.hypot(...chosen.v.map((v, i) => v - truth[i]));
    const rmse = Math.sqrt(points.reduce((sum, p) => sum + (p.d + dot(p.u, chosen.v)) ** 2, 0) / points.length);
    byId('stats').textContent = `${selectedMethod} · 真值 (${truth.join(', ')}) m/s · 估计 (${chosen.v.map(v => v.toFixed(3)).join(', ')}) m/s · 误差 ${error.toFixed(3)} m/s`;
    message.textContent = `全体观测的径向残差 RMSE 为 ${rmse.toFixed(3)} m/s，条件数为 ${chosen.condition.toFixed(2)}。`
      + (config.alias > 0 ? '当前启用了速度折叠。折叠点会偏离原模型，可关闭折叠做同条件比较。'
        : config.az <= 12 ? '视线集中在前方，侧向约束弱。对照角度覆盖图与椭圆宽度，再比较横向速度误差。'
        : '比较两类点在门限内外的分布。可以保持观测不变，切换 LS 和 RANSAC，观察全点残差和速度误差是否同向变化。');
  }

  function compute() {
    config = Object.fromEntries(fields.map(key => [key, Number(byId(key).value)]));
    for (const key of fields) {
      const output = byId(`${key}V`);
      if (output) output.textContent = key === 'dyn' ? `${Math.round(config[key] * 100)}%` : String(config[key]);
    }
    byId('el').disabled = config.dim === 2;
    data = simulate(config);
    estimates = estimate(data.points, config.gate);
    byId('mcResult').textContent = '参数变化后请重新运行统计试验。';
    draw();
  }
  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; compute(); });
  };
  for (const key of fields) byId(key).addEventListener('input', queue);
  methods.addEventListener('change', draw);
  window.matchMedia('(max-width: 540px)').addEventListener('change', draw);
  byId('mc').addEventListener('click', () => {
    byId('mcResult').textContent = monte(config).map(result => {
      const label = result.contam ? '30%动态' : '纯静态';
      return `${label}：${result.count ? `覆盖率 ${(100 * result.coverage).toFixed(1)}%，水平RMSE ${result.rmse.toFixed(3)}m/s` : '秩不足'}`;
    }).join('；');
  });
  byId('download').addEventListener('click', () => {
    const header = 'ux,uy,uz,doppler_mps,sigma_mps,synthetic_dynamic,az_deg,el_deg\n';
    const values = data.points.map(p => [p.u[0], p.u[1], p.u[2] ?? 0, p.d, p.sigma, +p.dynamic, p.theta, p.eps].join(','));
    const url = URL.createObjectURL(new Blob([header + values.join('\n')], {type: 'text/csv'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'synthetic_ego_velocity.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  compute();
}

if (typeof document !== 'undefined') init();
