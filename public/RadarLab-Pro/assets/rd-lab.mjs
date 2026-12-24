import {simulate,compute,parseIQ,iqCSV,validateConfig,defaultConfig} from './rd-core.mjs';
import {scene,distance,animate} from './rd-scene.mjs';
import {at,fmt,drawMap,rangePeaks} from './rd-plot.mjs';

const cases=[
  {ra:7,rb:7,va:-4,vb:5,dc:0},
  {ra:7,rb:7,va:-4,vb:-4,dc:0},
  {ra:5,rb:9,va:0,vb:3,dc:0}
];
const sliders=[
  ['ra','A','距离',1,13,.1,'m'],['va','A','径向速度',-12,12,.5,'m/s'],
  ['rb','B','距离',1,13,.1,'m'],['vb','B','径向速度',-12,12,.5,'m/s']
];
const acquisition=[['n','每条采样点数'],['m','chirp 数'],['fs','采样率 (MS/s)'],['slope','调频斜率 (MHz/μs)'],['pri','重复间隔 PRI (μs)'],['fc','载频 (GHz)']];
const safe=(key,n)=>{const [, , ,lo,hi,step]=sliders.find(s=>s[0]===key);
  return +Math.max(lo,Math.min(hi,Math.round(n/step)*step)).toFixed(1)};
const signed=v=>(v>0?'+':'')+fmt(v);
const settings=p=>'A '+p.ra+' m / '+signed(p.va)+' m/s，B '+p.rb+' m / '+signed(p.vb)+' m/s'+(p.dc?'，已去静态':'');
function read(q,prefix=''){
  if(q.get('from')!=='rd')return null;
  const result={};
  for(const key of Object.keys(cases[0])){
    const raw=q.get(prefix+key),v=Number(raw);
    if(!raw?.trim()||!Number.isFinite(v)||(key==='dc'?![0,1].includes(v):safe(key,v)!==v))return null;
    result[key]=v;
  }
  return result;
}
function save(data,name,type='text/csv'){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function cellTable(d){
  const rows=['range_m,radial_velocity_m_s,relative_power_dB'];
  for(let i=0;i<d.rows;i++)for(let j=0;j<d.cols;j++)rows.push([j*d.dr,(i-d.rows/2)*d.dv,d.db[i*d.cols+j]].join(','));
  return rows.join('\n')+'\n';
}
function explain(p,d,file,line){
  if(file&&line)return ['距离投影','沿速度维累加功率后，距离相同的回波会重叠。切到二维图检查运动差异。','展开速度维度'];
  if(file)return [d.empty?'未发现明显峰':'先核对速度的正负方向','按 I + jQ 和正拍频处理，正速度表示远离。请用已知运动方向校验设备的混频约定。','调整采集参数'];
  if(p.dc&&(p.va===0||p.vb===0))return ['静止回波被抑制','每个采样位置减去跨 chirp 的均值。静止目标也会一并减掉，低速目标可能衰减。','关闭去静态'];
  if(p.ra===p.rb&&p.va===p.vb)return ['距离、速度都相同','两个回波落在同一格，仅凭这张图无法分清两辆车。','让两车反向行驶'];
  if(p.ra===p.rb&&d.peaks.length>=2)return line?
    ['距离谱上只有一个主峰','两个目标距离相同。把各速度的功率相加，就丢掉了方向和速度的差别。','展开速度维度']:
    ['同一距离，两个速度峰','两个亮点在同一列，上下位置不同。横轴是距离，纵轴是径向速度，正值表示远离。','让两车同速'];
  if(p.va===0||p.vb===0)return ['有一辆车停着','零速度附近也有回波。勾选去静态，看看停着的车会怎样。','去掉静止回波'];
  if(d.peaks.length<2)return ['两个回波挤在一起','有限的采样时间和窗函数会让峰变宽。把两车的速度差拉大，再看亮点。','拉开速度差'];
  return ['试着把两车拖到同一列','改变距离，亮点会横向移动。改变径向速度，亮点会上下移动。','试试同距异速'];
}

export function mount({preview,query,report,readers,visible,stepEvent,clear}){
  const $=id=>document.getElementById('rd'+id);
  const lab=$('Lab'),road=$('Road'),canvas=$('Heat'),dialog=$('Dialog'),content=$('Content');
  let p=read(query)||{...cases[0]},pin=preview?null:read(query,'ref_'),file=null,fileDC=false;
  let iq,d,info,spot,chart,peaks,line=false,drag=null,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame,elapsed=0,prev=0,redraw=null;
  const startTitle=$('Title').textContent;
  const conf=()=>file?.config||defaultConfig;
  function motion(){
    cancelAnimationFrame(frame);prev=0;
    $('Pause').setAttribute('aria-label',paused?'播放动画':'暂停动画');
    $('Pause').querySelector('use').setAttribute('href',paused?'#play':'#pause');
    if(lab.hidden||paused||!visible()||document.hidden||file||dialog.open)return;
    function tick(t){
      if(t-prev>=33){
        if(prev)elapsed+=Math.min(.1,(t-prev)/1000);
        animate(road,p,elapsed);prev=t;
      }
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }
  window.addEventListener('lab-motion',motion);
  document.addEventListener('visibilitychange',motion);
  window.addEventListener('experimentchange',()=>{
    if(lab.hidden){drag=null;if(dialog.open)dialog.close()}
    motion();
  });
  $('Pause').onclick=()=>{paused=!paused;motion()};
  function paint(){
    if(!d||preview||lab.hidden)return;
    chart=drawMap(canvas,d,{line,spot});
    const t=spot||peaks[0];
    $('Coord').textContent=t&&chart?fmt(t.range)+' m  ·  '+(line?'':signed(t.speed)+' m/s  ·  ')+fmt(line?chart.profile[t.j]:t.db,1)+' dB':'暂无峰值读数';
  }
  new ResizeObserver(paint).observe(canvas);
  function cursor(e){
    if(!chart||d.empty)return;
    const box=canvas.getBoundingClientRect();spot=chart.lookup(e.clientX-box.left,e.clientY-box.top);paint();
  }
  canvas.onpointerdown=cursor;canvas.onpointermove=e=>{if(e.pointerType==='mouse')cursor(e)};
  canvas.onkeydown=e=>{
    if(!e.key.startsWith('Arrow')||d.empty)return;
    e.preventDefault();
    const t=spot||peaks[0],i=t.i+(line?0:(e.key==='ArrowUp')-(e.key==='ArrowDown')),j=t.j+(e.key==='ArrowRight')-(e.key==='ArrowLeft');
    spot=at(d,Math.max(0,Math.min(d.rows-1,i)),Math.max(0,Math.min(d.cols-1,j)));paint();
  };
  function show(){
    const dc=file?fileDC:!!p.dc;
    iq=file?.iq||simulate(p);
    d=compute(iq,conf(),dc);spot=null;
    info=explain(p,d,file,line);
    if(file)clear();
    else {
      road.innerHTML=scene(p);
      const caption=p.ra===p.rb?'同距 '+p.ra+' m · '+d.peaks.length+' 个候选峰':'A '+p.ra+' m · B '+p.rb+' m';
      report('rd',{...p},caption,preview?{plot:d,why:info[1],step:info[2]}:null);
    }
    if(preview)return;
    lab.classList.toggle('using-file',!!file);
    $('Sim').hidden=$('Scene').hidden=!!file;$('File').hidden=!file;
    $('Pin').hidden=$('Compare').hidden=!!file;
    $('Pin').querySelector('span').textContent=pin?'取消固定':'固定当前结果';
    $('Compare').disabled=!pin;
    $('Compare').title=pin?'与固定结果并排查看':'先固定当前结果，再改变参数';
    $('Title').textContent=file?'分析一帧 I/Q 回波':startTitle;
    if(file){
      const c=conf();$('FileName').textContent=file.name;
      $('Meta').textContent=c.m+' 条 chirp × '+c.n+' 点 · '+c.fs+' MS/s · '+c.slope+' MHz/μs · PRI '+c.pri+' μs · '+c.fc+' GHz';
    }
    for(const [k,,,,,,unit] of sliders){
      const input=$(k);input.value=p[k];
      input.style.setProperty('--progress',(p[k]-input.min)/(input.max-input.min)*100+'%');
      $(k+'Value').textContent=(k[0]==='v'?signed(p[k]):fmt(p[k]))+' '+unit;
      input.setAttribute('aria-valuetext',$(k+'Value').textContent);
    }
    for(const b of $('Preset').children)b.setAttribute('aria-pressed',String(sliders.every(([k])=>cases[b.dataset.preset][k]===p[k])));
    $('DC').checked=dc;
    $('Only').setAttribute('aria-pressed',String(line));$('Both').setAttribute('aria-pressed',String(!line));
    $('MapName').textContent=line?'距离谱':'距离–多普勒图';
    canvas.setAttribute('aria-label',line?'距离谱，左右键读数':'距离与径向速度热力图，方向键读数');
    peaks=line?rangePeaks(d):d.peaks;
    $('PeakLabel').textContent=line?'距离谱峰':'二维候选峰';
    $('Peaks').replaceChildren(...peaks.map((t,k)=>{
      const b=document.createElement('button');
      b.innerHTML='<b>'+(k+1)+'</b><span>'+fmt(t.range)+' m</span>'+(line?'':'<span>'+signed(t.speed)+' m/s</span>')+'<span>'+fmt(t.db,1)+' dB</span>';
      if(line)b.className='rd-range-peak';
      b.onclick=()=>{spot=t;paint()};
      return b;
    }));
    if(d.empty)$('Peaks').textContent='无明显候选峰';
    $('Conclusion').textContent=info[0];$('Explain').textContent=info[1];
    $('Try').textContent=info[2]+' →';$('Try').hidden=!!file;
    $('Grid').textContent='网格间隔　'+fmt(d.dr,4)+' m  ×  '+fmt(d.dv,4)+' m/s';
    $('Foot').textContent=file?'文件仅在本页内存中处理，返回仿真即清除':'双目标仿真 · 64 条 chirp × 128 点 · 正速度表示远离';
    paint();
  }
  readers.rd=()=>file?null:{id:'rd',params:{...p},base:pin&&{...pin},finding:info.slice(0,2).join('。'),settings:settings(p),baseline:pin?settings(pin):''};
  function select(n){
    p={...cases[n]};line=false;show();
  }
  function next(){
    if(file||lab.hidden)return;
    if(p.dc&&(p.va===0||p.vb===0))p.dc=0;
    else if(p.va===p.vb&&p.ra===p.rb){select(0);return}
    else if(p.ra===p.rb&&d.peaks.length>=2){
      if(line)line=false;
      else {p.vb=p.va;p.dc=0}
    }else if(p.va===0||p.vb===0)p.dc=1;
    else if(d.peaks.length<2){p.va=-4;p.vb=5;line=false}
    else {select(0);return}
    show();
  }
  $('Try').onclick=next;
  window.addEventListener('message',e=>{if(stepEvent(e))next()});
  $('Only').onclick=()=>{line=true;show()};$('Both').onclick=()=>{line=false;show()};
  $('DC').onchange=e=>{if(file)fileDC=e.target.checked;else p.dc=+e.target.checked;show()};
  $('Reset').onclick=()=>select(0);
  for(const b of $('Preset').children)b.onclick=()=>select(+b.dataset.preset);
  $('Tune').innerHTML=sliders.map(([k,car,label,min,max,step])=>
    '<label class="rd-slider car-'+car+'"><span><b>'+car+'</b> '+label+'</span><output id="rd'+k+'Value"></output>'+
    '<input id="rd'+k+'" type="range" aria-label="'+car+' 车'+label+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>').join('');
  for(const [k] of sliders)$(k).oninput=e=>{p[k]=+e.target.value;show()};
  const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(road.getScreenCTM().inverse()).x;
  road.onpointerdown=e=>{
    const car=e.target.closest('[data-car]');
    if(!car||drag||e.button!==0)return;
    e.preventDefault();road.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,k:'r'+car.dataset.car,offset:point(e)-car.transform.baseVal.getItem(0).matrix.e};
  };
  road.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const v=safe(drag.k,distance(point(e)-drag.offset));
    if(v!==p[drag.k]){p[drag.k]=v;show()}
  };
  road.onlostpointercapture=road.onpointercancel=road.onpointerup=e=>{if(e.pointerId===drag?.id)drag=null};
  $('Pin').onclick=()=>{pin=pin?null:{...p};show()};
  function popup(title,html,draw=null){
    $('DialogTitle').textContent=title;
    content.innerHTML=html;
    dialog.classList.toggle('rd-wide',!!draw);redraw=draw;
    dialog.showModal();content.scrollTop=0;motion();draw?.();
  }
  dialog.querySelector('.close').onclick=()=>dialog.close();
  dialog.onclose=()=>{redraw=null;content.replaceChildren();motion()};
  new ResizeObserver(()=>{if(dialog.open)redraw?.()}).observe(content);
  $('Big').onclick=()=>popup($('MapName').textContent,'<canvas></canvas><p>'+info.slice(0,2).join('。')+'</p>',
    ()=>drawMap(content.querySelector('canvas'),d,{line,spot}));
  $('Compare').onclick=()=>{
    if(!pin||file)return;
    const before=compute(simulate(pin),defaultConfig,!!pin.dc);
    popup('对比实验','<div class="rd-pair">'+[pin,p].map((v,i)=>'<div><h3>'+(i?'当前':'固定')+'</h3><p>'+settings(v)+'</p><canvas></canvas></div>').join('')+'</div><p>两张图分别归一化。对比峰的位置与数量，亮度不能直接比较绝对功率。</p>',
      ()=>content.querySelectorAll('canvas').forEach((c,i)=>drawMap(c,i?d:before,{line})));
  };
  $('Why').onclick=()=>popup('同一距离，怎么分开两辆车？',`
    <h3>先读横轴，再读纵轴</h3>
    <p>每条调频信号叫一条 chirp。先对一条内的复数样本做距离 FFT，找到各距离单元。再沿同一距离单元，比较连续多条 chirp 的相位变化，做多普勒 FFT，得到径向速度。</p>
    <p>点「只看距离」，图上显示每个距离单元沿速度维累加的线性功率，归一化后转换为 dB。再切回二维图，同一列里可能有多个峰。</p>
    <h3>读数的边界</h3>
    <p>本实验采用 I + jQ、正拍频半谱、双维周期 Hann 窗和速度维居中排列。距离格间隔 c·fₛ/(2SN)，速度格间隔 c/(2f꜀·M·PRI)。N 为每条采样点数，M 为 chirp 数。格间隔不等于两个目标一定能分开的间隔。</p>
    <p>仿真按同一时刻的径向距离和速度合成回波，忽略距离迁移和距离–速度耦合。静态抑制在加窗前对每个采样位置沿慢时间减均值。速度超出无模糊范围会折返。</p>
    <p>显示最多 5 个局部峰，要求距最强峰不超过 22 dB 且高于背景中位数约 15 dB。距离谱单独取其投影中距最强峰不超过 22 dB 的局部峰。白圈只表示候选，不代表真实目标数量。无明显峰时图上隐藏弱背景，二维 CSV 保留计算值。</p>
    <a href="https://www.ti.com/content/dam/videos/external-videos/en-us/2/3816841626001/5415560018001.mp4/subassets/mmwaveSensing-FMCW-offlineviewing_0.pdf#page=45" target="_blank" rel="noopener noreferrer">TI · FMCW 雷达课程，第 45 页起 ↗</a>`);
  $('Export').onclick=()=>{
    popup('导出数据','<div class="rd-download"><button class="outline">当前图表 PNG</button><button class="outline">二维网格 CSV</button><button class="outline">原始 I/Q 样本 CSV</button></div><p>网格 CSV 包含距离、径向速度和相对功率。I/Q 导出保留去静态处理前的样本。</p>');
    const prefix=file?'import':'sim';
    const [png,csv,raw]=content.querySelectorAll('button');
    png.onclick=()=>{
      const c=document.createElement('canvas');
      drawMap(c,d,{line,w:1200,h:600,ratio:2});
      c.toBlob(b=>{if(b)save(b,prefix+(line?'-range':'-rd')+'.png')});
    };
    csv.onclick=()=>save(cellTable(d),prefix+'-rd.csv');
    raw.onclick=()=>save(iqCSV(iq,conf()),prefix+'-iq.csv');
  };
  const example=()=>iqCSV(simulate(cases[0]));
  function load(candidate=null){
    const config=conf();
    popup('导入一帧多 chirp 数据',`
      <p>单发单收、连续等间隔的同斜率上扫频，使用已混频的复数采样。每行 I,Q 或 chirp,sample,I,Q，按 chirp 依次排列。索引同从 0 或 1 起。</p>
      <label id="rdDrop"><input type="file" accept=".csv,.txt,.tsv" id="rdPick"><strong id="rdName"></strong><span>CSV / TXT / TSV · 逗号或空白分隔 · 最多 24 MB</span></label>
      <div class="rd-line"><button class="link" id="rdExample">载入示例 I/Q</button><button class="link" id="rdTemplate">下载示例 CSV ↓</button></div>
      <form><div class="rd-fields">${acquisition.map(([k,title])=>'<label>'+title+'<input type="number" required step="any" name="'+k+'" value="'+config[k]+'"></label>').join('')}</div>
      <p id="rdRows"></p><p id="rdError" role="alert"></p>
      <button class="primary" type="submit">计算距离–多普勒图</button>
      </form>
      <p>文件仅在本机内存中处理。单条采样请用 <a href="#range">双目标测距</a>，XYZ 坐标请用 <a href="../#bench/cloud">三维点云</a>。</p>`);
    const form=content.querySelector('form'),drop=$('Drop'),name=$('Name'),err=$('Error');
    let selected=candidate;
    function label(){
      name.textContent=selected?.name||file?.name||'选择文件或拖到这里';
      err.textContent='';
    }
    function params(){return Object.fromEntries(acquisition.map(([k])=>[k,form.elements[k].valueAsNumber]))}
    function rows(){
      const row=$('Rows');
      try{const c=params();validateConfig(c);row.textContent='需要 '+c.n*c.m+' 行复数样本（不含表头）'}
      catch(e){row.textContent=e.message}
    }
    label();rows();form.oninput=()=>{err.textContent='';rows()};
    $('Pick').onchange=e=>{if(e.target.files[0]){selected=e.target.files[0];label()}};
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};
    drop.ondragleave=()=>drop.classList.remove('over');
    drop.ondrop=e=>{
      e.preventDefault();drop.classList.remove('over');selected=e.dataTransfer.files[0];label();
    };
    $('Template').onclick=()=>save(example(),'two-cars-64x128.csv');
    $('Example').onclick=()=>{
      for(const [k] of acquisition)form.elements[k].value=defaultConfig[k];
      selected=new File([example()],'双车仿真示例.csv');label();rows();
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const chosen=selected,button=form.querySelector('button');
      try{
        const config=params();validateConfig(config);
        if(!chosen&&!file)throw Error('请选择文件，或先载入示例 I/Q。');
        if(chosen&&(!/\.(csv|txt|tsv)$/i.test(chosen.name)||chosen.size>24*1024*1024))throw Error('请选择不超过 24 MB 的 CSV、TXT 或 TSV。');
        button.disabled=true;
        const text=chosen?await chosen.text():file.text;
        if(!dialog.open||!form.isConnected||chosen!==selected)return;
        const data=parseIQ(text,config);
        file={name:chosen?.name||file.name,config,text,iq:data};
        if(chosen)fileDC=false;
        line=false;dialog.close();show();motion();window.scrollTo(0,0);
      }catch(e){err.textContent=e.message}finally{button.disabled=false}
    };
  }
  $('Load').onclick=$('Config').onclick=()=>load();
  $('Back').onclick=()=>{file=null;fileDC=false;line=false;$('FileName').textContent=$('Meta').textContent='';show();motion();window.scrollTo(0,0)};
  for(const event of ['dragover','drop'])window.addEventListener(event,e=>{
    if(preview||lab.hidden||!e.dataTransfer?.types.includes('Files'))return;
    e.preventDefault();
    if(event==='drop'&&!document.querySelector('dialog[open]'))load(e.dataTransfer.files[0]);
  });
  $('Pipeline').onclick=()=>{
    const frame={type:'pro-rd-frame',cfg:conf(),iq,sim:!file,dc:file?fileDC:!!p.dc};
    const target=window.open('../pipeline/#from-rd','_blank');
    if(!target){
      popup('浏览器拦截了新窗口','<p>可以先将本帧导出为 I/Q 样本 CSV，然后前往 <a href="../pipeline/">信号处理</a> 导入。</p>');return;
    }
    function handoff(e){
      if(e.source!==target||e.origin!==location.origin||e.data?.type!=='pro-rd-ready')return;
      window.removeEventListener('message',handoff);
      target.postMessage(frame,location.origin);
    }
    window.addEventListener('message',handoff);
    setTimeout(()=>window.removeEventListener('message',handoff),15000);
  };
  return {enter(){show();motion()}};
}

