import {computeTutor} from './range-tutor-core.mjs';
import {createInstrument,distanceTrack} from './range-tutor-view.mjs';

const $=id=>document.getElementById(id);
const order=['echo','chirp','fft','pair'];
const single={distance:3,bw:1,nfft:256};
const dual={pair:true,sep:6,bw:1,nfft:1024};
const initial=Number(new URLSearchParams(location.search).get('distance'));
if(initial>=1&&initial<=9&&Number.isInteger(initial*10))single.distance=initial;
const jade='#55f0ce',gold='#ffc16b',white='#eefbff';
const lessons={
  echo:{
    title:'雷达怎么知道罐子有多远？',
    lead:'朝山谷喊一声，山越远，回声就越迟。雷达发出的是电磁波。拖动罐子，看它反射回来的那一小段波要走多久。',
    legend:[[jade,'发射'],[gold,'回波']],read:'跟着电波走一圈',
    caption:'<b>慢放示意</b>左右拖动罐子，或用下方滑杆调整。每次移动后，罐子停稳再测。',
    quiz:'把罐子从 3 米移到 6 米，回波用时会变成多少？',
    answers:['还是 20 纳秒','约 40 纳秒','约 10 纳秒'],correct:1,
    feedback:'3 米时往返 6 米，用时约 20 纳秒。6 米时往返 12 米，用时约 40 纳秒。电波速度不变，走的路长了一倍。',
    hint:'选一个答案，自动把罐子移到 6 米验证。',
    whyTitle:'这么短的时间，怎么量出来？',
    why:'光在 1 纳秒里就能走约 30 厘米。两只罐子前后只差 6 厘米，回波就只差约 0.4 纳秒。下一步，让发射频率匀速上升，给不同时刻的电波加上可辨认的“音高”。',
    words:[['回波','电磁波碰到物体后，有一部分又回到了雷达。'],['往返延迟','从发出到收到同一段波的时间。来回走了两趟，所以用路程求单程距离时要除以 2。'],['纳秒 ns','一秒的十亿分之一。动画刻意放慢，屏幕上的计时读数按真实传播速度计算。']]
  },
  chirp:{
    title:'怎么把“晚了一点”变成频率差？',
    lead:'想象一声从低到高的长哨音。你已经吹到了高音，刚传回来的还是先前的低音。雷达也这样做，两者的频率差就叫拍频。',
    legend:[[jade,'正在发射'],[gold,'刚刚收到']],read:'沿着白线比一比',
    caption:'<b>局部放大</b>横轴是时间，纵轴是频率比起点升高了多少。两条线在同一时刻的高度差就是拍频。',
    quiz:'罐子不动，扫频时间不变，带宽从 1 增到 2 GHz，拍频会怎样？',
    answers:['变小','不变','变大'],correct:2,
    hint:'带宽就是这次从低到高跨过的频率范围。选完会自动切到 2 GHz。',
    whyTitle:'为什么竖线在动，两条线却始终隔得一样远？',
    why:'罐子静止，回波总是迟到同样久。频率又是匀速上升的，于是两个平行斜坡之间的高度差保持不变。下一步，把这个差单独提取出来，数一数它重复得有多快。',
    words:[['FMCW','调频连续波。雷达连续发射，同时按规律改变频率。这里用一段匀速上升的扫频。'],['带宽 B','终点频率减起点频率。例如从 77 GHz 扫到 78 GHz，带宽就是 1 GHz。'],['斜率 S','每单位时间里频率上升多少。同样的时间扫过更宽的频带，斜坡就更陡。'],['拍频','混频并保留差频后得到的频率。千赫 kHz 表示每秒一千次，兆赫 MHz 表示每秒一百万次。']]
  },
  fft:{
    title:'一段起伏的波，怎么变成距离峰？',
    lead:'把发射和接收信号相乘，滤掉高频部分，就留下了按拍频起伏的波。雷达把它记成一串数字，再用快速傅里叶变换（FFT）找出最明显的节奏。',
    legend:[[jade,'算出的距离谱'],[gold,'设定位置',true],[white,'峰顶']],read:'看峰顶下方的刻度',
    quiz:'同一罐子，带宽从 1 变成 2 GHz，拍频加倍。算出的距离呢？',
    answers:['约为原来的两倍','基本不变','约为原来一半'],correct:1,
    hint:'先想想上一步的斜坡也变了多少。选完会用当前距离验证。',
    whyTitle:'罐子明明在 8 米，为什么会读到 7.94 米？',
    why:'用 1 GHz 带宽、256 点 FFT 试一试。就像拿刻度尺量长度，8 米落在两格之间，只取峰顶就会读到附近的格子。补零后可以在峰上多读几个位置，但没有多收到一次回波。',
    words:[['混频','将发射参考和接收信号相乘，再取出需要的频率成分。这里保留的是差频。'],['ADC','模数转换。按固定的时间间隔把连续电信号记成数值。图上方只画 I 路，计算同时用到 I 和 Q 两路。'],['I 和 Q','像旋转指针的横、纵坐标，两个读数合起来描述信号的强度和相位。'],['FFT','快速傅里叶变换。相当于用很多不同节奏和这段信号对拍，越合拍，那个频率的响应越高。'],['距离谱','把每个频率换算成距离，横轴读远近，纵轴读相对强弱。图上最高值统一设为 1，小起伏不一定是新目标。']]
  },
  pair:{
    title:'两只罐子，为什么只有一个大峰？',
    lead:'换到近处。A 固定在 1 米，B 放在它后面。每个回波形成的峰都有宽度，靠得太近就会叠在一起。试着只改带宽，看两峰中间能不能露出低谷。',
    legend:[[jade,'距离谱'],[gold,'两罐位置',true],[white,'候选峰']],read:'这次能分开吗？',
    caption:'<b>局部距离谱</b>上方罐子是示意图。下方橙色虚线标的是已知位置，白点才是算法挑出的峰。',
    quiz:'相隔 6 cm，从 1 GHz、256 点出发。都用 1024 点画图，哪种做法能分开？',
    answers:['只补零，仍用 1 GHz','带宽也升至 4 GHz'],correct:1,
    hint:'选完会切到对应参数。再试另一种，看看是哪一项让峰变窄。',
    whyTitle:'同样是 3.75 厘米，为什么含义不同？',
    why:'1 GHz、1024 点时，约每 3.75 厘米画一个点，理想分辨率却约为 15 厘米。4 GHz、256 点时，画点间隔也约为 3.75 厘米，这次理想分辨率才达到约 3.75 厘米。再补零到 1024 点，更容易看清峰间的谷。',
    words:[['距离分辨率','理想条件下分开两个近邻目标的距离尺度。它和估计单个目标距离的误差是两件事。'],['距离网格','谱上相邻两个读数的距离间隔。就像把刻度尺的刻度画密。'],['补零','把原来的 256 个复数样本保留下来，在末尾补入零，再做更长的 FFT。只改变观察谱形的密度。'],['候选峰','本页挑出相对最高峰不低于 −6 dB 的局部峰。还要核对位置、峰间的谷和理想分辨率，才能通过双罐练习。']]
  }
};
const instrument=createInstrument($('view'));
let mode,p,lesson,probe;
const f=(v,n=2)=>v.toFixed(n);
const localDistance=()=>f(single.distance,1)+' m';
const cm=x=>f(x*100)+' cm';
const beat=r=>f(r.beats[0]/1000,1)+' kHz';
function slide(key,name,min,max,step){
  return `<div class="scale"><label for="${key}">${name}</label><output id="${key}Value" for="${key}"></output><input id="${key}" type="range" min="${min}" max="${max}" step="${step}"></div>`;
}
function buttons(key,label,values,unit=''){
  return `<div role="group" class="band" aria-label="${label}">${values.map(v=>`<button type="button" data-key="${key}" data-n="${v}">${v}${unit}</button>`).join('')}</div>`;
}
function controls(){
  const range=mode==='pair'?slide('sep','两罐间距',1,60,1)+buttons('sep','间距预设',[3,6,20],' cm'):
    slide('distance','罐子距离',1,9,.1)+buttons('distance','距离预设',[3,5,8],' m');
  let content=`<div class="control">${range}</div>`;
  if(mode==='chirp'||mode==='pair')content+=`<div class="control"><strong>带宽</strong><span class="tip">扫频用时固定为 40 微秒</span>${buttons('bw','带宽',mode==='pair'?[.5,1,2,4]:[.5,1,2],' GHz')}</div>`;
  if(mode==='fft'||mode==='pair')content+=`<div class="control"><strong>FFT 点数</strong><span class="tip">实际采样始终为 256 点</span>${buttons('nfft','FFT 点数',[256,512,1024])}</div>`;
  if(mode==='fft')content+=`<div class="control"><strong>带宽</strong>${buttons('bw','带宽',[.5,1,2],' GHz')}</div>`;
  if(mode==='fft')content=`<div class="control probe"><strong>试着对拍</strong><div role="group" aria-label="比较三种节奏" class="band">
    <button data-probe="-1">慢一点</button><button data-probe="0">最合拍</button><button data-probe="1">快一点</button></div>
    <p id="match" role="status"></p></div>`+content;
  $('controls').innerHTML=content;
}
function setLabels(){
  for(const b of $('controls').querySelectorAll('button'))b.setAttribute('aria-pressed',String(p[b.dataset.key]===+b.dataset.n));
  const input=$('controls').querySelector('input'),unit=p.pair?' 厘米':' 米';
  input.value=p[input.id];input.setAttribute('aria-valuetext',input.value+unit);
  $(input.id+'Value').textContent=p.pair?p.sep+' cm':localDistance();
  $('play').hidden=mode==='pair';$('play').textContent=instrument.playing()?'Ⅱ 暂停':'▷ 播放';
}
function readout(metrics,desc,formulas){
  $('metrics').innerHTML=metrics.map(([label,value])=>`<div>${label}<b>${value}</b></div>`).join('');
  $('interpret').innerHTML=desc;
  $('formula').innerHTML=formulas.map(x=>`<p>${x}</p>`).join('');
  $('view').setAttribute('aria-label',lesson.title+' '+metrics.map(x=>x.join(' ')).join('，')+'。'+$('interpret').textContent);
}
function update(){
  setLabels();
  const r=computeTutor(p),ns=f(r.delaysNs[0]),freq=beat(r),R=localDistance();
  let bin;
  if(mode==='fft'){
    for(const el of $('controls').querySelectorAll('[data-probe]'))el.setAttribute('aria-pressed',String(+el.dataset.probe===probe));
    if(probe==null)$('match').textContent='FFT 会拿许多节奏和回波对拍。点「慢一点」，再点「最合拍」，看紫点会不会爬上峰顶。';
    else{
      // Same FFT coefficients used by the spectrum. Compare the I projections
      // in the first 8 us, but score the complex signal over all 256 samples.
      bin=Math.max(1,Math.min(Math.floor(9.98/r.grid),r.best+probe*p.nfft/64));
      const pct=100*10**(r.db[bin]/20);
      $('match').textContent='试用 '+f(6400*bin/p.nfft,1)+' kHz，对应 '+f(bin*r.grid)+' m，响应为峰顶的 '+f(pct,1)+'%。'+
        (probe===0?'在所有格子里，这个节奏最接近回波。':'和回波越走越偏，所以紫点落在低处。');
    }
  }
  instrument.update(mode,{...p,bin},r);
  $('caption').innerHTML=lesson.caption||`<b>${freq}</b>上图把采样点依次连起来，下图使用完整的 40 微秒数据。`;
  if(mode==='echo'){
    readout([['电波来回走了',f(p.distance*2,1)+' m'],['回波用时',ns+' ns']],
      `罐子在 <b>${R}</b>，电波去一趟、回一趟，路程是距离的两倍。这趟只用 <b>${ns} 纳秒</b>。一纳秒是十亿分之一秒。`,
      [`<b>往返时间 = 2 × 距离 ÷ 光速</b>。用光速 299 792 458 米/秒，2 × ${R} ÷ 光速 ≈ ${ns} 纳秒。`,`倒过来，距离 = 光速 × 往返时间 ÷ 2。这里假设发射与接收天线在同一位置，罐子静止。动画只跟随连续电波中的一小段。`]);
  }else if(mode==='chirp'){
    readout([['回波晚到',ns+' ns'],['拍频',freq]],
      `罐子还在 <b>${R}</b>。这 ${ns} 纳秒里，发射频率又升高了 <b>${freq}</b>。固定带宽，把罐子推远，白线上的两点会分得更开。`,
      [`<b>斜率 S = 带宽 ÷ 扫频时间</b>。${p.bw} GHz ÷ 40 μs = ${r.slope} MHz/μs。`,
      `<b>拍频 = 斜率 × 往返时间</b>。${r.slope} MHz/μs × ${ns} ns ≈ ${freq}。两条线在同一时刻相差这么多，在同一频率上左右相差 ${ns} ns。`,
      `图中只画了扫频中间的 0.10 μs，纵轴以发射起始频率为零。忽略目标运动和扫频切换处的瞬态。`]);
  }else if(mode==='fft'){
    const peak=r.best*r.grid;
    readout([['罐子位置',R],['最高峰读数',f(peak)+' m']],
      `上图的节奏是 <b>${freq}</b>。按这次的斜率折算，最高峰落在第 ${r.best} 格，每格 ${cm(r.grid)}。${p.nfft===256?'试把 FFT 点数调到 1024，观察读数怎么变。':'补零让格子更密，实际采样仍是 256 点。'}`,
      [`<b>距离 = 光速 × 拍频 ÷ (2 × 斜率)</b>。用理论拍频 ${freq} 和斜率 ${r.slope} MHz/μs，换算单位后约为 ${R}。`,
      `每秒采 640 万个复数样本，40 微秒共 256 点。${p.nfft===256?'直接做 256 点 FFT。':'末尾补 '+(p.nfft-256)+' 个零，做 '+p.nfft+' 点 FFT。'}相邻频率间隔为 ${f(6400/p.nfft,3)} kHz。`,
      `从第 0 格开始数，最高峰的频率是 ${f(r.best*6400/p.nfft,3)} kHz。第 ${r.best} 格 × ${f(r.grid,6)} m/格 ≈ <b>${f(peak,4)} m</b>。取整、窗和噪声等都可能影响读数。本例不加噪声，使用矩形窗。`]);
  }else{
    const peaks=r.peaks.map(i=>f(i*r.grid,3)+' m').join(' 和 ');
    const desc=r.split?`<b>两个主峰已分开。</b>峰顶在 ${peaks}，中间能看到低谷。白点和橙线不必完全重合。`:
      r.resolution>p.sep/100?`<b>${r.peaks.length>1?'有两个凸起，还不够可靠。':'两只罐子挤在一起。'}</b>间距 ${p.sep} cm 小于理想分辨率 ${cm(r.resolution)}。${p.bw<4?'试着增大带宽。':'试着把两只罐子拉开。'}`:
      `<b>还不能确认双峰。</b>带宽已达到理想门槛。${p.nfft<1024?'先补零到 1024 点，看清峰间的谷。':'两路回波叠加，峰位或谷深仍未通过检查。试着拉大间距。'}`;
    readout([['画点间隔',cm(r.grid)],['理想分辨率',cm(r.resolution)]],desc,
      [`<b>理想距离分辨率 = 光速 ÷ (2 × 带宽)</b>。代入 ${p.bw} GHz，得到 ${cm(r.resolution)}。本次距离网格 = 理想分辨率 × 256 ÷ ${p.nfft} ≈ ${cm(r.grid)}。`,
       `两个静止点目标的拍频为 ${freq} 和 ${f(r.beats[1]/1000,1)} kHz。幅度比为 1 ∶ 0.8，初相差 π/3。采用矩形窗、正频率半谱，无噪声或多径。`,
       `当前有 ${r.peaks.length} 个候选峰${r.peaks.length===2?'，较弱峰比谷底高 '+f(r.valley)+' dB':''}。本练习要求两个峰贴近已知位置、谷深至少 1 dB 且间距达到理想分辨率。真实数据没有预先标好的答案。`]);
    const qs=new URLSearchParams({bw:p.bw,sep:p.sep,nfft:p.nfft,win:'rect'});
    $('config').textContent=`A 罐 1 米，B 罐 ${f(r.targets[1])} 米，${p.bw} GHz 带宽，${p.nfft} 点 FFT，矩形窗。下个实验使用同一组回波，纵轴换成分贝。`;
    $('lab').href=$('labGo').href='../lab/?from=range&'+qs+'#range';
    $('bench').href='../#bench/fft?lab=fmcw&'+qs;
    $('lesson').href='../lessons/fmcw.html?'+qs+'#lab';
  }
}

function clearFeedback(){
  for(const el of $('choices').children){el.setAttribute('aria-pressed','false');el.classList.remove('miss')}
  $('feedback').textContent=lesson.hint;$('feedback').className='';
}
function answer(index){
  let reason=lesson.feedback;
  if(mode==='echo')p.distance=6;
  else if(mode==='pair'){
    Object.assign(p,{bw:index===0?1:4,sep:6,nfft:1024});
    reason=index===0?'网格变密了，但理想分辨率还是约 15 cm。6 cm 的间距仍太小，再试试增大带宽。':
      '理想分辨率从约 15 cm 变成约 3.75 cm。两次都画 1024 点，这次能看到低谷，关键是带宽变大了。';
  }else{
    p.bw=2;
    const a=computeTutor({...p,bw:1}),b=computeTutor(p);
    reason=mode==='chirp'?`同样在 ${localDistance()}，斜率加倍，拍频从 ${beat(a)} 变成 ${beat(b)}。白线上两个点的间距也加倍。`:
      `峰顶从 ${f(a.best*a.grid)} m 变到 ${f(b.best*b.grid)} m。拍频和斜率都加倍，两者相除，距离基本不变。`;
  }
  update();clearFeedback();
  const hit=index===lesson.correct,btn=$('choices').children[index];
  btn.setAttribute('aria-pressed','true');btn.classList.toggle('miss',!hit);
  $('feedback').textContent=(hit?'答对了。':'再想想。')+reason;
  $('feedback').className=hit?'ok':'again';
}
function route(){
  const id=location.hash.slice(1),prior=mode;
  mode=order.includes(id)?id:'echo';
  const i=order.indexOf(mode);
  probe=null;
  lesson=lessons[mode];p=mode==='pair'?dual:single;
  for(const a of document.querySelectorAll('nav a')){
    if(a.hash==='#'+mode)a.setAttribute('aria-current','step');
    else a.removeAttribute('aria-current');
  }
  $('number').textContent='第 '+(i+1)+' / 4 步';
  document.title=lesson.title+' · RadarLab Pro';
  for(const [el,key] of Object.entries({q:'title',lead:'lead',readTitle:'read',prompt:'quiz',whyTitle:'whyTitle',why:'why'}))$(el).textContent=lesson[key];
  $('legend').innerHTML=lesson.legend.map(([col,k,dash])=>`<span><i style="--key:${col}" class="${dash?'dashed':''}"></i>${k}</span>`).join('');
  $('choices').innerHTML=lesson.answers.map(a=>`<button type="button">${a}</button>`).join('');
  $('glossary').innerHTML=lesson.words.map(([name,desc])=>`<dt>${name}</dt><dd>${desc}</dd>`).join('');
  $('keywords').textContent=lesson.words.slice(0,3).map(x=>x[0].split(' ')[0]).join(' · ');
  $('terms').open=$('math').open=false;
  $('view').classList.toggle('drag',mode==='echo');
  $('finish').hidden=mode!=='pair';
  $('lab').href='../lab/#range';
  $('prev').href=i?'#'+order[i-1]:'../';
  $('prev').textContent=i?'← 上一步':'← 首页';
  $('next').href=i===3?'../#roadmap/2':'#'+order[i+1];
  $('next').textContent=['下一步 · 比较频率 →','下一步 · 读距离谱 →','下一步 · 换成两只罐子 →','去做双目标自测 →'][i];
  controls();update();clearFeedback();
  if(prior){window.scrollTo({top:0,behavior:'instant'});$('q').focus({preventScroll:true})}
}
function change(key,value){
  if(p[key]===value)return;
  p[key]=value;clearFeedback();update();
}
$('controls').oninput=e=>{if(e.target.matches('input'))change(e.target.id,+e.target.value)};
$('controls').onclick=e=>{
  if(e.target.dataset.key)change(e.target.dataset.key,+e.target.dataset.n);
  if(e.target.hasAttribute('data-probe')){
    const pick=+e.target.dataset.probe;
    probe=probe===pick?null:pick;update();
  }
};
$('choices').onclick=e=>{if(e.target.matches('button'))answer([...$('choices').children].indexOf(e.target))};
$('play').onclick=()=>{instrument.toggle();setLabels()};
$('reset').onclick=()=>{
  probe=null;
  if(mode==='pair')Object.assign(p,{sep:6,bw:1,nfft:1024});
  else if(mode==='echo')p.distance=3;
  else if(mode==='chirp')Object.assign(p,{distance:3,bw:1});
  else Object.assign(p,{distance:3,bw:1,nfft:256});
  clearFeedback();update();
};
const canvas=$('view');
function drag(e){
  const box=canvas.getBoundingClientRect(),{left,right}=distanceTrack(box.width);
  const d=(e.clientX-box.left-left)/(right-left)*9;
  change('distance',Math.min(9,Math.max(1,Math.round(d*10)/10)));
}
canvas.onpointerdown=e=>{
  if(mode!=='echo'||e.button!==0||!e.isPrimary)return;
  canvas.setPointerCapture(e.pointerId);drag(e);
};
canvas.onpointermove=e=>{if(mode==='echo'&&canvas.hasPointerCapture(e.pointerId))drag(e)};
window.addEventListener('hashchange',route);
route();
