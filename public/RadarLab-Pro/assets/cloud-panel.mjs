import {rawRule,isFiltered,ruleText,processCloud,stamp,fromStamp,measurement,pointLabel,distanceLabel} from './cloud-tools.mjs';

export const cleanPanel=`
    <div class="bx-heading"><h3>点云筛选</h3><button id="rawPoints" type="button">恢复原始</button></div>
    <div class="bx-heading cp-range"><label for="cloudLimit">最远距离</label><output id="cloudRadius"></output></div>
    <input aria-label="按距原点的最大距离筛选" id="cloudLimit" type="range" min="0" max="1000" value="1000">
    <label class="cp-isolate"><input type="checkbox" id="removeIsolated">去除孤立点 <span>0.30 m</span></label>
    <label>体素精简<select id="voxelSize">
      <option value="0">关闭 · 保留每个点</option>
      <option value="0.05">5 cm</option><option value="0.1">10 cm</option>
      <option value="0.2">20 cm</option><option value="0.5">50 cm</option>
    </select></label>
    <div class="cp-stages" id="cleanSteps"></div>
    <p role="alert" id="cleanError"></p>
    <details><summary>哪些点会被去掉？</summary><p>逐帧处理。先按到雷达的三维距离筛选，再移除 30 厘米内没有其他点的回波。稀疏目标也可能被去掉。</p>
    <p>体素是三维小方格。每格只留最靠近格内点集重心的一个原始点，保留它的速度与信噪比。网格间距只改变画面刻度。</p>
    <p>聚类和跟踪使用筛选后的点。导出整段会跳过空帧并保留原始帧号，轨迹和当前帧聚类请单独导出。</p></details>`;

export const pickPanel=`<div class="cp-ruler">
    <div class="cp-ruler-head"><div><b id="readTitle">点选测距</b><span id="readGuide"></span></div>
      <button id="tryMeasure" type="button">试试 3 米示例</button>
      <button id="clearMarks" type="button" hidden>清除选点</button></div>
    <div id="pickInfo" aria-live="polite"></div>
  </div>`;

export function setupCloudTools($,{stop,redraw,refresh}){
  const distance=$('cloudLimit'),isolated=$('removeIsolated'),voxel=$('voxelSize'),issue=$('cleanError');
  let raw,clean,rule,marks=[],frame,visible=[],pick;
  const note=$('pickInfo'),guide=$('readGuide');
  function updateMeasure(){
    const both=measurement(marks);
    const canPick=visible.length>0;
    $('clearMarks').hidden=!marks.length;
    $('tryMeasure').hidden=!!marks.length;
    $('tryMeasure').textContent=raw?.demo==='measure'?'重置 3 米示例':'试试 3 米示例';
    $('readTitle').textContent=both?'A — B':marks.length?'已选 A':'点选测距';
    guide.textContent=both?'再点开始新测量':marks.length?'再点一个回波测距离':canPick?'轻点查看坐标，再选一点测距离':'本帧没有可选点';
    note.replaceChildren();
    for(const [i,point] of marks.entries()){
      const row=document.createElement('div'),badge=document.createElement('b');
      badge.textContent=i?'B':'A';row.append(badge,pointLabel(point));note.append(row);
    }
    if(both){
      const line=document.createElement('strong');line.textContent=distanceLabel(both);note.prepend(line);
    }
  }
  function choose(point){
    if(!point){
      if(visible.length)guide.textContent='没有命中，试试放大再点';
      return;
    }
    if(marks.length===1&&marks[0]===point){guide.textContent='请选择另一个点';return}
    marks=marks.length===1?[marks[0],point]:[point];
    updateMeasure();redraw();
  }
  function clear(){marks=[];updateMeasure();redraw()}
  $('clearMarks').onclick=clear;

  function syncControls(){
    const max=rule.range??raw.radius;
    distance.value=rule.range===null||raw.radius===0?1000:Math.min(1000,Math.round(1000*max/raw.radius));
    const shown=rule.range===null?'不限':(+max.toPrecision(5))+' m';
    $('cloudRadius').textContent=shown;distance.setAttribute('aria-valuetext',shown);
    isolated.checked=rule.isolated;voxel.value=String(rule.voxel);
    $('rawPoints').disabled=!isFiltered(rule);
  }
  function stats(){
    const box=$('cleanSteps');box.replaceChildren();
    const kept=document.createElement('b');
    kept.textContent='整段保留 '+clean.count.toLocaleString('zh-CN')+' / '+raw.count.toLocaleString('zh-CN')+' 点';
    box.append(kept);
    if(isFiltered(rule)){
      const r=clean.removed;
      const summary=document.createElement('span');
      const empty=clean.frames.reduce((n,f)=>n+(!clean.map.get(f).length?1:0),0);
      summary.textContent=['超距 −'+r.range,rule.isolated?'孤立 −'+r.isolated:'',rule.voxel?'精简 −'+r.voxel:'',empty?empty+' 帧已空':''].filter(Boolean).join('　');
      box.append(summary);
    }
    $('cleanBadge').hidden=!isFiltered(rule);
    $('cleanBadge').textContent=isFiltered(rule)?ruleText(rule)+'　·　'+(clean.count?'正在使用筛选结果':'没有保留点，请放宽筛选'):'';
    const removed=clean.removed?.isolated||0;
    const inRange=raw.count-(clean.removed?.range||0);
    const sparse=removed>0&&removed>=inRange*.5;
    $('sparseWarning').hidden=!sparse;
    $('sparseReason').textContent=sparse?'同帧 30 厘米内没有邻点，已去掉 '+removed+' / '+inRange+' 点。稀疏目标也可能被去掉。':'';
    $('saveAllPoints').disabled=$('compareCurrent').disabled=$('scanFrames').disabled=!clean.count;
    $('scanFrames').textContent=isFiltered(rule)?'用筛后点云做 ICP / SLAM ↗':'用此文件做 ICP / SLAM ↗';
    $('compareCurrent').textContent=isFiltered(rule)?'按同样条件对比两组 →':'用这份点云做对比 →';
  }
  function apply(next){
    stop();
    let processed;
    try{processed=processCloud(raw,next)}
    catch(e){syncControls();issue.textContent='已保留上次筛选。'+e.message;return}
    rule=next;clean=processed;issue.textContent='';
    visible=clean.map.get(frame)||[];
    if(marks.some(p=>!visible.includes(p)))marks=[];
    syncControls();stats();updateMeasure();refresh();
  }
  distance.oninput=()=>{
    const rawValue=+distance.value;
    apply({...rule,range:rawValue===1000?null:raw.radius*(rawValue/1000)});
  };
  isolated.onchange=()=>apply({...rule,isolated:isolated.checked});
  voxel.onchange=()=>apply({...rule,voxel:+voxel.value});
  $('rawPoints').onclick=()=>apply(rawRule());
  $('keepSparse').onclick=()=>apply({...rule,isolated:false});

  return {
    reset(data,requested=rawRule()){
      const next=processCloud(data,requested);
      raw=data;clean=next;rule=requested;frame=undefined;marks=[];pick=null;
      issue.textContent='';syncControls();stats();
    },
    show(id){
      if(frame!==id){
        frame=id;visible=clean.map.get(frame);marks=[];updateMeasure();
      }
      return visible;
    },
    get data(){return clean},get marks(){return marks},get rule(){return rule},
    snapshot(){return {rule:{...rule},marks:stamp(visible,marks)}},
    restorePoints(indices){marks=fromStamp(visible,indices);updateMeasure();redraw()},
    register(view){pick=view?.pick},
    hit(x,y,touch){choose(pick?.(x,y,touch?20:14))},
    key(key){
      if(key==='Escape'){clear();return true}
      if(!visible.length||!['[',']','Enter'].includes(key))return false;
      stop();
      const last=visible.indexOf(marks.at(-1)),step=key==='['?-1:1;
      let i=last<0?(step===1?0:visible.length-1):(last+step+visible.length)%visible.length;
      if(key==='Enter')choose(visible[i]);
      else{
        if(marks.length===2&&visible[i]===marks[0])i=(i+step+visible.length)%visible.length;
        marks=marks.length===2?[marks[0],visible[i]]:[visible[i]];
        updateMeasure();redraw();
      }
      return true;
    },
    note(){
      return {filter:{...rule},retained:clean.count,selected:marks.map(p=>({x:p.x,y:p.y,z:p.z})),measure:measurement(marks)};
    }
  };
}
