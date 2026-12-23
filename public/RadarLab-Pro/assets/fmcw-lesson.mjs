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
function init(){
 for(const e of document.querySelectorAll('[data-tex]')){const m=mathBlock(e.dataset.tex,e.textContent);m.classList.add('equation');e.replaceWith(m)}
 const $=id=>document.getElementById(id),ns='http://www.w3.org/2000/svg';
 const add=(svg,tag,attrs,text)=>{const e=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;svg.append(e);return e};
 const trials = [
   [1,256,'rect','先看两个橙色标记之间。目标只隔 6 cm，理想分辨率约 15 cm。蓝色最高点能分别标出它们吗？'],
   [1,1024,'rect','与第 1 步比，网格缩小到原来的 1/4，采集的仍是同样的 256 个样本。观察主峰的位置，补零没有增加观测带宽。'],
   [4,1024,'rect','与第 2 步比，有效带宽变成 4 倍。理想分辨率降至约 3.75 cm，两条虚线附近各有一个峰。留意两侧的小峰。'],
   [4,1024,'hann','与第 3 步比，远处的旁瓣降低，主瓣变宽。这组相位和幅度下，两峰又靠在一起。标称分辨率没有包含加窗的影响。']
 ];
 const buttons = [...document.querySelectorAll('[data-trial]')];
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
 function render() {

   const bw = +$('bw').value, sep = +$('sep').value;
   const nfft = +$('nfft').value, win = $('window').value;
   const r = fmcwSpectrum(bw,sep,nfft,win);
   $('openSpectrum').href='../#bench/fft?'+new URLSearchParams({lab:'fmcw',bw,sep,nfft,win});
   $('tuneValues').textContent = bw+' GHz · '+sep+' cm · '+nfft+' 点 · '+(win==='rect'?'矩形窗':'Hann 窗');
   $('bwVal').textContent = bw.toFixed(1);
   $('sepVal').textContent = sep;
   const trial = trials.findIndex(([b,n,w]) => sep===6 && b===bw && n===nfft && w===win);
   buttons.forEach((btn,i) => btn.setAttribute('aria-pressed',String(i===trial)));
   $('trialGuide').textContent = trials[trial]?.[3] ??
     '自选参数下，目标间距约为理想分辨率的 '+(sep/100/r.resolution).toFixed(2)+' 倍。对照两条虚线检查峰位，再单独改变 FFT 点数，比较距离网格和理想分辨率。';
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
     text(x(t)+(i?4:-4),14,t.toFixed(2)+' m',i?'start':'end');
   });
   const pts=r.spectrum.filter(p=>p.r>=xmin && p.r<=xmax);
   add(svg,'polyline',{points:pts.map(p=>x(p.r)+','+y(p.db)).join(' '),fill:'none',stroke:'#2468a4','stroke-width':2,'stroke-linejoin':'round'});
   for(const p of pts)add(svg,'circle',{cx:x(p.r),cy:y(p.db),r:pts.length>90?1.4:2.4,fill:'#2468a4'});
 }
 buttons.forEach((button,i)=>button.addEventListener('click',()=>{
   const [b,n,w]=trials[i];
   $('bw').value=b; $('sep').value=6; $('nfft').value=n; $('window').value=w;
   render();
 }));
 compact.addEventListener('change',render);
 ['bw','sep','nfft','window'].forEach(id=>$(id).addEventListener('input',render));
 render();

 let step=0,timer=null;const captions=['1 / 4：TX 发射线性扫频。频率随时间上升。','2 / 4：目标回波延迟 τ，接收频率曲线向右移。','3 / 4：在重叠区间比较 TX 与 RX，得到固定拍频 f_b=Sτ。','4 / 4：对 IF 信号采样并做 FFT，峰值频率映射为距离 R。'];
 function frame(){const s=$('animation');s.replaceChildren();add(s,'path',{d:'M60 20V210H650',stroke:'#8997a9',fill:'none'});add(s,'text',{x:20,y:20,'font-size':14},step===3?'幅度':'频率');add(s,'text',{x:600,y:240,'font-size':14},step===3?'拍频':'时间');
 if(step<3){add(s,'line',{x1:75,y1:195,x2:515,y2:35,stroke:'#2468a4','stroke-width':4});add(s,'text',{x:450,y:42},'TX');if(step>=1){add(s,'line',{x1:150,y1:195,x2:590,y2:35,stroke:'#b85e24','stroke-width':4});add(s,'text',{x:563,y:80},'RX')}if(step===2){add(s,'path',{d:'M325 104V131M318 104h14M318 131h14',stroke:'#17836c','stroke-width':3});add(s,'text',{x:340,y:125},'f_b = Sτ')}}
 else {const pts=Array.from({length:130},(_,i)=>{const x=70+i*4.3,u=(i-65)/6;return x+','+(205-155*(Math.abs(u)<1e-8?1:Math.abs(Math.sin(u)/u)))});add(s,'polyline',{points:pts.join(' '),stroke:'#2468a4','stroke-width':2.5,fill:'none'});add(s,'text',{x:362,y:32},'频谱峰 → R');add(s,'line',{x1:349.5,x2:349.5,y1:50,y2:210,stroke:'#b85e24','stroke-dasharray':'5 4'})} $('animCaption').textContent=captions[step];}
 function stop(){if(timer!==null)clearInterval(timer);timer=null;$('animPlay').textContent='播放四步动画'}
 $('animPrev').onclick=()=>{stop();step=(step+3)%4;frame()};$('animNext').onclick=()=>{stop();step=(step+1)%4;frame()};$('animPlay').onclick=()=>{if(timer!==null){stop();return}step=0;frame();$('animPlay').textContent='暂停';timer=setInterval(()=>{if(step===3){stop();return}step++;frame()},2200)};frame();
}
if(typeof document!=='undefined')init();
