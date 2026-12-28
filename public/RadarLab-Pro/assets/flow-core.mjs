import {defaultConfig, validateConfig, fftPlan} from './rd-core.mjs?v=2';

import {extraNoise} from './cfar-extra.mjs';

const C = 299792458;
function taper(plan,length,name) {
  if(name==='hann')return plan.win;
  if(!['rect','hamming','blackman'].includes(name))throw Error('未支持的窗函数。');
  return Float64Array.from({length},(_,i)=>{
    const x=2*Math.PI*i/length;
    if(name==='rect')return 1;
    return name==='hamming' ? .54-.46*Math.cos(x):.42-.5*Math.cos(x)+.08*Math.cos(2*x);
  });
}
const finite = Number.isFinite;
const dbOf = p => 10*Math.log10(Math.max(1e-30,p));
const nullPosition = {x:null, y:null, z:null, az:null, el:null};

function relativeDb(power, max) {
  const db = new Float32Array(power.length);
  if (!max) return db.fill(-300);
  for (let k=0; k<power.length; k++) db[k] = dbOf(power[k]/max);
  return db;
}

// Interleaved complex samples: chirp-major within each synchronous receiver.
// A common input scale preserves relative channel amplitudes without overflowing
// the FFT. The unrounded linear power, not the display in dB, feeds detection.
export function transform(channels, c=defaultConfig, dc=false, {removeMean=false,mti=false,fastWindow='hann',slowWindow='hann'}={}) {
  validateConfig(c);
  if (!Array.isArray(channels) || ![1,4].includes(channels.length))
    throw Error('需要 1 或 4 个同步接收通道。');
  if (typeof dc!=='boolean') throw Error('去静态选项须为布尔值。');
  if(typeof mti!=='boolean'||typeof removeMean!=='boolean')throw Error('预处理开关须为布尔值。');
  if(![fastWindow,slowWindow].every(key=>['hann','rect','hamming','blackman'].includes(key)))throw Error('未支持的窗函数。');
  if(dc&&mti)throw Error('请选择一种慢时间去杂波方法。');
  const {n,m,fs,slope,fc,pri} = c;
  const cols=n/2, cells=m*cols, size=2*n*m, count=channels.length;
  let scale=0;
  for (const iq of channels) {
    if (!(iq instanceof Float64Array) || iq.length!==size)
      throw Error('每通道需要 '+m+' 条 chirp，每条 '+n+' 个交织的 I、Q 复数样本。');
    for (let k=0;k<size;k++) {
      if (!finite(iq[k])) throw Error('接收通道的 I、Q 样本必须是有限数值。');
      scale=Math.max(scale,Math.abs(iq[k]));
    }
  }
  const power=new Float64Array(cells), profilePower=new Float64Array(cols);
  // Keep complex cells only for angle estimation, in the same order as the RD map.
  const spectra=count===4 ? channels.map(()=>new Float64Array(2*cells)) : [];
  let maximum=0;
  if (scale>0) {
    const fast=fftPlan(n), slow=fftPlan(m);
    const wx=taper(fast,n,fastWindow),wy=taper(slow,m,slowWindow);
    const buffer=new Float64Array(size), mean=new Float64Array(2*n);
    for (let rx=0;rx<count;rx++) {
      const iq=channels[rx], spectrum=spectra[rx];
      if (dc) {
        mean.fill(0);
        for (let i=0,k=0;i<m;i++) for (let j=0;j<2*n;j++)
          mean[j]+=(iq[k++]/scale-mean[j])/(i+1);
      }
      for (let i=0;i<m;i++) {
        const start=2*n*i;
        let mr=0,mi=0;
        for (let j=0,k=start;j<n;j++,k+=2) {
          // Two-pulse canceller has no predecessor at the frame boundary.
          const prev=mti?k-(i?2*n:0):0;
          const re=iq[k]/scale-(mti?iq[prev]/scale:mean[2*j]);
          const im=iq[k+1]/scale-(mti?iq[prev+1]/scale:mean[2*j+1]);
          buffer[k]=re;buffer[k+1]=im;
          if(removeMean){mr+=(re-mr)/(j+1);mi+=(im-mi)/(j+1)}
        }
        for(let j=0,k=start;j<n;j++,k+=2){
          buffer[k]=(buffer[k]-mr)*wx[j];buffer[k+1]=(buffer[k+1]-mi)*wx[j];
        }
        fast.run(buffer,start,2);
        // Range-only profile must precede the Doppler taper and transform.
        for (let j=0,k=start;j<cols;j++,k+=2) {
          const re=buffer[k], im=buffer[k+1];
          profilePower[j]+=(re*re+im*im)/(m*count);
          buffer[k]=re*wy[i];
          buffer[k+1]=im*wy[i];
        }
      }
      for (let j=0;j<cols;j++) {
        slow.run(buffer,2*j,2*n);
        for (let i=0,k=2*j;i<m;i++,k+=2*n) {
          const q=((i+m/2)%m)*cols+j, re=buffer[k], im=buffer[k+1];
          if (spectrum) { spectrum[2*q]=re; spectrum[2*q+1]=im; }
          power[q]+=(re*re+im*im)/count;
          maximum=Math.max(maximum,power[q]);
        }
      }
    }
  }
  return {
    rows:m, cols, dr:C*fs/(2*slope*n*1e6), dv:C/(2*fc*pri*m*1e3),
    db:relativeDb(power,maximum), profile:relativeDb(profilePower,Math.max(...profilePower)),
    empty:maximum===0, peaks:[], count, power, maximum, spectra
  };
}

// For L independent, equal-noise channels and N independent training cells,
// CUT / mean(training) has the F(2L,2NL) law. Integrating the integer-shape
// gamma survival function over the training sum gives this finite series.
// Hann tapering correlates nearby cells, so this Pfa is a nominal setting.
function caFactor(N,L,pfa) {
  const logP=Math.log(pfa);
  if (L===1) return N*Math.expm1(-logP/N);
  function logTail(a) {
    const u=a/(N+a);
    let term=1, sum=1;
    for (let k=1;k<L;k++) {
      term*=u*(N*L+k-1)/k;
      sum+=term;
    }
    return Math.log(sum)-N*L*Math.log1p(a/N);
  }
  let lo=0, hi=1;
  while (logTail(hi)>logP) hi*=2;
  for (let iter=0;iter<64;iter++) {
    const mid=(lo+hi)/2;
    if (logTail(mid)>logP) lo=mid;
    else hi=mid;
  }
  return (lo+hi)/2;
}

function direction(spectra,q,r,snr) {
  if (spectra.length!==4 || snr<8 || !(r>0)) return nullPosition;
  const k=2*q;
  const amplitudes=spectra.map(v=>Math.hypot(v[k],v[k+1]));
  const min=Math.min(...amplitudes);
  if (!min || Math.max(...amplitudes)>4*min) return nullPosition;
  // Phase at receiver b minus phase at a. Average parallel pairs on the circle.
  function phase(a,b) {
    const u=spectra[a], v=spectra[b];
    return Math.atan2(v[k+1]*u[k]-v[k]*u[k+1],v[k]*u[k]+v[k+1]*u[k+1]);
  }
  function cosine(a,b) {
    if (Math.cos(a-b)<Math.SQRT1_2) return NaN; // Parallel baselines disagree by >45°.
    return Math.atan2(Math.sin(a)+Math.sin(b),Math.cos(a)+Math.cos(b))/Math.PI;
  }
  const ux=cosine(phase(0,1),phase(2,3));
  const uz=cosine(phase(0,2),phase(1,3));
  const forward2=1-ux*ux-uz*uz;
  if (!(forward2>1e-10)) return nullPosition; // Invalid cosines or grazing ambiguity.
  const uy=Math.sqrt(forward2);
  return {x:r*ux,y:r*uy,z:r*uz,az:Math.atan2(ux,uy)*180/Math.PI,el:Math.asin(uz)*180/Math.PI};
}

// Sum disjoint strips instead of subtracting two large, nearly equal squares.
// Each fixed-length interval intersects at most two blocks of its own width.
// Suffix + prefix gives all interval sums in linear time without cancellation
// when a bright target is surrounded by a much weaker training ring.
function trainingSums(power,rows,cols,train,guard) {
  const r=train+guard, span=Math.max(rows,cols);
  const prefix=new Float64Array(span), sums=new Float64Array(span);
  function scan(src,start,stride,length,width) {
    for (let i=0;i<length;i++) {
      prefix[i]=src[start+i*stride]+(i%width ? prefix[i-1] : 0);
    }
    let suffix=0;
    for (let i=length-1;i>=0;i--) {
      suffix=src[start+i*stride]+((i+1)%width ? suffix : 0);
      if (i+width<=length) sums[i]=suffix+(i%width ? prefix[i+width-1] : 0);
    }
  }
  const wide=new Float64Array(power.length), sides=new Float64Array(power.length);
  for (let i=0;i<rows;i++) {
    const start=i*cols;
    scan(power,start,1,cols,2*r+1);
    for (let j=r;j<cols-r;j++) wide[start+j]=sums[j-r];
    scan(power,start,1,cols,train);
    for (let j=r;j<cols-r;j++) sides[start+j]=sums[j-r]+sums[j+guard+1];
  }
  for (let j=r;j<cols-r;j++) {
    scan(wide,j,cols,rows,train);
    for (let i=r;i<rows-r;i++) wide[i*cols+j]=sums[i-r]+sums[i+guard+1];
    scan(sides,j,cols,rows,2*guard+1);
    for (let i=r;i<rows-r;i++) wide[i*cols+j]+=sums[i-guard];
  }
  return wide;
}

export function detect(d,{train=4,guard=1,pfa=1e-5,method='CA',factor=5,percentile=75}={}) {
  if (!d || ![1,4].includes(d.count) || d.power?.length!==d.rows*d.cols ||
      d.db?.length!==d.rows*d.cols || d.spectra?.length!==(d.count===4?4:0))
    throw Error('请先计算距离–多普勒谱。');
  const {rows,cols,power,maximum,db,dr,dv,spectra}=d;
  const radius=train+guard;
  if (!Number.isInteger(train) || train<1 || !Number.isInteger(guard) || guard<0 ||
      2*radius+1>Math.min(rows,cols))
    throw Error('每侧训练格至少为 1，保护格至少为 0，且完整方窗必须能放进谱图。');
  if (!finite(pfa) || !(pfa>0 && pfa<1)) throw Error('标称虚警概率须在 0 与 1 之间。');
  const training=(2*radius+1)**2-(2*guard+1)**2;
  if(!['CA','GOCA','SOCA','OS'].includes(method))throw Error('未知检测方法。');
  if(!finite(factor)||factor<=0||!finite(percentile)||percentile<=0||percentile>100)throw Error('门限倍数或排序位置无效。');
  const rank=Math.ceil(training*percentile/100);
  const alpha=method==='CA'?caFactor(training,d.count,pfa):factor;
  const tested=(rows-2*radius)*(cols-2*radius);
  const threshold=new Float32Array(power.length).fill(NaN);
  const ring=method==='CA'?trainingSums(power,rows,cols,train,guard)
    :extraNoise(power,rows,cols,train,guard,method,rank);
  // A noiseless bin-centred sinusoid still produces roundoff elsewhere.
  // Suppress numerical residue only in peak picking; preserve the raw map and thresholds.
  const roundoff=maximum*(16*Number.EPSILON*(rows+2*cols))**2;
  const peaks=[];
  for (let i=radius;i<rows-radius;i++) {
    cell: for (let j=radius;j<cols-radius;j++) {
      const k=i*cols+j;
      const noise=method==='CA'?ring[k]/training:ring[k];
      const limit=alpha*noise;
      threshold[k]=maximum ? dbOf(limit/maximum) : -300;
      if (!(power[k]>limit && power[k]>roundoff)) continue;
      // Keep the 8-neighbour maximum. Equal adjacent values use row-major order.
      for (let a=-1;a<=1;a++) for (let b=-1;b<=1;b++) {
        const q=k+a*cols+b;
        if (power[q]>power[k] || (power[q]===power[k] && q<k)) continue cell;
      }
      peaks.push({k,noise});
    }
  }
  peaks.sort((a,b)=>power[b.k]-power[a.k] || a.k-b.k);
  const hits=peaks.slice(0,128).map(({k,noise})=>{
    const i=Math.floor(k/cols), j=k%cols, range=j*dr, speed=(i-rows/2)*dv;
    const snr=dbOf(power[k]/maximum)-dbOf(noise/maximum);
    return {i,j,range,speed,db:db[k],threshold:threshold[k],snr,
      ...direction(spectra,k,range,snr)};
  });
  return {hits,total:peaks.length,tested,threshold,training,alpha,method,rank};
}

