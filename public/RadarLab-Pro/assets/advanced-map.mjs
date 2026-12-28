// Local 2-D registration. A measurement z_ij maps point coordinates from scan
// j into scan i. A world pose maps local radar coordinates into frame zero.
const origin=()=>({x:0,y:0,yaw:0});
const wrap=t=>Math.atan2(Math.sin(t),Math.cos(t));
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function transform(points,pose){
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
  return points.map(p=>({x:c*p.x-s*p.y+pose.x,y:s*p.x+c*p.y+pose.y}));
}
function chain(a,b){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
  return {x:a.x+c*b.x-s*b.y,y:a.y+s*b.x+c*b.y,yaw:wrap(a.yaw+b.yaw)};
}
function between(a,b){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw),x=b.x-a.x,y=b.y-a.y;
  return {x:c*x+s*y,y:-s*x+c*y,yaw:wrap(b.yaw-a.yaw)};
}
function settings({gate=.75,iterations=30,initial=origin()}){
  if(!Number.isFinite(gate)||gate<.001||gate>20)throw Error('匹配距离应为 0.001 至 20 m。');
  if(!Number.isInteger(iterations)||iterations<1||iterations>100)throw Error('迭代上限应为 1 至 100 的整数。');
  if(!initial||![initial.x,initial.y,initial.yaw].every(Number.isFinite)||Math.max(Math.abs(initial.x),Math.abs(initial.y))>1e5)
    throw Error('初始变换应包含有效的 x、y 平移和 yaw 弧度。');
  return {gate,iterations,initial:{x:initial.x,y:initial.y,yaw:wrap(initial.yaw)}};
}
function checked(points,limit){
  if(!Array.isArray(points)||points.length>limit)
    throw Error('每帧最多 '+limit+' 个点。请先做空间降采样。');
  return points.map(p=>{
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.max(Math.abs(p.x),Math.abs(p.y))>1e5)
      throw Error('点云应含有限的 X、Y 米制坐标，请检查单位与异常值。');
    return {x:p.x,y:p.y};
  });
}
export function cloudScans(data){
  if(!Array.isArray(data?.frames)||!(data.map instanceof Map)||data.frames.length>100000)
    throw Error('请导入包含多个局部扫描帧的点云。');
  let last=-1,count=0;
  return data.frames.map(id=>{
    if(!Number.isSafeInteger(id)||id<=last)throw Error('帧号须非负且严格递增。');
    last=id;
    const pts=data.map.get(id);
    if(!Array.isArray(pts)||(count+=pts.length)>100000)throw Error('帧数据缺失或总点数超过 10 万。');
    return checked(pts,100000);
  });
}

// Reciprocal nearest neighbours suppress duplicate votes from a single strong
// reflector. Median absolute deviation rejects a sparse tail of mismatches.
function pairs(fixed,moved,gate,trim){
  const reverse=new Int32Array(fixed.length).fill(-1),revD=new Float64Array(fixed.length).fill(gate*gate);
  const nearest=new Int32Array(moved.length).fill(-1);
  for(let j=0;j<moved.length;j++){
    let best=gate*gate;
    const p=moved[j];
    for(let i=0;i<fixed.length;i++){
      const a=fixed[i],dx=p.x-a.x,dy=p.y-a.y,dd=dx*dx+dy*dy;
      if(dd<best){best=dd;nearest[j]=i}
      if(dd<revD[i]){revD[i]=dd;reverse[i]=j}
    }
  }
  const list=[];
  for(let i=0;i<fixed.length;i++){
    const j=reverse[i];
    if(j>=0&&nearest[j]===i)list.push({source:moved[j],target:fixed[i],d:Math.sqrt(revD[i])});
  }
  if(list.length<7)return list.filter(p=>p.d<=trim.cap);
  const median=values=>values.sort((a,b)=>a-b)[values.length>>1];
  const middle=median(list.map(p=>p.d));
  const mad=median(list.map(p=>Math.abs(p.d-middle)));
  // Never widen the adaptive cutoff during a solve. This avoids oscillation
  // when the final fit straddles a borderline inlier on alternate steps.
  trim.cap=Math.min(trim.cap,middle+Math.max(1e-6,4.5*mad));
  return list.filter(p=>p.d<=trim.cap);
}

// Least-squares SO(2) update. Reject ambiguous, nearly collinear matches.
function fit(ps){
  const n=ps.length;
  if(n<6)return null;
  let x=0,y=0,u=0,v=0;
  for(const {source:p,target:q} of ps){x+=p.x;y+=p.y;u+=q.x;v+=q.y}
  x/=n;y/=n;u/=n;v/=n;
  let dot=0,cross=0,xx=0,xy=0,yy=0,uu=0,uv=0,vv=0;
  for(const {source:p,target:q} of ps){
    const a=p.x-x,b=p.y-y,c=q.x-u,d=q.y-v;
    dot+=a*c+b*d;cross+=a*d-b*c;
    xx+=a*a;xy+=a*b;yy+=b*b;uu+=c*c;uv+=c*d;vv+=d*d;
  }
  const spread=Math.sqrt(Math.min(xx+yy,uu+vv)/n);
  if(spread<.05||xx*yy-xy*xy<.002*(xx+yy)**2||uu*vv-uv*uv<.002*(uu+vv)**2||
     Math.hypot(dot,cross)<.5*Math.sqrt((xx+yy)*(uu+vv)))return null;
  const yaw=Math.atan2(cross,dot),c=Math.cos(yaw),s=Math.sin(yaw);
  return {delta:{x:u-c*x+s*y,y:v-s*x-c*y,yaw},spread};
}

function solve(fixed,moving,{gate,iterations,initial}){
  let pose=initial,aligned,rmse,matches,overlap,reason='',spread=0,converged=false;
  const history=[],trim={cap:gate};
  for(let step=0;step<=iterations;step++){
    aligned=transform(moving,pose);
    const ps=pairs(fixed,aligned,gate,trim);
    matches=ps.length;
    overlap=2*matches/Math.max(1,fixed.length+moving.length);
    rmse=matches?Math.sqrt(ps.reduce((a,p)=>a+p.d*p.d,0)/matches):null;
    history.push({pose,rmse,matches,overlap});
    if(matches<6){reason='互相匹配的点不足 6 对，请检查重叠、初始变换和匹配距离。';break}
    const update=fit(ps);
    if(!update){reason='匹配点过于集中、接近共线或几何不一致，请换一对有稳定散射结构的帧。';break}
    const {delta}=update;
    spread=update.spread;
    if(Math.hypot(delta.x,delta.y)+spread*Math.abs(delta.yaw)<1e-6){converged=true;break}
    if(step===iterations)break;
    pose=chain(delta,pose);
  }
  if(!reason){
    if(overlap<.35)reason='有效重叠不足 35%，本次配准不作为位姿约束。';
    else if(rmse>Math.min(.1,.28*gate,.18*spread))reason='残差偏大，请检查动态目标、初始位姿及扫描重叠。';
    else if(!converged)reason='到达迭代上限仍未收敛，请调整初始位姿或增加迭代次数。';
  }
  return {pose,aligned,history,rmse,matches,overlap,spread,converged,ok:!reason,reason};
}

export function icp2d(fixed,moving,options={}){
  const cfg=settings(options);
  fixed=checked(fixed,1024);moving=checked(moving,1024);
  return {fixed,moving,...solve(fixed,moving,cfg)};
}

// Pose graph. Each edge contributes three sparse rows, with the first pose
// fixed to remove gauge freedom. Cross-links are only inserted after ICP,
// overlap, innovation, and prior excursion checks, never from ground truth.
function linearize(poses,edges){
  const rows=[];
  let cost=0;
  for(const {i,j,pose:z,spread,rmse,overlap} of edges){
    const a=poses[i],b=poses[j],pred=between(a,b);
    const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
    const L=clamp(spread,.5,4);
    const x=pred.x-z.x,y=pred.y-z.y,t=L*wrap(pred.yaw-z.yaw);
    const error=Math.hypot(x,y,t),delta=.15;
    const confidence=overlap/(.025**2+rmse**2);
    cost+=confidence*(error<=delta ? .5*error**2 : delta*(error-.5*delta));
    const weight=confidence*(error<=delta?1:delta/error);
    const add=(residual,J)=>{
      const cols=[3*i,3*i+1,3*i+2,3*j,3*j+1,3*j+2];
      if(!i){cols.splice(0,3);J.splice(0,3)}
      rows.push({cols,J,residual,weight});
    };
    add(x,[-c,-s,pred.y,c,s,0]);
    add(y,[s,-c,-pred.x,-s,c,0]);
    add(t,[0,0,-L,0,0,L]);
  }
  return {rows,cost};
}

// Matrix-free, diagonally preconditioned conjugate gradients on J' W J.
// Limiting the clip length and number of loop proposals bounds CPU and RAM.
function normalStep(n,rows){
  const count=3*n,x=new Float64Array(count),r=new Float64Array(count);
  const diagonal=new Float64Array(count).fill(1e-6),p=new Float64Array(count),Ap=new Float64Array(count);
  for(const {cols,J,residual,weight} of rows)for(let k=0;k<cols.length;k++){
    const at=cols[k];r[at]-=weight*J[k]*residual;diagonal[at]+=weight*J[k]*J[k];
  }
  let rz=0;
  for(let i=3;i<count;i++){p[i]=r[i]/diagonal[i];rz+=p[i]*r[i]}
  const tol=Math.max(1e-20,rz*1e-14);
  for(let step=0;step<Math.min(800,count*3)&&rz>tol;step++){
    for(let i=3;i<count;i++)Ap[i]=1e-6*p[i];
    for(const {cols,J,weight} of rows){
      let projection=0;
      for(let k=0;k<cols.length;k++)projection+=J[k]*p[cols[k]];
      for(let k=0;k<cols.length;k++)Ap[cols[k]]+=weight*J[k]*projection;
    }
    let denom=0;
    for(let i=3;i<count;i++)denom+=p[i]*Ap[i];
    if(!(denom>0))break;
    const alpha=rz/denom;
    let next=0;
    for(let i=3;i<count;i++){
      x[i]+=alpha*p[i];r[i]-=alpha*Ap[i];next+=r[i]*r[i]/diagonal[i];
    }
    const beta=next/rz;
    for(let i=3;i<count;i++)p[i]=r[i]/diagonal[i]+beta*p[i];
    rz=next;
  }
  return x;
}
function optimize(raw,edges){
  let poses=raw.map(p=>({...p}));
  let system=linearize(poses,edges);
  const costBefore=system.cost;
  for(let k=0;k<6&&system.cost>1e-12;k++){
    const delta=normalStep(poses.length,system.rows);
    let accepted=false;
    for(let step=1;step>=1/8;step*=.5){
      const candidate=poses.map((p,i)=>({
        x:p.x+step*delta[3*i],y:p.y+step*delta[3*i+1],yaw:wrap(p.yaw+step*delta[3*i+2])
      }));
      const trial=linearize(candidate,edges);
      if(trial.cost<system.cost-1e-10){
        poses=candidate;system=trial;accepted=true;break;
      }
    }
    if(!accepted)break;
  }
  return {poses,costBefore,costAfter:system.cost};
}

function edge(i,j,{pose,rmse,overlap,matches,spread},loop){
  return {i,j,pose,rmse,overlap,matches,spread,loop};
}
function closures(raw,scans,cfg){
  const candidates=[],accepted=[],limit=Math.min(1,.2+cfg.gate);
  for(let i=0;i<raw.length;i++){
    let far=0;
    for(let j=i+1;j<raw.length;j++){
      const d=distance(raw[i],raw[j]);far=Math.max(d,far);
      // Pausing for many frames at the same location is not a loop.
      if(j-i>=8&&d<=limit&&far>Math.max(1.2,d*2.2))candidates.push({i,j,d});
    }
  }
  candidates.sort((a,b)=>a.d-b.d||(b.j-b.i)-(a.j-a.i));
  let budget=14;
  for(const {i,j} of candidates){
    if(accepted.some(e=>Math.abs(e.i-i)<5&&Math.abs(e.j-j)<5))continue;
    if(!budget--)break;
    const initial=between(raw[i],raw[j]);
    const constraint=solve(scans[i],scans[j],{...cfg,initial});
    if(!constraint.ok||constraint.matches<12||constraint.overlap<.55||
       constraint.rmse>Math.min(.085,.17*cfg.gate)||
       distance(constraint.pose,initial)>Math.min(.5,cfg.gate*.7)||
       Math.abs(wrap(constraint.pose.yaw-initial.yaw))>.16)continue;
    accepted.push(edge(i,j,constraint,true));
    if(accepted.length===4)break;
  }
  return accepted;
}
function merged(poses,scans){
  const bins=new Map();
  poses.forEach((pose,i)=>{
    for(const p of transform(scans[i],pose)){
      const key=Math.floor(p.x/.08)+','+Math.floor(p.y/.08);
      const b=bins.get(key)||{x:0,y:0,count:0};
      b.count++;
      b.x+=(p.x-b.x)/b.count;b.y+=(p.y-b.y)/b.count;bins.set(key,b);
    }
  });
  return [...bins.values()];
}
export function slam2d(scans,options={}){
  const {loop=true}=options,cfg=settings({...options,initial:origin()});
  if(!Array.isArray(scans)||scans.length<2||scans.length>160)throw Error('二维建图需要 2 至 160 帧连续局部扫描。');
  if(typeof loop!=='boolean')throw Error('回环开关应为布尔值。');
  scans=scans.map(scan=>checked(scan,256));
  if(scans.reduce((sum,s,k)=>sum+s.length*(scans[k-1]?.length||0),0)*cfg.iterations>240000000)
    throw Error('配准计算量较大，请缩短序列、降采样或减少迭代上限。');
  const rawPoses=[origin()],edges=[];
  let reason='';
  for(let j=1;j<scans.length;j++){
    const i=j-1;
    const result=solve(scans[i],scans[j],{...cfg,initial:edges.at(-1)?.pose||origin()});
    // A motion change may invalidate the constant-velocity seed.
    let best=result;
    if(i&&(!result.ok||result.overlap<.55||result.rmse>.08)){
      const fallback=solve(scans[i],scans[j],cfg);
      if(fallback.ok&&(!result.ok||fallback.overlap/(.02+fallback.rmse)>result.overlap/(.02+result.rmse)))best=fallback;
    }
    if(!best.ok){
      reason='第 '+(i+1)+' → '+(j+1)+' 帧未通过检查。'+best.reason;
      break;
    }
    rawPoses.push(chain(rawPoses[i],best.pose));
    edges.push(edge(i,j,best,false));
  }
  const loops=loop?closures(rawPoses,scans,cfg):[];
  edges.push(...loops);
  const {poses,costBefore,costAfter}=optimize(rawPoses,edges);
  return {poses,rawPoses,edges,loops,map:merged(poses,scans),rawMap:merged(rawPoses,scans),
    costBefore,costAfter,ok:!reason,reason};
}

// A synthetic 360° local sweep of asymmetric, static point reflectors.
// A fixed seed changes dropout, Cartesian jitter and clutter from frame to
// frame. Ground truth is returned separately for evaluation, not consumed
// by registration, retrieval, pose estimation or map fusion.
export function demoScans(){
  let seed=62535;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+.5)/4294967296;
  const noise=()=>.022*Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random());
  const world=[];
  for(let k=0;k<=10;k++){
    world.push({x:-2+.71*k,y:-3.05},{x:-2+.71*k,y:3.2});
  }
  for(let k=1;k<9;k++){
    world.push({x:-2,y:-3.05+.69*k},{x:5.1,y:-3.05+.69*k});
  }
  for(const [x,y] of [[-1.1,-2.1],[-1.05,-1.12],[-.85,.03],[-1.37,1.54],[-.48,2.2],
    [.54,2.46],[.78,-2.04],[1.85,.3],[1.26,-.42],[2.65,2.3],[2.42,-2.4],
    [3.8,1.92],[4.2,.95],[3.9,-.4],[4.2,-1.45],[3.59,-2.13]])world.push({x,y});
  const scans=[],truth=[];
  for(let i=0;i<=40;i++){
    const t=2*Math.PI*i/40;
    const pose={x:1.4*(1-Math.cos(t)),y:1.4*Math.sin(t),yaw:.09*Math.sin(t)};
    truth.push(pose);
    const scan=[];
    for(const p of world){
      const r=distance(p,pose);
      if(r>4.65||r<.3||random()<.08)continue;
      const local=between(pose,{...p,yaw:0});
      scan.push({x:local.x+noise(),y:local.y+noise()});
    }
    for(let j=0;j<3;j++)scan.push({x:random()*6-3,y:random()*6-3});
    for(let j=scan.length-1;j>0;j--){
      const k=Math.floor(random()*(j+1));[scan[j],scan[k]]=[scan[k],scan[j]];
    }
    scans.push(scan);
  }
  return {scans,truth};
}
