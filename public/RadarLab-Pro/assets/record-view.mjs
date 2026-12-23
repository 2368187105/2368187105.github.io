import {distanceCounts} from './range-record.mjs';

export const recordPanel=`<div class="bx-card bx-view" id="recordPanel" hidden>
  <div class="bx-heading"><h3 id="recTitle"></h3><div class="rx-btns"><button id="recNoteBtn">记到工作簿</button><button id="recExport">导出 CSV</button></div></div>
  <div class="bx-stats" id="recStats"></div>
  <div id="recChart"></div>
  <div class="bx-play" id="recControl">
    <button id="recPrev" aria-label="上一帧">‹</button>
    <input id="recFrame" type="range" min="0" aria-label="距离谱帧序号">
    <button id="recNext" aria-label="下一帧">›</button>
    <output id="recPosition"></output>
  </div>
  <p id="recNote" class="bx-info"></p>
  <div class="bx-actions" id="recActions">
    <button id="recCloud" class="bx-main">在三维点云中打开 →</button>
    <button id="recLoad">选择距离谱 CSV 或原始 BIN</button>
  </div>
  <div id="recScale" hidden>
    <label>距离轴<select id="recUnits"><option value="bin">显示单元编号</option><option value="example">5.209 MS/s · 70 MHz/μs · 256 点</option><option value="custom">手动指定每格米数</option></select></label>
    <label id="recSpacingLabel" hidden>单元间隔（米）<input id="recSpacing" type="number" min="0" step="any"></label>
    <p>原始串口帧未提供距离换算参数。请按采集配置选择，预设按名义光速 3×10⁸ m/s 计算。</p>
  </div>
</div>`;

function chart(root,values,step,bars){
  const largest=Math.max(...values),peak=values.indexOf(largest);
  const title=bars?'检测点数':'设备谱值（原始单位）';
  const width=Math.max(240,root.clientWidth),height=width<460?265:328;
  const left=48,top=42,base=height-43,span=width-left-20;
  const stride=span/Math.max(1,values.length-(bars?0:1));
  const X=i=>left+(i+(bars?.5:0))*stride;
  const Y=v=>base-(base-top)*v/Math.max(1,largest);
  const dist=i=>+((step||1)*i).toFixed(4);
  const points=values.map((v,i)=>X(i).toFixed(2)+','+Y(v).toFixed(2)).join(' ');
  const axes=Array.from({length:5},(_,i)=>{
    const v=Math.round(largest*i/4),k=Math.round((values.length-(bars?0:1))*i/4);
    return `<path d="M${left} ${Y(v)}h${span} M${left+k*stride} ${top}V${base}" stroke="#28485e"/>
      <text x="${left-7}" y="${Y(v)+4}" text-anchor="end">${v}</text>
      <text x="${left+k*stride}" y="${base+18}" text-anchor="${i===4?'end':'middle'}">${dist(k)}</text>`;
  }).join('');
  const trace=bars?values.map((v,i)=>`<rect x="${left+i*stride}" y="${Y(v)}" width="${stride*.85}" height="${base-Y(v)}" fill="${i===peak?'#ffc78a':'#60deca'}"/>`).join(''):
    `<polygon points="${left},${base} ${points} ${left+span},${base}" fill="#38ceb322"/><polyline points="${points}" stroke="#5ee8d2" stroke-width="1.6" fill="none"/>`;
  root.innerHTML=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}" style="width:100%;display:block;background:#10283e;border-radius:10px" fill="#c2d9e6" font-size="12">
    <text x="12" y="22">${title}</text>${axes}${trace}
    <text x="${left+span/2}" y="${height-6}" text-anchor="middle">${step?'距离 / m':'距离单元编号'}</text>
    <circle r="4" fill="#ffbb79"/><text class="readout" x="${width-12}" y="22" text-anchor="end" fill="#ffcc95"></text>
  </svg>`;
  function read(i){
    const dot=root.querySelector('circle');
    dot.setAttribute('cx',X(i));dot.setAttribute('cy',Y(values[i]));
    const x=bars?dist(i)+'–'+dist(i+1)+' m':step?dist(i)+' m':'#'+i;
    root.querySelector('.readout').textContent=x+' · '+values[i];
  }
  root.onpointermove=root.onpointerdown=e=>{
    const rect=root.getBoundingClientRect(),x=(e.clientX-rect.left)*width/rect.width;
    read(Math.max(0,Math.min(values.length-1,Math.round((x-left)/stride-(bars?.5:0)))));
  };
  root.onpointerleave=e=>{if(e.pointerType==='mouse')read(peak)};
  read(peak);
}

export function setupRecords($,{stats,download,openCloud}){
  let current,exportRows;
  const slider=$('recFrame'),mode=$('recUnits'),panel=$('recordPanel');
  function reset(){
    current=null;exportRows=null;panel.hidden=true;$('adcView').hidden=$('adcControls').hidden=false;
    $('recChart').replaceChildren();$('recChart').onpointermove=$('recChart').onpointerdown=$('recChart').onpointerleave=null;
  }
  function paint(){
    if(!current||!panel.clientWidth)return;
    const {cloud,profile}=current;
    if(cloud){
      const {values,step}=current.hist;
      stats('recStats',[['检测点总数',cloud.count,'个'],['有点帧数',cloud.frames.length,'帧'],['分组间隔',step,'m']]);
      chart($('recChart'),values,step,true);
      exportRows=()=>download('point-distances.csv','from_m,to_m,points\n'+values.map((n,i)=>[+(i*step).toFixed(3),+((i+1)*step).toFixed(3),n].join(',')).join('\n'));
      return;
    }
    const {frames,spacing,skipped,rejected}=profile;
    const {number,values}=frames[+slider.value],peak=values.indexOf(Math.max(...values));
    const preset=mode.value==='example'&&values.length===256;
    const manual=$('recSpacing').valueAsNumber;
    const dr=spacing||(preset?3e8*5209000/(2*70e12*256):mode.value==='custom'&&manual>0&&manual<1e6?manual:null);
    $('recSpacingLabel').hidden=mode.value!=='custom';
    $('recPosition').textContent=(+slider.value+1)+' / '+frames.length;
    $('recPrev').disabled=+slider.value===0;$('recNext').disabled=+slider.value===frames.length-1;
    stats('recStats',[['原始帧号',number,''],['距离单元',values.length,'个'],[dr?'最高谱值位置':'最高谱值单元',dr?+(dr*peak).toFixed(3):peak,dr?'m':'号']]);
    $('recNote').textContent='雷达输出的零多普勒距离谱（TLV 2），保留原始数值。最高谱值可能来自近场或背景。'+(dr?'每个距离单元约 '+Number((dr*100).toPrecision(5))+' cm。':'横轴按单元编号显示。')+
      (skipped||rejected?'未显示 '+skipped+' 帧无谱记录和 '+rejected+' 段不完整或不兼容数据。':'');
    chart($('recChart'),values,dr,false);
    exportRows=()=>download('range-profile-'+number+'.csv','frame,bin_spacing_m,'+values.map((_,i)=>'rp_'+i).join(',')+'\n'+[number,dr??'',...values].join(','));
  }
  function show(data,saved){
    current=data;panel.hidden=false;$('adcView').hidden=$('adcControls').hidden=true;
    const {cloud,profile,name}=data;
    $('recTitle').textContent=cloud?'检测点距离分布':'实测距离谱';
    $('recExport').textContent=cloud?'导出分布 CSV':'导出当前帧 CSV';
    $('recActions').hidden=!cloud;
    $('recControl').hidden=!!cloud;
    $('recScale').hidden=!!cloud||!!profile?.spacing;
    if(cloud){
      data.hist=distanceCounts(cloud);
      $('fftInfo').textContent=name+' · XYZ 点云';
      $('recNote').textContent='按每个检测点到雷达原点的距离统计全部帧，纵轴为点数。点云没有保存各距离单元的回波强度。要看实测谱，请选择同次采集的距离谱 CSV 或 TI SDK 3.6 OOB 串口 BIN。'+(cloud.skipped?'已跳过 '+cloud.skipped+' 行无效数据。':'');
    }else{
      $('fftInfo').textContent=name+' · '+profile.frames.length+' 帧距离谱';
      slider.max=profile.frames.length-1;slider.value=saved?.index??0;
      mode.value=saved?.units??'bin';mode.options[1].disabled=profile.frames.some(f=>f.values.length!==256);
      $('recSpacing').value=saved?.spacing??'';
    }
    paint();
  }
  $('recLoad').onclick=()=>$('fftFile').click();
  $('recCloud').onclick=()=>{openCloud(current.cloud,current.name,current.file);location.hash='bench/cloud'};
  $('recExport').onclick=()=>exportRows?.();
  slider.oninput=mode.onchange=$('recSpacing').oninput=paint;
  $('recPrev').onclick=()=>{slider.stepDown();paint()};
  $('recNext').onclick=()=>{slider.stepUp();paint()};
  new ResizeObserver(paint).observe(panel);
  function snapshot(){
    if(!current)return null;
    const {file,cloud,profile}=current;
    if(cloud)return {file,state:{kind:'distribution'}};
    const index=+slider.value,units=mode.value;
    const spacing=units==='custom'?$('recSpacing').valueAsNumber:null;
    if(units==='custom'&&!(spacing>0&&spacing<1e6))throw Error('请先填写有效的距离单元间隔。');
    return {file,state:{kind:'profile',index,number:profile.frames[index].number,units,spacing}};
  }
  function note(){
    const {state}=snapshot();
    const {cloud,profile,hist}=current;
    if(cloud)return {title:'XYZ 点云 · 检测点距离分布',parameters:{...state,frames:cloud.frames.length,count:cloud.count,binM:hist.step},
      summary:'按距原点距离统计 '+cloud.count+' 个检测点，覆盖 '+cloud.frames.length+' 个有点帧。直方图只表示点数。'};
    const {values}=profile.frames[state.index],peak=values.indexOf(Math.max(...values));
    const dr=profile.spacing||(state.units==='example'&&values.length===256?3e8*5209000/(2*70e12*256):state.spacing);
    return {title:'实测距离谱 · 第 '+state.number+' 帧',parameters:{...state,binM:dr,peakBin:peak,rawValue:values[peak]},
      summary:'最高谱值在第 '+peak+' 号单元'+(dr?'，约 '+(dr*peak).toFixed(3)+' m':'，尚未标定距离轴')+'。共 '+values.length+' 个距离单元。'};
  }
  return {show,reset,snapshot,note};
}
