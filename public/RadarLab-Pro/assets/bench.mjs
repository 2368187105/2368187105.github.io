import {setupImport} from './smart-data.mjs?v=3';
import {report,sendRadarFile} from './import-bridge.mjs?v=3';
import {cloudHealth} from './cloud-health.mjs';
import {trackPanel,setupTracking} from './track-panel.mjs?v=4';
import {preset,evaluateConfig,parseConfig,rangeSpectrum,cloudData,visibleCloudCSV} from './bench-data.mjs?v=7';
import {drawCloud,defaultView,demoCloud} from './bench-plots.mjs?v=6';
import {walkDemo,walkCsv} from './walk-demo.mjs?v=1';
import {signalPicker,setupSignalReader} from './signal-reader.mjs?v=8';
import {recordPanel,setupRecords} from './record-view.mjs?v=6';
import {decodeText} from './signal-import.mjs?v=4';
import {setupProgress} from './bench-progress.mjs?v=6';
import {cleanPanel,pickPanel,setupCloudTools} from './cloud-panel.mjs';
import {mapFile,rawRule,isFiltered,rulerScene,distanceLabel} from './cloud-tools.mjs';
import {fullCloudCSV} from './cloud-clean.mjs';

import {parseFmcwScenario} from './fmcw-scenario.mjs?v=1';
import {openNotebook} from './bench-notes.mjs?v=1';
import {spectrumTools,scenarioBar,processingPanel,spectrumFooter} from './spectrum-tools.mjs?v=1';
import {clusterPanelUI,clusterDemo,clusterPanel} from './cluster-panel.mjs?v=2';

const root=document.querySelector('#bench'), $=id=>root.querySelector('#'+id);
const specs={
  ghz:['采样中心频率','GHz'],bw:['完整带宽','GHz'],microseconds:['扫频时长','μs'],delay:['起采延迟','μs'],
  fs:['采样率','MS/s'],samples:['每 chirp 采样数','点'],interval:['同一 TX 周期','μs'],
  chirps:['每 TX 每帧 chirp 数','次'],fps:['帧率','Hz'],tx:['发射通道','TX'],rx:['接收通道','RX'],complexBytes:['每通道每采样','字节']
};
const metrics=[
  ['resolution','距离分辨率','cm',3],['range','保守距离上限','m',2],
  ['velocityMax','无模糊速度 ±','m/s',3],['velocityResolution','速度分辨率','m/s',3],
  ['load','原始数据量','MB/s',3],['busy','每帧采集','ms',2],
  ['window','采样窗口','μs',2],['effective','有效带宽','GHz',3],['slope','扫频斜率','MHz/μs',3],['channels','通道组合','组',0]
];
const tools={config:'参数对比',fft:'距离谱分析',cloud:'三维点云'};
const pages={...tools,compare:'点云对比'};
function field(id,title,unit,value){
  return `<label>${title}<span class="bx-field"><input id="${id}" type="number" value="${value}" min="0" step="any" required><small>${unit}</small></span></label>`;
}
function inputBlock(key,formats){
  return `<div class="bx-card bx-controls">
    <h3>数据来源</h3>
    <label class="bx-drop"><input type="file" multiple id="${key}File" accept="${formats}">
    <strong>选择或拖入文件</strong><small>${formats.replaceAll(',',' · ')}　≤ 8 MB</small></label>
    <div class="bx-actions"><button id="cloudWalk">人体行走仿真</button><button id="cloudWalkCsv">下载行走 CSV</button></div>
    <div class="bx-actions"><button id="${key}Demo">走廊示例</button><button id="${key}Sample">下载走廊 CSV</button></div>
    <p id="${key}Info" class="bx-info" role="status"></p>
    <p id="${key}Error" role="alert"></p>`;
}

root.innerHTML=`
<div class="bx-head"><div><small>RADARLAB PRO</small><h2>雷达分析</h2></div>
  <div class="bx-session"><span>仅在本机解析</span><button type="button" id="bxImport">智能导入</button><button type="button" id="bxSave">
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>保存进度</button></div></div>
<nav class="bx-tabs" aria-label="分析工具">${Object.entries(pages).map(([k,v])=>`<a href="#bench/${k}" data-visit="${v}">${v}</a>`).join('')}</nav>
<div id="bx-compare" hidden></div>
<div id="bxResume" hidden></div><p id="bxNotice" role="status"></p>
<div hidden class="bx-page" id="bx-config">
  <div class="bx-card">
    <div class="bx-heading"><h3>FMCW 参数 · 当前方案</h3><button id="cfgReset">恢复示例</button></div>
    <div class="bx-actions"><button id="cfgOpen">导入 TI .cfg</button><input hidden type="file" accept=".cfg" id="cfgFile"><small>SDK 3.4 · 普通帧 · 单 profile</small></div>
    <p role="alert" id="cfgFileError"></p>
    <form id="cfgForm">${Object.entries(specs).map(([k,[label,unit]])=>field('cfg-'+k,label,unit,preset[k])).join('')}</form>
    <div class="bx-actions"><button class="bx-main" id="cfgPin">设为基准 A</button><button id="cfgRestore">载入基准</button><button id="cfgFFT">用于距离谱 →</button></div>
    <div class="bx-actions"><button id="cfgProcess">选择配套 I/Q 文件</button><input type="file" hidden id="cfgSamples" accept=".csv,.txt,.tsv,.bin,.adc,.raw,.dat">
      <button class="bx-main" id="cfgForward" hidden>带上当前参数处理 ↗</button></div>
    <p id="cfgChosen" role="status" class="bx-info" hidden></p>
    <p id="cfgError" role="alert"></p>
    <p id="cfgInfo" class="bx-info" role="status">示例基准为 2 GHz。设为基准后，修改当前方案即可对比。</p>
    <details><summary>导入范围与计算假设</summary><p>参照 <a href="https://dr-download.ti.com/software-development/software-development-kit-sdk/MD-PIrUeCYr3X/03.04.00.03/mmwave_sdk_user_guide.pdf" target="_blank" rel="noopener noreferrer">TI mmWave SDK 3.4 指南 ↗</a>。仅提取普通帧、单 profile、16 位复数 1×、1–3 个 TX 依次发射的配置。每个 TX 对应一条无偏移 chirpCfg。只读取计算所需字段，不执行命令或验证硬件兼容性。</p><p>按单基地线性扫频、均匀 TDM 计算。中心频率取采样中点，按采样窗口求有效带宽，以 fs/2 估算拍频上限，未计入 IF 滤波、硬件延迟与传输开销。通道组合数不能直接换算角分辨率。</p></details>
  </div>
  <div class="bx-card">
    <div class="bx-heading"><h3>计算结果</h3><div class="rx-btns"><button id="cfgNote">记到工作簿</button><button id="cfgExport">导出对比 CSV</button></div></div>
    <div id="cfgTable"></div>
    <p class="bx-info" id="cfgDiff"></p>
    <details><summary>查看两组输入参数</summary><div id="cfgInputs"></div></details>
  </div>
</div>
<div hidden class="bx-page" id="bx-fft">
  <div class="bx-side">
    ${signalPicker}
    <div class="bx-card bx-controls" id="adcControls">
      <h3>采集参数</h3>
      <div class="bx-pair">${field('fftFs','采样率','MS/s',5)}${field('fftSlope','扫频斜率','MHz/μs',60)}
      <label>均值处理<select id="fftMean"><option value="on">去均值</option><option value="off">保留均值</option></select></label>
      <label>拍频方向<select id="fftSign"><option value="1">正频率</option><option value="-1">负频率</option></select></label></div>
      <p id="fftParams"></p><p role="alert" id="fftIssue"></p>
    </div>
  </div>
  ${recordPanel}
  <div class="bx-card bx-view" id="adcView">
    ${scenarioBar}
    <div class="bx-heading"><h3>距离谱 <small id="fftGrid"></small></h3><button id="fftExport">导出频谱 CSV</button></div>
    <div class="bx-stats" id="fftStats"></div>
    ${processingPanel}
    <p id="fftEmpty" hidden></p>
    <canvas id="fftPlot" role="img" aria-label="单个 chirp 的归一化距离谱"></canvas>
    <p>轻触或移动指针可读数。青色标记显示当前最强非零频点，峰值仅作候选距离。</p>
    ${spectrumFooter}
    <details><summary>分析方法与限制</summary><p id="fftMethod"></p><p>按当前设置处理均值、加窗和补零，按所选方向显示半谱，幅度相对于本侧最大值，图中最低显示 −100 dB。仅适用线性扫频的静止目标近似。补零不提升物理分辨率，窗函数会影响实际主瓣宽度。</p></details>
  </div>
</div>
<div hidden class="bx-page" id="bx-cloud">
  <div class="bx-side">
    ${inputBlock('cloud','.csv,.json,.pcd')}
    <button id="compareCurrent" hidden>用这份点云做对比 →</button>
    <p>每点包含 x、y、z（米），可选非负整数 frame。CSV、JSON 或 ASCII PCD 最多 10 万点。选两份文件可直接对比。</p>
    </div>
    <div class="bx-card bx-controls">
      ${cleanPanel}
      <label>显示网格间距<select id="cloudGrid">
        <option value="0.1" selected>0.1 m（10 厘米）</option>
        <option value="0.2">0.2 m（20 厘米）</option>
        <option value="0.5">0.5 m（50 厘米）</option>
        <option value="1">1 m（100 厘米）</option>
      </select></label>
      <p id="cloudSummary"></p>
    <button id="scanFrames" hidden>用此文件做 ICP / SLAM ↗</button>
    </div>
    ${clusterPanel}
    ${trackPanel}
  </div>
  <div class="bx-card bx-view">
    <div class="bx-heading"><h3 id="cloudTitle">点云视图</h3><div class="rx-btns"><button id="cloudNote">记到工作簿</button><button id="cloudExport">导出当前帧 CSV</button><button id="saveAllPoints" class="bx-main">导出整段点云</button></div></div>
    <div class="bx-stats" id="cloudStats"></div>
    <div id="cleanBadge" hidden></div>
    <div id="sparseWarning" hidden><span role="status" id="sparseReason"></span><button id="keepSparse" type="button">保留孤立点</button></div>
    <div id="cloudCheck" class="health" hidden></div>
    <p class="bx-info" hidden id="trackReport"></p>
    <p class="bx-info" hidden id="clReport"></p>
    <canvas id="cloudPlot" tabindex="0" aria-label="点云视图，方向键旋转，加减号缩放"></canvas>
    ${pickPanel}
    <div class="bx-play"><button id="cloudPlay">播放</button><input type="range" id="cloudFrame" aria-label="切换帧" min="0" max="0" value="0"><output id="cloudPosition"></output></div>
    <div class="bx-actions"><button id="trackQuick">显示轨迹</button><button id="cloudReset">重置视角</button><button id="cloudTop">俯视</button><button id="cloudFront">正视</button><button id="cloudMinus" aria-label="缩小">−</button><button id="cloudPlus" aria-label="放大">＋</button></div>
    <p><span id="cloudPlayback"></span>点选时暂停播放。键盘 [ 和 ] 切换点，回车选下一点，Esc 清除。拖动旋转，滚轮缩放。切到俯视可对照水平距离。白点为坐标原点，关闭聚类时按点到原点的距离着色。</p>
  </div>
</div>`;

function download(name,content){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/csv;charset=utf-8'}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
function stats(id,values){
  $(id).innerHTML=values.map(([title,v,unit])=>`<div>${title}<b>${v} <small>${unit}</small></b></div>`).join('');
}
function loadCloudFile(accept){
  const key='cloud';
  const input=$(key+'File'),drop=input.parentElement,err=$(key+'Error');
  let sequence=0;
  function demo(){
    sequence++;cloudReading=false;err.textContent='';accept(demoCloud(),'示例.csv');
  }
  async function read(file){
    if(!file)return;
    const seq=++sequence;
    cloudReading=true;
    try{
      if(!file.size||file.size>8388608)throw Error('文件为空或超过 8 MB。');
      if(!input.accept.split(',').some(ext=>file.name.toLowerCase().endsWith(ext)))throw Error('请选择支持的文件类型。');
      const data=decodeText(await file.arrayBuffer());
      if(seq!==sequence)return;
      accept(data,file.name,file);err.textContent='';
    }catch(e){
      if(seq===sequence)err.textContent='未替换当前数据。'+e.message;
    }finally{if(seq===sequence)cloudReading=false}
  }
  function choose(files){
    if(files.length>2){err.textContent='单份点云用于回放，选择两份可对比。请最多选择两份。';return}
    if(files.length===2){sequence++;cloudReading=false;openCompare({files:Array.from(files)});return}
    read(files[0]);
  }
  input.onchange=()=>{choose(input.files);input.value=''};
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};
  drop.ondragleave=()=>drop.classList.remove('drag');
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');choose(e.dataTransfer.files)};
  $(key+'Demo').onclick=demo;
  $(key+'Sample').onclick=()=>download('cloud-sample.csv',demoCloud());
  demo();
  return ()=>{sequence++;cloudReading=false};
}

let config,reference={...preset,bw:2},configVersion=0,configReading=false;
function rounded(n,precision){
  if(!n)return '0';
  return Math.abs(n)>=1e6||Math.abs(n)<10**-precision?n.toExponential(2):String(+n.toFixed(precision));
}
const cfgRows=(inputs,a,b)=>inputs?Object.entries(specs).map(([k,[name,unit]])=>[name,unit,a[k],b?.[k],6])
  :metrics.map(([k,name,unit,d])=>[name,unit,a[k],b?.[k],d]);
function comparison(rows){
  return `<div class="bx-matrix"><div>指标</div><div>基准 A</div><div>当前 B</div><div>差值 B−A</div>${rows.map(([name,unit,a,b,d])=>{
    const delta=+(b-a).toPrecision(10);
    return `<div>${name}<small>${unit}</small></div><div>${rounded(a,d)}</div><div>${b==null?'—':rounded(b,d)}</div><div>${b==null?'—':(delta>0?'+':'')+rounded(delta,d)}</div>`;
  }).join('')}</div>`;
}
function calculate(){
  const next=Object.fromEntries(Object.keys(specs).map(k=>[k,$('cfg-'+k).valueAsNumber]));
  let result;
  try{result=evaluateConfig(next);config=next;$('cfgError').textContent=''}
  catch(e){config=null;$('cfgError').textContent=e.message}
  for(const id of ['cfgExport','cfgPin','cfgFFT','cfgNote','cfgProcess','cfgForward'])$(id).disabled=!config;
  $('cfgTable').innerHTML=comparison(cfgRows(false,evaluateConfig(reference),result));
  $('cfgInputs').innerHTML=comparison(cfgRows(true,reference,config));
  const changes=Object.keys(specs).filter(k=>next[k]!==reference[k]);
  $('cfgDiff').textContent=!config?'修正输入后显示对比。':changes.length?'与基准不同的参数有 '+changes.map(k=>specs[k][0]).join('、')+'。':'当前方案与基准相同。';
}
function populate(params){
  configVersion++;configReading=false;
  $('cfgFileError').textContent='';
  for(const k in specs)$('cfg-'+k).value=params[k];
  calculate();
}
$('cfgOpen').onclick=()=>$('cfgFile').click();
$('cfgFile').onchange=e=>{readConfig(e.target.files[0]);e.target.value=''};
async function readConfig(file){
  if(!file)return;
  const seq=++configVersion;
  configReading=true;
  try{
    if(!/\.cfg$/i.test(file.name)||file.size>262144)throw Error('请选择 256 KB 以内的 .cfg 文件。');
    const values=parseConfig(await file.text());
    if(seq!==configVersion)return;
    populate(values);
    $('cfgInfo').textContent='已从 '+file.name+' 导入当前方案。基准 A 保持不变。';
  }catch(error){if(seq===configVersion)$('cfgFileError').textContent='未更改当前方案。'+error.message}
  finally{if(seq===configVersion)configReading=false}
};
$('cfgForm').oninput=calculate;
$('cfgForm').onsubmit=e=>e.preventDefault();
$('cfgPin').onclick=()=>{reference={...config};calculate();$('cfgInfo').textContent='基准 A 已固定。现在可以修改当前方案。'};
$('cfgRestore').onclick=()=>{populate(reference);$('cfgInfo').textContent='已载入基准 A。'};
$('cfgReset').onclick=()=>{reference={...preset,bw:2};populate(preset);$('cfgInfo').textContent='已恢复示例。基准为 2 GHz，当前为 4 GHz。'};
$('cfgExport').onclick=()=>{
  const rows=[...cfgRows(true,reference,config),...cfgRows(false,evaluateConfig(reference),evaluateConfig(config))];
  download('radar-comparison.csv',['指标,单位,基准A,当前B,差值',...rows.map(([k,u,a,b])=>[k,u,a,b,b-a].join(','))].join('\n'));
};
$('cfgNote').onclick=()=>{
  if(!config||configReading)return;
  const a=evaluateConfig(reference),b=evaluateConfig(config);
  openNotebook({title:'FMCW 参数对比',parameters:{baseline:reference,current:config,method:'FMCW v1'},
    summary:'基准 A 理想距离分辨率 '+rounded(a.resolution,3)+' cm，当前 B 为 '+rounded(b.resolution,3)+' cm。当前有效带宽 '+rounded(b.effective,4)+' GHz，保守距离上限 '+rounded(b.range,3)+' m。',lesson:'./lessons/fmcw.html#resolution'});
};
let cfgSample=null;
$('cfgProcess').onclick=()=>{$('cfgSamples').click()};
$('cfgSamples').onchange=e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  cfgSample=file;
  $('cfgProcess').textContent='更换 I/Q 文件';
  $('cfgFileError').textContent='';
  $('cfgChosen').textContent='已选 '+file.name+'，将使用上方当前方案。';
  $('cfgChosen').hidden=$('cfgForward').hidden=false;
};
// A file-chooser change event does not reliably carry window.open activation.
$('cfgForward').onclick=()=>{
  if(!config||configReading||!cfgSample)return;
  if(config.rx>4||config.tx>3||config.complexBytes!==4){
    $('cfgFileError').textContent='处理流程支持 1–3 TX、1–4 RX 的配置，二进制每个 I/Q 样本须为 4 字节。';return;
  }
  $('cfgFileError').textContent='';
  const sample=cfgSample;
  const {samples,chirps,fs,interval,ghz,rx,tx}=config;
  const meta={source:'bench-config',samples,chirps,rx,tx,fs_Msps:fs,slope_MHz_us:evaluateConfig(config).slope,pri_us:interval,fc_GHz:ghz};
  const params=new File([JSON.stringify(meta)],'radar-parameters.json',{type:'application/json'});
  sendRadarFile('./pipeline/',[sample,params],'capture',msg=>$('cfgFileError').textContent=msg);
};
$('cfgFFT').onclick=()=>{
  if(spectra.isCourse())reader.restore(null,null);
  $('fftFs').value=config.fs;$('fftSlope').value=Number(evaluateConfig(config).slope.toPrecision(6));
  $('fftParams').textContent='已套用当前方案的采样率和斜率。样本数取自文件。';
  analyze();location.hash='bench/fft';
};
calculate();

const spectra=spectrumTools($);
let signal,fft;
function emptySpectrum(message){
  spectra.invalid();$('fftGrid').textContent='';
  fft=null;$('fftExport').disabled=true;
  $('fftStats').replaceChildren();$('fftMethod').textContent='';
  $('fftPlot').hidden=true;$('fftEmpty').hidden=false;$('fftEmpty').textContent=message;
}
function analyze(){
  if(!signal)return;
  $('fftIssue').textContent='';
  try{
    const opt=spectra.controls(signal);
    fft=rangeSpectrum(signal,opt.fs,opt.slope,opt.window,opt.sign,opt);
    $('fftPlot').hidden=false;$('fftEmpty').hidden=true;
    const {peak,dr,df,nominal,size}=fft;
    stats('fftStats',[['主峰距离',rounded(peak*dr,3),'m'],['拍频绝对值',rounded(df*peak/1000,2),'kHz'],['理想分辨率',rounded(nominal*100,2),'cm']]);
    spectra.show(signal,fft,opt);
  }catch(e){
    emptySpectrum(e.message);$('fftIssue').textContent=e.message;
  }
  $('fftExport').disabled=!fft;
}
const records=setupRecords($,{stats,download,openCloud:(data,name,file)=>{cancelCloudRead();setCloud(data,name,file)}});
const reader=setupSignalReader($,{
  records,setScenario:spectra.setScenario,compare:files=>openCompare({files}),
  processFrame(file){
    const fs=$('fftFs').valueAsNumber,slope=$('fftSlope').valueAsNumber;
    sendRadarFile('./pipeline/',file,'frame',msg=>$('fftError').textContent=msg,{fs,slope});
  },
  download,error:emptySpectrum,
  clear(){spectra.reset();signal=null;$('fftIssue').textContent='';emptySpectrum('正在读取采样数据…')},
  show(samples){signal=samples;analyze()}
});
for(const id of ['fftFs','fftSlope','fftWindow','fftSign','fftNfft','fftMean'])$(id).oninput=()=>{
  if(id==='fftSlope'||id==='fftFs')$('fftParams').textContent='正在使用手动输入的采集参数。';
  analyze();
};
$('fftNoteBtn').onclick=()=>spectra.note(reader.snapshot().state);
$('recNoteBtn').onclick=()=>{
  try{openNotebook(records.note())}catch(e){$('fftError').textContent=e.message}
};
$('fftExport').onclick=()=>download('range-spectrum.csv','bin,beat_Hz,range_m,relative_dB\n'+fft.db.map((d,i)=>[i,i*fft.df*Number($('fftSign').value),i*fft.dr,d].join(',')).join('\n'));

let cloud,cloudFile,view,frame,visible,limit,timer,drag,cloudReading=false;
const plot=$('cloudPlot'),slider=$('cloudFrame'),play=$('cloudPlay');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const narrowCloud=matchMedia('(max-width:960px)');
function positionCloud(){
  plot.closest('.bx-view').style.order=['walk','measure'].includes(cloud.demo)&&narrowCloud.matches?'-1':'';
}
narrowCloud.addEventListener('change',positionCloud);
reduceMotion.addEventListener('change',()=>{if(reduceMotion.matches)stop()});
let clusters=null;
const clustering=clusterPanelUI($,()=>{stop();updateCloud()});
const tracking=setupTracking($,clustering,()=>{stop();updateCloud()},download);
let trails=null;
const pointTools=setupCloudTools($,{stop,redraw:render,refresh:updateCloud});
function render(){
  if(!cloud)return;
  // Keep the original axes fixed while discarding individual returns.
  const shown={...pointTools.data,radius:cloud.radius};
  pointTools.register(drawCloud(plot,shown,frame,limit,view,Number($('cloudGrid').value),clusters,trails,pointTools.marks));
}
$('cloudGrid').onchange=render;
function stop(){clearInterval(timer);timer=null;play.textContent='播放'}
function updateCloud(){
  frame=cloud.frames[+slider.value];
  limit=pointTools.rule.range??cloud.radius;
  const points=cloud.map.get(frame);
  visible=pointTools.show(frame);
  $('cloudPosition').textContent=(+slider.value+1)+' / '+cloud.frames.length;
  clusters=clustering.compute(visible);
  trails=tracking.compute(pointTools.data,frame,limit);
  $('cloudExport').disabled=!visible.length;
  $('cloudExport').textContent=clusters?'导出聚类 CSV':'导出当前帧 CSV';
  stats('cloudStats',[['当前帧号',frame,''],['可见点数',visible.length,'/ '+points.length],['最远可见点',visible.length?rounded(visible.reduce((m,p)=>Math.max(m,p.range),0),2):'—','m']]);
  render();
}
function setCloud(next,name,file=null,rule=rawRule()){
  if(!file&&!next.demo)next={...next,simulated:true};
  pointTools.reset(next,rule);
  if(cloud&&/^#bench\/cloud\?lab=(walk|pair|track|measure)$/.test(location.hash)&&location.hash!=='#bench/cloud?lab='+next.demo&&
     !(next.demo==='walk'&&location.hash==='#bench/cloud?lab=track')){
    history.replaceState(history.state,'','#bench/cloud');
  }
  $('cloudError').textContent='';
  stop();cloud=next;cloudFile=file;view=defaultView(cloud);
  const walking=cloud.demo==='walk';
  positionCloud();
  $('cloudTitle').textContent=cloud.label||'点云视图';
  plot.setAttribute('aria-label',$('cloudTitle').textContent+'，方向键旋转，加减号缩放，左右方括号换点，回车选点，Esc 清除');
  $('cloudWalk').textContent=walking?'重播行走仿真':'人体行走仿真';
  $('cloudPlayback').textContent=walking
    ?'按每秒 '+cloud.fps+' 帧回放。点位由人体关节模型生成，仅用于演示步态。'
    :cloud.frames.length===1?'当前为单帧。':'按帧号排序，以每秒 6 帧预览。';
  clustering.restore(next.pair?{enabled:true}:null,!!next.pair);
  tracking.reset(next);
  $('scanFrames').hidden=!file||next.frames.length<2;
  $('compareCurrent').hidden=!file;
  $('bx-cloud').classList.toggle('show-first',!!file||walking);
  report($('cloudCheck'),file?cloudHealth(next):null,'点云诊断');
  if(next.pair)view={az:0,el:Math.PI/2,zoom:1};
  slider.max=cloud.frames.length-1;slider.value=0;slider.disabled=play.disabled=cloud.frames.length<2;
  $('cloudInfo').textContent=`${name} · ${cloud.frames.length} 帧 · ${cloud.count} 个有效点`;
  $('cloudSummary').textContent=next.demo==='measure'?'中心点的 X 相差 2.4 米，Y 相差 1.8 米。试试去除 2 个孤立点。':file?'检查结果见「点云诊断」。':'当前为教学示例。';
  updateCloud();
}
$('scanFrames').onclick=()=>{
  if(!cloudFile)return;
  stop();
  const message=msg=>$('cleanError').textContent=msg;
  message('');
  try{sendRadarFile('./algorithms/',mapFile(pointTools.data),'map',message)}
  catch(e){message(e.message)}
};
$('saveAllPoints').onclick=()=>{
  stop();
  if(!pointTools.data.count)return;
  download((cloudFile?'cloud':'sim-cloud')+(isFiltered(pointTools.rule)?'-filtered':'')+'-all.csv',fullCloudCSV(pointTools.data));
};
$('trackQuick').onclick=()=>$('trackOn').click();
const cancelCloudRead=loadCloudFile((text,name,file)=>setCloud(cloudData(text,name,100000),name,file));
function startPlayback(){
  if(timer||play.disabled||document.hidden)return;
  play.textContent='暂停';
  timer=setInterval(()=>{slider.value=(+slider.value+1)%cloud.frames.length;updateCloud()},1000/(cloud.fps||6));
}
play.onclick=()=>timer?stop():startPlayback();
slider.oninput=()=>{stop();updateCloud()};
function pairCloud(){
  return {...cloudData(clusterDemo(),'pair.csv'),demo:'pair',pair:true,label:'双目标仿真'};
}
function loadExample(walk){
  if(cloudFile&&!confirm('载入示例将替换当前点云视图。原始文件和已保存的进度会保留。继续吗？')){
    history.replaceState(history.state,'','#bench/cloud');
    return;
  }
  const data=walk?walkDemo():pairCloud();
  cancelCloudRead();setCloud(data,data.label);
  if(walk&&!reduceMotion.matches)startPlayback();
  return true;
}
$('clPair').onclick=()=>loadExample(false);
$('cloudWalk').onclick=()=>{
  if(cloud.demo==='walk'){
    stop();slider.value=0;updateCloud();startPlayback();
  }else location.hash='bench/cloud?lab=walk';
};
$('cloudWalkCsv').onclick=()=>download('walk-simulation-16fps.csv',walkCsv());
$('cloudExport').onclick=()=>{
  stop();
  const walk=cloud.demo==='walk';
  const csv=visibleCloudCSV(visible,frame,clusters,walk||!!cloud.demo||!!cloud.simulated);
  download((walk?'walk-simulation-':'cloud-')+frame+'.csv',csv);
};
$('cloudNote').onclick=()=>{
  if(cloudReading)return;
  stop();
  const parameters={frame,origin:cloudFile?'file':cloud.demo||'demo',view:{...view},gridM:+$('cloudGrid').value,maxRangeM:limit,count:visible.length};
  Object.assign(parameters,pointTools.note());
  if(!cloudFile)parameters.simulated=true;
  if(cloud.demo==='walk')Object.assign(parameters,{simulated:true,fps:cloud.fps});
  if(clusters)parameters.dbscanXY={epsilonM:clustering.snapshot().radius/100,minPoints:clustering.snapshot().min,groups:clusters.groups,noise:clusters.noise};
  openNotebook({title:(cloud.demo==='walk'?cloud.label:clusters?'点云聚类':'三维点云')+' · 第 '+frame+' 帧',parameters,
    summary:(parameters.measure?distanceLabel(parameters.measure)+'。':'')+'可见 '+visible.length+' / '+cloud.map.get(frame).length+' 个点。'+(clusters?'XY 聚类得到 '+clusters.groups+' 个簇，'+clusters.noise+' 个噪声点。':'')});
};
$('cloudReset').onclick=()=>{view=defaultView(cloud);render()};
$('cloudTop').onclick=()=>{view={...view,az:0,el:Math.PI/2};render()};
$('cloudFront').onclick=()=>{view={...view,az:0,el:0};render()};
function zoom(factor){view.zoom=Math.max(.35,Math.min(12,view.zoom*factor));render()}
function rotate(dx,dy){view.az+=dx;view.el=Math.max(-Math.PI/2,Math.min(Math.PI/2,view.el+dy));render()}
$('cloudPlus').onclick=()=>zoom(1.25);
$('cloudMinus').onclick=()=>zoom(.8);
plot.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.9:1/.9)};
plot.onpointerdown=e=>{
  if(e.button!==0||drag)return;
  stop();plot.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
};
plot.onlostpointercapture=plot.onpointercancel=e=>{if(drag?.id===e.pointerId)drag=null};
plot.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<5)return;
  drag.moved=true;drag.x=e.clientX;drag.y=e.clientY;
  rotate(dx*.009,dy*.009);
};
plot.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return;
  const tap=!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6;
  drag=null;
  if(tap){
    const rect=plot.getBoundingClientRect();
    pointTools.hit((e.clientX-rect.left)*plot.clientWidth/rect.width,(e.clientY-rect.top)*plot.clientHeight/rect.height,e.pointerType==='touch');
  }
};
plot.onkeydown=e=>{
  if(pointTools.key(e.key)){e.preventDefault();return}
  const action={ArrowLeft:()=>rotate(-.1,0),ArrowRight:()=>rotate(.1,0),ArrowUp:()=>rotate(0,.1),ArrowDown:()=>rotate(0,-.1),'+':()=>zoom(1.2),'-':()=>zoom(1/1.2)}[e.key];
  if(action){e.preventDefault();action()}
};
function resize(){render();spectra.paint()}
const progress=setupProgress(tools,{
  config:{
    snapshot(){
      if(configReading)throw Error('请等待配置读取完成再保存。');
      if(!config)throw Error('请先修正当前方案中的参数。');
      return {state:{kind:'config',reference:{...reference},config:{...config}}};
    },
    restore(saved){
      reference={...saved.reference};populate(saved.config);
      $('cfgInfo').textContent='已恢复基准 A 和当前方案 B。';
    }
  },
  fft:reader,
  cloud:{
    snapshot(){
      if(cloudReading)throw Error('请等待点云读取完成再保存。');
      stop();
      return {file:cloudFile,state:{kind:'cloud',frame,...pointTools.snapshot(),track:tracking.settings(),cluster:clustering.snapshot(),demo:cloud.demo,view:{...view},grid:$('cloudGrid').value,limit:+$('cloudLimit').value}};
    },
    async restore(saved,file){
      const data=file?cloudData(decodeText(await file.arrayBuffer()),file.name,100000):
        saved.demo==='measure'?rulerScene():saved.demo==='walk'?walkDemo():saved.demo==='pair'?pairCloud():cloudData(demoCloud(),'示例.csv');
      const name=file?.name??data.label??'示例.csv';
      const index=data.frames.indexOf(saved.frame);
      if(index<0)throw Error('文件中没有保存的帧号。');
      const rule=saved.rule??{...rawRule(),range:saved.limit===1000?null:data.radius*(saved.limit/1000)};
      cancelCloudRead();setCloud(data,name,file,rule);
      clustering.restore(saved.cluster,!!data.pair);tracking.reset(data,saved.track);
      view={...saved.view};slider.value=index;
      $('cloudGrid').value=saved.grid;
      updateCloud();pointTools.restorePoints(saved.marks);
    }
  }
});
let pairTool;
async function openCompare(payload){
  const host=$('bx-compare');
  if(payload&&location.hash!=='#bench/compare')location.hash='bench/compare';
  try{
    if(!pairTool){
      host.textContent='正在打开点云对比…';
      const {mountPair}=await import('./pair-ui.mjs?v=2');
      pairTool??=mountPair(host,{download,openNotebook,viewCloud(entry){
        cancelCloudRead();setCloud(entry.data,entry.name,entry.file,entry.rule);
        location.hash='bench/cloud';
      }});
    }
    if(payload)pairTool.load(payload);
  }catch(e){host.textContent='无法打开点云对比，请刷新页面重试。'+e.message}
}
$('compareCurrent').onclick=()=>{if(cloudFile)openCompare({base:{file:cloudFile,name:cloudFile.name,data:cloud},rule:pointTools.rule})};
function measureExample(){
  if(cloudFile&&!confirm('载入两点测距仿真会替换当前视图。原文件不会被改动。继续吗？')){
    history.replaceState(history.state,'','#bench/cloud');return;
  }
  const data=rulerScene();
  cancelCloudRead();setCloud(data,data.label);
  view={az:0,el:Math.PI/2,zoom:1};
  pointTools.restorePoints([0,1]);
}
$('tryMeasure').onclick=()=>{
  if(location.hash==='#bench/cloud?lab=measure')measureExample();
  else location.hash='bench/cloud?lab=measure';
};
function route(){
  const [path,query]=location.hash.slice(1).split('?');
  const [section,key]=path.split('/');
  stop();
  if(section!=='bench')return;
  const chosen=Object.hasOwn(pages,key)?key:'config';
  $('bxSave').hidden=chosen==='compare';
  progress.activate(chosen);
  if(chosen==='compare')openCompare();
  if(chosen==='fft'&&query){
    const preset=parseFmcwScenario(query);
    if(!preset)$('bxNotice').textContent='实验链接中的参数无效，已保留当前数据。';
    else reader.loadScenario(preset);
  }
  if(chosen==='cloud'&&query==='lab=measure')measureExample();
  if(chosen==='cloud'&&query==='lab=track'&&loadExample(true)){
    tracking.reset(cloud,{enabled:false,filter:'kf',association:'hungarian'});
    $('trackOn').click();
    if(!reduceMotion.matches)startPlayback();
  }
  if(chosen==='cloud'&&(query==='lab=pair'||query==='lab=walk'))loadExample(query==='lab=walk');
  for(const k of Object.keys(pages)){
    $('bx-'+k).hidden=k!==chosen;
    const a=root.querySelector('a[href="#bench/'+k+'"]');
    if(k===chosen)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  window.scrollTo({top:0,behavior:'instant'});requestAnimationFrame(resize);
}
window.addEventListener('hashchange',route);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
window.addEventListener('pagehide',stop);
const observer=new ResizeObserver(resize);observer.observe(plot);observer.observe($('fftPlot'));
route();
setupImport({
  derived(file,data,method,requested){
    cancelCloudRead();setCloud(data,file.name,file);
    const track=method==='track'&&data.frames.length>1;
    const sim=data.frames.every(id=>data.map.get(id).every(p=>p.simulated===1));
    // A resolved RD maximum is often the only return per target. Use a
    // singleton neighbourhood only for this explicit pipeline handoff.
    const min=sim&&track?3:1;
    clustering.restore({enabled:true,radius:50,min},false);
    tracking.reset(data,{enabled:track});
    const chosen=data.frames.indexOf(requested);
    if(track&&chosen>=0)slider.value=chosen;
    $('cloudTitle').textContent=(sim?'ADC 仿真':'本机 ADC')+(track?' · 多帧跟踪':' · 点云聚类');
    $('cloudSummary').textContent='来自处理流程。'+(chosen<0&&Number.isSafeInteger(requested)?'所选帧无坐标，从首个有点的帧开始。':'')+
      (min===1?'稀疏检测按最少 1 点成簇，孤立噪声也可能被关联。':'沿用仿真回波计算出的坐标，每簇至少 3 点。');
    updateCloud();
  },
  compare(files,side){openCompare({files,side})},
  cloud(file,data){cancelCloudRead();setCloud(data,file.name,file)},
  signal(file){reader.restore(null,file)},
  config:readConfig
});
