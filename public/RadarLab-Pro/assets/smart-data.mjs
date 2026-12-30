import {identifyRadar} from './identify-radar.mjs?v=2';
import {sendRadarFile,acceptRadarFile} from './import-bridge.mjs?v=2';
import {cloudData} from './bench-data.mjs?v=6';
import {decodeText} from './signal-import.mjs?v=4';

export function setupImport(handlers){
  const dlg=document.createElement('dialog');
  dlg.id='smartDialog';dlg.setAttribute('aria-labelledby','smartTitle');
  dlg.innerHTML=`<header><h2 id="smartTitle">智能导入</h2><button type="button" aria-label="关闭导入">×</button></header>
    <p>选择一份数据自动匹配工具，也可一次选两份点云做对比。文件仅在本机处理。</p>
    <label><input type="file" multiple accept=".csv,.json,.pcd,.txt,.tsv,.bin,.raw,.dat,.adc,.cfg">
    <strong>选择文件或拖到这里</strong><small>点云 · ADC 采样 · 距离谱记录 · TI 配置</small></label>
    <div role="status"><b></b><p></p></div><footer></footer>`;
  document.body.append(dlg);
  const $=sel=>dlg.querySelector(sel),picker=$('input'),actions=$('footer'),status=$('[role=status]');
  let serial=0;
  function info(title,detail=''){
    status.hidden=!title;$('b').textContent=title;status.querySelector('p').textContent=detail;
    actions.replaceChildren();
  }
  function start(){
    serial++;picker.value='';$('strong').textContent='选择文件或拖到这里';info('');
    if(!dlg.open)dlg.showModal();
  }
  function error(msg){if(!dlg.open)start();info('导入未完成',msg)}
  function action(label,fn){
    const btn=document.createElement('button');btn.type='button';btn.textContent=label;btn.onclick=fn;actions.append(btn);
  }
  function go(kind,file,data){
    const hash='#bench/'+({signal:'fft',config:'config',cloud:'cloud'})[kind];
    handlers[kind](file,data);dlg.close();
    if(location.hash!==hash)location.hash=hash;
    else window.scrollTo(0,0);
  }
  async function load(file){
    start();const id=serial,live=()=>id===serial&&dlg.open;
    $('strong').textContent=file.name;info('正在识别…');
    try{
      const result=await identifyRadar(file);
      if(!live())return;
      const {kind,title,detail}=result;info(title,detail);
      if(kind==='unknown')return;
      if(kind==='cloud'){
        if(file.size>8388608)throw Error('点云文件超过 8 MB，请按帧拆分。');
        const bytes=await file.arrayBuffer();if(!live())return;
        const data=cloudData(decodeText(bytes),file.name,100000);
        if(location.hash==='#bench/compare'){
          info('XYZ 三维点云',data.frames.length+' 个有效帧，'+data.count+' 个点。可替换对比中的任一组。');
          for(const side of ['A','B']) action('用作 '+side+' 组',()=>{dlg.close();handlers.compare([file],side)});
          action('单独查看',()=>go('cloud',file,data));return;
        }
        go('cloud',file,data);return;
      }
      if((kind==='signal'&&!result.iqCandidate)||kind==='config'){go(kind,file);return}
      action('检查采集参数，进入处理流程 ↗',()=>{
        if(sendRadarFile('./pipeline/',file,'frame',error))dlg.close();
      });
      if(result.rx!==4)action('只看距离谱',()=>go('signal',file));
    }catch(e){if(live())error(e.message)}
  }
  document.getElementById('smartStart').onclick=document.getElementById('bxImport').onclick=start;
  $('button').onclick=()=>dlg.close();
  async function select(list){
    const files=Array.from(list);
    if(files.length===1)return load(files[0]);
    if(!files.length)return;
    start();
    if(files.length!==2)return error('请选择一份数据或两份点云。批量距离谱可在距离谱分析中打开。');
    const id=serial;
    $('strong').textContent=files.map(f=>f.name).join(' · ');
    info('正在识别两份数据…');
    const result=await Promise.all(files.map(identifyRadar));
    if(id!==serial||!dlg.open)return;
    const bad=result.findIndex(r=>r.kind!=='cloud');
    if(bad!==-1){
      info('未能配成两份点云',files[bad].name+' · '+result[bad].title+'。请选择含 x、y、z 的点云。');
      files.forEach((f,i)=>action('单独打开第 '+(i+1)+' 份',()=>load(f)));return;
    }
    dlg.close();handlers.compare(files);
  }
  picker.onchange=()=>select(picker.files);
  const allowed=e=>e.dataTransfer?.types.includes('Files')&&!e.defaultPrevented&&
    (dlg.open||document.querySelector('#overview.active,#bench.active'));
  window.addEventListener('dragover',e=>{if(allowed(e))e.preventDefault()});
  window.addEventListener('drop',e=>{
    if(!allowed(e))return;
    e.preventDefault();
    select(e.dataTransfer.files);
  });
  acceptRadarFile('compare',files=>handlers.compare(files),error);
  acceptRadarFile('bench',load,error);
  acceptRadarFile('spectrum',file=>go('signal',file),error);
}
