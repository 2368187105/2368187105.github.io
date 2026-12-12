import {mathBlock} from './math-render.mjs';
const rad=a=>a*Math.PI/180;
function rng(seed=12345){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return (s+.5)/4294967296}}
function complexGaussian(random){const r=Math.sqrt(-Math.log(random())),p=2*Math.PI*random();return [r*Math.cos(p),r*Math.sin(p)]}
export function symmetricEigen(A){
 const n=A.length,B=A.map(r=>Array.from(r)),V=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0));
 const scale=Math.max(1,...B.flat().map(Math.abs));let converged=false;
 for(let it=0;it<100*n*n;it++){
 let p=0,q=1,max=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const v=Math.abs(B[i][j]);if(v>max){max=v;p=i;q=j}}
 if(max<1e-12*scale){converged=true;break}
 const ap=B[p][p],aq=B[q][q],b=B[p][q],phi=.5*Math.atan2(2*b,aq-ap),c=Math.cos(phi),s=Math.sin(phi);
 for(let k=0;k<n;k++)if(k!==p&&k!==q){const u=B[k][p],v=B[k][q];B[k][p]=B[p][k]=c*u-s*v;B[k][q]=B[q][k]=s*u+c*v}
 B[p][p]=c*c*ap-2*s*c*b+s*s*aq;B[q][q]=s*s*ap+2*s*c*b+c*c*aq;B[p][q]=B[q][p]=0;
 for(let k=0;k<n;k++){const u=V[k][p],v=V[k][q];V[k][p]=c*u-s*v;V[k][q]=s*u+c*v}
 }
 if(!converged)throw Error('eigen decomposition did not converge');
 return Array.from({length:n},(_,i)=>({value:B[i][i],vector:V.map(r=>r[i])})).sort((a,b)=>b.value-a.value);
}
export function compareSpectra({gap=10,snr=12,M=8,L=64,coherent=false,Q=2,loading=.01,seed=12345}={}){
 if(![gap,snr,loading].every(Number.isFinite)||gap<=0||gap>80||loading<=0||![4,8,12].includes(M)||!Number.isInteger(L)||L<1||L>1024||!Number.isInteger(Q)||Q<1||Q>=M)throw Error('invalid configuration');
 const random=rng(seed),angles=[-8,-8+gap],noise=10**(-snr/20),n=2*M,re=Array.from({length:M},()=>Array(M).fill(0)),im=Array.from({length:M},()=>Array(M).fill(0));
 for(let l=0;l<L;l++){const s1=complexGaussian(random),ind=complexGaussian(random),s2=coherent?s1:ind,x=Array.from({length:M},(_,m)=>{const z=complexGaussian(random).map(v=>v*noise);for(const [t,s] of [[angles[0],s1],[angles[1],s2]]){const p=Math.PI*m*Math.sin(rad(t)),c=Math.cos(p),v=Math.sin(p);z[0]+=s[0]*c-s[1]*v;z[1]+=s[0]*v+s[1]*c}return z});for(let i=0;i<M;i++)for(let j=0;j<M;j++){re[i][j]+=(x[i][0]*x[j][0]+x[i][1]*x[j][1])/L;im[i][j]+=(x[i][1]*x[j][0]-x[i][0]*x[j][1])/L}}
 const block=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i<M?(j<M?re[i][j]:-im[i][j-M]):(j<M?im[i-M][j]:re[i-M][j-M])));
 const eig=symmetricEigen(block),mean=re.reduce((s,r,i)=>s+r[i],0)/M,delta=loading*mean;
 // Real block embedding of a complex Hermitian matrix doubles each eigenvalue. Both members of each pair must be retained.
 const spectrum=Array.from({length:721},(_,i)=>{const t=-90+i*.25,p=Array.from({length:M},(_,m)=>Math.PI*m*Math.sin(rad(t))),b=[...p.map(Math.cos),...p.map(Math.sin)];let B=0,C=0,N=0;for(let j=0;j<n;j++){const e=eig[j],dot=e.vector.reduce((s,v,k)=>s+v*b[k],0),w=dot*dot,v=Math.max(0,e.value);B+=v*w;C+=w/Math.max(v+delta,1e-14);if(j>=2*Q)N+=w}return {t,bartlett:B/(M*M),capon:1/Math.max(C,1e-14),music:1/Math.max(N,1e-14)}});
 for(const k of ['bartlett','capon','music']){const max=Math.max(...spectrum.map(r=>r[k]),1e-15);for(const r of spectrum)r[k+'Db']=10*Math.log10(Math.max(r[k]/max,1e-9))}
 const eigen=Array.from({length:M},(_,i)=>Math.max(0,(eig[2*i].value+eig[2*i+1].value)/2));return {spectrum,eigen,angles,delta,M,Q,L};
}
function init(){
 for(const e of document.querySelectorAll('[data-tex]')){const n=mathBlock(e.dataset.tex,e.textContent);n.classList.add('equation');e.replaceWith(n)}
 const $=id=>document.getElementById(id),ns='http://www.w3.org/2000/svg';const add=(s,t,a,txt)=>{const n=document.createElementNS(ns,t);for(const [k,v]of Object.entries(a))n.setAttribute(k,v);if(txt!==undefined)n.textContent=txt;s.append(n);return n};
 function render(){try{const gap=+$('gap').value,snr=+$('snr').value,M=+$('m').value,L=+$('l').value,Q=+$('q').value,coherent=$('coherent').value==='yes',loading=+$('load').value,r=compareSpectra({gap,snr,M,L,Q,coherent,loading});$('gapVal').textContent=gap;$('snrVal').textContent=snr;$('stats').textContent='真实角度 '+r.angles.join('° / ')+'° ｜ 加载量 '+r.delta.toExponential(2)+' ｜ '+(L<M?'快拍不足，协方差秩亏风险；':'')+(coherent?'完全相干源，MUSIC模型失配；':'')+'MUSIC 假定 Q='+Q;
 const s=$('spectrum');s.replaceChildren();const x=t=>58+(t+90)*596/180,y=db=>36-215*Math.max(-55,Math.min(0,db))/55;
 for(const d of [0,-10,-20,-30,-40,-50]){add(s,'line',{x1:58,x2:654,y1:y(d),y2:y(d),stroke:'#dce4ef'});add(s,'text',{x:49,y:y(d)+4,'text-anchor':'end','font-size':12},d)}
 for(const t of [-90,-60,-30,0,30,60,90])add(s,'text',{x:x(t),y:271,'text-anchor':'middle','font-size':12},t);add(s,'text',{x:350,y:293,'text-anchor':'middle','font-size':12},'方位角 / °');add(s,'text',{x:8,y:25,'font-size':12},'dB');for(const t of r.angles)add(s,'line',{x1:x(t),x2:x(t),y1:36,y2:251,stroke:'#8291a4','stroke-dasharray':'5 4'});
 for(const [i,k,color,label]of [[0,'bartlett','#34679f','Bartlett'],[1,'capon','#b85e24','Capon'],[2,'music','#17836c','MUSIC']]){add(s,'polyline',{points:r.spectrum.map(p=>x(p.t)+','+y(p[k+'Db'])).join(' '),stroke:color,fill:'none','stroke-width':2});add(s,'line',{x1:70+i*165,x2:94+i*165,y1:14,y2:14,stroke:color,'stroke-width':3});add(s,'text',{x:100+i*165,y:18,'font-size':13},label)}
 const e=$('eigen');e.replaceChildren();const max=Math.max(...r.eigen,1e-14),w=570/M,yv=v=>20+160*(-Math.max(-80,10*Math.log10(Math.max(v/max,1e-8))))/80;for(const d of [0,-20,-40,-60,-80]){const yy=20-2*d;add(e,'line',{x1:58,x2:650,y1:yy,y2:yy,stroke:'#dce4ef'});add(e,'text',{x:50,y:yy+4,'text-anchor':'end','font-size':12},d)}
 r.eigen.forEach((v,i)=>{const yy=yv(v);add(e,'rect',{x:65+i*w,y:yy,width:w-8,height:Math.max(1,180-yy),fill:i<Q?'#34679f':'#7fb5a5',rx:2});add(e,'text',{x:65+i*w+(w-8)/2,y:200,'text-anchor':'middle','font-size':12},i+1)});add(e,'text',{x:350,y:218,'text-anchor':'middle','font-size':12},'特征值序号（降序）');
 }catch(e){$('stats').textContent='数值计算失败：'+e.message;$('spectrum').replaceChildren();$('eigen').replaceChildren()}}
 let queued=false;for(const id of ['gap','snr','m','l','q','coherent','load'])$(id).addEventListener('input',()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;render()})}});render();
}
if(typeof document!=='undefined')init();
