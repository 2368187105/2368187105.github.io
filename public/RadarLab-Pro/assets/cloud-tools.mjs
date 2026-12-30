import {prepareCloud,fullCloudCSV} from './cloud-clean.mjs';

// Keep absolute units across captures. null means unlimited, including when
// B extends farther than A. A slider fraction is for display / legacy saves.
export const rawRule=()=>({range:null,isolated:false,voxel:0});
export const isFiltered=r=>r.range!==null||r.isolated||r.voxel!==0;
export function validRule(r){
  return !!r&&(r.range===null||Number.isFinite(r.range)&&r.range>=0&&r.range<=1e8)&&
    typeof r.isolated==='boolean'&&[0,.05,.1,.2,.5].includes(r.voxel);
}
export function ruleText(r){
  if(!r||!isFiltered(r))return '原始点云';
  const list=[];
  if(r.range!==null)list.push('距离 ≤ '+(+r.range.toPrecision(7))+' m');
  if(r.isolated)list.push('去孤立点 0.30 m');
  if(r.voxel)list.push('体素 '+r.voxel+' m');
  return list.join(' · ');
}

export function processCloud(raw,rule){
  if(!validRule(rule))throw Error('点云筛选参数无效。');
  if(!isFiltered(rule))return raw;
  return prepareCloud(raw,{limit:rule.range??Infinity,isolated:rule.isolated,voxel:rule.voxel});
}
export function populated(data){
  const frames=data.frames.filter(f=>data.map.get(f).length);
  if(!frames.length)throw Error('筛选后没有点，请放宽条件。');
  if(frames.length===data.frames.length)return data;
  return {...data,frames,map:new Map(frames.map(f=>[f,data.map.get(f)])),gaps:frames.at(-1)-frames[0]+1-frames.length};
}
export function mapFile(data){
  if(data.skipped)throw Error('原文件含无效记录，请先核对数据。');
  const d=populated(data);
  if(d.frames.length<2)throw Error('配准需要至少两帧有点的扫描。');
  if(d.gaps)throw Error('有点的帧号不连续，请放宽筛选或选择连续片段。');
  if(d.frames.some(f=>d.map.get(f).length>1024))throw Error('每帧配准上限为 1024 点，可先用体素精简。');
  const file=new File([fullCloudCSV(d)],'cloud-'+d.frames[0]+'-'+d.frames.at(-1)+'.csv',{type:'text/csv'});
  if(file.size>8388608)throw Error('筛后点云导出超过 8 MB，请分段后再配准。');
  return file;
}

// This teaching scene contains two small groups, with centres 3 m apart,
// and two isolated returns. Every point remains selectable.
export function rulerScene(){
  const points=[];
  const add=(x,y,z)=>points.push({x,y,z,range:Math.hypot(x,y,z),simulated:1});
  for(const [x,y] of [[-1.2,1],[1.2,2.8]])add(x,y,.4);
  for(const [x,y] of [[-1.2,1],[1.2,2.8]]){
    for(const [dx,dy] of [[-.12,0],[.12,0],[0,-.12],[0,.12],[-.025,.02],[.025,-.02]])add(+(x+dx).toFixed(3),+(y+dy).toFixed(3),.4);
  }
  add(1.95,.35,.9);add(-1.5,2.5,.12);
  return {demo:'measure',simulated:true,label:'两点测距 · 教学仿真',frames:[0],map:new Map([[0,points]]),
    count:points.length,skipped:0,gaps:0,radius:Math.max(...points.map(p=>p.range)),hasFrame:true,invalidRows:[]};
}

export function measurement(marks){
  if(marks.length!==2)return null;
  const [a,b]=marks;
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  return {distanceM:Math.hypot(dx,dy,dz),horizontalM:Math.hypot(dx,dy),dz};
}
export const stamp=(visible,marks)=>marks.map(p=>visible.indexOf(p)).filter(i=>i>=0);
export const validStamp=ids=>Array.isArray(ids)&&ids.length<=2&&new Set(ids).size===ids.length&&ids.every(i=>Number.isSafeInteger(i)&&i>=0&&i<100000);
export const fromStamp=(visible,ids)=>validStamp(ids)&&ids.every(i=>i<visible.length)?ids.map(i=>visible[i]):[];
export function pointLabel(point){
  const n=v=>Number(v.toFixed(3));
  return 'XYZ ('+[point.x,point.y,point.z].map(n).join(', ')+') m　距离 '+n(point.range)+' m'+
    (Number.isFinite(point.speed)?'　径向速度 '+n(point.speed)+' m/s':'')+
    (Number.isFinite(point.snr)?'　信噪比 '+n(point.snr)+' dB':'');
}
export function distanceLabel(m){
  const fmt=n=>n.toFixed(3);
  return '直线 '+fmt(m.distanceM)+' m　水平 '+fmt(m.horizontalM)+' m　高差 B−A '+fmt(m.dz)+' m';
}
