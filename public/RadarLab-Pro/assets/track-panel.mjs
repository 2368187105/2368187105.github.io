import {buildTracks} from './cloud-tracks.mjs';
export const trackPanel=`<div class="bx-card bx-controls" id="tracking">
  <div class="bx-heading"><h3>多帧跟踪</h3><button id="trackOn" aria-pressed="false">开启跟踪</button></div>
  <p id="trackTip"></p>
  <div id="trackOptions" hidden>
    <div class="bx-heading"><label for="trackGate">关联门限</label><output id="trackGateM"></output></div>
    <input type="range" id="trackGate" min="10" max="200" step="5" value="50">
    <p>按 XY 聚类中心与预测位置的距离做最近邻匹配，用 α–β 滤波平滑轨迹。线段最多显示 12 次连续观测，跳号处断开。交叉或遮挡时编号可能变化。</p>
    <button id="saveTracks">导出轨迹 CSV</button>
  </div>
</div>`;
export function setupTracking($,clustering,refresh,download){
  const gate=$('trackGate'),on=$('trackOn'),save=$('saveTracks'),tip=$('trackTip'),note=$('trackReport');
  let enabled=false,cache=null,last='',issue='',multi=false;
  const settings=()=>({enabled,gate:+gate.value});
  function setActive(next){
    enabled=next;
    on.setAttribute('aria-pressed',String(next));on.textContent=next?'关闭跟踪':'开启跟踪';
    $('trackQuick').hidden=!multi;
    $('trackQuick').textContent=next?'隐藏轨迹':'显示轨迹';
    $('trackQuick').setAttribute('aria-pressed',String(next));
    $('trackOptions').hidden=note.hidden=!enabled;
    tip.textContent=!multi?'至少需要两个有效帧。可载入「人体行走仿真」试用。':
      next?'沿用 DBSCAN 半径与最少点数。T 编号用于关联簇，不代表人数或身份。':'从多帧点云中连接移动的簇。开启时同步使用 DBSCAN。';
  }
  function reset(data,state=null){
    last='';cache=null;issue='';
    multi=data.frames.length>1; on.disabled=!multi;
    gate.value=Number.isInteger(state?.gate)&&state.gate>=10&&state.gate<=200?state.gate:50;
    setActive(multi&&state?.enabled===true&&clustering.snapshot().enabled);
  }
  on.onclick=()=>{
    if(!multi)return;
    const cfg=clustering.snapshot();
    if(!enabled&&!cfg.enabled)clustering.restore({enabled:true,radius:cfg.radius,min:3},false);
    setActive(!enabled);refresh();
  };
  gate.oninput=()=>{$('trackGateM').textContent=(+gate.value/100).toFixed(2)+' m'};
  gate.onchange=refresh;
  save.onclick=()=>{
    if(!cache)return;
    const csv=['frame,track_id,x_m,y_m,z_m,cluster_points'];
    for(const [frame,list] of cache.frames)for(const t of list)csv.push([frame,t.id,t.x,t.y,t.z,t.points].join(','));
    download('radar-tracks.csv',csv.join('\n'));
  };
  function compute(data,frame,limit){
    const {enabled:cluster,radius,min}=clustering.snapshot();
    if(enabled&&!cluster)setActive(false);
    if(!enabled)return null;
    gate.oninput();
    const key=[radius,min,gate.value,limit].join('/');
    if(key!==last){
      last=key;issue='';cache=null;
      try{cache=buildTracks(data,{eps:radius/100,minPts:min,gate:+gate.value/100,limit})}
      catch(e){issue=e.message}
    }
    save.disabled=!cache?.count;
    const tracks=cache?.frames.get(frame)||[];
    note.textContent=issue||(!cache.count?'未形成轨迹。稀疏点云可在 DBSCAN 中试最少 2 点，注意误连风险。':
      '最近邻 + α–β　·　当前 '+tracks.length+' 条轨迹　·　全段累计 '+cache.count+' 个编号');
    return tracks;
  }
  return {compute,reset,settings};
}
