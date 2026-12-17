import {mathBlock} from './math-render.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const sigmoid=x=>1/(1+Math.exp(-Math.max(-30,Math.min(30,x))));
function rng(seed){let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
function normal(random){const u=Math.max(random(),1e-9),v=random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
function shuffle(items,random){for(let i=items.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[items[i],items[j]]=[items[j],items[i]];}return items;}
export function trainRadarToyMLP({noise=.18,samples=600,epochs=240,seed=42}={}){
  const random=rng(seed+Math.round(noise*10000)+samples),data=[];
  const perClass=Math.max(40,Math.floor(samples/2));
  for(let label=0;label<2;label++)for(let i=0;i<perClass;i++){
    const amplitude=clamp((label === 1 ? 0.55 : 0.68)+normal(random)*noise);
    const stability=clamp((label === 1 ? 0.76 : 0.31)+normal(random)*noise*.88);
    data.push({x:[amplitude,stability],y:label});
  }
  shuffle(data,random);
  const split=Math.floor(data.length*.8),train=data.slice(0,split),test=data.slice(split);
  const hidden=8,W1=Array.from({length:hidden},()=>[normal(random)*.45,normal(random)*.45]),b1=Array(hidden).fill(0);
  const W2=Array.from({length:hidden},()=>normal(random)*.35);let b2=0;
  const learningRate=.12,history=[];
  function forward(x){
    const h=W1.map((w,j)=>Math.tanh(w[0]*x[0]+w[1]*x[1]+b1[j]));
    const p=sigmoid(h.reduce((s,v,j)=>s+v*W2[j],b2));
    return{h,p};
  }
  for(let epoch=0;epoch<epochs;epoch++){
    const gW1=Array.from({length:hidden},()=>[0,0]),gb1=Array(hidden).fill(0),gW2=Array(hidden).fill(0);let gb2=0,loss=0;
    for(const sample of train){
      const {h,p}=forward(sample.x),d2=p-sample.y;
      loss+=-(sample.y*Math.log(Math.max(p,1e-9))+(1-sample.y)*Math.log(Math.max(1-p,1e-9)));
      gb2+=d2;
      for(let j=0;j<hidden;j++){
        gW2[j]+=d2*h[j];
        const d1=d2*W2[j]*(1-h[j]*h[j]);
        gb1[j]+=d1;gW1[j][0]+=d1*sample.x[0];gW1[j][1]+=d1*sample.x[1];
      }
    }
    const n=train.length;
    b2-=learningRate*gb2/n;
    for(let j=0;j<hidden;j++){
      W2[j]-=learningRate*gW2[j]/n;b1[j]-=learningRate*gb1[j]/n;
      W1[j][0]-=learningRate*gW1[j][0]/n;W1[j][1]-=learningRate*gW1[j][1]/n;
    }
    if(epoch%4===0||epoch===epochs-1)history.push(loss/n);
  }
  const predict=x=>forward(x).p;
  const accuracy=list=>list.filter(s=>(predict(s.x)>=.5?1:0)===s.y).length/Math.max(1,list.length);
  const baselineAccuracy=test.filter(s=>((s.x[0]<.615)?1:0)===s.y).length/Math.max(1,test.length);
  return{trainCount:train.length,testCount:test.length,accuracy:accuracy(test),baselineAccuracy,loss:history.at(-1)??0,history,test,predict};
}
function drawDecision(canvas,model){
  if(!canvas)return;const ctx=canvas.getContext('2d');if(!ctx)return;
  const w=canvas.width,h=canvas.height,left=54,right=18,top=18,bottom=44,pw=w-left-right,ph=h-top-bottom;
  ctx.clearRect(0,0,w,h);ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);
  const cells=34,cellW=pw/cells,cellH=ph/cells;
  for(let iy=0;iy<cells;iy++)for(let ix=0;ix<cells;ix++){
    const x=(ix+.5)/cells,y=1-(iy+.5)/cells,prob=model.predict([x,y]);
    ctx.fillStyle=prob>=.5?"rgba(23,123,85,.15)":"rgba(217,119,6,.14)";
    ctx.fillRect(left+ix*cellW,top+iy*cellH,cellW+1,cellH+1);
  }
  ctx.strokeStyle="#64748b";ctx.lineWidth=1;ctx.strokeRect(left,top,pw,ph);
  ctx.font="12px sans-serif";ctx.fillStyle="#475569";ctx.textAlign="center";
  ctx.fillText("归一化回波幅度 / SNR 特征（示意）",left+pw/2,h-10);
  ctx.save();ctx.translate(15,top+ph/2);ctx.rotate(-Math.PI/2);ctx.fillText("跨帧稳定性特征（示意）",0,0);ctx.restore();
  ctx.textAlign="left";ctx.fillText("1.0",left-30,top+4);ctx.fillText("0.0",left-30,top+ph);
  for(const s of model.test){
    const x=left+s.x[0]*pw,y=top+(1-s.x[1])*ph;
    ctx.beginPath();ctx.arc(x,y,3.6,0,Math.PI*2);
    ctx.fillStyle=s.y===1?"#177b55":"#d97706";ctx.fill();
    if((model.predict(s.x)>=.5?1:0)!==s.y){ctx.strokeStyle="#dc2626";ctx.lineWidth=1.8;ctx.stroke();}
  }
  ctx.font="11px sans-serif";ctx.fillStyle="#177b55";ctx.fillText("● 稳定结构点",left+8,top+15);
  ctx.fillStyle="#d97706";ctx.fillText("● 杂波／虚警",left+112,top+15);
  ctx.fillStyle="#dc2626";ctx.fillText("红圈：分类错误",left+215,top+15);
}
function drawLoss(canvas,history){
  if(!canvas)return;const ctx=canvas.getContext('2d');if(!ctx)return;
  const w=canvas.width,h=canvas.height,left=42,right=16,top=12,bottom=28,pw=w-left-right,ph=h-top-bottom;
  ctx.clearRect(0,0,w,h);ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);
  const max=Math.max(...history,1),min=0;
  ctx.strokeStyle="#e2e8f0";ctx.lineWidth=1;
  for(let i=0;i<=4;i++){const y=top+ph*i/4;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(left+pw,y);ctx.stroke();}
  ctx.beginPath();history.forEach((v,i)=>{const x=left+(history.length===1?0:i/(history.length-1))*pw,y=top+(1-(v-min)/(max-min||1))*ph;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});
  ctx.strokeStyle="#3264d8";ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle="#64748b";ctx.font="11px sans-serif";ctx.fillText("训练损失（越低通常表示训练拟合越好）",left,h-8);
}
function el(tag,text,className){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;}
function renderPapers(data){
  const root=document.getElementById('aiPaperGrid'),status=document.getElementById('aiPaperStatus');
  if(!root)return;root.replaceChildren();
  const list=Array.isArray(data?.papers)?data.papers:[];
  if(status)status.textContent='已整理 '+list.length+' 篇代表性论文。P0 优先阅读，P1 重点案例，P2 补充基础。';
  for(const p of list){
    const card=el('article',undefined,'card ai-paper');card.dataset.priority=p.priority||'P2';card.dataset.key=[p.title,p.task,p.model,p.method,p.lesson].join(' ').toLowerCase();
    const head=el('div',undefined,'paperhead');head.append(el('span',(p.priority||'P2')+' · '+(p.year||'年份待核对'),'tag'));head.append(el('span',p.venue||'','hint'));card.append(head);
    card.append(el('h3',p.title),el('p',p.task||''),el('p','网络／方法：'+(p.model||'原文核对')),el('p','核心思路：'+(p.method||'')));
    const details=el('details');details.append(el('summary','对我研究的启发与迁移限制'));
    details.append(el('p','学习重点：'+(p.lesson||'')),el('p','迁移限制：'+(p.caution||'')),el('p','输入数据：'+(p.input||'')));card.append(details);
    const links=el('div',undefined,'links');
    if(p.paper){const a=el('a','论文原文 ↗');a.href=p.paper;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
    if(p.code){const a=el('a','开源代码 ↗');a.href=p.code;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
    for(const url of p.links||[]){if(!url||url===p.paper||url===p.code)continue;const a=el('a','项目／数据 ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
    card.append(links);root.append(card);
  }
}
function appendList(parent,title,items){
  const wrap=el('div',undefined,'ai-course-block');
  wrap.append(el('h4',title));
  const ul=el('ul');for(const item of items||[])ul.append(el('li',item));
  wrap.append(ul);parent.append(wrap);
}
function renderCourse(data){
  const prereq=document.getElementById('aiPrerequisites'),grid=document.getElementById('aiCourseGrid'),weeks=document.getElementById('aiCourseWeeks'),bridge=document.getElementById('aiDeepLearningBridge'),resources=document.getElementById('aiCourseResources');
  if(!grid)return;
  prereq?.replaceChildren();grid.replaceChildren();weeks?.replaceChildren();bridge?.replaceChildren();resources?.replaceChildren();
  for(const p of data.prerequisites||[]){
    const card=el('article',undefined,'card ai-prereq');card.append(el('h3',p.title),el('p',p.detail));prereq?.append(card);
  }
  for(const chapter of data.chapters||[]){
    const card=el('article',undefined,'card ai-course-chapter');
    card.dataset.number=String(chapter.n);card.id='ai-chapter-'+chapter.n;
    card.dataset.priority=chapter.priority||'';
    card.dataset.key=[chapter.title,chapter.goal,chapter.concepts.join(' '),chapter.formulas.map(x=>x.name+' '+x.eq+' '+x.explain).join(' '),chapter.radar.join(' '),chapter.exercise].join(' ').toLowerCase();
    const head=el('div',undefined,'ai-course-chapter-head');
    head.append(el('span','第 '+chapter.n+' 章','ai-chapter-number'));
    head.append(el('span',chapter.priority||'','tag'));
    head.append(el('span',chapter.time||'','hint'));
    card.append(head,el('h3',chapter.title),el('p',chapter.goal,'ai-course-goal'));
    const detail=el('details',undefined,'ai-course-details');
    detail.append(el('summary','展开本章讲义：知识点、公式、雷达应用和练习'));
    appendList(detail,'本章要学会什么',chapter.concepts);
    const formulaWrap=el('div',undefined,'ai-course-block');formulaWrap.append(el('h4','关键公式与理解'));
    for(const f of chapter.formulas||[]){
      const item=el('div',undefined,'ai-formula');
      item.append(el('b',f.name),mathBlock(f.latex,f.eq),el('p',f.explain));
      formulaWrap.append(item);
    }
    detail.append(formulaWrap);
    appendList(detail,'联系毫米波雷达：可以怎样用',chapter.radar);
    const exercise=el('div',undefined,'ai-course-exercise');exercise.append(el('h4','课后自测'),el('p',chapter.exercise));if(chapter.answer){const answer=el('details');answer.append(el('summary','查看参考答案'),el('p',chapter.answer));exercise.append(answer);}detail.append(exercise);
    const mastery=el('div',undefined,'ai-course-mastery');mastery.append(el('b','本章掌握标准'),el('p',chapter.mastery));detail.append(mastery);
    const pitfall=el('p','容易踩的坑：'+chapter.pitfall,'ai-course-pitfall');detail.append(pitfall);
    card.append(detail);
    const complete=el('label',undefined,'ai-course-complete');
    const checkbox=el('input');checkbox.type='checkbox';checkbox.dataset.aiChapter=String(chapter.n);
    complete.append(checkbox,el('span','我已经掌握本章内容'));card.append(complete);
    grid.append(card);
  }
  for(const w of data.weeks||[]){
    const card=el('article',undefined,'card ai-week');
    card.append(el('span',w.week,'tag green'),el('h3',w.title),el('p','学习章节：'+w.chapters));
    appendList(card,'本周任务',w.tasks);
    const out=el('p',undefined,'ai-week-deliverable');out.append(el('b','本周产出：'),document.createTextNode(w.deliverable));card.append(out);weeks?.append(card);
  }
  for(const b of data.bridge||[]){
    const card=el('article',undefined,'card ai-bridge-card');
    card.append(el('span',b.name,'tag'),el('p',b.what),el('p','雷达应用：'+b.radar),el('p','学习时机：'+b.after));bridge?.append(card);
  }
  for(const r of data.resources||[]){
    const card=el('article',undefined,'card ai-resource-card');
    card.append(el('span',r.kind,'tag'),el('h3',r.title),el('p',r.detail));
    const links=el('div',undefined,'links');const a=el('a',(r.linkLabel||'打开学习资源')+' ↗');a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';links.append(a);card.append(links);resources?.append(card);
  }
  const note=document.getElementById('aiCourseNote');
  if(note)note.textContent=data.meta?.note||'课程讲义为原创学习辅助材料。';
}
function setupCourseProgress(){
  const key='radarlab-pro-ai-course-chapters-v1',boxes=[...document.querySelectorAll('[data-ai-chapter]')];
  let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}');}catch{}
  const refresh=()=>{
    let done=0;
    boxes.forEach(box=>{box.checked=!!saved[box.dataset.aiChapter];if(box.checked)done++;});
    const total=boxes.length,pct=total?done/total*100:0;
    const label=document.getElementById('aiCourseProgress');
    const count=document.getElementById('aiCourseProgressCount');
    const bar=document.getElementById('aiCourseProgressBar');
    if(label)label.textContent='已掌握 '+done+' / '+total+' 章';
    if(count)count.textContent=done+' / '+total+' 章';
    if(bar)bar.style.width=pct+'%';
  };
  boxes.forEach(box=>box.addEventListener('change',()=>{
    saved[box.dataset.aiChapter]=box.checked;
    try{localStorage.setItem(key,JSON.stringify(saved));}catch{}
    refresh();
  }));
  refresh();
  const search=document.getElementById('aiCourseSearch'),filter=document.getElementById('aiCourseFilter');
  const apply=()=>{
    const q=(search?.value||'').trim().toLowerCase(),mode=filter?.value||'all';let count=0;
    document.querySelectorAll('.ai-course-chapter').forEach(card=>{
      const n=Number(card.dataset.number),priority=card.dataset.priority;
      const matches=(!q||card.dataset.key.includes(q))&&(mode==='all'||(mode==='core'&&n<=10)||(mode==='advanced'&&n>=11)||(mode==='priority'&&['基础必学','核心重点','重要'].includes(priority)));
      card.classList.toggle('hidden',!matches);if(matches)count++;
    });
    const stat=document.getElementById('aiCourseProgress');
    if(stat&&q)stat.textContent='搜索结果 '+count+' 章 · 已掌握 '+boxes.filter(x=>x.checked).length+' 章';
    else refresh();
  };
  search?.addEventListener('input',apply);filter?.addEventListener('change',apply);
}
export function setupAIDemo(){
  const noise=document.getElementById('aiNoise'),samples=document.getElementById('aiSamples'),epochs=document.getElementById('aiEpochs'),run=document.getElementById('aiTrain');
  if(!noise||!samples||!epochs||!run)return;
  const updateLabels=()=>{document.getElementById('aiNoiseValue').textContent=Number(noise.value).toFixed(2);document.getElementById('aiSamplesValue').textContent=samples.value;document.getElementById('aiEpochsValue').textContent=epochs.value;};
  function train(){
    updateLabels();
    const current=trainRadarToyMLP({noise:+noise.value,samples:+samples.value,epochs:+epochs.value,seed:20261212});
    drawDecision(document.getElementById('aiDecisionCanvas'),current);
    drawLoss(document.getElementById('aiLossCanvas'),current.history);
    document.getElementById('aiMetrics').textContent='测试集 '+current.testCount+' 个样本 · MLP 准确率 '+(current.accuracy*100).toFixed(1)+'% · 单一幅度阈值基线 '+(current.baselineAccuracy*100).toFixed(1)+'% · 最终训练损失 '+current.loss.toFixed(4)+'。';
    document.getElementById('aiDemoNote').textContent='这是由浏览器即时生成的合成教学数据，不是真实 AWR6843AOP 采集结果。基线仅使用单一幅度阈值，不代表强传统雷达算法；本实验只用于观察网络如何从两个特征学习非线性分类边界。';
  }
  run.addEventListener('click',train);
  for(const input of [noise,samples,epochs])input.addEventListener('input',updateLabels);
  updateLabels();train();
}
export function setupAILearning(){
  const steps=[...document.querySelectorAll('[data-ai-step]')],key='radarlab-pro-ai-steps-v1';
  let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}');}catch{}
  const refresh=()=>{steps.forEach(x=>x.checked=!!saved[x.dataset.aiStep]);const done=steps.filter(x=>x.checked).length;const label=document.getElementById('aiProgress');if(label)label.textContent='已完成 '+done+' / '+steps.length+' 个学习阶段';};
  steps.forEach(x=>x.addEventListener('change',()=>{saved[x.dataset.aiStep]=x.checked;try{localStorage.setItem(key,JSON.stringify(saved));}catch{}refresh();}));
  refresh();
  const search=document.getElementById('aiPaperSearch'),filter=document.getElementById('aiPriorityFilter');
  const apply=()=>{const q=(search?.value||'').trim().toLowerCase(),priority=filter?.value||'';let count=0;document.querySelectorAll('.ai-paper').forEach(card=>{const show=(!q||card.dataset.key.includes(q))&&(!priority||card.dataset.priority===priority);card.classList.toggle('hidden',!show);if(show)count++;});const label=document.getElementById('aiPaperCount');if(label)label.textContent='当前显示 '+count+' 篇';};
  search?.addEventListener('input',apply);filter?.addEventListener('change',apply);
  fetch('./data/ai-reading.json').then(r=>{if(!r.ok)throw Error('AI reading list unavailable');return r.json();}).then(data=>{renderPapers(data);apply();}).catch(()=>{const root=document.getElementById('aiPaperGrid');if(root)root.textContent='AI 论文列表暂时无法加载，请刷新页面或查看仓库中的 data/ai-reading.json。';});
  fetch('./data/ai-course.json').then(r=>{if(!r.ok)throw Error('AI course unavailable');return r.json();}).then(data=>{renderCourse(data);setupCourseProgress();}).catch(()=>{const root=document.getElementById('aiCourseGrid');if(root)root.textContent='西瓜书课程讲义暂时无法加载，请刷新页面或查看 data/ai-course.json。';});
  setupAIDemo();
}
