import {fftPlan} from './rd-core.mjs?v=2';

// One narrowband range gate, calibrated horizontal half-wavelength ULA.
// One row is ONE simultaneous observation of all sensors: [I0,Q0,I1,Q1,...].
// A positive phase gradient means positive azimuth. No temporal demeaning:
// a coherent constant return could otherwise disappear entirely.
const NFFT=1024;
const plan=fftPlan(NFFT);
const limit=4096;
const finite=Number.isFinite;
const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/;
const rad=Math.PI/180;
const validSize=(m,n)=>{
  if(!Number.isInteger(m)||m<2||m>32)throw Error('每次快拍需要 2–32 个阵元，逐对排列 I,Q。');
  if(!Number.isInteger(n)||n<1||n>limit)throw Error('请提供 1–4096 次快拍。');
};

export function parseAngles(csvText){
  if(typeof csvText!=='string'||!csvText.trim())throw Error('没有快拍数据。');
  if(csvText.length>16*1024*1024)throw Error('快拍文本太大，请先分段。');
  const lines=csvText.trim().split(/\r\n?|\n/,limit+2);
  const delim=lines[0].includes(',')?',':/[ \t]+/;
  const fields=line=>{
    if(line.length>8192)throw Error('单行过长，请按每行一个快拍排列。');
    return line.trim().split(delim).map(x=>x.trim());
  };
  const first=fields(lines[0]),m=first.length/2;
  const header=!first.every(x=>decimal.test(x));
  if(header&&!first.every((x,k)=>x.toLowerCase()===(k%2?'q':'i')+Math.floor(k/2)))
    throw Error('列名应为 I0,Q0,I1,Q1,…，或直接给出数值。需要同一距离单元的阵列快拍。');
  validSize(m,lines.length-Number(header));
  const rows=[];
  for(let i=Number(header);i<lines.length;i++){
    const values=fields(lines[i]);
    if(values.length!==2*m)throw Error('第 '+(i+1)+' 行列数不符，应为 '+(2*m)+' 列。');
    if(!values.every(x=>decimal.test(x)&&finite(+x)))
      throw Error('第 '+(i+1)+' 行包含空值或无效 I/Q。');
    rows.push(Float64Array.from(values,Number));
  }
  return rows;
}

// Independent, constant-amplitude plane waves with circular Gaussian noise.
// snr is the per-source, per-sensor SNR before coherent summation.
export function demoAngles({sensors=8,snapshots=128,angles=[-6,6],snr=15,coherent=false,seed=42}={}){
  validSize(sensors,snapshots);
  if(!Array.isArray(angles)||angles.length<1||angles.length>32||
      !angles.every(v=>finite(v)&&Math.abs(v)<=90))throw Error('请给出 −90° 到 90° 之间的信源方向。');
  if(!finite(snr)||snr< -60||snr>100)throw Error('仿真单源信噪比范围为 −60 到 100 dB。');
  if(typeof coherent!=='boolean'||!Number.isSafeInteger(seed))throw Error('请检查相干设置与随机种子。');
  const tau=Math.PI*2;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+.5)/4294967296;
  const noise=10**(-snr/20);
  const shifts=angles.map(a=>Math.PI*Math.sin(rad*a));
  return Array.from({length:snapshots},()=>{
    const row=new Float64Array(2*sensors);
    const phases=shifts.map(()=>random()*tau);
    for(let j=0;j<sensors;j++){
      const arg=tau*random(),mag=noise*Math.sqrt(-Math.log(random()));
      let x=mag*Math.cos(arg),y=mag*Math.sin(arg);
      for(let k=0;k<shifts.length;k++){
        const phase=phases[coherent?0:k]+j*shifts[k];
        x+=Math.cos(phase);y+=Math.sin(phase);
      }
      row[2*j]=x;row[2*j+1]=y;
    }
    return row;
  });
}

function inputs(rows){
  if(!Array.isArray(rows))throw Error('请输入逐行排列的复数快拍。');
  const m=rows[0]?.length/2;
  validSize(m,rows.length);
  let scale=0;
  for(const [i,x] of rows.entries()){
    if((!Array.isArray(x)&&!ArrayBuffer.isView(x))||x.length!==2*m)
      throw Error('第 '+(i+1)+' 次快拍的阵元数不一致。');
    for(const v of x){
      if(!finite(v))throw Error('第 '+(i+1)+' 次快拍的 I/Q 不是有限数值。');
      scale=Math.max(scale,Math.abs(v));
    }
  }
  if(!scale)throw Error('所有快拍均为零，无法测角。');
  return {m,scale};
}

// Real symmetric representation [Re R, -Im R; Im R, Re R]. Eigenvalues
// occur in equal pairs. A complex projection is the sum of two real ones.
function moments(rows,m,scale){
  const n=2*m,mat=new Float64Array(n*n);
  const buf=new Float64Array(2*NFFT),fft=new Float64Array(NFFT);
  for(const row of rows){
    buf.fill(0);
    for(let j=0;j<n;j++)buf[j]=row[j]/scale;
    for(let a=0;a<m;a++)for(let b=0;b<m;b++){
      const i=a*n+b,u=buf[2*a],v=buf[2*a+1],x=buf[2*b],y=buf[2*b+1];
      mat[i]+=u*x+v*y;
      mat[i+m]+=u*y-v*x;
    }
    plan.run(buf,0,2);
    for(let k=0;k<NFFT;k++)fft[k]+=buf[2*k]**2+buf[2*k+1]**2;
  }
  let trace=0;
  for(let a=0;a<m;a++)trace+=mat[a*n+a];
  // Normalize to unit mean sensor power so the loading setting directly
  // equals the added diagonal and arbitrary input units cancel.
  const factor=m/trace;
  for(let a=0;a<m;a++)for(let b=0;b<m;b++){
    const i=a*n+b;
    mat[i]*=factor;mat[i+m]*=factor;
    mat[i+m*n+m]=mat[i];mat[i+m*n]=-mat[i+m];
  }
  return {fft,mat};
}

// Cyclic Jacobi rotations. The columns of V diagonalize the real embedding.
// The separated scale and the 64×64 dimension bound keep the solver small.
function diagonalize(matrix,n){
  const A=matrix.slice(),V=new Float64Array(n*n);
  for(let i=0;i<n;i++)V[i*n+i]=1;
  for(let sweep=0;sweep<48;sweep++){
    let done=true;
    for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){
      const off=A[p*n+q];
      if(Math.abs(off)<1e-14)continue;
      done=false;
      const diff=A[q*n+q]-A[p*n+p];
      const t=2*off/(diff+(diff<0?-1:1)*Math.hypot(diff,2*off));
      const c=1/Math.hypot(1,t),s=c*t;
      A[p*n+p]-=t*off;A[q*n+q]+=t*off;
      A[p*n+q]=A[q*n+p]=0;
      for(let j=0;j<n;j++){
        const jp=j*n+p,jq=j*n+q,x=V[jp],y=V[jq];
        V[jp]=c*x-s*y;V[jq]=s*x+c*y;
        if(j===p||j===q)continue;
        const a=A[jp],b=A[jq];
        A[jp]=A[p*n+j]=c*a-s*b;
        A[jq]=A[q*n+j]=s*a+c*b;
      }
    }
    if(done){
      const ids=Array.from({length:n},(_,i)=>i).sort((i,j)=>A[j*n+j]-A[i*n+i]);
      const values=[],vectors=[];
      for(let k=0;k<n;k+=2){
        const a=ids[k],b=ids[k+1];
        values.push(Math.max(0,(A[a*n+a]+A[b*n+b])/2));
        for(const col of [a,b]){
          const v=new Float64Array(n);
          for(let row=0;row<n;row++)v[row]=V[row*n+col];
          vectors.push(v);
        }
      }
      return {values,vectors};
    }
  }
  throw Error('协方差分解没有收敛，请检查输入。');
}

function dot(x,y){
  let out=0;
  for(let i=0;i<x.length;i++)out+=x[i]*y[i];
  return out;
}

function normalized(power){
  const max=Math.max(...power);
  return power.map(x=>10*Math.log10(Math.max(1e-10,x/max)));
}

// Display candidates only. Never force K directions when there is one
// unresolved lobe. ±90° are the same sampled phase, so exclude that bin.
function findPeaks(angles,db,k){
  if(!db||Math.max(...db)-Math.min(...db)<1e-6)return [];
  const list=[];
  for(let i=1;i<db.length-1;i++)
    if(db[i]>=-10&&db[i]>db[i-1]&&db[i]>=db[i+1])list.push(i);
  return list.sort((a,b)=>db[b]-db[a]).slice(0,k).map(i=>angles[i]).sort((a,b)=>a-b);
}

export function angleSpectra(rows,{sources,loading=.01}={}){
  const {m,scale}=inputs(rows),n=m*2;
  if(sources===undefined)sources=Math.min(m-1,2);
  if(!Number.isInteger(sources)||sources<1||sources>=m)
    throw Error('信源数应为 1 至 '+(m-1)+' 的整数，须小于阵元数。');
  if(!finite(loading)||loading<0||loading>1)throw Error('对角加载系数应为 0 至 1。');
  const {mat,fft:bins}=moments(rows,m,scale);
  const {values,vectors}=diagonalize(mat,n);
  const warnings=[],tol=values[0]*1e-12;
  const zeroChannels=[];
  for(let j=0;j<m;j++)if(mat[j*n+j]<=tol)zeroChannels.push(j);
  if(zeroChannels.length)warnings.push('阵元 '+zeroChannels.join('、')+' 的功率接近零，请核对通道和校准。');
  if(rows.length<m)warnings.push('快拍数少于阵元数，样本协方差秩不足。增加独立快拍可改善稳定性。');
  const capon=values[m-1]+loading>tol?[]:null;
  if(!capon)warnings.push('协方差奇异或病态，Capon 已停用。请增大对角加载。');
  else if(values[m-1]<=tol)warnings.push('协方差秩不足，Capon 依赖对角加载，尖峰可能不可靠。');
  const gap=values[sources-1]-values[sources];
  const music=rows.length>sources&&gap>tol?[]:null;
  if(!music)warnings.push('快拍不足或信号与噪声子空间无法分开，MUSIC 已停用。请核对信源数。');
  else if(gap<.25*values[sources])
    warnings.push('信号与噪声特征值接近，MUSIC 峰可能不可靠。请核对信源数、相干性和信噪比。');

  const angles=[],fft=[],bartlett=[],a=new Float64Array(n);
  for(let k=0;k<=NFFT;k++){
    const u=2*k/NFFT-1;
    angles.push(Math.asin(u)/rad);
    fft.push(bins[(k+NFFT/2)%NFFT]);
    for(let j=0;j<m;j++){
      a[j]=Math.cos(Math.PI*u*j);a[j+m]=Math.sin(Math.PI*u*j);
    }
    let conventional=0,inverse=0,noise=0;
    for(let j=0;j<n;j++){
      let row=0;
      for(let b=0;b<n;b++)row+=mat[j*n+b]*a[b];
      conventional+=row*a[j];
    }
    bartlett.push(Math.max(0,conventional));
    // Solve both adaptive scans in the Hermitian eigensystem. Loading is
    // applied to the Capon denominator only, never to the signal/noise gap.
    for(let j=0;j<m;j++){
      const weight=dot(a,vectors[2*j])**2+dot(a,vectors[2*j+1])**2;
      if(capon)inverse+=weight/(values[j]+loading);
      if(j>=sources)noise+=weight;
    }
    if(capon)capon.push(1/inverse);
    if(music)music.push(1/Math.max(noise,m*1e-14));
  }
  const result={angles,fft:normalized(fft),bartlett:normalized(bartlett),
    capon:capon&&normalized(capon),music:music&&normalized(music),
    peaks:{},eigenvalues:values,warnings,sensors:m,snapshots:rows.length};
  for(const key of ['fft','bartlett','capon','music'])
    result.peaks[key]=findPeaks(angles,result[key],sources);
  if(result.fft[0]>-1)warnings.push('接近端射方向时 ±90° 无法区分，端点不标为独立峰。');
  return result;
}
