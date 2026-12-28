// Research demonstration only. The input is a single stable range bin over time.
import {fftPlan} from './rd-core.mjs?v=2';
const tau=2*Math.PI;
const valid=Number.isFinite;
const wavelength=fc=>299.792458/fc;
const principal=x=>Math.atan2(Math.sin(x),Math.cos(x));
export function demoVital({breath=16,heart=73,motion=false,fc=60}={}){
  const t=[],phase=[];
  for(let k=0;k<1200;k++){
    const s=k/20,b=tau*breath*s/60;
    const wave=3.5*Math.sin(b)+.11*Math.sin(2*b+.25)+.19*Math.sin(tau*heart*s/60+.7)+.028*Math.cos(3.74*s)+.012*Math.sin(3*k*k);
    // A short, abrupt radial displacement replaces the regular rhythm.
    const sample=motion&&k>=445&&k<=467?(k-445)*wavelength(fc)*.22:wave;
    t.push(s);phase.push(principal(4*Math.PI*sample/wavelength(fc)));
  }
  return {t,phase};
}
export function parseVital(text){
  const lines=text.trim().split(/\r\n?|\n/,18003);
  if(lines.length>18001)throw Error('单段最多 18,000 行。');
  const fmt=lines.shift().toLowerCase().replace(/\s/g,'');
  const iq=fmt==='time_s,i,q',mm=fmt==='time_s,displacement_mm';
  if(!iq&&!mm&&fmt!=='time_s,phase_rad')throw Error('需要同一距离格随时间变化的数据。表头用 time_s,I,Q 或 time_s,phase_rad 或 time_s,displacement_mm。');
  const out={t:[],[mm?'mm':'phase']:[]};
  if(iq)out.amplitude=[];
  for(const [j,line] of lines.entries()){
    const cols=line.split(',').map(x=>x.trim());
    if(cols.length!==(iq?3:2)||cols.some(x=>!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(x)||!valid(+x)))throw Error('第 '+(j+2)+' 行存在空值、错列或非数值。');
    const [s,a,b]=cols.map(Number);
    out.t.push(s);
    if(iq){out.phase.push(Math.atan2(b,a));out.amplitude.push(Math.hypot(a,b))}
    else out[mm?'mm':'phase'].push(a);
  }
  return out;
}
function spectrum(values,fs){
  const size=2**Math.ceil(Math.log2(values.length*2)),a=new Float64Array(2*size);
  for(let i=0;i<values.length;i++)a[i*2]=values[i]*(.5-.5*Math.cos(tau*i/(values.length-1)));
  fftPlan(size).run(a,0,2);
  const hz=[],power=[];
  for(let i=0;i<=size/2&&i*fs/size<=2.5;i++){
    hz.push(i*fs/size);power.push(a[2*i]**2+a[2*i+1]**2);
  }
  const max=Math.max(1e-22,...power);
  return {hz,power,db:power.map(v=>10*Math.log10(Math.max(1e-8,v/max)))};
}
function band({hz,power},lo,hi){
  const cells=[],step=hz[1];
  let k=-1;
  for(let i=1;i<hz.length-1;i++){
    if(hz[i]<lo-step/2||hz[i]>hi+step/2)continue;
    cells.push(power[i]);
    if(power[i]>=power[i-1]&&power[i]>power[i+1]&&(k<0||power[i]>power[k]))k=i;
  }
  if(k<0)return null;
  const log=i=>Math.log(Math.max(1e-30,power[i]));
  const delta=.5*(log(k-1)-log(k+1))/(log(k-1)+log(k+1)-2*log(k)||1);
  const freq=hz[k]+step*delta;
  const background=cells.sort((a,b)=>a-b)[cells.length>>1];
  const prominence=10*Math.log10(power[k]/Math.max(1e-22,background));
  return {freq,prominence,k,power:power[k]};
}
export function analyzeVital(raw,fc=60){
  if(!valid(fc)||fc<20||fc>120)throw Error('请核对载频，范围 20–120 GHz。');
  const {t,mm,phase,amplitude}=raw,n=t.length;
  if(n<2||n>18000||n!==(mm||phase)?.length)throw Error('时间序列不完整或超出 18,000 行。');
  const dt=(t.at(-1)-t[0])/(n-1),fs=1/dt,seconds=n*dt;
  if(!valid(fs)||fs<7.9999||fs>100.001||seconds<23.999||seconds>180.01)throw Error('请用 8–100 Hz 等间隔采样，保留 24–180 秒。');
  const time=t.map(x=>x-t[0]);
  let jumps=0,drift=0;
  const lambda=wavelength(fc),x=[];
  for(let k=0;k<n;k++){
    if(!valid(time[k])||k&&Math.abs(time[k]-time[k-1]-dt)>.02*dt)throw Error('时间戳不连续或间隔偏差超过 2%，请检查第 '+(k+2)+' 行。');
    if(!valid((mm||phase)[k])||Math.abs((mm||phase)[k])>1e7)throw Error('读数超出范围，请核对单位。');
    if(!mm&&k)drift+=principal(phase[k]-phase[k-1])*lambda/(4*Math.PI);
    x.push(mm?mm[k]-mm[0]:drift);
    if(k&&Math.abs(x[k]-x[k-1])>(mm?1.5:lambda*.195))jumps++;
  }
  const center=(n-1)/2,mean=x.reduce((a,b)=>a+b,0)/n;
  const slope=x.reduce((a,b,i)=>a+(i-center)*(b-mean),0)/(n*(n*n-1)/12);
  const wave=x.map((v,i)=>v-mean-slope*(i-center));
  const spec=spectrum(wave,fs),br=band(spec,.1,.5),hr=band(spec,.8,2);
  const flags=[];
  if(amplitude){
    const mid=amplitude.slice().sort((a,b)=>a-b)[n>>1];
    if(!(mid>0)||amplitude.some(v=>!valid(v)||v<mid*.01))flags.push('回波幅度过低或瞬间掉到接近零，相位不稳定。');
  }
  if(jumps>=2||Math.max(...wave)-Math.min(...wave)>25||Math.abs(slope)*n>20)
    flags.push('变化过快或幅度过大。请检查体动、距离格跳变、采样间隔和相位折叠。');
  if(Math.max(...wave)-Math.min(...wave)<.01)flags.push('没有足够的位移变化。');
  const unusable=!!flags.length;
  const rb=!unusable&&br&&br.prominence>=12&&br.power>Math.max(1e-10,(hr?.power||0)*1e-5)&&br.freq>=.0999&&br.freq<=.5001?br:null;
  let hb=rb&&hr&&hr.prominence>=12&&hr.freq>=.799&&hr.freq<=2.001&&hr.power>rb.power*1e-6?hr:null;
  if(!rb&&!unusable)flags.push('呼吸频段缺少清晰主峰，暂不报告两项估计。');
  if(rb&&!hb)flags.push('较快的节律不够突出，暂不报告心率候选。');
  if(hb){
    const order=Math.round(hb.freq/rb.freq);
    if(order>=2&&Math.abs(hb.freq-order*rb.freq)<1.2/seconds){
      flags.push('快峰紧靠呼吸的 '+order+' 倍频，暂时分不清来源。');hb=null;
    }
  }
  return {time,wave,fs,seconds,breath:rb?rb.freq*60:null,heart:hb?hb.freq*60:null,flags,hz:spec.hz,db:spec.db};
}
