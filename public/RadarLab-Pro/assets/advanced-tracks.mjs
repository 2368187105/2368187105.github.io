import {clusterXY} from './cloud-cluster.mjs?v=1';

// All positions are in metres; time is the difference in frame numbers.
// These process and measurement deviations are illustrative, not a hardware calibration.
const acceleration=.04, position=.08, bearing=.025, initialSpeed=.25;
const alpha=.65,beta=.18,trail=12,maxMissed=2;
const tooDense=()=>new RangeError('跟踪计算量过大。请截取更短的片段、缩小距离范围或提高最少点数。');

function observations(points,eps,minPts){
  if(points.length<minPts)return [];
  const {groups,labels}=clusterXY(points,eps,minPts);
  if(groups>64)throw tooDense();
  const centers=Array.from({length:groups},()=>({x:0,y:0,z:0,points:0}));
  for(let i=0;i<points.length;i++){
    if(labels[i]<0)continue;
    const c=centers[labels[i]],p=points[i];
    c.x+=p.x;c.y+=p.y;c.z+=p.z;c.points++;
  }
  for(const c of centers){c.x/=c.points;c.y/=c.points;c.z/=c.points}
  return centers.sort((a,b)=>a.x-b.x||a.y-b.y||a.z-b.z);
}

// Rectangular Hungarian assignment. Rows are observations and the first columns
// are tracks. Each row can instead use a dummy column. All allowed real costs
// are <=1, so a penalty of rows+1 first maximizes the number of gated matches,
// then minimizes their summed XY distance. Infinite costs stay forbidden.
function hungarian(costs,budget){
  const rows=costs.length,real=costs[0].length,cols=real+rows;
  const u=new Float64Array(rows+1),v=new Float64Array(cols+1);
  const match=new Int32Array(cols+1),parent=new Int32Array(cols+1);
  const slack=new Float64Array(cols+1),used=new Uint8Array(cols+1);
  for(let row=1;row<=rows;row++){
    match[0]=row;
    slack.fill(Infinity);used.fill(0);
    let j=0;
    do{
      budget.left-=cols;
      if(budget.left<0)throw tooDense();
      used[j]=1;
      const i=match[j],values=costs[i-1];
      let delta=Infinity,next=0;
      for(let k=1;k<=cols;k++){
        if(used[k])continue;
        const reduced=(k<=real?values[k-1]:rows+1)-u[i]-v[k];
        if(reduced<slack[k]){slack[k]=reduced;parent[k]=j}
        if(slack[k]<delta){delta=slack[k];next=k}
      }
      for(let k=0;k<=cols;k++){
        if(used[k]){u[match[k]]+=delta;v[k]-=delta}
        else slack[k]-=delta;
      }
      j=next;
    }while(match[j]);
    do{
      const prev=parent[j];
      match[j]=match[prev];j=prev;
    }while(j);
  }
  const result=new Int32Array(rows).fill(-1);
  for(let j=1;j<=real;j++)if(match[j])result[match[j]-1]=j-1;
  return result;
}

function associate(active,centers,frame,gate,method,budget){
  const result=new Int32Array(centers.length).fill(-1);
  if(!active.length||!centers.length)return result;
  const global=method==='hungarian';
  const edges=[],costs=global?centers.map(()=>new Float64Array(active.length).fill(Infinity)):null;
  for(let j=0;j<active.length;j++){
    const {state:s,frame:last}=active[j],dt=frame-last;
    const x=s[0]+dt*s[3],y=s[1]+dt*s[4];
    for(let i=0;i<centers.length;i++){
      const c=centers[i],d=Math.hypot(x-c.x,y-c.y);
      if(d>gate)continue;
      if(global)costs[i][j]=d/gate;
      else edges.push({i,j,d});
    }
  }
  if(global)return hungarian(costs,budget);
  const used=new Uint8Array(active.length);
  edges.sort((a,b)=>a.d-b.d||a.j-b.j||a.i-b.i);
  for(const {i,j} of edges)if(!used[j]&&result[i]===-1){
    used[j]=1;result[i]=j;
  }
  return result;
}

function start(id,c,frame,filter){
  const state=new Float64Array([c.x,c.y,c.z,0,0,0]);
  const P=filter==='ab'?null:new Float64Array(36);
  if(P)for(let i=0;i<6;i++)P[i*7]=(i<3?position:initialSpeed)**2;
  return {id,state,P,frame,path:[]};
}

// Constant velocity with independent continuous white acceleration along each
// axis. Covariance is row-major in state order [x,y,z,vx,vy,vz].
function predict(track,dt){
  const {state:s,P}=track;
  const next=new Float64Array(36);
  for(let a=0;a<3;a++){
    s[a]+=dt*s[3+a];
    for(let b=0;b<3;b++){
      const p=6*a+b,q=a===b?acceleration**2:0;
      next[p]=P[p]+dt*(P[p+3]+P[p+18])+dt**2*P[p+21]+q*dt**3/3;
      next[p+3]=P[p+3]+dt*P[p+21]+q*dt**2/2;
      next[p+18]=P[p+18]+dt*P[p+21]+q*dt**2/2;
      next[p+21]=P[p+21]+q*dt;
    }
  }
  track.P=next;
}

// With independent scalar noises, a sequence of scalar updates is equivalent
// to a batch update. Keep the EKF Jacobian fixed at the prior and subtract the
// effect of earlier measurement corrections on each remaining innovation.
function kalman(track,c,dt,polar){
  predict(track,dt);
  const {state:s,P}=track;
  const [x,y,z]=s,r=Math.hypot(x,y);
  const ph=new Float64Array(6);
  function measure(a,b,h,residual,variance){
    residual-=a*(s[0]-x)+b*(s[1]-y)+h*(s[2]-z);
    for(let i=0;i<6;i++)ph[i]=a*P[6*i]+b*P[6*i+1]+h*P[6*i+2];
    const S=a*ph[0]+b*ph[1]+h*ph[2]+variance;
    for(let i=0;i<6;i++){
      const gain=ph[i]/S;
      s[i]+=gain*residual;
      for(let j=i;j<6;j++)P[j*6+i]=P[i*6+j]=P[i*6+j]-gain*ph[j];
    }
  }
  // The observation is a DBSCAN centroid converted to horizontal range
  // and azimuth, not a raw range-angle reading. +Y forward and +X right.
  // Near the radar origin azimuth is ill-conditioned; use Cartesian updates.
  const range=Math.hypot(c.x,c.y);
  if(polar&&Math.min(r,range)>.15){
    const diff=Math.atan2(c.x,c.y)-Math.atan2(x,y);
    measure(x/r,y/r,0,range-r,position**2);
    measure(y/(r*r),-x/(r*r),0,Math.atan2(Math.sin(diff),Math.cos(diff)),bearing**2);
  }else{
    measure(1,0,0,c.x-x,position**2);
    measure(0,1,0,c.y-y,position**2);
  }
  measure(0,0,1,c.z-z,position**2);
}

function correct(track,c,frame,filter){
  const dt=frame-track.frame,s=track.state;
  if(dt!==1)track.path=[];
  if(dt>0){
    if(filter==='ab'){
      for(const [i,value] of [c.x,c.y,c.z].entries()){
        const prediction=s[i]+s[i+3]*dt,error=value-prediction;
        s[i]=prediction+alpha*error;s[i+3]+=beta*error/dt;
      }
    }else kalman(track,c,dt,filter==='ekf');
  }
  track.frame=frame;
  const [x,y,z]=s;
  track.path=[...track.path.slice(1-trail),{x,y,z,frame}];
  return {id:track.id,x,y,z,path:track.path,points:c.points};
}

/** Drop-in replacement for cloud-tracks.mjs. Only observation-backed positions
 * are returned. Each frame's assignment uses the unmodified priors. A miss
 * never causes extrapolated observations to appear in the output. */
export function buildTracks(data,{eps=.5,minPts=3,gate=.5,limit=Infinity,filter='ab',association='nearest'}={}){
  if(!['ab','kf','ekf'].includes(filter)||!['nearest','hungarian'].includes(association))
    throw Error('请选择有效的滤波和关联算法。');
  if(!Array.isArray(data?.frames)||!(data.map instanceof Map)||data.frames.length<2)
    throw Error('跟踪需要至少两个不同帧号，请导入带 frame 列的多帧点云。');
  if(!Number.isFinite(eps)||eps<=0||!Number.isSafeInteger(minPts)||minPts<1||
     !Number.isFinite(gate)||gate<=0||typeof limit!=='number'||!(limit>=0))
    throw Error('请检查邻域半径、最少点数、关联门限及距离范围。');
  if(data.frames.length>10000)throw tooDense();
  const frames=new Map(),budget={left:24000000};
  let active=[],count=0,previous=-1,pointsSeen=0,comparisons=0;
  for(const frame of data.frames){
    const points=data.map.get(frame);
    if(!Number.isSafeInteger(frame)||frame<=previous||!Array.isArray(points))
      throw Error('帧号须为严格递增的非负整数，每帧须有对应点云数组。');
    previous=frame;
    pointsSeen+=points.length;
    if(pointsSeen>100000)throw tooDense();
    const visible=points.filter(p=>{
      if(!Number.isFinite(p?.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z))
        throw Error('点云的 x、y、z 坐标须为有限数值。');
      const r=Math.hypot(p.x,p.y,p.z);
      if(r>1e8||p.range!=null&&(!Number.isFinite(p.range)||p.range<0))
        throw Error('点云的 x、y、z 和距离须为有效的有限数值。');
      return (p.range??r)<=limit;
    });
    if(visible.length>2000)throw Error('帧 '+frame+' 的可见点超过 2,000 个，请缩小距离范围。');
    comparisons+=visible.length**2;
    if(comparisons>16000000)throw tooDense();
    const centers=observations(visible,eps,minPts);
    active=active.filter(t=>frame-t.frame<=maxMissed+1);
    const matched=associate(active,centers,frame,gate,association,budget);
    const observed=centers.map((c,i)=>{
      let track=active[matched[i]];
      if(!track){track=start(++count,c,frame,filter);active.push(track)}
      return correct(track,c,frame,filter);
    });
    frames.set(frame,observed.sort((a,b)=>a.id-b.id));
  }
  return {frames,count};
}
