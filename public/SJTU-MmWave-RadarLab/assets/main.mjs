import {createStore} from './store.mjs';
import {setupPapers} from './papers.mjs';
import {loadLatestFeed} from './feed.mjs';
import {setupExperiments} from './experiments.mjs';
import {setupTeaching} from './teaching.mjs';
import {setupEgo} from './ego-motion.mjs';
import {setupAILearning} from './ai-learning.mjs';
const status=document.getElementById('workspaceStatus');
export function announce(message){status.hidden=false;status.textContent=message;}
let storage;try{storage=window.localStorage;}catch{storage={getItem(){throw Error();},setItem(){throw Error();}};}
const store=createStore(storage,announce);
const nav=[...document.querySelectorAll('.nav button')],sections=[...document.querySelectorAll('.section')];
function activate(id){if(id==='deep')id='radarcourse';if(!sections.some(s=>s.id===id))id='overview';nav.forEach(b=>{const active=b.dataset.tab===id;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});sections.forEach(s=>s.classList.toggle('active',s.id===id));}
nav.forEach(b=>b.addEventListener('click',()=>{location.hash=b.dataset.tab;activate(b.dataset.tab);window.scrollTo({top:0,behavior:'smooth'});}));
window.addEventListener('hashchange',()=>{if(location.hash!=='#main')activate(location.hash.slice(1));});activate(location.hash.slice(1));
function refresh(){const s=store.get(),ids=new Set();document.querySelectorAll('.paper[data-id]').forEach(c=>{const id=c.dataset.id;ids.add(id);const b=c.querySelector('.readbtn'),done=!!s.read[id];b.classList.toggle('done',done);b.textContent=done?'已读 ✓':'标记已读';b.setAttribute('aria-pressed',String(done));});document.getElementById('readCount').textContent=[...ids].filter(id=>s.read[id]).length+' / '+ids.size;document.querySelectorAll('[data-step]').forEach(b=>b.checked=!!s.steps[b.dataset.step]);}
document.getElementById('papers').addEventListener('click',e=>{const b=e.target.closest('.readbtn');if(!b)return;const id=b.closest('.paper').dataset.id;if(store.update(s=>s.read[id]=!s.read[id])){refresh();papers.filter();}});
document.querySelectorAll('[data-step]').forEach(b=>b.addEventListener('change',()=>{store.update(s=>s.steps[b.dataset.step]=b.checked);refresh();}));
const papers=setupPapers(store,refresh,announce);
setupExperiments(store,announce,()=>papers.reload());
setupTeaching();
setupEgo();
setupAILearning();
loadLatestFeed();refresh();
