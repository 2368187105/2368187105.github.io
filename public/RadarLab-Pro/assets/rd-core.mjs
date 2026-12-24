// FMCW teaching model: analytic I+jQ, positive beat frequency, positive speed receding.
export const defaultConfig = Object.freeze({n:128, m:64, fs:5, slope:25, pri:80, fc:60});
const C = 299792458, TAU = 2*Math.PI;
const finite = Number.isFinite;
const sizeOK = (v,a,b) => Number.isInteger(v) && v>=a && v<=b && (v & (v-1))===0;
const spacing = ({n,m,fs,slope,pri,fc}) => ({
  dr:C*fs/(2*slope*n*1e6), dv:C/(2*fc*pri*m*1e3)
});

export function validateConfig(config) {
  if (!config || typeof config!=='object') throw Error('缺少采样参数。');
  const {n,m,fs,pri} = config;
  if (!sizeOK(n,32,1024)) throw Error('每条 chirp 的采样点数须为 32 至 1024 之间的 2 的幂。');
  if (!sizeOK(m,8,256)) throw Error('chirp 数须为 8 至 256 之间的 2 的幂。');
  for (const [key,title] of [['fs','采样率'],['slope','调频斜率'],['pri','脉冲重复间隔'],['fc','载频']]) {
    if (!finite(config[key]) || config[key]<=0) throw Error(title+'须为正的有限数值。');
  }
  if (n/fs > pri) throw Error('采样时长超过脉冲重复间隔，请提高采样率或增大 PRI。');
  const {dr,dv}=spacing(config);
  if (!(dr>0 && dv>0 && finite(dr*n) && finite(dv*m))) throw Error('参数超出可计算范围，请核对单位。');
}

function checkIQ(iq,config) {
  validateConfig(config);
  if ((!Array.isArray(iq) && !ArrayBuffer.isView(iq)) || iq.length!==2*config.n*config.m)
    throw Error('需要 '+config.m+' 条 chirp，每条 '+config.n+' 个复数样本，I、Q 交替排列。');
  let scale=0;
  for (let k=0;k<iq.length;k++) {
    if (!finite(iq[k])) throw Error('第 '+(1+(k>>1))+' 个样本的 I 或 Q 不是有限数值。');
    scale=Math.max(scale,Math.abs(iq[k]));
  }
  return scale;
}

export function simulate(p,config=defaultConfig) {
  validateConfig(config);
  const {n,m}=config, {dr,dv}=spacing(config);
  if (!p || ![p.ra,p.rb,p.va,p.vb].every(finite)) throw Error('两辆车的距离和速度均须为有限数值。');
  if ([p.ra,p.rb].some(r=>r<0 || r>=dr*n/2))
    throw Error('目标距离须非负，且小于正频段上限 '+(dr*n/2).toPrecision(6)+' m。');
  const iq=new Float64Array(2*n*m);
  // Separate fast/slow phases: no range migration or beat-Doppler coupling.
  // Reduce slow frequency modulo the PRF to preserve the sign convention under aliasing.
  const fx=TAU*(p.ra/dr)/n, gx=TAU*(p.rb/dr)/n;
  const fy=TAU*((p.va%(m*dv))/(m*dv)), gy=TAU*((p.vb%(m*dv))/(m*dv));
  let seed=0x52d10f;
  function noise() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return (seed/4294967296-.5)*.024;
  }
  for (let i=0,k=0;i<m;i++) for (let j=0;j<n;j++) {
    const a=j*fx+i*fy, b=j*gx+i*gy+.7;
    iq[k++]=Math.cos(a)+.8*Math.cos(b)+noise();
    iq[k++]=Math.sin(a)+.8*Math.sin(b)+noise();
  }
  return iq;
}

// In-place radix-2 transform of interleaved complex numbers, with sample stride in doubles.
export function fftPlan(n) {
  const rev=new Uint16Array(n), twiddle=new Float64Array(n), win=new Float64Array(n);
  for (let k=0;k<n;k++) {
    rev[k]=(rev[k>>1]>>1)|((k&1)*(n>>1));
    win[k]=.5-.5*Math.cos(TAU*k/n); // Periodic Hann for a DFT record.
    if (k<n/2) {
      twiddle[2*k]=Math.cos(TAU*k/n);
      twiddle[2*k+1]=-Math.sin(TAU*k/n);
    }
  }
  function run(buf,offset,stride) {
    for (let k=0;k<n;k++) if (rev[k]>k) {
      const a=offset+k*stride, b=offset+rev[k]*stride;
      const r=buf[a], q=buf[a+1];
      buf[a]=buf[b]; buf[a+1]=buf[b+1]; buf[b]=r; buf[b+1]=q;
    }
    for (let half=1;half<n;half*=2) {
      const step=n/half;
      for (let base=0;base<n;base+=half*2) {
        for (let j=0;j<half;j++) {
          const a=offset+(base+j)*stride, b=a+half*stride;
          const c=twiddle[j*step], s=twiddle[j*step+1];
          const re=c*buf[b]-s*buf[b+1], im=s*buf[b]+c*buf[b+1];
          buf[b]=buf[a]-re; buf[b+1]=buf[a+1]-im;
          buf[a]+=re; buf[a+1]+=im;
        }
      }
    }
  }
  return {win,run};
}

// Candidate markers only. Require both proximity to the dominant peak and
// contrast to the median background. This is intentionally not a CFAR detector.
function candidates(db,m,cols,dr,dv) {
  const hist=new Uint32Array(121);
  for (const d of db) hist[Math.floor(-d)]++;
  let count=0, depth=0;
  while (depth<120 && (count+=hist[depth])<db.length/2) depth++;
  const threshold=Math.max(-22,15-depth);
  const peaks=[];
  if (threshold>0) return peaks;
  for (let i=0;i<m;i++) {
    cell: for (let j=0;j<cols;j++) {
      const k=i*cols+j, d=db[k];
      if (d<threshold) continue;
      // Doppler is cyclic at the Nyquist boundary. The retained range axis is not.
      for (let di=-1;di<=1;di++) for (let dj=-1;dj<=1;dj++) {
        if (j+dj<0 || j+dj>=cols) continue;
        const q=((i+di+m)%m)*cols+j+dj;
        if (db[q]>d || (db[q]===d && q<k)) continue cell;
      }
      if (peaks.length===5 && d<=peaks[4].db) continue;
      peaks.push({i,j,range:j*dr,speed:(i-m/2)*dv,db:d});
      peaks.sort((a,b)=>b.db-a.db);
      if (peaks.length>5) peaks.pop();
    }
  }
  return peaks;
}

export function compute(iq,config=defaultConfig,removeDC=false) {
  const scale=checkIQ(iq,config);
  if (typeof removeDC!=='boolean') throw Error('去静态选项须为布尔值。');
  const {n,m}=config, {dr,dv}=spacing(config), cols=n/2;
  const db=new Float32Array(cols*m);
  const result={db,rows:m,cols,dr,dv,peaks:[],empty:true};
  if (!scale) { db.fill(-120); return result; }
  const buf=new Float64Array(iq.length), fast=fftPlan(n), slow=fftPlan(m);
  const mean=new Float64Array(2*n);
  if (removeDC) {
    // Average each fast-time I and Q separately *before* applying the slow-time taper.
    for (let i=0,k=0;i<m;i++) for (let j=0;j<2*n;j++) {
      mean[j]+=(iq[k++]/scale-mean[j])/(i+1);
    }
  }
  for (let i=0,k=0;i<m;i++) {
    for (let j=0;j<n;j++) {
      const w=slow.win[i]*fast.win[j];
      buf[k]=(iq[k]/scale-mean[j*2])*w;
      buf[k+1]=(iq[k+1]/scale-mean[j*2+1])*w;
      k+=2;
    }
    fast.run(buf,2*n*i,2);
  }
  let maximum=0;
  for (let j=0;j<cols;j++) {
    slow.run(buf,2*j,n*2);
    for (let i=0;i<m;i++) {
      const k=2*(i*n+j);
      const index=((i+m/2)%m)*cols+j;
      db[index]=buf[k]*buf[k]+buf[k+1]*buf[k+1];
      maximum=Math.max(maximum,db[index]);
    }
  }
  if (maximum<1e-24) { db.fill(-120); return result; }
  for (let k=0;k<db.length;k++) db[k]=Math.max(-120,Math.min(0,10*Math.log10(db[k]/maximum)));
  result.peaks=candidates(db,m,cols,dr,dv);
  result.empty=!result.peaks.length;
  return result;
}

const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/;
export function parseIQ(text,config=defaultConfig) {
  validateConfig(config);
  const {n,m}=config;
  if (typeof text!=='string' || !text.trim()) throw Error('请提供包含复数 I、Q 样本的 CSV 或 TXT。');
  const lines=text.trim().split(/\r\n?|\n/);
  const separator=lines[0].includes(',') ? ',' : /[ \t]+/;
  const fields=row=>row.trim().split(separator).map(v=>v.trim());
  const first=fields(lines[0]), names=first.join(',').toLowerCase();
  const indexed=names==='chirp,sample,i,q';
  const offset=indexed || names==='i,q' ? 1 : 0;
  if (!offset && (first.length!==2 || !first.every(v=>decimal.test(v))))
    throw Error('仅支持表头 I,Q 或 chirp,sample,I,Q，或无表头的两列 I Q。请勿导入点云或距离谱。');
  if (lines.length-offset!==m*n)
    throw Error('需要 '+m+' 条 chirp × '+n+' 点，共 '+m*n+' 行复数样本，当前有 '+(lines.length-offset)+' 行。');
  const iq=new Float64Array(2*m*n);
  let start=0;
  for (let k=0;k<n*m;k++) {
    const row=fields(lines[k+offset]), line=k+offset+1;
    if (row.length!==(indexed?4:2)) throw Error('第 '+line+' 行列数不符，请检查分隔符和空行。');
    if (indexed) {
      if (!k) start=Number(row[0]);
      if ((start!==0 && start!==1) || !/^\d+$/.test(row[0]) || !/^\d+$/.test(row[1]) ||
          Number(row[0])!==start+Math.floor(k/n) || Number(row[1])!==start+k%n)
        throw Error('第 '+line+' 行索引不连续。chirp 与 sample 须同时从 0 或 1 开始，每条 chirp 重置 sample。');
    }
    for (let j=0;j<2;j++) {
      const s=row[row.length-2+j], v=Number(s);
      if (!decimal.test(s) || !finite(v)) throw Error('第 '+line+' 行的 I、Q 必须为有限十进制数。');
      iq[2*k+j]=v;
    }
  }
  return iq;
}

export function iqCSV(iq,config=defaultConfig) {
  checkIQ(iq,config);
  const {n,m}=config;
  const rows=['chirp,sample,I,Q'], num=x=>Object.is(x,-0)?'-0':String(x);
  for (let k=0;k<n*m;k++) rows.push([Math.floor(k/n),k%n,num(iq[2*k]),num(iq[2*k+1])].join(','));
  return rows.join('\n')+'\n';
}

