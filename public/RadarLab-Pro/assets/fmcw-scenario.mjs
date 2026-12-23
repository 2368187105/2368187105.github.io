// One noiseless chirp shared by the FMCW lesson and the analysis workbench.
// fs and slope use the workbench's MS/s and MHz/μs. Signal generation uses SI.
const C=299792458, N=256, durationUs=40;
const fs=N/durationUs, fsHz=fs*1e6;

export function fmcwScenario({bw=1,sep=6,nfft=256,win='rect'}={}){
  if(!Number.isFinite(bw)||!Number.isInteger(bw*10)||bw<.5||bw>4||
     !Number.isInteger(sep)||sep<1||sep>60||
     ![256,512,1024].includes(nfft)||!['rect','hann'].includes(win)){
    throw new RangeError('请检查双目标实验的带宽、间距、FFT 点数和窗函数。');
  }
  const slope=bw*1000/durationUs, slopeHzPerSec=slope*1e12;
  const targets=[1,1+sep/100];
  const freqs=targets.map(r=>2*slopeHzPerSec*r/C);
  // Raw I/Q, no DC removal or window here. Apply the chosen window once,
  // over the 256 acquired samples, before zero-padding in either transform.
  const samples=Array.from({length:N},(_,n)=>{
    const a=2*Math.PI*freqs[0]*n/fsHz;
    const b=2*Math.PI*freqs[1]*n/fsHz+Math.PI/3;
    return [Math.cos(a)+.8*Math.cos(b), Math.sin(a)+.8*Math.sin(b)];
  });
  return {
    bw,sep,nfft,win,fs,slope,fsHz,slopeHzPerSec,sign:1,removeMean:false,
    samples,targets,freqs,resolution:C/(2*bw*1e9),
    grid:C*fsHz/(2*slopeHzPerSec*nfft),rangeMax:C*fsHz/(4*slopeHzPerSec)
  };
}

export function parseFmcwScenario(query){
  const params=new URLSearchParams(query);
  if(params.get('lab')!=='fmcw')return null;
  const options={};
  for(const [key,value] of params){
    if(params.getAll(key).length!==1)return null;
    if(key==='lab')continue;
    if(key==='win'){options.win=value;continue}
    if(!['bw','sep','nfft'].includes(key))return null;
    if(key==='bw' ? !/^(?:\d|\d?\.\d)$/.test(value) : !/^[1-9]\d{0,3}$/.test(value))return null;
    options[key]=Number(value);
  }
  try{return fmcwScenario(options)}catch{return null}
}
