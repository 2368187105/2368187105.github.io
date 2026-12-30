// Sparse comparison on the same, fixed radar coordinate system. No registration.
function grid(step,plane){
  if(![0.1,0.2,0.5,1].includes(step))throw Error('请选择 0.1、0.2、0.5 或 1 米网格。');
  if(!['xy','xz','yz'].includes(plane))throw Error('请选择 XY、XZ 或 YZ 投影。');
}

function bin(x,scale){
  if(!Number.isFinite(x)||Math.abs(x)>1e8)throw Error('点云坐标超出范围。');
  // [i*h, (i+1)*h). Snap only machine-level errors near a boundary.
  const n=x*scale,near=Math.round(n);
  return Math.abs(n-near)<=4*Number.EPSILON*Math.abs(n)?near||0:Math.floor(n);
}

function accumulate(cloud,cells,field,scale,[u,v]){
  if(!Array.isArray(cloud?.frames)||!cloud.frames.length||!(cloud.map instanceof Map))
    throw Error('请提供含有效点的两份点云。');
  let points=0;
  const frames=cloud.frames.length;
  // Every frame in cloudData has at least one valid point. Omitted frame IDs
  // may indicate missing data, not observations of an empty region.
  const seen=new Set();
  for(const f of cloud.frames){
    if(seen.has(f))throw Error('有效帧列表包含重复帧号。');
    seen.add(f);
    const row=cloud.map.get(f);
    if(!Array.isArray(row)||!row.length)throw Error('有效帧缺少对应点云。');
    points+=row.length;
    const occupied=new Set();
    for(const p of row){
      const i=bin(p[u],scale),j=bin(p[v],scale),key=i+','+j;
      if(occupied.has(key))continue;
      occupied.add(key);
      if(!cells.has(key))cells.set(key,{i,j,na:0,nb:0});
      cells.get(key)[field]++;
    }
  }
  return {frames,points,avg:points/frames,skipped:cloud.skipped??0};
}

export function compareClouds(a,b,{step=0.2,plane='xy',minDelta=0.15}={}){
  grid(step,plane);
  if(!Number.isFinite(minDelta)||minDelta<0||minDelta>1)throw Error('差异阈值应在 0 到 1 之间。');
  const union=new Map();
  const statsA=accumulate(a,union,'na',1/step,plane);
  const statsB=accumulate(b,union,'nb',1/step,plane);
  const cells=[...union.values()].sort((p,q)=>p.j-q.j||p.i-q.i);
  const result={cells,statsA,statsB,increased:0,decreased:0,stable:0,peak:null,step,plane,minDelta};
  for(const c of cells){
    c.a=c.na/statsA.frames;
    c.b=c.nb/statsB.frames;
    // Subtract as counts to avoid rounding 0.95 - 0.8 below a 0.15 cutoff.
    c.delta=(c.nb*statsA.frames-c.na*statsB.frames)/(statsA.frames*statsB.frames);
    const magnitude=Math.abs(c.delta);
    c.kind=!magnitude||magnitude<minDelta?'stable':c.delta>0?'increased':'decreased';
    result[c.kind]++;
    if(magnitude>Math.abs(result.peak?.delta??0))result.peak=c;
  }
  return result;
}

export function pairCSV(result,step=result.step,plane=result.plane){
  grid(step,plane);
  if(step!==result.step||plane!==result.plane)throw Error('对比参数已改变，请重新计算。');
  const [u,v]=plane;
  const header=['i','j',u+'_min_m',u+'_max_m',v+'_min_m',v+'_max_m','a_hit_frames','a_frames',
    'b_hit_frames','b_frames','a_fraction','b_fraction','b_minus_a','min_delta','change_sign'];
  const edge=i=>i/(1/step);
  const lines=result.cells.map(c=>[c.i,c.j,edge(c.i),edge(c.i+1),edge(c.j),edge(c.j+1),
    c.na,result.statsA.frames,c.nb,result.statsB.frames,c.a,c.b,c.delta,result.minDelta,
    c.kind==='stable'?0:Math.sign(c.delta)].join(','));
  return [header.join(','),...lines].join('\r\n');
}

// A deterministic teaching scene, not a physical simulation. Both takes see
// the same wall, side returns and two pillars. One reflector moves in X and Y.
export function demoPair(){
  function scene(second){
    const frames=[],map=new Map();
    let radius=0,count=0;
    for(let f=0;f<48;f++){
      const points=[];
      function point(x,y,z){
        const range=Math.hypot(x,y,z);
        points.push({x,y,z,range});
        radius=Math.max(radius,range);
      }
      for(let k=0;k<54;k++){
        if((k*3+f)%8<6)point(-2.65+k*.1,4.65+.03*Math.sin(k+f),.25+.15*((k+f)%9));
      }
      for(let k=0;k<28;k++){
        if((f+k)%5<3)point(-2.65,1.85+k*.1,.6+.2*((k+f)%5));
        if((f+2*k)%5<3)point(2.65,1.85+k*.1,.3+.2*((k+f)%6));
      }
      for(const x of [-1.85,1.85]){
        for(let k=0;k<9;k++)point(x+.06*Math.sin(f+k),3.75+.06*Math.cos(f+k),.15+k*.2);
      }
      for(let i=0;i<8;i++)for(let j=0;j<5;j++){
        if((i+3*j+f)%7<2)continue;
        point((second ? 0.65 : -1.35)+i*.1+.018*Math.sin(f+j),
          (second ? 2.65 : 1.45)+j*.1+.018*Math.cos(f+i),.35+.12*((f+i+j)%6));
      }
      frames.push(f);
      map.set(f,points);
      count+=points.length;
    }
    return {frames,map,count,radius,hasFrame:true,gaps:0,skipped:0,invalidRows:[]};
  }
  return [scene(false),scene(true)];
}
