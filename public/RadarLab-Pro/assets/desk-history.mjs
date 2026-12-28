const key='radarlab-pro-desk-history-v1';
const known = item => item && typeof item.title==='string' && typeof item.href==='string'
  && item.title.length<=240 && item.href.length<=420
  && /^(?:\.\/(?:pipeline|fmcw)\/|#bench\/cloud\?lab=(?:walk|pair)|#[\w/-]+|(?:\.\/lessons\/[\w-]+\.html|\?lesson=[\w-]+)(?:#[\w-]+)?|\.\/lab\/(?:\?[A-Za-z0-9.&=_-]{1,240})?#(?:range|speed|angle|cfar|multipath|breath|mapping|rd)|https:\/\/[^\s]+)$/.test(item.href);
function readVisits(){
  try{return JSON.parse(localStorage.getItem(key)||'[]').filter(known).slice(0,4)}catch{return []}
}
function storeVisits(items){
  try{localStorage.setItem(key,JSON.stringify(items))}catch{}
}
const pageKey = href => href.startsWith('?lesson=') ? './lessons/'+href.slice(8).split('#')[0]+'.html' : href.split('#')[0];
function updated(visits, v){
  const page=pageKey(v.href);
  const samePage=x=>page.startsWith('./lab/')
    ? x.href.startsWith('./lab/') && x.href.split('#')[1]===v.href.split('#')[1]
    : page.startsWith('./lessons/') && pageKey(x.href)===page;
  return [v,...visits.filter(x=>x.href!==v.href && !samePage(x))].slice(0,4);
}
export function rememberReading(current) {
  const page=globalThis.__labTopic || location.pathname.match(/\/lessons\/([\w-]+)\.html$/)?.[1];
  if(!page || !current)return;
  const title=document.querySelector('article h1')?.firstChild?.textContent.trim();
  const item={title:title+' · '+current.label,href:'./lessons/'+page+'.html'+current.link.hash};
  if(known(item))storeVisits(updated(readVisits(),item));
}
export function setupDeskHistory(){
  const root=document.getElementById('deskVisits');
  const recent=document.getElementById('deskRecent');
  const toggle=document.getElementById('deskContinue'),panel=document.getElementById('deskActivity');
  function expand(open){
    panel.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
  }
  toggle.onclick=()=>expand(panel.hidden);
  window.addEventListener('hashchange',()=>expand(false));
  panel.addEventListener('keydown',e=>{
    if(e.key==='Escape'){expand(false);toggle.focus()}
  });
  let visits=readVisits();
  function draw(){
    recent.hidden=root.hidden=!visits.length;
    root.querySelector('div').replaceChildren(...visits.map(v=>{
      const a=document.createElement('a');
      a.textContent=v.title;a.title=v.title;a.href=v.href;a.dataset.visit=v.title;
      a.setAttribute('aria-label','重新打开 '+v.title);
      if(v.href.startsWith('https:')){a.target='_blank';a.rel='noopener noreferrer'}
      return a;
    }));
    recent.querySelector('a')?.remove();
    const latest=root.querySelector('a');
    if(latest)recent.append(latest.cloneNode(true));
  }
  function save(){
    storeVisits(visits);
    requestAnimationFrame(draw);
  }
  function visit(v){
    if(!known(v))return;
    visits=updated(visits,{title:v.title,href:v.href});
    save();
  }
  draw();
  document.addEventListener('deskvisit',e=>visit(e.detail));
  document.addEventListener('click',e=>{
    const link=e.target.closest('a[data-visit],.deep-card,.lab-nav a,.map-card');
    if(!link)return;
    const title=link.dataset.visit||link.querySelector('h3')?.textContent||link.textContent.trim();
    const href=link.getAttribute('href');
    visit({title,href});
  });
  root.querySelector('button').onclick=()=>{visits=[];save();toggle.focus()};
  document.getElementById('deskRestore').onclick=()=>{
    location.hash='teaching/range';
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const trigger=document.getElementById('labToggle');
      if(trigger.getAttribute('aria-expanded')!=='true')trigger.click();
      const paste=document.getElementById('labPaste');
      paste.focus({preventScroll:true});
      paste.scrollIntoView({block:'center',behavior:'instant'});
    }));
  };
  const sync=()=>{visits=readVisits();draw()};
  window.addEventListener('pageshow',sync);
  window.addEventListener('storage',e=>{if(!e.key||e.key===key)sync()});
}
