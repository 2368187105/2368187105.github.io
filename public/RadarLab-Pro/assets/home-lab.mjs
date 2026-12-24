import {virtualLabs} from './virtual-labs.mjs';
const root = document.getElementById('homeLab');
const frame = root.querySelector('iframe');
const tabs = root.querySelector('.vl-tabs');
const link = root.querySelector('.vl-go');
const result = root.querySelector('.vl-out');
const side = document.querySelector('.vl-nav');
let current;
// Both doorways open the scene and settings currently on screen.
function destination(href, title) {
  for(const a of [link,side]) {a.href=href; a.dataset.visit=title}
}
const pick = id => virtualLabs.find(lab => lab.id === id) || virtualLabs[1];
function select(lab) {
  current = lab;
  for(const btn of tabs.children) btn.setAttribute('aria-pressed',String(btn.dataset.lab===lab.id));
  root.querySelector('h2').textContent = lab.question;
  root.querySelector('.vl-hint').textContent = lab.hint;
  root.querySelector('.vl-num').textContent = '0'+(virtualLabs.indexOf(lab)+1)+' / 07';
  destination('./lab/#'+lab.id,lab.title);
  link.querySelector('span').textContent = '进入'+lab.short+'实验';
  result.textContent = '';
  frame.title = lab.title+' · '+lab.hint;
  const initial=new URL('./lab/?preview=1',document.baseURI);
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
