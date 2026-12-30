import {validRule,isFiltered,validStamp} from './cloud-tools.mjs';
import {evaluateConfig} from './bench-data.mjs?v=5';
import {fmcwScenario} from './fmcw-scenario.mjs?v=1';

const prefix='radarlab-pro-progress-v1/';
const formats=['csv','txt','tsv','json','bin','adc','raw','dat','pcd'];
const extension=file=>file.name.split('.').pop().toLowerCase();
const integer=(x,lo,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
// Keep peak memory bounded for multi-GB ADC recordings. Every byte participates,
// including data outside the selected chirp. Persist only the final digest.
export async function fingerprint(file,progress=()=>{}){
  const subtle=globalThis.crypto?.subtle;
  if(!subtle)throw Error('文件核对需要 HTTPS 或本机 localhost 页面。');
  const chunk=4*1024*1024;
  let chain=new Uint8Array(32);
  for(let pos=0;pos<file.size;pos+=chunk){
    const bytes=new Uint8Array(await file.slice(pos,pos+chunk).arrayBuffer());
    const block=new Uint8Array(32+bytes.length);
    block.set(chain);block.set(bytes,32);
    chain=new Uint8Array(await subtle.digest('SHA-256',block));
    progress(Math.round(100*(pos+bytes.length)/file.size));
  }
  return Array.from(chain,b=>b.toString(16).padStart(2,'0')).join('');
}
export function validProgress(tool,entry){
  try{
    const {title,time,state:s,source}=entry;
    if(typeof title!=='string'||title.length>32||!integer(time,1,8640000000000000))return false;
    if(source!==null&&(!integer(source.size,1)||!formats.includes(source.ext)||
      typeof source.id!=='string'||!/^[a-f0-9]{64}$/.test(source.id)))return false;
    if(tool==='config'){
      if(s.kind!=='config'||source)return false;
      evaluateConfig(s.config);evaluateConfig(s.reference);return true;
    }
    if(tool==='cloud'){
      if(s.rule!=null&&!validRule(s.rule)||s.marks!=null&&!validStamp(s.marks))return false;
      const {az,el,zoom}=s.view;
      if(s.cluster!=null&&(!integer(s.cluster.radius,1,200)||!integer(s.cluster.min,1,20)||typeof s.cluster.enabled!=='boolean'))return false;
      if(s.demo!=null&&(!['pair','walk','measure'].includes(s.demo)||source))return false;
      if(s.demo==='walk'&&s.frame>=48)return false;
      return s.kind==='cloud'&&(!source||['csv','pcd','json'].includes(source.ext)&&source.size<=16777216)&&
        Number.isFinite(az)&&Number.isFinite(el)&&Math.abs(el)<=Math.PI/2&&Number.isFinite(zoom)&&zoom>=.35&&zoom<=12&&
        ['0.1','0.2','0.5','1'].includes(s.grid)&&integer(s.limit,0,1000)&&integer(s.frame,0);
    }
    if(tool!=='fft')return false;
    if(s.kind==='course'){
      if(source||!Number.isInteger(s.nfft)||!Number.isFinite(s.bw)||!Number.isInteger(s.sep)||typeof s.win!=='string')return false;
      fmcwScenario(s);return true;
    }
    if(s.kind==='distribution')return !!source&&['csv','json'].includes(source.ext);
    if(s.kind==='profile')return !!source&&integer(s.index,0)&&integer(s.number,0)&&
      ['bin','example','custom'].includes(s.units)&&(s.units!=='custom'||Number.isFinite(s.spacing)&&s.spacing>0&&s.spacing<1e6);
    const c=s.settings;
    if(!Object.values(c).every(v=>typeof v==='string'&&v.length<=64))return false;
    if(c.fftMean!=null&&!['on','off'].includes(c.fftMean))return false;
    if(c.fftNfft!=null&&c.fftNfft!=='auto'&&(!integer(+c.fftNfft,8,65536)||(+c.fftNfft&(+c.fftNfft-1))||String(+c.fftNfft)!==c.fftNfft))return false;
    if(!['hann','rect'].includes(c.fftWindow)||!['1','-1'].includes(c.fftSign)||
        ![c.fftFs,c.fftSlope].every(x=>+x>0&&+x<1e8))return false;
    if(!source)return s.kind==='table';
    if(!integer(+c.fftStart,1)||!(c.fftCount===''||integer(+c.fftCount,8,65536)))return false;
    if(s.kind==='table')return integer(+c.fftI,0,127)&&integer(+c.fftQ,-1,127)&&c.fftI!==c.fftQ;
    return s.kind==='binary'&&['le','be'].includes(c.fftEndian)&&['real','iq','qi'].includes(c.fftMode)&&
      integer(+c.fftOffset,0,source.size-1)&&integer(+c.fftChannels,1,32)&&integer(+c.fftChannel,1,+c.fftChannels);
  }catch{return false}
}

function describe(s){
  switch(s.kind){
    case 'config':return '基准 A '+s.reference.bw+' GHz · 当前 B '+s.config.bw+' GHz';
    case 'cloud':return (s.rule&&isFiltered(s.rule)?'已筛选 · ':'')+(s.demo==='measure'?'两点测距 · ':'')+(s.demo==='walk'?'行走仿真 · ':'')+'帧号 '+s.frame+' · '+s.grid+' m 网格 · '+Number(s.view.zoom.toFixed(2))+'×';
    case 'course':return '双目标 · '+s.bw+' GHz · 间隔 '+s.sep+' cm · '+s.nfft+' 点';
    case 'profile':return '实测距离谱 · 帧号 '+s.number+(s.units==='custom'?' · '+s.spacing+' m/格':'');
    case 'distribution':return 'XYZ 点云 · 检测点距离分布';
    default:{
      const c=s.settings;
      return (s.kind==='binary'?'ADC 通道 '+c.fftChannel:'时域信号')+' · '+c.fftFs+' MS/s · '+(c.fftWindow==='hann'?'Hann 窗':'矩形窗')+
        (c.fftStart?' · 起点 '+c.fftStart:'');
    }
  }
}
function read(tool){
  try{
    const raw=localStorage.getItem(prefix+tool);
    if(!raw||raw.length>8192)return null;
    const parsed=JSON.parse(raw);
    return validProgress(tool,parsed)?parsed:null;
  }catch{return null}
}
function label(entry){
  const time=new Date(entry.time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
  const kind=entry.source?entry.source.ext.toUpperCase():entry.state.kind==='config'?'参数':'示例';
  return describe(entry.state)+' · '+kind+' · '+time;
}
function el(tag,text,cls){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  node.textContent=text;return node;
}

export function setupProgress(tools,adapters){
  const home=document.getElementById('deskProgress'),resume=document.getElementById('bxResume');
  const save=document.getElementById('bxSave'),notice=document.getElementById('bxNotice');
  const modal=document.createElement('dialog');
  modal.id='bxDialog';modal.setAttribute('aria-labelledby','bxDialogTitle');
  modal.innerHTML=`
    <div class="bp-kicker">RADARLAB PRO　/　本机进度</div>
    <h2 id="bxDialogTitle"></h2><p class="bp-summary"></p>
    <label class="bp-name">进度名称（可选）<input type="text" maxlength="32" autocomplete="off" placeholder="例如 走廊复测 · 第 2 组"></label>
    <label class="bp-picker"><input type="file"><strong>选择或拖入原文件</strong><small></small></label>
    <p class="bp-hint"></p><p role="alert"></p>
    <footer><button type="button" class="bp-cancel">取消</button><button type="button" class="bp-ok"></button></footer>`;
  document.body.append(modal);
  const q=sel=>modal.querySelector(sel);
  const title=q('h2'),name=q('.bp-name input'),hint=q('.bp-hint'),summary=q('.bp-summary');
  const picker=q('.bp-picker'),input=q('[type=file]'),ok=q('.bp-ok'),warning=q('[role=alert]');
  let pendingNotice='';
  let active='config',action,busy=false,generation=0;
  function close(){
    generation++;action=null;busy=false;
    modal.close();
  }
  modal.oncancel=e=>{e.preventDefault();if(!busy)close()};
  q('.bp-cancel').onclick=close;
  function prepare(heading,detail,button){
    title.textContent=heading;summary.textContent=detail;warning.textContent='';
    q('.bp-name').hidden=picker.hidden=true;
    ok.textContent=button;ok.hidden=!button;ok.disabled=false;input.disabled=false;
    q('.bp-cancel').disabled=false;
    name.value='';input.value='';action=null;
  }
  async function submit(file){
    if(!action||busy)return;
    const ticket=generation;
    busy=true;ok.disabled=true;input.disabled=true;warning.textContent='';
    try{
      await action(file,async source=>fingerprint(source,value=>{
        if(generation!==ticket)throw Error('已取消。');
        hint.textContent='正在本机核对文件内容　'+value+'%';
      }));
      if(generation===ticket){close();refresh()}
    }catch(error){
      if(generation===ticket){
        warning.textContent=error.message||'无法处理，请重试。';
        busy=false;ok.disabled=false;input.disabled=false;q('.bp-cancel').disabled=false;
        hint.textContent=picker.hidden?'可以取消并返回当前分析。':'请重新选择原文件。文件内容仅在本机核对。';
      }
    }
  }
  ok.onclick=()=>submit();
  name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit()}};
  input.onchange=()=>{const file=input.files[0];input.value='';if(file)submit(file)};
  modal.ondragover=e=>e.preventDefault();
  modal.ondrop=e=>{
    e.preventDefault();
    if(!picker.hidden&&e.dataTransfer.files.length)submit(e.dataTransfer.files[0]);
  };

  function continueFrom(tool,entry){
    const {state,source}=entry;
    prepare('继续'+tools[tool],(entry.title?entry.title+'　':'')+describe(state),source?'':'恢复进度');
    if(source){
      picker.hidden=false;input.accept='.'+source.ext;
      q('.bp-picker small').textContent=source.ext.toUpperCase()+' · '+source.size.toLocaleString('zh-CN')+' 字节';
      hint.textContent='核对内容后恢复。文件可改名，请保持格式与内容不变。';
    }else hint.textContent='恢复后将替换当前工具中尚未保存的设置。';
    action=async(file,identify)=>{
      if(source&&(!file||extension(file)!==source.ext||file.size!==source.size||await identify(file)!==source.id)){
        throw Error('与保存时的文件不一致，当前分析未改变。');
      }
      q('.bp-cancel').disabled=true;
      await adapters[tool].restore(state,file);
      const message='已恢复'+tools[tool]+'进度。';
      if(location.hash==='#bench/'+tool)notice.textContent=message;
      else {pendingNotice=message;location.hash='bench/'+tool}
    };
    modal.showModal();
  }
  function remove(tool,entry){
    prepare('清除这条进度？',entry.title||tools[tool],'清除进度');
    hint.textContent='仅清除本浏览器中的记录，当前分析和原始文件都会保留。';
    action=()=>{
      if(read(tool)?.time!==entry.time)throw Error('进度已在另一页面更新，请重新打开。');
      localStorage.removeItem(prefix+tool);
      notice.textContent='';
    };
    modal.showModal();
  }
  function row(tool,entry,compact){
    const item=el('div','','bp-row'),text=el('div','','bp-copy');
    if(compact&&entry.title)item.append(el('span',tools[tool],'bp-tool'));
    const details=el('span',label(entry));
    details.title=details.textContent;
    text.append(el('strong',entry.title||tools[tool]),details);
    const open=el('button',entry.source?'选原文件继续':'继续分析','bp-open');
    open.type='button';open.onclick=()=>continueFrom(tool,entry);
    open.setAttribute('aria-label',open.textContent+' · '+tools[tool]);
    item.append(text,open);
    if(!compact){
      const forget=el('button','清除','bp-forget');forget.type='button';forget.onclick=()=>remove(tool,entry);
      item.append(forget);
    }
    return item;
  }
  function refresh(){
    const saved=Object.keys(tools).map(tool=>[tool,read(tool)]).filter(([,entry])=>entry).sort((a,b)=>b[1].time-a[1].time);
    home.replaceChildren();home.hidden=!saved.length;
    document.getElementById('deskNoProgress').hidden=!!saved.length;
    const badge=document.querySelector('#deskContinue small');
    badge.hidden=!saved.length;
    badge.textContent=String(saved.length);
    badge.setAttribute('aria-label',saved.length+' 条已保存的进度');
    resume.replaceChildren();resume.hidden=true;
    if(saved.length)home.append(el('strong','已保存的进度','bp-title'));
    for(const [tool,entry] of saved){
      home.append(row(tool,entry,true));
      if(tool===active){
        resume.hidden=false;
        resume.append(row(tool,entry,false));
      }
    }
  }
  save.onclick=()=>{
    notice.textContent='';
    const tool=active,prior=read(tool);
    let snapshot;
    try{snapshot=adapters[tool].snapshot()}catch(e){notice.textContent=e.message;return}
    const {state,file}=snapshot;
    prepare('保存'+tools[tool]+'进度',describe(state),prior?'替换上次进度':'保存到本机');
    q('.bp-name').hidden=false;
    hint.textContent=(prior?'将替换「'+(prior.title||tools[tool])+'」。':'每个工具保留一条进度。')+
      (file?'仅保存当前文件的分析设置和校验信息。下次需重新选择原文件。':'设置仅保存在当前浏览器中。');
    action=async(_,identify)=>{
      const source=file?{size:file.size,ext:extension(file),id:await identify(file)}:null;
      const entry={state,source,title:name.value.trim(),time:Date.now()};
      if(!validProgress(tool,entry))throw Error('设置不完整，请检查当前分析的参数。');
      if(read(tool)?.time!==prior?.time)throw Error('进度已在另一页面更新，请重新保存。');
      try{localStorage.setItem(prefix+tool,JSON.stringify(entry))}
      catch{throw Error('浏览器存储不可用或空间已满，未保存。')}
      notice.textContent='进度已保存，可在工具首页继续。';
    };
    modal.showModal();name.focus();
  };
  window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith(prefix))refresh()});
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  window.addEventListener('hashchange',()=>{if(modal.open&&!busy)close()});
  refresh();
  return {activate(tool){active=tool;notice.textContent=pendingNotice;pendingNotice='';refresh()}};
}
