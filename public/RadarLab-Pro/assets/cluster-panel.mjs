import {clusterXY,clusterDemo} from './cloud-cluster.mjs?v=1';
export {clusterDemo};

export const clusterPanel=`<div class="bx-card bx-controls rx-cluster">
  <div class="bx-heading"><h3>点云聚类</h3><button id="clSwitch" aria-pressed="false">开启 DBSCAN</button></div>
  <p id="clTip">对当前帧可见点按 XY 距离分组，可使用自己的文件或双目标示例。</p>
  <button id="clPair">双目标示例 · 为什么只有一簇？</button>
  <div id="clOptions" hidden>
    <div class="bx-heading"><label for="clRadius">邻域半径 ε</label><output id="clDistance"></output></div>
    <input id="clRadius" type="range" min="1" max="200" step="1" value="50">
    <div class="rx-btns"><button id="clWide">0.50 m</button><button id="clNarrow">0.20 m</button></div>
    <div class="bx-heading"><label for="clMin">最少点数（含自身）</label><output id="clCount"></output></div>
    <input id="clMin" type="range" min="1" max="20" step="1" value="4">
    <p id="clSingleWarn" role="status" hidden>最少 1 点时，孤立回波也会成簇。跟踪时可能把噪声误连成轨迹。</p>
    <p>不使用高度和速度，逐帧独立聚类。簇数不能直接当作人数。</p>
  </div>
</div>`;

export function clusterPanelUI($,refresh){
  let active=false;
  function snapshot(){
    return {enabled:active,radius:+$('clRadius').value,min:+$('clMin').value};
  }
  function restore(state,pair){
    active=!!state?.enabled;
    $('clRadius').value=state?.radius??50;
    $('clMin').value=state?.min??4;
    $('clOptions').hidden=!active;$('clSwitch').setAttribute('aria-pressed',String(active));
    $('clSwitch').textContent=active?'关闭聚类':'开启 DBSCAN';
    $('clTip').textContent=pair?'两组最近的核心点相隔 0.40 m。试试缩小邻域半径后，分组怎么变。':'按当前帧的 XY 距离分组，每帧最多 2,000 个可见点。';
    $('clPair').hidden=pair;
  }
  function compute(visible){
    const info=$('clReport');
    info.hidden=!active;
    if(!active)return null;
    const {radius,min}=snapshot();
    $('clSingleWarn').hidden=min!==1;
    const dist=(radius/100).toFixed(2)+' m';
    $('clDistance').textContent=dist;$('clCount').textContent=min;
    $('clRadius').setAttribute('aria-valuetext',dist);
    for(const [id,r] of [['clWide',50],['clNarrow',20]])$(id).setAttribute('aria-pressed',String(radius===r));
    try{
      const result=clusterXY(visible,radius/100,min);
      info.textContent='DBSCAN · '+result.groups+' 个簇 · '+result.noise+' 个噪声点　/　半径 '+dist+' · 最少 '+min+' 点';
      return result;
    }catch(e){
      info.textContent=e.message+' 当前仍按距离着色。';return null;
    }
  }
  $('clSwitch').onclick=()=>{
    restore({...snapshot(),enabled:!active},$('clPair').hidden);refresh();
  };
  $('clWide').onclick=()=>{$('clRadius').value=50;refresh()};
  $('clNarrow').onclick=()=>{$('clRadius').value=20;refresh()};
  $('clMin').oninput=$('clRadius').oninput=refresh;
  return {snapshot,restore,compute};
}
