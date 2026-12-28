import {fmcwScenario} from './fmcw-scenario.mjs';
import {fftPlan} from './rd-core.mjs';

const C=299792458, N=256, durationUs=40;
const plans=new Map();

function singleChirp(distance,bw,nfft) {
  const slope=bw*1000/durationUs, fsHz=N*1e6/durationUs;
  const beat=2*slope*1e12*distance/C;
  const samples=Array.from({length:N},(_,i)=>{
    const phase=2*Math.PI*beat*i/fsHz;
    return [Math.cos(phase),Math.sin(phase)];
  });
  const resolution=C/(2*bw*1e9);
  return {targets:[distance],freqs:[beat],samples,slope,resolution,grid:resolution*N/nfft};
}

// Rectangular window on the acquired I/Q only. Padding leaves the chirp unchanged.
function spectrum(samples,nfft) {
  const buf=new Float64Array(2*nfft);
  let scale=0;
  for (const [i,q] of samples) scale=Math.max(scale,Math.abs(i),Math.abs(q));
  samples.forEach(([i,q],k)=>{
    buf[2*k]=i/scale;
    buf[2*k+1]=q/scale;
  });
  if (!plans.has(nfft)) plans.set(nfft,fftPlan(nfft));
  plans.get(nfft).run(buf,0,2);
  const amp=Array.from({length:nfft/2},(_,k)=>Math.hypot(buf[2*k],buf[2*k+1]));
  const max=Math.max(...amp);
  const db=amp.map(a=>20*Math.log10(Math.max(1e-6,a/max)));
  const peaks=[];
  for (let k=1;k<db.length-1;k++) {
    if (db[k]>=-6 && db[k]>db[k-1] && db[k]>db[k+1]) peaks.push(k);
  }
  return {db,best:amp.indexOf(max),peaks};
}

// distance in m, bw in GHz, sep in cm. Read the strongest bin as best * grid (m).
export function computeTutor({distance=3,bw=1,pair=false,sep=6,nfft=1024}={}) {
  if (typeof pair!=='boolean') throw new RangeError('双目标开关须为布尔值。');
  if (![256,512,1024].includes(nfft)) throw new RangeError('FFT 点数须为 256、512 或 1024。');
  if (![.5,1,2].includes(bw) && !(pair && bw===4))
    throw new RangeError('请选择有效的实验带宽，4 GHz 仅用于双目标。');
  if (!pair && (!Number.isFinite(distance) || distance<1 || distance>9 || !Number.isInteger(distance*10)))
    throw new RangeError('单目标距离须为 1 至 9 米，步长 0.1 米。');

  const {targets,freqs:beats,samples,slope,resolution,grid}=pair
    ? fmcwScenario({bw,sep,nfft,win:'rect'})
    : singleChirp(distance,bw,nfft);
  const delaysNs=targets.map(r=>2*r*1e9/C);
  const {db,best,peaks}=spectrum(samples,nfft);

  // Match the workbench's known-target exercise, including the alignment check.
  let valley=0, split=false;
  if (pair && peaks.length===2) {
    const [i,j]=peaks;
    valley=Math.min(db[i],db[j])-Math.min(...db.slice(i,j+1));
    split=valley>=1 && sep/100>=resolution &&
      peaks.every((p,t)=>Math.abs(p*grid-targets[t])<=Math.max(grid*.51,resolution*.25));
  }
  return {targets,beats,delaysNs,slope,samples,db,grid,resolution,best,peaks,split,valley};
}
