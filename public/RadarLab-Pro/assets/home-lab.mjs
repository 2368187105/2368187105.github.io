import {virtualLabs} from './virtual-labs.mjs?v=2';
import {drawMap} from './rd-plot.mjs';
import {previewPlot} from './preview-plot.mjs';
import {setupResume} from './lab-book.mjs?v=2';
setupResume();
const root = document.getElementById('homeLab');
const frame = root.querySelector('iframe');
const tabs = root.querySelector('.vl-tabs');
const link = root.querySelector('.vl-go');
const result = root.querySelector('.vl-out');
const side = document.querySelector('.vl-nav');
const charts = {
  rd:['距离 × 速度','横轴 m · 纵轴 m/s'],
  range:['距离谱','归一化幅度'],
  speed:['速度谱','A 车','B 车'],
  angle:['方位角谱','响应','真实方位'],
  cfar:['检测门限','回波','CFAR 门限'],
  multipath:['等效距离','直达','反射'],
  breath:['胸口位移','还原','设定'],
  mapping:['定位误差','配准','里程计']
};
const insight=root.querySelector('.vl-insight'),fold=root.querySelector('.vl-fold');
const head=insight.querySelector('.vl-charthead'),spark=insight.querySelector('.vl-spark');
const step=insight.querySelector('.vl-step');
const wide=matchMedia('(min-width: 1000px) and (min-height: 740px)');
let prefer;
try {prefer=localStorage.getItem('radarlab-pro-graph')} catch {}
let expanded=prefer?prefer==='open':wide.matches;
function layout(){
  insight.hidden=!expanded||fold.hidden;
  fold.setAttribute('aria-expanded',String(!insight.hidden));
  fold.textContent=expanded?'收起图解':'查看图解';
}
fold.onclick=()=>{
  expanded=!expanded; layout();
  prefer=expanded?'open':'closed';
  try{localStorage.setItem('radarlab-pro-graph',prefer)} catch {}
  if(expanded)drawCurve();
};
wide.addEventListener('change',()=>{
  if(!prefer){expanded=wide.matches;layout();drawCurve()}
});
step.onclick=()=>frame.contentWindow.postMessage({type:'lab-step',id:current.id},location.origin);
let curve,paint;
function drawCurve(){
  cancelAnimationFrame(paint);
  if(!curve||!expanded)return;
  paint=requestAnimationFrame(()=>{
    if(!curve)return;
    const [title,...labels]=charts[current.id];
    head.querySelector('strong').textContent=title;
    head.querySelector('span').replaceChildren(...labels.map(label=>{
      const tag=document.createElement('b');tag.textContent=label;return tag;
    }));
    if(current.id==='rd'){
      const c=document.createElement('canvas');
      c.setAttribute('role','img');c.setAttribute('aria-label','距离多普勒热力图');
      spark.replaceChildren(c);drawMap(c,curve.plot,{mini:true});
    }else spark.innerHTML=previewPlot(current.id,curve.plot);
    const msg=curve.why||'';
    insight.querySelector('p').textContent=msg;
    step.textContent=curve.step+' →';
  });
}
let current;
new ResizeObserver(()=>{
  if(current?.id==='rd'&&curve?.plot&&spark.firstElementChild&&expanded)
    drawMap(spark.firstElementChild,curve.plot,{mini:true});
}).observe(spark);
// Both doorways open the scene and settings currently on screen.
function destination(href, title) {
  for(const a of [link,side]) {a.href=href; a.dataset.visit=title}
}
const pick = id => virtualLabs.find(lab => lab.id === id) || virtualLabs.find(l=>l.id==='rd');
function select(lab) {
  current = lab;
  curve=null; spark.replaceChildren();
  insight.querySelector('p').textContent='';step.textContent='';
  for(const btn of tabs.children) btn.setAttribute('aria-pressed',String(btn.dataset.lab===lab.id));
  root.querySelector('h2').textContent = lab.question;
  root.querySelector('.vl-hint').textContent = lab.hint;
  root.querySelector('.vl-num').textContent = '0'+(virtualLabs.indexOf(lab)+1)+' / '+String(virtualLabs.length).padStart(2,'0');
  destination('./lab/#'+lab.id,lab.title);
  link.querySelector('span').textContent = '进入'+lab.short+'实验';
  result.textContent = '';
  frame.title = lab.title+' · '+lab.hint;
  const initial=new URL('./lab/?preview=1&rev=3',document.baseURI);
  if (!frame.hasAttribute('src')) {
    try {
      const settings=new URLSearchParams(sessionStorage.getItem('pro-home-last')||'');
      if (settings.get('from')===lab.id) {
        for(const [k,v] of settings) if (/^[A-Za-z]\w{0,26}$/.test(k) && k!=='preview' && v.length<=24) initial.searchParams.set(k,v);
      }
    } catch {}
    initial.hash=lab.id;
    frame.src=initial.href;
  } else {
    const next=new URL(frame.src);
    next.hash=lab.id;
    frame.contentWindow.location.replace(next.href);
  }
}
for (const lab of virtualLabs) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.lab = lab.id;
  btn.setAttribute('aria-label',lab.title);
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+lab.icon+'"/></svg><span>'+lab.title+'</span><b>'+lab.short+'</b>';
  btn.onclick = () => {
    if (lab===current) return;
    try { sessionStorage.setItem('pro-home-lab',lab.id) } catch {}
    select(lab);
  };
  tabs.append(btn);
}
window.addEventListener('message', e => {
  if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
  const msg=e.data;
  if (msg?.type !== 'radarlab-preview' || msg.id !== current?.id || !msg.params) return;
  const q=new URLSearchParams({from:current.id});
  for (const [k,v] of Object.entries(msg.params)) {
    if (/^[A-Za-z]\w{0,26}$/.test(k) && (Number.isFinite(v) || v==='hann' || v==='rect')) q.set(k,v);
  }
  destination('./lab/?'+q+'#'+current.id,current.title);
  try {sessionStorage.setItem('pro-home-last',q.toString())} catch {}
  result.textContent = msg.caption;
  curve=msg.curve;
  fold.hidden=!curve?.plot;
  layout(); drawCurve();
});
let previous;
try {previous=sessionStorage.getItem('pro-home-lab')} catch {}
select(pick(previous));
// Suspend offscreen animation when the desk is hidden by search or a different tool.
const sendVisibility=()=>frame.contentWindow.postMessage({type:'lab-visibility',show:visible},location.origin);
let visible=true;
frame.addEventListener('load',sendVisibility);
new IntersectionObserver(([entry]) => {
  visible=entry.isIntersecting;
  sendVisibility();
}).observe(frame);
