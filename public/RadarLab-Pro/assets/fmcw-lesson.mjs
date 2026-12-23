import {mathBlock} from './math-render.mjs';
import {fmcwScenario,parseFmcwScenario} from './fmcw-scenario.mjs';
export function fmcwSpectrum(bandGHz,separationCm,nfft=512,window='rect'){
 const {samples,targets,resolution,grid,rangeMax,freqs}=fmcwScenario({bw:bandGHz,sep:separationCm,nfft,win:window});
 const N=samples.length;
 const weighted=samples.map(([i,q],n)=>{
   const w=window==='hann'?.5-.5*Math.cos(2*Math.PI*n/(N-1)):1;
   return [i*w,q*w];
 });
 const spectrum=[];
 for(let k=0;k<nfft/2;k++){
   let x=0,y=0;
   for(let n=0;n<N;n++){
     const [i,q]=weighted[n],a=-2*Math.PI*k*n/nfft,co=Math.cos(a),si=Math.sin(a);
     x+=i*co-q*si;y+=i*si+q*co;
   }
   spectrum.push({r:grid*k,m:Math.hypot(x,y)});
 }
 const max=Math.max(...spectrum.map(p=>p.m),1e-15);for(const p of spectrum)p.db=20*Math.log10(Math.max(p.m/max,1e-6));
 return {spectrum,targets,resolution,grid,rangeMax,freqs};
}

// A reading exercise with known reflector positions, not a general detector.
export function checkFmcwPeaks({spectrum,targets}){
 const peaks=spectrum.filter((p,i,s)=>i>0 && i<s.length-1 && p.db>=-6 &&
   p.db>s[i-1].db && p.db>s[i+1].db);
 const aligned=peaks.length===2 && peaks.every((p,i)=>Math.abs(p.r-targets[i])<=.01);
 const valley=aligned && Math.min(...spectrum.slice(spectrum.indexOf(peaks[0])+1,
   spectrum.indexOf(peaks[1])).map(p=>p.db));
 const clear=aligned && Math.min(peaks[0].db,peaks[1].db)-valley>=1;
 return {peaks,aligned,clear};
}

function trialHint(trial,sep,win,resolution,{peaks,aligned,clear}){
 if(sep!==6)return '间距 '+sep+' cm，约为理想分辨率的 '+(sep/100/resolution).toFixed(2)+' 倍。点「1 基准」回到 6 cm 挑战。';
 if(trial===0)return '点「2 只补零」，把计算点数从 256 增到 1024，能分开吗？';
 if(trial===1)return '补零让蓝点变密，带宽仍是 1 GHz。点「3 增大带宽」再看。';
 if(trial===3)return 'Hann 窗压低了两侧的小峰，也让主峰变宽。本例中两峰合并了，点第 3 步对比。';
 if(clear)return trial===2
   ? '带宽从 1 增至 4 GHz，理想分辨率从约 15 cm 降至 3.75 cm。再试第 4 步。'
   : '两条橙线旁各有一个峰顶。试试只改窗函数，峰间的凹谷会变吗？';
 if(aligned)return '两个峰挨得太紧，峰间凹谷还不到 1 dB。试试第 3 步。';
 if(peaks.length>1)return '有多个峰，但峰顶没对准两条橙线。点第 3 步看对照。';
 if(win==='hann')return 'Hann 窗会让主峰变宽。试试改回矩形窗。';
 return '点第 3 步看双峰，再单独调低带宽或 FFT 点数。';
}

function init(){
 for(const e of document.querySelectorAll('[data-tex]')){const m=mathBlock(e.dataset.tex,e.textContent);m.classList.add('equation');e.replaceWith(m)}
 const $=id=>document.getElementById(id),ns='http://www.w3.org/2000/svg';
 const add=(svg,tag,attrs,text)=>{const e=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;svg.append(e);return e};
 const trials = [[1,256,'rect'],[1,1024,'rect'],[4,1024,'rect'],[4,1024,'hann']];
 const buttons = [...document.querySelectorAll('[data-trial]')];
 // Keep the observation across comparisons and workbench round trips. Only
 // the reader can mark their day complete on the roadmap.
 const challengeKey='radarlab-pro-fmcw-6cm-v1';
 const done=$('challengeDone');
 try{done.hidden=sessionStorage.getItem(challengeKey)!=='1'}catch{}
 const query=new URLSearchParams(location.search);
 if(query.has('bw')){
   if(!query.has('lab'))query.set('lab','fmcw');
   const restored=parseFmcwScenario(query);
   if(restored){
     $('bw').value=restored.bw; $('sep').value=restored.sep;
     $('nfft').value=restored.nfft; $('window').value=restored.win;
   }
 }
 const compact = matchMedia('(max-width: 600px)');
 $('tune').open = !compact.matches;
 compact.addEventListener('change',()=>{ $('tune').open = !compact.matches; });
 function render(attempt=false) {
   const bw = +$('bw').value, sep = +$('sep').value;
   const nfft = +$('nfft').value, win = $('window').value;
   const r = fmcwSpectrum(bw,sep,nfft,win);
   $('openSpectrum').href='../#bench/fft?'+new URLSearchParams({lab:'fmcw',bw,sep,nfft,win});
   $('tuneValues').textContent = bw+' GHz · '+sep+' cm · '+nfft+' 点 · '+(win==='rect'?'矩形窗':'Hann 窗');
   $('bwVal').textContent = bw.toFixed(1);
   $('sepVal').textContent = sep;
   const trial = trials.findIndex(([b,n,w]) => sep===6 && b===bw && n===nfft && w===win);
   buttons.forEach((btn,i) => btn.setAttribute('aria-pressed',String(i===trial)));
   const result=checkFmcwPeaks(r);
   const passed=sep===6 && result.clear;
   if(attempt && passed && done.hidden){
     done.hidden=false;
     try{sessionStorage.setItem(challengeKey,'1')}catch{}
   }
   const distances=result.peaks.map(p=>p.r.toFixed(3)+' m').join('、');
   $('challengeResult').textContent=(passed?'两个主峰分开了':result.peaks.length+' 个主峰')+
     (distances?' · '+distances:'');
   $('trialHint').textContent=trialHint(trial,sep,win,r.resolution,result);
   $('labStats').replaceChildren();
   for(const [label,value] of [['理想分辨率',(100*r.resolution).toFixed(2)+' cm'],['距离网格',(100*r.grid).toFixed(2)+' cm'],['拍频 / MHz',r.freqs.map(f=>(f/1e6).toFixed(3)).join(' / ')]]) {
     const item=document.createElement('span'), number=document.createElement('b');
     number.textContent=value;
     item.append(label,number);
     $('labStats').append(item);
   }
   const svg = $('spectrum');
   svg.replaceChildren();
   const width=compact.matches?360:680, l=42, w=width-l-14, top=23, h=compact.matches?154:195;
   svg.setAttribute('viewBox','0 0 '+width+' '+(h+72));
   const zoom = sep<=15 && bw>=1, xmin=zoom ? .7 : 0, xmax=zoom?1.4:2.2;
   const x=v=>l+w*(v-xmin)/(xmax-xmin),y=v=>top-h*Math.max(-60,Math.min(0,v))/60;
   const text=(a,b,t,anchor='middle')=>add(svg,'text',{x:a,y:b,'text-anchor':anchor,'font-size':12},t);
   for(const v of [0,-20,-40,-60]){
     add(svg,'line',{x1:l,x2:l+w,y1:y(v),y2:y(v),stroke:'#dce4ee'});
     text(l-6,y(v)+4,v,'end');
   }
   for(const v of zoom?[.7,.8,.9,1,1.1,1.2,1.3,1.4]:[0,.5,1,1.5,2])text(x(v),h+41,v.toFixed(1));
   text(l+w/2,h+64,'距离 / m');
   text(4,12,'dB','start');
   r.targets.forEach((t,i)=>{
     add(svg,'line',{x1:x(t),x2:x(t),y1:top,y2:top+h,stroke:'#b85e24','stroke-dasharray':'5 4','stroke-width':1.5});
     text(x(t)+(i?4:-4),14,t.toFixed(2)+' m',i?'start':'end').setAttribute('fill','#9c4e1b');
   });
   const pts=r.spectrum.filter(p=>p.r>=xmin && p.r<=xmax);
   add(svg,'polyline',{points:pts.map(p=>x(p.r)+','+y(p.db)).join(' '),fill:'none',stroke:'#2468a4','stroke-width':2,'stroke-linejoin':'round'});
   for(const p of pts)add(svg,'circle',{cx:x(p.r),cy:y(p.db),r:pts.length>90?1.4:2.4,fill:'#2468a4'});
   for(const p of result.peaks)if(p.r>=xmin && p.r<=xmax){
     add(svg,'circle',{cx:x(p.r),cy:y(p.db),r:4.5,fill:'white',stroke:'#2468a4','stroke-width':2.5});
   }
 }
 buttons.forEach((button,i)=>button.addEventListener('click',()=>{
   const [b,n,w]=trials[i];
   $('bw').value=b; $('sep').value=6; $('nfft').value=n; $('window').value=w;
   render(true);
 }));
 compact.addEventListener('change',()=>render());
 for(const id of ['bw','sep','nfft','window']){
   $(id).addEventListener('input',()=>render());
   $(id).addEventListener('change',()=>render(true));
 }
 render();

 let step=0,timer=null;const captions=['1 / 4：TX 发射线性扫频。频率随时间上升。','2 / 4：目标回波延迟 τ，接收频率曲线向右移。','3 / 4：在重叠区间比较 TX 与 RX，得到固定拍频 f_b=Sτ。','4 / 4：对 IF 信号采样并做 FFT，峰值频率映射为距离 R。'];
 function frame(){const s=$('animation');s.replaceChildren();add(s,'path',{d:'M60 20V210H650',stroke:'#8997a9',fill:'none'});add(s,'text',{x:20,y:20,'font-size':14},step===3?'幅度':'频率');add(s,'text',{x:600,y:240,'font-size':14},step===3?'拍频':'时间');
 if(step<3){add(s,'line',{x1:75,y1:195,x2:515,y2:35,stroke:'#2468a4','stroke-width':4});add(s,'text',{x:450,y:42},'TX');if(step>=1){add(s,'line',{x1:150,y1:195,x2:590,y2:35,stroke:'#b85e24','stroke-width':4});add(s,'text',{x:563,y:80},'RX')}if(step===2){add(s,'path',{d:'M325 104V131M318 104h14M318 131h14',stroke:'#17836c','stroke-width':3});add(s,'text',{x:340,y:125},'f_b = Sτ')}}
 else {const pts=Array.from({length:130},(_,i)=>{const x=70+i*4.3,u=(i-65)/6;return x+','+(205-155*(Math.abs(u)<1e-8?1:Math.abs(Math.sin(u)/u)))});add(s,'polyline',{points:pts.join(' '),stroke:'#2468a4','stroke-width':2.5,fill:'none'});add(s,'text',{x:362,y:32},'频谱峰 → R');add(s,'line',{x1:349.5,x2:349.5,y1:50,y2:210,stroke:'#b85e24','stroke-dasharray':'5 4'})} $('animCaption').textContent=captions[step];}
 function stop(){if(timer!==null)clearInterval(timer);timer=null;$('animPlay').textContent='播放四步动画'}
 $('animPrev').onclick=()=>{stop();step=(step+3)%4;frame()};$('animNext').onclick=()=>{stop();step=(step+1)%4;frame()};$('animPlay').onclick=()=>{if(timer!==null){stop();return}step=0;frame();$('animPlay').textContent='暂停';timer=setInterval(()=>{if(step===3){stop();return}step++;frame()},2200)};frame();
}
if(typeof document!=='undefined')init();
