import {parseTable,numeric} from './experiment-data.mjs';
import {safeURL} from './store.mjs';
const C=299792458;
export function radarParameters({ghz,bw,microseconds,fs,chirps,interval,tx,rx,fps,samples,complexBytes=4}){
 const vals=[ghz,bw,microseconds,fs,chirps,interval,tx,rx,fps,samples,complexBytes];
 if(vals.some(v=>!Number.isFinite(v)||v<=0)||![chirps,tx,rx,samples].every(Number.isInteger)||samples/fs>microseconds+1e-9||interval<microseconds*tx||chirps*interval*fps>1e6+1e-6)throw Error('参数不一致：检查采样窗口、同一TX重复周期及帧周期。');
 const lambda=C/(ghz*1e9),slope=bw*1e9/(microseconds*1e-6),effective=slope*samples/(fs*1e6),t=interval*1e-6;
 return {lambda,resolution:C/(2*effective),range:C*fs*1e6/(4*slope),velocityResolution:lambda/(2*chirps*t),velocityMax:lambda/(4*t),bytesPerSecond:samples*chirps*tx*rx*complexBytes*fps,channels:tx*rx};
}
export function trajectoryMetrics(rows,align=true,lag=1){
 if(rows.length<3||rows.length>5000||!Number.isInteger(lag)||lag<1||lag>=rows.length)throw Error('需3–5000个已时间匹配的点，间隔必须小于点数。');
 const p=rows.map(r=>['t','x_gt','y_gt','x_est','y_est'].map(k=>{if(!numeric(r[k]))throw Error('缺少有效列 '+k);return Number(r[k])}));
 if(p.some((r,i)=>i&&r[0]<=p[i-1][0]))throw Error('时间戳须严格递增且已匹配。');
 let gx=0,gy=0,ex=0,ey=0;for(const r of p){gx+=r[1];gy+=r[2];ex+=r[3];ey+=r[4]}const n=p.length;gx/=n;gy/=n;ex/=n;ey/=n;
 let a=0,b=0,spread=0;for(const r of p){const x=r[3]-ex,y=r[4]-ey,u=r[1]-gx,v=r[2]-gy;a+=x*u+y*v;b+=x*v-y*u;spread+=x*x+y*y}
 if(align&&(spread<1e-12||Math.hypot(a,b)<1e-12))throw Error('轨迹退化，无法可靠估计刚体对齐。');
 const theta=align?Math.atan2(b,a):0,co=Math.cos(theta),si=Math.sin(theta),tx=align?gx-co*ex+si*ey:0,ty=align?gy-si*ex-co*ey:0;
 const points=p.map(r=>({t:r[0],gx:r[1],gy:r[2],ex:co*r[3]-si*r[4]+tx,ey:si*r[3]+co*r[4]+ty}));
 let sum=0,rel=0,length=0;for(let i=0;i<n;i++){const q=points[i];q.error=Math.hypot(q.ex-q.gx,q.ey-q.gy);sum+=q.error**2;if(i){const z=points[i-1];length+=Math.hypot(q.gx-z.gx,q.gy-z.gy)}if(i>=lag){const z=points[i-lag];rel+=((q.ex-z.ex)-(q.gx-z.gx))**2+((q.ey-z.ey)-(q.gy-z.gy))**2}}
 return {points,ate:Math.sqrt(sum/n),relativeDisplacementRMSE:Math.sqrt(rel/(n-lag)),length,theta,tx,ty};
}
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
const button=(label,fn)=>{const b=el('button',label,'btn');b.type='button';b.addEventListener('click',fn);return b};
function download(name,content,type='text/plain'){const url=URL.createObjectURL(new Blob([content],{type}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
export function setupResearchWorkbench(){
 const root=document.getElementById('researchTools');if(!root)return;
 const fields=['ghz','bw','microseconds','fs','chirps','interval','tx','rx','fps','samples','complexBytes'];
 const form=document.getElementById('radarParamForm');const output=document.getElementById('radarParamOut');
 function calculate(){try{const r=radarParameters(Object.fromEntries(fields.map(k=>[k,Number(form.elements[k].value)])));output.textContent='波长 '+(r.lambda*1000).toFixed(2)+' mm · 距离分辨率 '+(r.resolution*100).toFixed(2)+' cm · 保守无混叠距离 '+r.range.toFixed(2)+' m · 速度分辨率 '+r.velocityResolution.toFixed(3)+' m/s · 无模糊径向速度 ±'+r.velocityMax.toFixed(2)+' m/s · TX/RX组合 '+r.channels+' · 原始负载 '+(r.bytesPerSecond/1e6).toFixed(2)+' MB/s';}catch(e){output.textContent=e.message}}
 form.addEventListener('submit',e=>{e.preventDefault();calculate()});calculate();
 const file=document.getElementById('trajectoryFile'),result=document.getElementById('trajectoryResult'),plot=document.getElementById('trajectoryPlot');let rows=null,last=null;
 function draw(m){plot.replaceChildren();const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 640 400');svg.setAttribute('role','img');svg.setAttribute('aria-label','二维真值与估计轨迹对比');const all=m.points.flatMap(p=>[[p.gx,p.gy],[p.ex,p.ey]]),xs=all.map(p=>p[0]),ys=all.map(p=>p[1]),minx=Math.min(...xs),maxx=Math.max(...xs),miny=Math.min(...ys),maxy=Math.max(...ys),s=Math.min(560/Math.max(maxx-minx,.001),320/Math.max(maxy-miny,.001));const x=v=>320+(v-(minx+maxx)/2)*s,y=v=>200-(v-(miny+maxy)/2)*s;
 for(const [keys,color]of [[['gx','gy'],'#177b55'],[['ex','ey'],'#3264d8']]){const line=document.createElementNS(ns,'polyline');line.setAttribute('points',m.points.map(p=>x(p[keys[0]])+','+y(p[keys[1]])).join(' '));line.setAttribute('stroke',color);line.setAttribute('stroke-width','2');line.setAttribute('fill','none');svg.append(line)}plot.append(svg)}
 function evaluate(){if(!rows)return;try{last=trajectoryMetrics(rows,document.getElementById('trajectoryAlign').checked,Number(document.getElementById('trajectoryLag').value));result.textContent='点数 '+last.points.length+' · ATE RMSE '+last.ate.toFixed(4)+' m · 相对位移 RMSE '+last.relativeDisplacementRMSE.toFixed(4)+' m · 真值路径长 '+last.length.toFixed(3)+' m';draw(last)}catch(e){last=null;plot.replaceChildren();result.textContent=e.message}}
 file.addEventListener('change',async()=>{const f=file.files[0];if(!f)return;try{if(f.size>5*1024*1024)throw Error('文件最多5 MB');const table=parseTable(await f.text(),f.name);if(table.total>5000)throw Error('最多5000行，请先截取');rows=table.rows;evaluate()}catch(e){rows=null;last=null;plot.replaceChildren();result.textContent=e.message}});
 document.getElementById('trajectoryEval').onclick=evaluate;
 document.getElementById('trajectoryDemo').onclick=()=>{rows=Array.from({length:100},(_,i)=>{let t=i/10,x=2*Math.sin(t/2),y=2*Math.cos(t/2);return{t,x_gt:x,y_gt:y,x_est:x+.02*i,y_est:y+.04*Math.sin(i)}});evaluate();result.textContent='合成示例（非实测） · '+result.textContent};
 document.getElementById('trajectoryExport').onclick=()=>{if(last)download('trajectory-errors.csv','t,x_gt,y_gt,x_est_aligned,y_est_aligned,absolute_error_m\n'+last.points.map(p=>[p.t,p.gx,p.gy,p.ex,p.ey,p.error].join(',')).join('\n'),'text/csv');else result.textContent='请先评估轨迹。'};
 document.getElementById('trajectorySVG').onclick=()=>{const svg=plot.querySelector('svg');if(svg){const clone=svg.cloneNode(true);clone.setAttribute('xmlns','http://www.w3.org/2000/svg');download('trajectory.svg',new XMLSerializer().serializeToString(clone),'image/svg+xml')}};
 const template=document.getElementById('researchTemplate');document.getElementById('templateExport').onclick=()=>download('sjtu-radarlab-experiment.md',template.textContent,'text/markdown');
 document.getElementById('glossaryExport').onclick=()=>download('sjtu-radarlab-glossary.md','# SJTU-MmWave RadarLab 术语库\n\n'+[...document.querySelectorAll('[data-glossary-term]')].map(n=>'## '+n.querySelector('b').textContent+'\n'+n.querySelector('small').textContent+'\n\n'+n.querySelector('span').textContent).join('\n\n'),'text/markdown');
 document.getElementById('routeExport').onclick=()=>download('sjtu-radarlab-route.md','# 雷达 SLAM 学习路线\n\n'+document.getElementById('roadmap').innerText,'text/markdown');
 const filters=document.getElementById('researchTopicFilter'),cards=[...document.querySelectorAll('[data-research-topic]')];filters.onchange=()=>cards.forEach(c=>c.hidden=!!filters.value&&c.dataset.researchTopic!==filters.value);
 document.querySelectorAll('[data-paper-query]').forEach(a=>a.onclick=()=>{const q=document.getElementById('paperSearch');q.value=a.dataset.paperQuery;for(const k of ['priority','area','radar','scope'])document.getElementById(k+'Filter').value='';document.getElementById('paperFilter').value='all';q.dispatchEvent(new Event('input'));location.hash='papers'});
}
