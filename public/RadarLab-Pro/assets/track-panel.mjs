import {buildTracks} from './advanced-tracks.mjs';
export const trackPanel=`<div class="bx-card bx-controls" id="tracking">
  <div class="bx-heading"><h3>多帧跟踪</h3><button id="trackOn" aria-pressed="false">开启跟踪</button></div>
  <p id="trackTip"></p>
  <div id="trackOptions" hidden>
    <label>轨迹滤波<select id="trackFilter"><option value="ab">α–β · 固定增益</option><option value="kf">KF · 卡尔曼滤波</option><option value="ekf">EKF · 扩展卡尔曼</option></select></label>
    <label>匹配方法<select id="trackMatch"><option value="nearest">最近邻匹配</option><option value="hungarian">匈牙利匹配</option></select></label>
    <div class="bx-heading"><label for="trackGate">关联门限</label><output id="trackGateM"></output></div>
    <input type="range" id="trackGate" min="10" max="200" step="5" value="50">
    <p id="trackHow"></p><p id="matchHow"></p>
    <details class="trackLesson"><summary>两个人交叉走，怎么防止跟错？</summary>
    <p>把每一帧想成一张只有圆点的照片。先把相近的点聚成一簇，再用上两帧的位置和速度猜一猜下一帧会在哪里。门限像一个搜索圈，圈外的点不参与匹配。</p>
    <p>试个独立的小例子。上一帧 A 在 0 米，B 在 1 米。下一帧只看到左右两堆点，分别在 −0.5 米、0.4 米。每人最多能走 0.7 米。你会把哪一堆分给 A？</p>
    <button type="button" id="matchExample"></button>
    <div id="matchDemo" aria-live="polite"></div>
    <p>匹配后再修正预测。α–β 使用固定比例。KF 会根据预测和测量各有多大不确定性，调整两边的权重。EKF 用局部线性近似处理距离、角度这类非线性观测。</p>
    <p>本页用簇中心反算水平距离和方位，近原点退回直角坐标。时间单位为帧，参数为教学假设。没有可靠观测时不补画，最多连接 12 帧。交叉时仍可能换号。</p>
    </details>
    <button id="saveTracks">导出轨迹 CSV</button>
  </div>
</div>`;
export function setupTracking($,clustering,refresh,download){
  const gate=$('trackGate'),on=$('trackOn'),save=$('saveTracks'),tip=$('trackTip'),note=$('trackReport');
  let enabled=false,cache=null,last='',issue='',multi=false,cachedData=null;
  const filter=$('trackFilter'),match=$('trackMatch');
  // Run a separate two-frame example without changing the user's capture.
  const smallCloud=xs=>xs.flatMap(x=>[-.01,0,.01].map(dx=>({x:x+dx,y:2,z:0})));
  const example={frames:[0,1],map:new Map([[0,smallCloud([0,1])],[1,smallCloud([-.5,.4])]])};
  function explainMatch(useAll){
    const {count}=buildTracks(example,{eps:.1,minPts:3,gate:.7,association:useAll?'hungarian':'nearest'});
    $('matchDemo').textContent=(useAll?'匈牙利匹配':'最近邻匹配')+' · 累计 '+count+' 个编号。'+
      (useAll?'让 A 向左走 0.5 米，B 也向左走 0.6 米，两个旧编号都能用上。不过能连上并不保证身份正确。':
       'A 离右边最近，先拿走了右边。B 够不到左边，左边只能新编一个号。多出来的编号不一定代表多了一个人。');
    $('matchExample').textContent=useAll?'换最近邻试试':'换匈牙利匹配试试';
    $('matchExample').onclick=()=>explainMatch(!useAll);
  }
  explainMatch(false);
  const settings=()=>({enabled,gate:+gate.value,filter:filter.value,association:match.value});
  const filters={ab:'α–β',kf:'KF',ekf:'EKF'};
  filter.onchange=match.onchange=refresh;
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
    last='';cache=null;issue='';cachedData=null;
    multi=data.frames.length>1; on.disabled=!multi;
    filter.value=Object.hasOwn(filters,state?.filter)?state.filter:'ab';
    match.value=state?.association==='hungarian'?'hungarian':'nearest';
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
    download('radar-tracks-'+filter.value+'-'+match.value+'.csv',csv.join('\n'));
  };
  function compute(data,frame,limit){
    const {enabled:cluster,radius,min}=clustering.snapshot();
    if(enabled&&!cluster)setActive(false);
    if(!enabled)return null;
    gate.oninput();
    const key=[radius,min,gate.value,limit,filter.value,match.value].join('/');
    const global=match.value==='hungarian';
    $('trackHow').textContent=({ab:'预测向前走一步，再把位置和速度按固定比例拉向新观测。',kf:'预测越不确定，卡尔曼滤波越倾向相信新测到的簇中心。',ekf:'把簇中心换算为距离和方向，比较预测与观测，再用差值修正轨迹。'})[filter.value];
    $('matchHow').textContent=global?'多个簇竞争同一个编号时，先尽量配齐，再比较总距离。':'距离最近的一对先配上，之后不再重新分配。';
    if(key!==last||cachedData!==data){
      cachedData=data;
      last=key;issue='';cache=null;
      try{
        cache=buildTracks(data,{eps:radius/100,minPts:min,gate:+gate.value/100,limit,filter:filter.value,association:match.value});
        const linked=new Set();
        for(const items of cache.frames.values())for(const track of items)if(track.path.length>1)linked.add(track.id);
        cache.linked=linked.size;
      }
      catch(e){issue=e.message}
    }
    save.disabled=!cache?.count;
    const tracks=cache?.frames.get(frame)||[];
    const empty=min===1?'未形成轨迹。请放宽距离筛选，确认多帧中有可见点。':
      '未形成轨迹。若目标每帧只有一个检测点，可把 DBSCAN 最少点数调到 1，注意噪声误连。';
    note.textContent=issue||(!cache.count?empty:
      (global?'匈牙利':'最近邻')+' + '+filters[filter.value]+'　·　当前 '+tracks.length+' 条轨迹　·　全段累计 '+cache.count+' 个编号，其中 '+cache.linked+' 个连续出现至少两帧');
    return tracks;
  }
  return {compute,reset,settings};
}
