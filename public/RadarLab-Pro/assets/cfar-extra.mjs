// All outputs are linear noise estimates, without a detection multiplier.
// Only cells with a complete training ring are written.
export function extraNoise(power,rows,cols,train,guard,method,rank) {
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows<1 || cols<1 ||
      power?.length!==rows*cols) throw Error('功率图尺寸与行列数不匹配。');
  const r=train+guard;
  if (!Number.isInteger(train) || train<1 || !Number.isInteger(guard) || guard<0 ||
      2*r+1>Math.min(rows,cols)) throw Error('训练窗和保护窗必须能放进功率图。');
  const size=(2*r+1)**2-(2*guard+1)**2;
  if (!['GOCA','SOCA','OS'].includes(method)) throw Error('仅支持 GOCA、SOCA 或 OS。');
  if (method==='OS' && (!Number.isInteger(rank) || rank<1 || rank>size))
    throw Error('OS 排名应为 1 到 '+size+' 的整数。');
  for (let k=0;k<power.length;k++) {
    if (!Number.isFinite(power[k]) || power[k]<0) throw Error('线性功率须为非负有限数值。');
  }
  if (method==='OS') return ordered(power,rows,cols,r,guard,rank);
  return splitMeans(power,rows,cols,r,guard,size/2,method==='GOCA');
}

// For each Doppler row, sum disjoint vertical strips. Avoid subtraction
// of large cumulative sums when a bright reflector is inside the guard.
function splitMeans(power,rows,cols,r,g,half,greater) {
  const result=new Float64Array(power.length);
  const top=new Float64Array(cols), bottom=new Float64Array(cols), full=new Float64Array(cols);
  for (let i=r;i<rows-r;i++) {
    const base=i*cols;
    for (let j=0;j<cols;j++) {
      const k=base+j;
      let above=0, below=0, middle=power[k];
      for (let d=cols;d<=g*cols;d+=cols) middle+=power[k-d]+power[k+d];
      for (let d=(g+1)*cols;d<=r*cols;d+=cols) {
        above+=power[k-d];
        below+=power[k+d];
      }
      top[j]=above;
      bottom[j]=below;
      full[j]=above+middle+below;
    }
    for (let j=r;j<cols-r;j++) {
      // Split along range, assigning the centre column above to the
      // left and below to the right. Both halves contain size / 2 cells.
      let left=top[j], right=bottom[j];
      for (let d=1;d<=g;d++) {
        left+=top[j-d]+bottom[j-d];
        right+=top[j+d]+bottom[j+d];
      }
      for (let d=g+1;d<=r;d++) {
        left+=full[j-d];
        right+=full[j+d];
      }
      result[base+j]=(greater?Math.max(left,right):Math.min(left,right))/half;
    }
  }
  return result;
}

// Sort the whole map once. Each cell gets its own slot, even for ties.
// The three histogram levels count active slots in groups of 4096, 64
// and 1. No rounding to dB bins and no per-window sort.
function ordered(power,rows,cols,r,g,rank) {
  const len=power.length, result=new Float64Array(len);
  const order=new Uint32Array(len), slot=new Uint32Array(len);
  for (let k=0;k<len;k++) order[k]=k;
  order.sort((a,b)=>power[a]-power[b]);
  for (let k=0;k<len;k++) slot[order[k]]=k;
  const coarse=new Uint32Array(Math.ceil(len/4096));
  const middle=new Uint32Array(Math.ceil(len/64)), active=new Uint8Array(len);
  function change(index,delta) {
    const k=slot[index];
    coarse[k>>>12]+=delta;
    middle[k>>>6]+=delta;
    active[k]+=delta;
  }
  for (let i=r;i<rows-r;i++) {
    const base=i*cols;
    coarse.fill(0);
    middle.fill(0);
    active.fill(0);
    for (let y=-r;y<=r;y++) {
      const start=base+y*cols;
      for (let x=0;x<=2*r;x++) {
        if (Math.abs(y)>g || Math.abs(x-r)>g) change(start+x,1);
      }
    }
    for (let j=r;j<cols-r;j++) {
      let k=rank, bin=0;
      while (k>coarse[bin]) k-=coarse[bin++];
      bin*=64;
      while (k>middle[bin]) k-=middle[bin++];
      bin*=64;
      while (k>active[bin]) k-=active[bin++];
      result[base+j]=power[order[bin]];
      if (j===cols-r-1) break;
      // Slide one column. Newly guarded cells leave the histogram,
      // and cells on the old left guard boundary rejoin the ring.
      for (let y=-r;y<=r;y++) {
        const k=base+j+y*cols;
        change(k-r,-1);
        change(k+r+1,1);
        if (Math.abs(y)<=g) {
          change(k+g+1,-1);
          change(k-g,1);
        }
      }
    }
  }
  return result;
}
