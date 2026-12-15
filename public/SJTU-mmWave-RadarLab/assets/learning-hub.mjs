import {plotPower} from './charts.mjs';
import {mathBlock} from './math-render.mjs';
const KEY='radarlab-learning-v1';
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
export function caCfar(power,index,training=8,guard=2,pfa=.001){
 if(!(pfa>0&&pfa<1)||training<1||guard<0||index-training-guard<0||index+training+guard>=power.length)return null;
 let sum=0;for(let j=guard+1;j<=guard+training;j++)sum+=power[index-j]+power[index+j];
 const N=training*2,alpha=N*(Math.pow(pfa,-1/N)-1),threshold=alpha*sum/N;
 return {mean:sum/N,alpha,threshold,detected:power[index]>threshold};
}
export function aoaPhase(degrees,spacing=.5){return 2*Math.PI*spacing*Math.sin(degrees*Math.PI/180)}
export function setupLearningHub(){
 let state={};try{state=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{}
 state.done=state.done||{};state.review=state.review||{};state.terms=state.terms||{};
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state));return true}catch{document.getElementById('hubStatus').textContent='本地保存失败，请检查浏览器存储。';return false}};
 const root=document.getElementById('radarCourseGrid'),quiz=document.getElementById('hubQuiz'),search=document.getElementById('hubSearch'),results=document.getElementById('hubResults');
 let chapters=[],ai=[],papers=[],active=0;
 function refresh(){document.getElementById('hubRadarProgress').textContent=Object.values(state.done).filter(Boolean).length+' / 14';let a={};try{a=JSON.parse(localStorage.getItem('radarlab-ai-course-chapters-v1')||'{}')}catch{}document.getElementById('hubAIProgress').textContent=Object.values(a||{}).filter(Boolean).length+' / 16';document.getElementById('hubTermProgress').textContent=Object.values(state.terms).filter(Boolean).length+' / '+document.querySelectorAll('[data-glossary-term]').length;document.getElementById('hubReviewCount').textContent=Object.values(state.review).filter(x=>x===false).length+' 道';const next=chapters.find(c=>!state.done[c.n]);document.getElementById('hubNext').textContent=next?'建议继续：第 '+next.n+' 章 · '+next.title:'雷达课程已全部标记完成';}
 function navigate(tab,id){location.hash=tab;setTimeout(()=>{const target=id&&document.getElementById(id);if(target){const d=target.querySelector('details');if(d)d.open=true;target.scrollIntoView({block:'start',behavior:'smooth'});}},80);}
 function renderCourse(){root.replaceChildren();for(const c of chapters){const card=el('article',undefined,'card ai-course-chapter');card.id='radar-chapter-'+c.n;card.append(el('span','第 '+c.n+' 章','tag'),el('h3',c.title),el('p',c.goal));const d=el('details');d.append(el('summary','学习讲义、例题与实验'));for(const [name,value] of [['核心知识',c.topics],['关键公式',c.formula],['计算与应用示例',c.example],['实际练习',c.practice],['自测题',c.question]]){d.append(el('h4',name));if(name==='关键公式'&&c.latex?.length){for(const formula of c.latex)d.append(mathBlock(formula));d.append(el('p',c.symbols||value,'formula-symbols'));}else d.append(el('p',value));}const a=el('details');a.append(el('summary','查看参考答案'),el('p',c.answer));d.append(a);card.append(d);const label=el('label'),box=el('input');box.type='checkbox';box.checked=!!state.done[c.n];box.addEventListener('change',()=>{state.done[c.n]=box.checked;save();refresh()});label.append(box,document.createTextNode(' 已掌握本章'));card.append(label);root.append(card)}refresh();}
 function allQuiz(){return [...chapters.map(c=>({id:'radar-'+c.n,title:c.title,q:c.question,a:c.answer})),...ai.filter(c=>c.answer).map(c=>({id:'ai-'+c.n,title:c.title,q:c.exercise,a:c.answer}))]}
 let reviewOnly=false;
 function renderQuiz(){let list=allQuiz().filter(x=>!reviewOnly||state.review[x.id]===false);quiz.replaceChildren();if(!list.length){quiz.append(el('p','暂无待复习题目。'));return}active=((active%list.length)+list.length)%list.length;const q=list[active];quiz.append(el('p',(active+1)+' / '+list.length+' · '+q.title,'hint'),el('h3',q.q));const input=el('textarea');input.rows=3;input.placeholder='先用自己的话作答（不上传）';quiz.append(input);const answer=el('details');answer.append(el('summary','查看参考答案'),el('p',q.a));quiz.append(answer);const row=el('div',undefined,'links');for(const [title,fn]of [['上一题',()=>{active--;renderQuiz()}],['掌握',()=>{state.review[q.id]=true;save();refresh();if(!reviewOnly)active++;renderQuiz()}],['待复习',()=>{state.review[q.id]=false;save();refresh();active++;renderQuiz()}],['下一题',()=>{active++;renderQuiz()}]]){const b=el('button',title,'btn');b.type='button';b.onclick=fn;row.append(b)}quiz.append(row);}
 document.getElementById('hubReviewOnly').onchange=e=>{reviewOnly=e.target.checked;active=0;renderQuiz()};
 document.querySelectorAll('[data-glossary-term]').forEach((term,i)=>{const key=term.querySelector('b').textContent;term.id='glossary-term-'+i;const label=el('label'),box=el('input');box.type='checkbox';box.checked=!!state.terms[key];box.onchange=()=>{state.terms[key]=box.checked;save();refresh()};label.append(box,document.createTextNode(' 已掌握'));term.append(label)});
 function find(){const q=search.value.trim().toLowerCase();results.replaceChildren();if(!q)return;const items=[...chapters.map(c=>({title:c.title,body:JSON.stringify(c),tab:'radarcourse',id:'radar-chapter-'+c.n})),...ai.map(c=>({title:'西瓜书 · '+c.title,body:JSON.stringify(c),tab:'ai',id:'ai-chapter-'+c.n})),...papers.map(p=>({title:p.title,body:JSON.stringify(p),tab:p.id?.startsWith('ai-')?'ai':'papers',id:p.id?.startsWith('ai-')?'aiPaperSearch':'paperSearch',paperTitle:p.title})),...Array.from(document.querySelectorAll('[data-glossary-term]')).map(t=>({title:t.querySelector('b').textContent,body:t.textContent,tab:'glossary',id:t.id}))];const hits=items.filter(x=>(x.title+' '+x.body).toLowerCase().includes(q));results.append(el('p','找到 '+hits.length+' 项，显示前 25 项','hint'));for(const hit of hits.slice(0,25)){const b=el('button',hit.title,'btn');b.type='button';b.onclick=()=>{if(hit.tab==='glossary'){document.getElementById('glossarySearch').value='';document.getElementById('glossaryCategory').value='';document.getElementById('glossarySearch').dispatchEvent(new Event('input'))}if(hit.paperTitle){const input=document.getElementById(hit.id);input.value=hit.paperTitle;input.dispatchEvent(new Event('input'))}if(hit.tab==='ai'&&!hit.paperTitle){document.getElementById('aiCourseSearch').value='';document.getElementById('aiCourseFilter').value='all';document.getElementById('aiCourseSearch').dispatchEvent(new Event('input'))}navigate(hit.tab,hit.id)};results.append(b)}}
 search.addEventListener('input',find);
 document.getElementById('hubContinue').onclick=()=>{const next=chapters.find(c=>!state.done[c.n]);navigate('radarcourse',next?'radar-chapter-'+next.n:null)};
 document.addEventListener('change',e=>{if(e.target.matches('[data-ai-chapter]'))setTimeout(refresh,0)});
 const get=async p=>{const r=await fetch('./data/'+p);if(!r.ok)throw Error(p);return r.json()};
 get('radar-course.json').then(d=>{chapters=d.chapters;renderCourse();renderQuiz();find()}).catch(()=>{root.textContent='雷达课程读取失败，请刷新。'});
 get('ai-course.json').then(d=>{ai=d.chapters;renderQuiz();find()}).catch(()=>{});
 Promise.all([get('core-papers.json'),get('rf-reading.json'),get('ai-reading.json')]).then(([c,r,a])=>{papers=[...(Array.isArray(c)?c:c.papers||[]),...(r.papers||[]),...(a.papers||[])];find()}).catch(()=>{});
 refresh();
 const angle=document.getElementById('hubAngle'),spacing=document.getElementById('hubSpacing'),pfa=document.getElementById('hubPfa'),amp=document.getElementById('hubAmp');
 function drawAoA(){const a=+angle.value,d=+spacing.value,phi=aoaPhase(a,d),wrapped=Math.atan2(Math.sin(phi),Math.cos(phi));document.getElementById('hubAoaOut').textContent='角度 '+a+'° · 阵元间距 '+d.toFixed(2)+'λ · 理论相位差 '+phi.toFixed(3)+' rad · 主值 '+wrapped.toFixed(3)+' rad'+(d>.5?' · 注意：整个视场可能出现空间混叠':'');}
 function drawCfar(){
   const values=Array.from({length:65},(_,i)=>.4+((i*37%23)/23)*1.6+(i>=40?1.5:0));
   values[32]=+amp.value;
   values[49]+=8;
   const p=10**(+pfa.value);
   const estimates=values.map((_,i)=>caCfar(values,i,8,2,p));
   const r=estimates[32];
   plotPower(values,estimates.map(e=>e?.threshold??null));
   document.getElementById('hubCfarOut').textContent =
     '参考均值 '+r.mean.toFixed(2)+' × 系数 '+r.alpha.toFixed(2)+' ≈ 门限 '+r.threshold.toFixed(2)
     +'。CUT 功率 '+values[32].toFixed(2)+(r.detected?' 超过门限，检测到候选目标。':' 未超过门限。')
     +'log₁₀(Pfa) = '+pfa.value+'，Pfa = '+p.toExponential(1)+'。';
 }
 matchMedia('(max-width: 600px)').addEventListener('change',drawCfar);

 [angle,spacing].forEach(x=>x.addEventListener('input',drawAoA));[pfa,amp].forEach(x=>x.addEventListener('input',drawCfar));drawAoA();drawCfar();
}
