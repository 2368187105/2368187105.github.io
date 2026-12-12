import {mathBlock} from './math-render.mjs';
const C=299792458,N=256,T=40e-6,FS=N/T;
export function fmcwSpectrum(bandGHz,separationCm,nfft=512,window='rect'){
 if(![bandGHz,separationCm].every(Number.isFinite)||bandGHz<=0||separationCm<0||![256,512,1024].includes(nfft)||!['rect','hann'].includes(window))throw Error('invalid configuration');
 const slope=bandGHz*1e9/T,targets=[1,1+separationCm/100],freqs=targets.map(r=>2*slope*r/C);
 const re=[],im=[];for(let n=0;n<N;n++){const a=2*Math.PI*freqs[0]*n/FS,b=2*Math.PI*freqs[1]*n/FS+Math.PI/3,w=window==='hann'?.5-.5*Math.cos(2*Math.PI*n/(N-1)):1;re.push(w*(Math.cos(a)+.8*Math.cos(b)));im.push(w*(Math.sin(a)+.8*Math.sin(b)))}
 const spectrum=[];for(let k=0;k<nfft/2;k++){let x=0,y=0;for(let n=0;n<N;n++){const a=-2*Math.PI*k*n/nfft,co=Math.cos(a),si=Math.sin(a);x+=re[n]*co-im[n]*si;y+=re[n]*si+im[n]*co} spectrum.push({r:C*k*FS/(2*slope*nfft),m:Math.hypot(x,y)})}
 const max=Math.max(...spectrum.map(p=>p.m),1e-15);for(const p of spectrum)p.db=20*Math.log10(Math.max(p.m/max,1e-6));
 return {spectrum,targets,resolution:C/(2*bandGHz*1e9),grid:C*FS/(2*slope*nfft),rangeMax:C*FS/(4*slope),freqs};
}
function init(){
 for(const e of document.querySelectorAll('[data-tex]')){const m=mathBlock(e.dataset.tex,e.textContent);m.classList.add('equation');e.replaceWith(m)}
 const $=id=>document.getElementById(id),ns='http://www.w3.org/2000/svg';
 const add=(svg,tag,attrs,text)=>{const e=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;svg.append(e);return e};
 function render(){const bw=+$('bw').value,sep=+$('sep').value,nfft=+$('nfft').value,window=$('window').value,r=fmcwSpectrum(bw,sep,nfft,window);$('bwVal').textContent=bw.toFixed(1);$('sepVal').textContent=sep;$('labStats').textContent='理想分辨率 '+(100*r.resolution).toFixed(2)+' cm ｜ 距离网格 '+(100*r.grid).toFixed(2)+' cm ｜ 拍频 '+(r.freqs[0]/1e6).toFixed(3)+' / '+(r.freqs[1]/1e6).toFixed(3)+' MHz';
 const svg=$('spectrum');svg.replaceChildren();const l=58,w=602,top=18,h=224,xmin=0,xmax=2.2,x=v=>l+w*(v-xmin)/(xmax-xmin),y=v=>top+h*(0-Math.max(-60,Math.min(0,v)))/60;
 for(const v of [0,-20,-40,-60]){add(svg,'line',{x1:l,x2:l+w,y1:y(v),y2:y(v),stroke:'#dce4ee'});add(svg,'text',{x:l-8,y:y(v)+4,'text-anchor':'end','font-size':12},v)}
 for(const v of [0,.5,1,1.5,2]){add(svg,'text',{x:x(v),y:263,'text-anchor':'middle','font-size':12},v.toFixed(1))}
 add(svg,'text',{x:360,y:284,'text-anchor':'middle','font-size':12},'距离 / m');add(svg,'text',{x:8,y:14,'font-size':12},'dB');
 for(const t of r.targets)add(svg,'line',{x1:x(t),x2:x(t),y1:top,y2:top+h,stroke:'#b85e24','stroke-dasharray':'5 4','stroke-width':1.5});
 const pts=r.spectrum.filter(p=>p.r<=xmax);add(svg,'polyline',{points:pts.map(p=>x(p.r)+','+y(p.db)).join(' '),fill:'none',stroke:'#2468a4','stroke-width':2.5,'stroke-linejoin':'round'});
 for(const p of pts)add(svg,'circle',{cx:x(p.r),cy:y(p.db),r:2,fill:'#2468a4'});
 }
 ['bw','sep','nfft','window'].forEach(id=>$(id).addEventListener('input',render));render();
 let step=0,timer=null;const captions=['1 / 4：TX 发射线性扫频。频率随时间上升。','2 / 4：目标回波延迟 τ，接收频率曲线向右移。','3 / 4：在重叠区间比较 TX 与 RX，得到固定拍频 f_b=Sτ。','4 / 4：对 IF 信号采样并做 FFT，峰值频率映射为距离 R。'];
 function frame(){const s=$('animation');s.replaceChildren();add(s,'path',{d:'M60 20V210H650',stroke:'#8997a9',fill:'none'});add(s,'text',{x:20,y:20,'font-size':14},step===3?'幅度':'频率');add(s,'text',{x:600,y:240,'font-size':14},step===3?'拍频':'时间');
 if(step<3){add(s,'line',{x1:75,y1:195,x2:515,y2:35,stroke:'#2468a4','stroke-width':4});add(s,'text',{x:450,y:42},'TX');if(step>=1){add(s,'line',{x1:150,y1:195,x2:590,y2:35,stroke:'#b85e24','stroke-width':4});add(s,'text',{x:563,y:80},'RX')}if(step===2){add(s,'path',{d:'M325 104V131M318 104h14M318 131h14',stroke:'#17836c','stroke-width':3});add(s,'text',{x:340,y:125},'f_b = Sτ')}}
 else {const pts=Array.from({length:130},(_,i)=>{const x=70+i*4.3,u=(i-65)/6;return x+','+(205-155*(Math.abs(u)<1e-8?1:Math.abs(Math.sin(u)/u)))});add(s,'polyline',{points:pts.join(' '),stroke:'#2468a4','stroke-width':2.5,fill:'none'});add(s,'text',{x:362,y:32},'频谱峰 → R');add(s,'line',{x1:349.5,x2:349.5,y1:50,y2:210,stroke:'#b85e24','stroke-dasharray':'5 4'})} $('animCaption').textContent=captions[step];}
 function stop(){if(timer!==null)clearInterval(timer);timer=null;$('animPlay').textContent='播放四步动画'}
 $('animPrev').onclick=()=>{stop();step=(step+3)%4;frame()};$('animNext').onclick=()=>{stop();step=(step+1)%4;frame()};$('animPlay').onclick=()=>{if(timer!==null){stop();return}step=0;frame();$('animPlay').textContent='暂停';timer=setInterval(()=>{if(step===3){stop();return}step++;frame()},2200)};frame();
}
if(typeof document!=='undefined')init();
