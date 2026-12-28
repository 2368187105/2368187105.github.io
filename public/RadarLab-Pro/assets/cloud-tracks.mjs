import {clusterXY} from './cloud-cluster.mjs?v=1';

// Association uses XY distance in metres. Time advances in frame-number
// increments independent of the playback speed or the wall clock.
const alpha=.65, beta=.18, maxMissed=2, trail=12;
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

// Greedy nearest-neighbour assignment. Each observation and each track can
// be claimed only once. Stable IDs and sorted centres break ties.
function associate(active,centers,frame,gate){
  const edges=[];
  for(const track of active){
    const dt=frame-track.frame;
    const x=track.x+dt*track.vx,y=track.y+dt*track.vy;
    for(const c of centers){
      const d=Math.hypot(x-c.x,y-c.y);
      if(d<=gate)edges.push({track,c,d});
    }
  }
  edges.sort((a,b)=>a.d-b.d||a.track.id-b.track.id);
  const used=new Set(),matched=new Map();
  for(const {track,c} of edges){
    if(used.has(track)||matched.has(c))continue;
    matched.set(c,track);used.add(track);
  }
  return matched;
}

function correct(track,c,frame){
  const dt=frame-track.frame;
  // A short missed run can retain an ID. Never draw a line across missing frames.
  if(dt!==1)track.path=[];
  if(dt>0){
    for(const axis of ['x','y','z']){
      const v='v'+axis,estimate=track[axis]+track[v]*dt;
      const error=c[axis]-estimate;
      track[axis]=estimate+alpha*error;
      track[v]+=beta*error/dt;
    }
  }
  track.frame=frame;
  const {x,y,z,id}=track;
  track.path=[...track.path.slice(1-trail),{x,y,z,frame}];
  return {id,x,y,z,path:track.path,points:c.points};
}

/** One result per input frame, including empty frames. count is the number of
 * local track IDs allocated across the clip. Neither IDs nor counts identify
 * people. Only measured frames are emitted, with no extrapolated positions. */
export function buildTracks(data,{eps=.5,minPts=3,gate=.5,limit=Infinity}={}){
  if(!Array.isArray(data?.frames)||!(data.map instanceof Map)||data.frames.length<2)
    throw Error('跟踪需要至少两个不同帧号，请导入带 frame 列的多帧点云。');
  if(!Number.isFinite(eps)||eps<=0||!Number.isSafeInteger(minPts)||minPts<1||
     !Number.isFinite(gate)||gate<=0||typeof limit!=='number'||!(limit>=0))
    throw Error('请检查邻域半径、最少点数、关联门限及距离范围。');
  if(data.frames.length>10000)throw tooDense();
  const frames=new Map();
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
      return (p.range??Math.hypot(p.x,p.y,p.z))<=limit;
    });
    if(visible.length>2000)throw Error('帧 '+frame+' 的可见点超过 2,000 个，请缩小距离范围。');
    comparisons+=visible.length**2;
    if(comparisons>16000000)throw tooDense();
    const centers=observations(visible,eps,minPts);
    active=active.filter(t=>frame-t.frame<=maxMissed+1);
    const matched=associate(active,centers,frame,gate);
    const observed=[];
    for(const c of centers){
      let track=matched.get(c);
      if(!track){
        track={id:++count,frame,x:c.x,y:c.y,z:c.z,vx:0,vy:0,vz:0,path:[]};
        active.push(track);
      }
      observed.push(correct(track,c,frame));
    }
    frames.set(frame,observed.sort((a,b)=>a.id-b.id));
  }
  return {frames,count};
}
