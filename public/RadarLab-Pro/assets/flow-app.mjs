import {defaultConfig,validateConfig} from './rd-core.mjs?v=2';
import {fmt} from './rd-plot.mjs';
import {transform,detect} from './flow-core.mjs?v=2';
import {iqHealth} from './iq-health.mjs';
import {identifyRadar} from './identify-radar.mjs?v=3';
import {decodeText} from './signal-import.mjs?v=4';
import {report,sendRadarFile,acceptRadarFile} from './import-bridge.mjs?v=3';
import {drawBeam} from './beam-scan.mjs';
import {parseText,frameCSV,hitsCSV} from './flow-io.mjs';
import {demoFrame,demoBin} from './flow-demo.mjs?v=3';
import {isConfigPair,readFrameConfig} from './flow-config.mjs';
import {binaryFrames,binarySeries,textSeries,sequenceCSV} from './flow-series.mjs';
import {seriesPanel} from './series-panel.mjs';
import {drawSignal,previews,drawWindow,signed} from './flow-plots.mjs';
import {drawCloud} from './flow-cloud.mjs';

const $=id=>document.getElementById(id);
const canvas=$('plot'),steps=Array.from($('steps').children),thumbs=steps.map(b=>b.querySelector('canvas'));
const startView=()=>({az:-.4,el:.54,zoom:1});
const titles=['原始 I/Q 波形','距离谱','距离–多普勒图','二维 CA-CFAR','三维点云'];
const labels=['I/Q 采样','距离谱','距离速度','目标检测','三维点云'];
const bounds=(v,min,max)=>Math.min(max,Math.max(min,v));
const fieldNames=[['n','每条采样点数'],['m','chirp 数'],['fs','采样率 (MS/s)'],['slope','调频斜率 (MHz/μs)'],['pri','重复间隔 PRI (μs)'],['fc','载频 (GHz)']];
const s={stage:2,train:4,guard:1,pfa:1e-5,dc:false,selected:-1,channel:0,chirp:0,cut:false};
let plot,drag,hover,renderFrame;
const number=(v,n=2)=>Number.isFinite(v)?fmt(v,n):'—';
const badge=v=>v===0?'#879ead':v<0?'#008675':'#d47616';
const tag=(color,name)=>'<i style="background:'+color+'"></i>'+name;
const current=()=>s.det.hits[s.selected];
const usable=h=>h?.x!=null;
const tell=msg=>{$('notice').textContent=msg;$('notice').hidden=!msg};
const winNames={hann:'Hann',rect:'矩形',hamming:'Hamming',blackman:'Blackman'};
const description={
  GOCA:'取训练环左右两半中较大的均值，偏向压低杂波边缘的虚警。',
  SOCA:'取较小的均值，减轻一侧强峰抬高背景的影响，也可能放过更多噪声。',
  OS:'用训练格功率从小到大排序后的指定项估计背景。位置越靠后，门限通常越高。'
};
function defaults(){
  Object.assign(s,{train:4,guard:1,pfa:1e-5,dc:false,removeMean:false,mti:false,fastWindow:'hann',slowWindow:'hann',method:'CA',factor:5,percentile:75});
  for(const k of ['fastWindow','slowWindow','method','factor','percentile'])$(k).value=s[k];
  $('mti').checked=$('removeMean').checked=false;
  $('dc').checked=false;$('pfa').value=s.pfa.toFixed(5);
}
const sequence=seriesPanel({change:seekFrame,download,tell,demo:()=>demo('sequence',4)});
function diagnose(){
  report($('iqCheck'),s.source==='input'||s.source==='rdFile'?iqHealth(s.channels,s.cfg,{binary:s.source==='input'&&/\.(bin|adc|dat|raw)$/i.test(s.name)}):null,'当前帧采样诊断');
}
function seekFrame(channels,frameId){
  const d=transform(channels,s.cfg,s.dc,s);
  Object.assign(s,{channels,d,frameId});
  diagnose();run(true);
}
function openFrame(channels,cfg,source,name,stage=2,dc=false,series=null){
  const d=transform(channels,cfg,dc);
  defaults();
  clearTimeout(rerun);
  sequence.reset(series?.ids.length>1?series:null);
  Object.assign(s,{frameId:series?.ids[0]??0,series,inputFile:null,channels,cfg,source,name,d,stage,channel:0,chirp:0,cut:false,dc,view:startView(),selected:-1,probe:{i:cfg.m/2,j:0}});
  $('dc').checked=dc;
  $('source').querySelector('option[data-transient]')?.remove();
  if(['input','rd','rdFile'].includes(source)){
    const opt=new Option(source==='input'?'本机采样文件':'双车距速实验',source);
    opt.dataset.transient='';$('source').append(opt);
  }
  $('source').value=source;$('sourceType').textContent=source==='input'||source==='rdFile'?'本机':'仿真';
  $('channel').replaceChildren(...channels.map((_,k)=>new Option('RX'+k,k)));
  $('chirp').value=1;$('chirp').max=cfg.m;
  $('summary').textContent=(name?name+' · ':'')+channels.length+' RX · '+cfg.m+' 条 chirp × '+cfg.n+' 点 · '+cfg.fc+' GHz';
  $('meta').textContent='采样 '+cfg.fs+' MS/s · 斜率 '+cfg.slope+' MHz/μs · PRI '+cfg.pri+' μs。网格 '+number(d.dr,4)+' m × '+number(d.dv,4)+' m/s。';
  diagnose();
  tell('');run(true);
}
function demo(mode,step=2){
  if(s.inputFile&&!window.confirm('切换到仿真会替换本页的采样数据，原始文件不受影响。继续吗？')){
    $('source').value=s.source;return;
  }
  if(mode==='sequence'){
    const series={rx:4,ids:Array.from({length:18},(_,i)=>i),sim:true,read:i=>demoFrame('sequence',i)};
    return openFrame(series.read(0),defaultConfig,'sequence','双目标 · 帧间隔 80 ms',step,false,series);
  }
  openFrame(demoFrame(mode),defaultConfig,mode,'',mode==='sidelobe'?1:step);
  if(mode==='sidelobe')changeWindow('rect');
}
function changeWindow(key){
  $('fastWindow').value=s.fastWindow=key;
  s.d=transform(s.channels,s.cfg,s.dc,s);run();
}
$('flipWindow').onclick=()=>changeWindow(s.fastWindow==='rect'?'hann':'rect');
function run(fresh=false){
  const {d}=s,limit=Math.floor((Math.min(d.rows,d.cols)-1)/2);
  s.guard=bounds(s.guard,0,Math.min(5,limit-1));s.train=bounds(s.train,1,Math.min(10,limit-s.guard));
  for(const k of ['train','guard']){
    $(k).max=k==='train'?Math.min(10,limit-s.guard):Math.min(5,limit-1);
    $(k).value=s[k];$(k+'N').textContent='每侧 '+s[k]+' 格';
  }
  s.det=detect(d,s);
  const {hits,total,training,tested,alpha}=s.det;
  s.valid=hits.filter(usable).length;
  const ca=s.method==='CA';
  $('windowMode').textContent=winNames[s.fastWindow]+' / '+winNames[s.slowWindow]+(s.removeMean?' · DC':'')+(s.mti?' · MTI':'');
  $('algName').textContent=s.method+'-CFAR';titles[3]='二维 '+s.method+'-CFAR';
  $('manual').hidden=ca;$('autoPfa').hidden=!ca;$('rankField').hidden=s.method!=='OS';
  $('factorN').textContent=s.factor+'×';
  $('rankN').textContent=s.percentile+'% · 第 '+s.det.rank+' 格';
  $('manualHint').textContent=ca?'':description[s.method]+' 手动倍数不对应标称虚警概率。';
  $('count').textContent=training+' 个训练单元';
  $('coefficient').textContent='门限系数 α = '+number(alpha,3);
  $('tested').textContent=tested.toLocaleString('zh-CN');
  $('found').textContent=total;$('valid').textContent=s.valid;
  const old=fresh?-1:hits.findIndex(h=>h.i===s.probe.i&&h.j===s.probe.j);
  s.selected=old>=0?old:hits.length?0:-1;
  if(s.stage===4&&s.valid&&!usable(current()))s.selected=hits.findIndex(usable);
  if(current())s.probe={i:current().i,j:current().j};
  if(!current()&&fresh){
    const k=d.power.indexOf(d.maximum);
    s.probe={i:Math.floor(k/d.cols),j:k%d.cols};
  }
  $('body').innerHTML=hits.map((p,i)=>'<tr><td><button aria-label="定位检测峰 '+(i+1)+'"><i style="background:'+badge(p.speed)+'"></i>'+(i+1)+'</button></td>'+
    [number(p.range),signed(p.speed),number(p.snr,1),number(p.az,1),number(p.el,1),number(p.x),number(p.y),number(p.z)]
    .map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('');
  $('table').hidden=!hits.length;$('downloadHits').disabled=!hits.length;
  $('tip').textContent=total>hits.length?'仅列出最强的 '+hits.length+' 个峰':'点选一行，定位到图中';
  $('explain').textContent=!hits.length?'没有局部峰超过门限。可检查输入、去静态选项和检测窗口。':
    (d.count===1?'单通道缺少空间相位差，角度和坐标留空。':s.valid<hits.length?'相位或信噪比未通过检查的检测峰不生成坐标。':'坐标以雷达为原点，X 向右、Y 向前、Z 向上。')+
    ' 速度为正表示远离。一个物体可能产生多个峰。';
  sequence.sync(s);
  drawWindow($('window'),s.train,s.guard);refresh();
}
function narrative(){
  const {stage,d,cfg,dc,source,det}=s;
  const twin=source==='cross'||source==='mono'||source==='weak';
  let label,why,tip,formula,now,pitfall;
  if(stage===0){
    label='两条曲线，怎么读出一个信号？';
    why='想象钟表指针在转。把针尖的左右位置记作 I，上下位置记作 Q，两个读数合起来，就知道指针有多长、朝哪儿。';
    tip='点一下波形，再用图上方的「第几条」切换到另一条扫频。看同一采样点的 I 和 Q 有没有变。';
    formula='一次扫频叫一条 chirp。每个采样记作 I + jQ，幅度为 √(I² + Q²)，相位为 atan2(Q, I)。';
    now='每条采 '+cfg.n+' 点，采样率 '+cfg.fs+' MS/s，采样窗口约 '+number(cfg.n/cfg.fs)+' μs。每个接收通道连续记录 '+cfg.m+' 条。';
    pitfall='I 和 Q 来自同一接收通道。这里显示原始波形，勾选去静态杂波后，变化要到后面的图里看。';
  }else if(stage===1){
    label='雷达怎么听出远近？';
    why='像从和弦里听出不同音高。雷达一边提高发射频率，一边接收稍早的回声。目标越远，回声越迟，两者的频率差通常越大。';
    tip=twin?'点 7.03 m 附近的峰，再去「距离速度」看。同样远的两辆车，在这里挤成一个峰。':'点最高的峰读出距离，再去「距离速度」沿同一距离找亮点。';
    formula='距离 FFT 把一条扫频里的各个频率分开。忽略多普勒影响时，距离 R ≈ c × 拍频 ÷ (2 × 调频斜率)。c 是光速，除以 2 是因为电波要走一个来回。';
    now='按 '+cfg.slope+' MHz/μs 的斜率换算，横向每格 '+number(d.dr,4)+' m。用'+winNames[s.fastWindow]+'窗做距离 FFT 后，对各条扫频和各通道的线性功率取平均。';
    pitfall='格子间距和分开两个目标的能力有区别。换窗会改变峰的宽度，即便横轴刻度完全一样。';
  }else if(stage===2){
    label='同样远的两辆车，怎么分出谁在靠近？';
    why='想象两个人同时经过离你 7 米的地方，一个跑来，一个跑远。连续扫频时，两道回波的相位往相反方向转，图上的亮点就上下分开了。';
    tip=twin?(dc||s.mti?'看 7.03 m 这一列。关掉去静态和 MTI，再找 10.54 m 附近的零速回波。':'点 7.03 m 这一列的两个亮点，一个速度为负，一个为正。再勾选去静态杂波，看 10.54 m 的零速回波怎么变。'):
      '点击亮点读数。横轴是距离，纵轴是径向速度，本页负值表示靠近，正值表示远离。';
    formula='固定一个距离格，沿连续扫频做多普勒 FFT。每格速度 Δv = λ ÷ (2 × M × PRI)，λ 是波长，M 是扫频条数，PRI 是相邻扫频的起始时间差。';
    now=cfg.m+' 条扫频，每隔 '+cfg.pri+' μs 发一条，纵向每格 '+number(d.dv,4)+' m/s。'+(source==='sidelobe'?'这两个仿真目标速度相同，亮点在同一行。':'');
    pitfall='沿着以雷达为圆心的圆弧跑，距离可以一直不变。零径向速度的物体也可能在移动，去静态或 MTI 也会压低慢速回波。';
  }else if(stage===3){
    label=s.cut?'青线超过橙线，就一定有目标吗？':'亮到什么程度才算可疑？';
    why='同样一句悄悄话，在图书馆很清楚，在车站就听不见。CFAR 也会先估计附近的背景，再给每个格子定门限。';
    tip=!s.cut?'点「门限切片」，看青色功率线在哪些位置越过橙色门限线。':
      s.method!=='CA'?'调高手动门限倍数，看橙线升高后，哪些峰还能留下来。':
      source==='weak'?'关闭去静态和 MTI，选中 10.54 m 静止弱峰，把标称虚警概率从 10⁻⁵ 调到 10⁻⁸，观察检测结果。':
      '把标称虚警概率从 10⁻⁵ 改为 10⁻⁸。橙线升高，较弱的峰更难通过。';
    formula='门限 = α × 背景功率。跳过中心格及周围保护格，用外围训练格估计背景。'+(s.method==='CA'?'CA 对训练格的线性功率取均值。':description[s.method]);
    now=s.method+' 用 '+det.training+' 个训练格，'+(s.method==='OS'?'取从小到大第 '+det.rank+' 个，':'')+'α = '+number(det.alpha,3)+'。'+(s.method==='CA'?'由标称虚警概率、训练格数和通道数算出，实际虚警率还受背景和加窗影响。':'这是手动设置的倍数，没有对应的标称虚警概率。');
    pitfall='超过门限还要是局部峰，才会列入检测结果。边缘缺少完整训练窗会跳过。一个物体可能产生多个峰，噪声也可能过线。';
  }else{
    label='同样的距离，怎么知道在左边还是右边？';
    why='就像双耳辨别声音来向。回波从侧面来时，各天线接收的波有一点相位差。比较左右、上下两组天线，再结合距离，就能估计空间位置。';
    tip=s.valid?'点「俯视」看左右和前后，再拖动图形看高度。点编号可对照下方检测表。':
      d.count===1?'点「查看四通道示例」，再换成「单通道对照」。同样两辆车，单通道还测得距离和速度，角度和坐标却空了。':'先检查检测表里的峰，再核对接收通道顺序和阵列校准。';
    formula='本页用间距为半波长的 2 × 2 阵列。将距离 R 乘以水平或垂直相位差（弧度），再除以 π，分别得到 X 和 Z。假定目标在前方，Y = √(R² − X² − Z²)。';
    now=d.count===1?'这一帧只有一个接收通道，缺少天线之间的相位差，因此坐标留空。':'检测表有 '+det.hits.length+' 个峰，其中 '+s.valid+' 个通过测角检查。X 向右，Y 向前，Z 向上。';
    pitfall='一个点只代表一次散射回波的位置估计。要判断哪些点属于同一目标、它走过哪条路，还需要聚类和多帧跟踪。';
  }
  $('toClusters').hidden=stage!==4||!s.valid;
  if(stage===2&&!twin&&source!=='sidelobe'){
    label='回波的距离和径向速度怎么读？';
    why='看亮点的横坐标找距离，再看它在零速线上方还是下方。连续扫频的相位变化决定径向速度。';
  }
  if(stage===4&&s.series?.ids.length>1&&s.valid){
    tip='切换帧号对照点的位置。点上方的「查看整段轨迹」会用这一段的实际检测结果做聚类与关联。';
  }
  $('leak').hidden=source!=='sidelobe';
  if(source==='sidelobe'){
    const isRect=s.fastWindow==='rect',weak=det.hits.some(h=>h.i===26&&h.j===30);
    $('nearby').textContent=winNames[s.fastWindow]+'窗 · 7.03 m 弱峰'+(weak?'已检出':'未检出');
    $('flipWindow').textContent=isRect?'改用 Hann 窗':'改用矩形窗';
    if(stage===1||stage===2){
      label='实际只有两个目标，为什么峰数会变？';
      why='像强光盖住旁边的小灯。强目标落在两个距离格之间，能量散到附近，可能淹没同速的弱目标。';
      tip='切换距离窗，观察 7.03 m 附近。Hann 窗能压低旁瓣，也会让主峰变宽。';
    }
  }
  if(stage!==0&&d.empty){
    label='没有剩余回波';
    tip=dc||s.mti||s.removeMean?'关闭去直流、去静态或 MTI，确认原始信号是否只含静止分量。':'检查 I/Q 采样中是否有非零数据。';
  }
  $('keyIdea').textContent=label;$('why').textContent=why;
  $('tryStep').textContent='试一试　'+tip;
  $('stepFormula').textContent=formula;$('stepNow').textContent=now;
  $('stepPitfall').textContent=pitfall;$('nextLabs').hidden=stage!==4;
  $('next').textContent=stage<4?'下一步 · '+labels[stage+1]+' →':'回到 I/Q 采样 ↺';
}
function mark(){
  Array.from($('body').rows).forEach((row,k)=>row.setAttribute('aria-selected',String(k===s.selected)));
}
function refresh(){
  hover=null;drag=null;
  const k=s.stage;
  steps.forEach((b,i)=>{if(i===k)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current')});
  $('rx').hidden=k!==0;$('views').hidden=k!==4||!s.valid;
  $('switch').hidden=k!==3;$('cut').setAttribute('aria-pressed',s.cut);$('map').setAttribute('aria-pressed',!s.cut);
  $('plotTitle').textContent=titles[k];canvas.setAttribute('aria-label',titles[k]+'，方向键调整');
  canvas.classList.toggle('rotate',k===4);
  const blank=k===4&&!s.valid;
  $('unavailable').hidden=!blank;canvas.hidden=blank;
  if(blank){
    $('unavailable').querySelector('strong').textContent=s.d.count===1?'单通道只能测到距离和速度':'本帧没有可靠的三维点';
    $('unavailable').querySelector('p').textContent=s.d.count===1?'要同时估计方位和俯仰，请使用匹配的四通道平面阵列。可以先试试同场景的四通道数据。':'检查检测结果、接收通道顺序和阵列校准。';
  }
  $('legend').innerHTML=blank?'':k===0?tag('#008475','I')+tag('#ee9239','Q'):k===4?tag('#008475','靠近')+tag('#ee9239','远离')+tag('#8299b0','静止'):k===3&&s.cut?tag('#008475','功率')+tag('#ee9239','门限'):k===1?'线性功率平均':'正速度表示远离';
  narrative();mark();previews(thumbs,s);paint();
}
function paint(){
  if(!s.d)return;
  const {stage:k,probe:t,det,d,cfg}=s;
  const read=$('reading');
  $('beamBox').hidden=k!==4||!usable(current());
  if(!$('beamBox').hidden)$('beamNote').textContent=drawBeam($('beam'),s.d,current());
  if(k===4){
    plot=s.valid?drawCloud(canvas,det.hits,{...s.view,selected:s.selected}):null;
    const a=current();
    read.textContent=usable(a)?'点 '+(s.selected+1)+'　X '+number(a.x)+'　Y '+number(a.y)+'　Z '+number(a.z)+' m':a?'当前行缺少有效坐标':'无可用坐标';
    return;
  }
  const here=hover||t;
  const state={...s,probe:here};
  plot=drawSignal(canvas,state);
  const {i,j}=here;
  if(k===0){
    const a=s.channels[s.channel],offset=2*(cfg.n*s.chirp+j);
    read.textContent='采样 '+j+'　I '+number(a[offset],4)+'　Q '+number(a[offset+1],4);
  }else if(k===1)read.textContent=number(j*d.dr)+' m　'+(d.empty?'无回波':number(d.profile[j],1)+' dB');
  else{
    const bin=i*d.cols+j,limit=det.threshold[bin];
    read.textContent=number(j*d.dr)+' m　'+signed((i-d.rows/2)*d.dv)+' m/s　'+
      (d.empty?'无回波':number(d.db[bin],1)+' dB')+(k===3&&!d.empty?(Number.isFinite(limit)?'　门限 '+number(limit,1)+' dB':'　边缘未检'):'');
  }
}
function stage(k){
  if(k===0&&s.stage!==0)s.probe.j=0;
  if(k!==0&&s.stage===0)s.probe.j=current()?.j??0;
  s.stage=k;
  if(k===4&&s.valid&&!usable(current())){
    s.selected=s.det.hits.findIndex(usable);s.probe={i:current().i,j:current().j};
  }
  refresh();
}
function choose(k){
  const h=s.det.hits[k];if(!h)return;
  s.selected=k;s.probe={i:h.i,j:h.j};hover=null;
  if(s.stage===0)s.stage=3;
  if(s.stage===4&&!usable(h))s.stage=3;
  refresh();
  if(canvas.getBoundingClientRect().top<0)$('plotTitle').scrollIntoView({block:'start'});
}
function probe(t){
  if(!t)return;
  s.probe=t;hover=null;
  if(s.stage!==0){
    s.selected=s.det.hits.findIndex(a=>a.j===t.j&&(s.stage===1||a.i===t.i));mark();
  }
  paint();
}
$('body').onclick=e=>{const row=e.target.closest('tr');if(row)choose(row.sectionRowIndex)};
steps.forEach((b,i)=>b.onclick=()=>stage(i));
$('next').onclick=()=>stage((s.stage+1)%5);
$('source').onchange=e=>demo(e.target.value,s.stage);
$('restoreDemo').onclick=()=>demo('cross',4);
for(const name of ['dc','removeMean','mti','fastWindow','slowWindow'])$(name).onchange=e=>{
  s[name]=e.target.type==='checkbox'?e.target.checked:e.target.value;
  if(name==='dc'&&s.dc)s.mti=$('mti').checked=false;
  if(name==='mti'&&s.mti)s.dc=$('dc').checked=false;
  s.d=transform(s.channels,s.cfg,s.dc,s);run();
};
let rerun;
for(const name of ['pfa','train','guard','factor','percentile'])$(name).oninput=e=>{
  s[name]=+e.target.value;
  clearTimeout(rerun);
  if(s.method==='OS'&&s.d.power.length>32000)rerun=setTimeout(()=>run(),75);
  else run();
};
$('method').onchange=()=>{s.method=$('method').value;run()};
$('compareMethods').onclick=()=>{
  const results=['CA','GOCA','SOCA','OS'].map(method=>method===s.method?s.det:detect(s.d,{...s,method}));
  popup('同一帧 · 四种检测方法',
    '<p>使用相同的距离速度图、训练窗和保护窗。点方法名可以查看对应的门限和检测峰。</p>'+
    '<div id="methodGrid"><table><thead><tr><th>方法</th><th>系数 α</th><th>检测峰</th><th>有效点</th></tr></thead><tbody>'+
    results.map(d=>'<tr><td><button data-mode="'+d.method+'">'+d.method+' →</button></td><td>'+number(d.alpha,3)+'</td><td>'+d.total+'</td><td>'+d.hits.filter(usable).length+'</td></tr>').join('')+'</tbody></table></div>'+
    '<p>CA 用标称虚警概率 '+s.pfa.toExponential(0)+' 计算系数。另三种使用相同的手动倍数 '+s.factor+'，其中 OS 取第 '+s.det.rank+' / '+s.det.training+' 格。</p>'+
    '<p>四种设置的实际虚警率未对齐。峰数更多也可能来自噪声。有效点仅统计最强 128 个峰中通过测角检查的点。</p>');
  for(const btn of content.querySelectorAll('[data-mode]'))btn.onclick=()=>{
    $('method').value=s.method=btn.dataset.mode;dialog.close();stage(3);run();
    $('plotTitle').scrollIntoView({block:'nearest'});
  };
};
$('restore').onclick=()=>{defaults();s.d=transform(s.channels,s.cfg);s.view=startView();run(true)};
$('channel').onchange=e=>{s.channel=+e.target.value;paint()};
$('chirp').onchange=e=>{
  s.chirp=bounds(Math.round(Number(e.target.value))||1,1,s.cfg.m)-1;
  e.target.value=s.chirp+1;paint();
};
$('map').onclick=()=>{s.cut=false;refresh()};$('cut').onclick=()=>{s.cut=true;refresh()};
$('resetView').onclick=()=>{s.view=startView();paint()};
$('zoomIn').onclick=()=>{s.view.zoom=Math.min(4,s.view.zoom*1.25);paint()};
$('zoomOut').onclick=()=>{s.view.zoom=Math.max(.45,s.view.zoom/1.25);paint()};
$('topView').onclick=()=>{s.view={az:0,el:Math.PI/2,zoom:1};paint()};
function queue(){cancelAnimationFrame(renderFrame);renderFrame=requestAnimationFrame(paint)}
function pos(e){const rect=canvas.getBoundingClientRect();return [e.clientX-rect.left,e.clientY-rect.top]}
canvas.onpointerdown=e=>{
  if(!plot||e.button!==0)return;
  const [x,y]=pos(e);
  if(s.stage===4){drag={id:e.pointerId,x,y,...s.view};canvas.setPointerCapture(e.pointerId)}
  else probe(plot.probe(x,y));
};
canvas.onpointermove=e=>{
  if(!plot)return;
  const [x,y]=pos(e);
  if(s.stage===4){
    if(drag?.id!==e.pointerId)return;
    s.view.az=drag.az+(x-drag.x)*.01;s.view.el=bounds(drag.el+(y-drag.y)*.008,-1.52,Math.PI/2);
  }else if(e.pointerType==='mouse')hover=plot.probe(x,y);
  queue();
};
canvas.onpointerleave=()=>{hover=null;queue()};
canvas.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const [x,y]=pos(e);
  if(Math.hypot(x-drag.x,y-drag.y)<5)choose(plot.pick(x,y));
  drag=null;
};
canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null};
canvas.addEventListener('wheel',e=>{
  if(s.stage!==4||e.ctrlKey||document.activeElement!==canvas)return;
  e.preventDefault();s.view.zoom=bounds(s.view.zoom*Math.exp(-bounds(e.deltaY,-170,170)*.001),.45,4);queue();
},{passive:false});
canvas.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return;
  e.preventDefault();
  const x=(e.key==='ArrowRight')-(e.key==='ArrowLeft'),y=(e.key==='ArrowUp')-(e.key==='ArrowDown');
  if(s.stage===4){s.view.az+=x*.15;s.view.el=bounds(s.view.el+y*.1,-1.52,Math.PI/2);paint()}
  else probe({i:bounds(s.probe.i+(s.stage>1?y:0),0,s.d.rows-1),j:bounds(s.probe.j+x,0,(s.stage===0?s.cfg.n:s.d.cols)-1)});
};
new ResizeObserver(()=>{
  if(s.d){paint();previews(thumbs,s);drawWindow($('window'),s.train,s.guard)}
}).observe($('screen'));

const dialog=$('dialog'),content=$('content');
function popup(title,body){
  $('modalTitle').textContent=title;content.innerHTML=body;
  if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
}
$('close').onclick=()=>dialog.close();
dialog.onclose=()=>{if(!dialog.open)content.replaceChildren()};
function download(data,name,type='text/csv'){
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));
  a.download=name;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
const category=()=>['input','rdFile'].includes(s.source)?'local':'sim';
const activeCSV=cloud=>sequenceCSV([{frame:s.frameId,hits:s.det.hits}],cloud,category()==='sim');
function passFrame(){
  sendRadarFile('../',new File([activeCSV(true)],category()+'-cloud.csv',{type:'text/csv'}),'cluster',msg=>{dialog.close();tell(msg)});
}
$('toClusters').onclick=passFrame;
const saveHits=()=>download(s.series?activeCSV(false):hitsCSV(s.det.hits),category()+'-detections.csv');
$('downloadHits').onclick=saveHits;
$('export').onclick=()=>{
  popup('导出本帧数据',`
    <p>所有文件由浏览器生成。坐标或角度无法可靠计算时，检测表保留空值，点云跳过该行。</p>
    <div class="buttons">
     <button class="outline" id="saveHits" ${s.det.hits.length?'':'disabled'}>检测结果 CSV <small>${s.det.hits.length} 行 ↓</small></button>
     <button class="outline" id="saveCloud" ${s.valid?'':'disabled'}>三维点云 CSV <small>${s.valid} 点 ↓</small></button>
     <button class="outline" id="saveGrid">二维功率与门限 CSV <small>${s.d.cols} × ${s.d.rows} ↓</small></button>
     <button class="outline" id="saveIQ">本帧原始 I/Q 数据 CSV <small>${s.cfg.m*s.cfg.n} 行 ↓</small></button>
     <button class="outline" id="saveJSON">处理参数 JSON <small>无采样数据 ↓</small></button>
     <button class="outline" id="savePNG" ${canvas.hidden?'disabled':''}>当前图表 PNG <small>↓</small></button>
    </div>
    <button type="button" class="link" id="handoffCloud" ${s.valid?'':'disabled'}>用这帧点云做 DBSCAN 聚类 ↗</button>
    <small>将点云 CSV 拖入 <a href="../#bench/cloud" target="_blank" rel="noopener">三维点云查看器 ↗</a> 可继续旋转、筛选和聚类。每一行是一个检测峰，最多导出最强的 128 个。</small>`);
  $('handoffCloud').onclick=passFrame;
  $('saveHits').onclick=saveHits;
  $('saveCloud').onclick=()=>download(activeCSV(true),category()+'-cloud.csv');
  $('saveIQ').onclick=()=>download(frameCSV(s.channels,s.cfg),category()+'-frame.csv');
  $('savePNG').onclick=()=>canvas.toBlob(b=>{if(b)download(b,category()+'-stage-'+(s.stage+1)+'.png','image/png')});
  $('saveJSON').onclick=()=>{
    const {n,m,fs,slope,pri,fc}=s.cfg;
    const report={source:s.source,samples:n,chirps:m,fs_Msps:fs,slope_MHz_us:slope,pri_us:pri,fc_GHz:fc,rx:s.d.count,
      rx_xz_half_wavelength:[[0,0],[1,0],[0,1],[1,1]].slice(0,s.d.count),window:{range:s.fastWindow,doppler:s.slowWindow},remove_static:s.dc,fast_mean:s.removeMean,two_pulse_mti:s.mti,
      cfar:{method:s.method,train:s.train,guard:s.guard,nominal_pfa:s.method==='CA'?s.pfa:null,os_rank:s.method==='OS'?s.det.rank:null,alpha:s.det.alpha,edge:'skip',peak_cap:128},
      range_step_m:s.d.dr,speed_step_m_s:s.d.dv,detections:s.det.total,positions:s.valid};
    if(s.series)Object.assign(report,{frame:s.frameId,frames:s.series.ids.length});
    download(JSON.stringify(report,null,2),category()+'-parameters.json','application/json');
  };
  $('saveGrid').onclick=()=>{
    const {d,det}=s,rows=['range_m,speed_m_s,power_dB,threshold_dB'];
    for(let i=0,k=0;i<d.rows;i++)for(let j=0;j<d.cols;j++,k++)
      rows.push([j*d.dr,(i-d.rows/2)*d.dv,d.db[k],Number.isFinite(det.threshold[k])?det.threshold[k]:''].join(','));
    download(rows.join('\n'),category()+'-rd-cfar.csv');
  };
};
const layoutInfo=`<h3>四通道阵列约定</h3>
<p>单发、同步接收，RX0 为原点，RX1 在右侧，RX2 在上方，RX3 在右上。水平和垂直间距均为半波长。正向相位差对应 +X 向右、+Z 向上，+Y 朝前。</p>
<p>请先校准通道幅相。线阵、不同间距、其他通道顺序或时分多发数据需要按实际几何先做适配。单通道只显示距离和径向速度。</p>`;
$('params').onclick=()=>popup('本帧采集参数',fieldNames.map(([k,name])=>'<p class="line"><span>'+name+'</span><b>'+s.cfg[k]+'</b></p>').join('')+
  '<p>每帧 '+s.d.count+' 个接收通道。按正拍频、正速度远离雷达处理。</p>'+layoutInfo+
  (s.source==='input'?'<button class="link" id="edit">调整本机文件参数 →</button>':''));
content.addEventListener('click',e=>{if(e.target.id==='edit')showImport(s.inputFile,true)});
$('learn').onclick=()=>popup('一帧数据如何变成点云？',`
  <h3>01　同一帧复数采样</h3>
  <p>每条 chirp 内记录 I + jQ。图上按当前通道、当前 chirp 的最大分量归一化，读数保留原始数值。去静态会在后续加窗前，对每个采样位置减去跨 chirp 的均值，慢速目标也可能减弱。</p>
  <h3>02　快时间测距离</h3>
  <p>可先对每条 chirp 分别去直流。双脉冲 MTI 沿慢时间做相邻差分，首条补零。默认加周期 Hann 窗后做距离 FFT，取正拍频一半的网格。按 chirp 和通道对线性功率求平均，换成相对 dB。距离格间隔为 c·fₛ/(2SN)。</p>
  <h3>03　慢时间测速度</h3>
  <p>每个距离格跨 chirp 加所选多普勒窗做第二次 FFT，将零速移到中间。各通道功率取平均，速度格间隔为 c/(2f꜀·M·PRI)。N 是采样点数，M 是 chirp 数，S 是调频斜率，PRI 是同一发射通道的重复间隔。超出无模糊速度范围会折返。</p>
  <h3>04　二维恒虚警检测与峰值筛选</h3>
  <p>CA 使用训练环均值。GOCA 与 SOCA 按距离轴将环左右等分，中间列上半归左、下半归右。分别取较大、较小均值。OS 按功率升序，取指定百分比对应的排名并向上取整。后三种手动设置系数。</p>
  <p>用方形训练窗减去中心保护窗，求其余单元的平均线性功率。乘系数 α 得到门限，保留越过门限的八邻域局部极大值。边缘没有完整窗口就跳过。信噪比按峰值与周围训练格平均功率的比值估算。</p>
  <p>CA 单通道按指数噪声功率计算系数，四通道按独立等噪声通道平均后的 F 分布计算。加窗、杂波和通道相关性会改变实际虚警率。Pfa 是单元级标称值。</p>
  <h3>05　从相位差到方向</h3>
  <p>假设每个峰由前半空间的一个远场散射点主导。两组水平、垂直相位差分别做圆周平均，除以 π 得到方向余弦。乘以斜距得到 X、Z，再取正向 Y。相同距离与速度的重叠目标可能无法分离。</p>
  <p>点云下的 Bartlett 图固定所选点的俯仰角，逐角补偿阵列相位并求和，画出相对功率。小阵列的主瓣较宽，扫描步长与角分辨率是两个不同的量。</p>
  <p>本页只保留信噪比至少 8 dB、通道幅度比不超过 4、平行基线间相位差的一致性误差不超过 45° 且方向物理可行的点。这些筛选条件仍不能保证估计正确。</p>
  ${layoutInfo}
  <h3>继续阅读</h3>
  <a href="https://www.ti.com/lit/wp/spyy005a/spyy005a.pdf" target="_blank" rel="noopener">TI · 毫米波雷达基础 ↗</a>　<a href="https://www.mathworks.com/help/phased/ref/phased.cfardetector2d-system-object.html" target="_blank" rel="noopener">MathWorks · 二维 CFAR ↗</a>`);
function showImport(initial,edit=false,hint=null){
  let config=edit?s.cfg:defaultConfig, bundle=null, matched=null;
  popup('导入单帧或多帧 I/Q',`
    <form>
     <label id="drop"><input type="file" id="pick" multiple accept=".csv,.txt,.tsv,.bin,.raw,.adc,.dat,.pcd,.json,.cfg"><strong id="filename"></strong>
      <small>支持采样文件、采样加配套配置（.cfg 或处理参数 JSON），或两份点云</small></label>
     <div class="line"><button type="button" id="csv" class="link">四通道示例 CSV ↓</button><button type="button" id="bin" class="link">四通道示例 BIN ↓</button></div>
     <div id="inspection" role="status" hidden><b></b><span></span><button class="outline" type="button" id="transfer" hidden></button></div>
     <div id="frameFields">
     <p id="configOrigin" hidden></p>
     <label id="txConfirm" class="toggle" hidden><input id="txOnly" type="checkbox">数据已经拆分，仅含同一 TX 的连续扫频</label>
     <label id="rxConfirm" class="toggle" hidden><input id="rxOnly" type="checkbox">已从配置中的多个 RX 单独取出一个通道</label>
     <label class="toggle" id="iqChoice" hidden><input id="confirmIQ" type="checkbox">我确认第一列是 I，第二列是 Q</label>
     <div class="fields">${fieldNames.map(([k,label])=>'<label>'+label+'<input type="number" name="'+k+'" step="any" required value="'+config[k]+'"></label>').join('')}</div>
     <label id="binRx" class="line" hidden>交错 int16 文件的接收通道<select id="nb"><option value="">请选择 RX 数</option><option value="1">1 RX</option><option value="4">4 RX</option></select></label>
     <small id="budget"></small>
     <label class="toggle" id="multiConfirm" hidden><input id="whole" type="checkbox">确认每帧的点数、扫频数和通道数，文件为连续无头帧</label>
     <p>各帧均为同斜率、等间隔上扫频，已混频的复数 I/Q。四通道只适用于校准后的半波长 2 × 2 平面阵列。</p>
     <details><summary>列顺序、阵列和二进制格式</summary>
      <p>单通道每行 I,Q，可不带表头，逗号或空白分隔。四通道用逗号分隔，首行必须有 <code>I0,Q0,I1,Q1,I2,Q2,I3,Q3</code>。两种格式均可在最前加 <code>chirp,sample</code>，索引同时从 0 或 1 开始。</p>
      <p>多帧 CSV 必须有 <code>frame,chirp,sample</code> 三列前缀，随后是上述 I/Q 列。帧号为非负递增整数，可跳号。每帧重置索引，chirp 和 sample 同时从 0 或 1 起算。</p>
      <p>二进制支持无头小端有符号 16 位，排列为帧 → chirp → 采样点 → 接收通道 → I,Q。厂商打包数据或 LVDS 多路交织数据需先解包。仅从字节数无法判断通道顺序。</p>${layoutInfo}
     </details>
     <div id="confirm" hidden><label class="toggle"><input id="verified" type="checkbox">我已核对 2 × 2 阵列、通道顺序与幅相校准</label></div>
     </div><p id="warning" role="alert"></p>
     <button class="main" type="submit">处理这一帧</button>
    </form>
    <small>仅在本机解析。I/Q 上限 32 MB、256 帧，多帧 CSV 最多 524288 行。点云每份上限 8 MB。</small>`);
  const form=content.querySelector('form'),warn=$('warning'),nb=$('nb');
  let file=initial,rev=0,ident,checking=false;
  const btn=form.querySelector('[type=submit]'),box=$('inspection'),transfer=$('transfer');
  const isBin=()=>/\.(bin|raw|adc|dat)$/i.test(file?.name);
  const configFromForm=()=>Object.fromEntries(fieldNames.map(([k])=>[k,form.elements[k].valueAsNumber]));
  function update(){
    warn.textContent='';
    if(checking||!form.isConnected)return;
    rev++;
    const bin=isBin(),rx=bin?+nb.value:ident?.rx;
    $('binRx').hidden=!bin;$('confirm').hidden=rx!==4;
    let problem='',frames=ident?.frames??1;
    try{
      const c=configFromForm();validateConfig(c);
      const count=c.n*c.m;
      if(bin){
        const layout=binaryFrames(file.size,c,rx);
        frames=layout.frames;
        $('budget').textContent='每帧 '+layout.bytes+' 字节 · 共 '+frames+' 帧。请确认与采集记录一致。';
      }else $('budget').textContent=ident?.frames?'每帧 '+count+' 行样本 · 共 '+ident.frames+' 帧。':
        '需要 '+count+' 行样本，不含表头。';
      if(matched&&rx!==matched.rx&&rx!==1)problem='文件通道数与配置不符，请核对 RX 通道或单独选择采样文件。';
      else if(ident?.n&&(ident.n!==c.n||ident.m!==c.m))problem='与文件索引不符，应为 '+ident.m+' 条 chirp × '+ident.n+' 点。';
      else if(ident?.rows&&count*frames!==ident.rows)problem='样本行数不符，文件含 '+ident.rows+' 行。请核对采集设置。';
    }catch(e){$('budget').textContent='';problem=e.message}
    const needsIQ=ident?.iqCandidate&&!$('confirmIQ').checked;
    const requireLayout=bin&&frames>1,tx=matched?.tx>1,rxOne=matched?.rx>1&&rx===1;
    $('multiConfirm').hidden=!requireLayout;$('txConfirm').hidden=!tx;$('rxConfirm').hidden=!rxOne;
    btn.textContent=frames>1?'处理全部 '+frames+' 帧':'处理这一帧';
    warn.textContent=problem;
    btn.disabled=!!problem||!file||!ident||!!needsIQ||requireLayout&&!$('whole').checked||
      tx&&!$('txOnly').checked||rxOne&&!$('rxOnly').checked;
  }
  async function inspect(){
    const token=++rev;
    bundle=null;matched=null;config=edit&&initial===file?s.cfg:defaultConfig;
    $('configOrigin').hidden=true;
    for(const id of ['whole','txOnly','rxOnly'])$(id).checked=false;
    ident=null;checking=true;btn.disabled=true;warn.textContent='';
    $('verified').checked=false;transfer.hidden=true;
    $('confirmIQ').checked=false;$('iqChoice').hidden=true;
    $('filename').textContent=Array.isArray(file)?file.map(f=>f.name).join(' · '):file?.name||'选择或拖入雷达数据';
    box.hidden=!file;box.querySelector('b').textContent='正在识别…';box.querySelector('span').textContent='';
    $('frameFields').hidden=btn.hidden=!!file;
    if(Array.isArray(file)){
      const pair=file;
      const both=pair.length===2&&pair.every(f=>f.size<=8388608&&/\.(csv|json|pcd)$/i.test(f.name))
        &&(await Promise.all(pair.map(identifyRadar))).every(r=>r.kind==='cloud');
      if(token!==rev||!form.isConnected||!dialog.open)return;
      if(!both&&isConfigPair(pair)){
        const settings=pair.find(f=>/\.(json|cfg)$/i.test(f.name));
        try{
          const params=await readFrameConfig(settings);
          if(token!==rev||!form.isConnected||!dialog.open)return;
          matched=params;bundle=pair;file=pair.find(f=>f!==settings);
          config=edit&&initial===pair?s.cfg:params.cfg;
          $('configOrigin').textContent=settings.name+' · '+params.source+' 请核对下方数值。';
          $('configOrigin').hidden=false;
        }catch(e){
          if(token!==rev||!form.isConnected)return;
          box.querySelector('b').textContent='配套配置未能读取';
          box.querySelector('span').textContent=e.message;checking=false;return;
        }
      }else{
      checking=false;
      box.querySelector('b').textContent=both?'识别到两份 XYZ 点云':'请核对所选文件';
      box.querySelector('span').textContent=both?'在同一坐标系对比两次采集，查看点云出现位置的变化。':'请选一份采样加配置，或两份 XYZ 点云，每份点云不超过 8 MB。';
      transfer.hidden=!both;
      if(both){
        transfer.textContent='打开点云对比 ↗';
        transfer.onclick=()=>sendRadarFile('../',pair,'compare',msg=>{warn.textContent=msg});
      }
      return;
      }
    }
    if(file){
      const result=await identifyRadar(file);
      if(token!==rev||!form.isConnected||!dialog.open)return;
      ident=result;
      const {kind,title,detail}=ident;
      box.querySelector('b').textContent=title;
      box.querySelector('span').textContent=detail;
      if(kind==='unknown'){checking=false;return}
      const other={cloud:'在三维点云中打开 ↗',signal:'在距离谱中打开 ↗',config:'在参数对比中打开 ↗'};
      if(other[kind]||['frame','series'].includes(kind)&&ident.rx===1&&file.size<=16777216&&ident.rows<=250000||kind==='binary'){
        transfer.textContent=other[kind]||'只分析一段距离谱 ↗';
        transfer.hidden=false;
        const via=other[kind]&&!ident.iqCandidate?'bench':'spectrum';
        transfer.onclick=()=>sendRadarFile('../',file,via,msg=>{warn.textContent=msg});
      }
      if(other[kind]&&!ident.iqCandidate){checking=false;return}
      $('iqChoice').hidden=!ident.iqCandidate;
      $('frameFields').hidden=btn.hidden=false;
      for(const [k] of fieldNames)form.elements[k].value=matched?config[k]:ident[k]??config[k];
      if(!matched&&file===initial&&hint&&[hint.fs,hint.slope].every(v=>Number.isFinite(v)&&v>0)){
        form.elements.fs.value=hint.fs;form.elements.slope.value=hint.slope;
        $('configOrigin').textContent='沿用距离谱页的采样率和斜率。这里读取完整原文件，请核对采集参数和数据格式。';
        $('configOrigin').hidden=false;
      }
      if(isBin())nb.value=edit&&(file===initial||bundle===initial)?String(s.channels.length):matched?(matched.rx===4?'4':'1'):'';
    }
    checking=false;update();
  }
  $('pick').onchange=e=>{
    const chosen=Array.from(e.target.files);e.target.value='';
    if(chosen.length){file=chosen.length===1?chosen[0]:chosen;inspect()}
  };
  $('csv').onclick=()=>download(frameCSV(demoFrame(),defaultConfig),'array-64x128.csv');
  $('bin').onclick=()=>download(demoBin(),'array-64x128.bin','application/octet-stream');
  form.oninput=e=>{
    if(e.target.id==='pick')return;
    if(e.target.id==='nb'){$('verified').checked=false;$('rxOnly').checked=false}
    if(['n','m'].includes(e.target.name)||e.target.id==='nb')$('whole').checked=false;
    update();
  };
  form.onsubmit=async e=>{
    e.preventDefault();warn.textContent='';
    const token=rev;
    if(checking||btn.disabled||btn.hidden)return;
    try{
      if(!file)throw Error('请先选择一个文件。');
      if(file.size>32*1024*1024)throw Error('文件超过 32 MB，请按完整帧分段。');
      if(!isBin()&&!/\.(csv|txt|tsv)$/i.test(file.name))throw Error('请选择 I/Q 文本或无头交错 int16 文件。');
      const cfg=configFromForm();validateConfig(cfg);btn.disabled=true;
      const bytes=await file.arrayBuffer();
      if(!dialog.open||!form.isConnected||token!==rev)return;
      const series=isBin()?binarySeries(bytes,cfg,+nb.value):ident.kind==='series'?textSeries(decodeText(bytes),cfg):null;
      const channels=series?series.read(0):parseText(decodeText(bytes),cfg);
      if(!dialog.open||!form.isConnected||token!==rev)return;
      if(channels.length===4&&!$('verified').checked){
        $('confirm').hidden=false;throw Error('请先确认接收阵列布局。若使用本站四通道示例，布局已匹配。');
      }
      openFrame(channels,cfg,'input',file.name,2,false,series);s.inputFile=bundle||file;
      dialog.close();window.scrollTo(0,0);
    }catch(error){if(token===rev)warn.textContent=error.message}finally{if(token===rev)btn.disabled=false}
  };
  inspect();
}
$('load').onclick=()=>showImport();
for(const key of ['dragover','drop'])window.addEventListener(key,e=>{
  if(!e.dataTransfer?.types.includes('Files'))return;
  e.preventDefault();
  if(key==='drop'&&e.dataTransfer.files.length){
    const chosen=Array.from(e.dataTransfer.files);
    showImport(chosen.length===1?chosen[0]:chosen);
  }
});

// One-time same-origin handoff. No samples, filenames or analysis results go into URLs or storage.
let waiting=location.hash==='#from-rd';
if(waiting){
  history.replaceState(null,'',location.pathname);
  if(window.opener){
    const parent=window.opener;
    const stop=()=>{waiting=false;window.removeEventListener('message',receive);window.opener=null};
    function receive(event){
      if(!waiting||event.origin!==location.origin||event.source!==parent||event.data?.type!=='pro-rd-frame')return;
      stop();
      try{
        const {cfg,iq,sim,dc}=event.data;
        const checked=Object.fromEntries(fieldNames.map(([key])=>[key,cfg[key]]));validateConfig(checked);
        openFrame([iq],checked,sim?'rd':'rdFile','双车距速实验 · 单通道',3,!!dc);
      }catch{tell('未收到有效采样，当前仍是仿真示例。请使用导入数据。')}
    }
    window.addEventListener('message',receive);
    parent.postMessage({type:'pro-rd-ready'},location.origin);
    setTimeout(()=>{if(waiting){stop();tell('未收到回波，当前显示仿真示例。可以直接导入本机样本。')}},8000);
  }else waiting=false;
}
demo(location.hash==='#sequence'?'sequence':'cross',location.hash==='#sequence'?4:2);
acceptRadarFile('frame',(file,meta)=>showImport(file,false,meta),tell);
acceptRadarFile('capture',files=>showImport(files),tell);
if(waiting)tell('正在接收双车距速实验的回波…');

