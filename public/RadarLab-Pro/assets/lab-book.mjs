import {virtualLabs} from './virtual-labs.mjs?v=2';

// One key per explicit save. Nothing from uploaded files belongs to a virtual experiment.
const prefix='radarlab-pro-lab-book-v1/';
const fields = new Map(Object.entries({
  rd:['ra','rb','va','vb','dc'],range:['bw','sep','nfft','win'],speed:['a','b','pri'],angle:['sep','m','gap'],
  cfar:['range','echo','fixed','pfa'],multipath:['x','y','plate','view'],
  breath:['amp','rate','motion'],mapping:['travel','bias','range','fit']
}));
const labName=id=>virtualLabs.find(lab=>lab.id===id)?.title;
const stamp=time=>new Date(time).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
function cleanParams(id,data){
  const keys=fields.get(id);
  if (!keys || !data || keys.some(k=>k==='win' ? !['rect','hann'].includes(data[k]) : !Number.isFinite(data[k])||Math.abs(data[k])>1024)) throw Error('实验参数不完整');
  return Object.fromEntries(keys.map(k=>[k,data[k]]));
}
export function labHref(record,fromHome=false){
  const {id,params,base}=record;
  const q=new URLSearchParams({from:id,...cleanParams(id,params)});
  if(base) for(const [k,v] of Object.entries(cleanParams(id,base))) q.set('ref_'+k,String(v));
  return (fromHome?'./lab/':'./')+'?'+q+'#'+id;
}
export function packRecord(data,title,note,time=Date.now()){
  const {id,params,base}=data;
  const clip=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
  if(!Number.isSafeInteger(time)||time<=0||time>8640000000000000) throw Error('记录时间无效');
  return {id,time,title:clip(title,36)||labName(id),note:clip(note,300),params:cleanParams(id,params),
    base:base?cleanParams(id,base):null,settings:clip(data.settings,220),finding:clip(data.finding,120),
    baseline:base?clip(data.baseline,220):''};
}
function entries(){
  const rows=[];
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);
      if(!key?.startsWith(prefix))continue;
      try{
        const raw=localStorage.getItem(key);
        if(!raw||raw.length>4096)continue;
        const r=JSON.parse(raw);
        rows.push({...packRecord(r,r.title,r.note,r.time),key});
      } catch {}
    }
  } catch {}
  return rows.sort((a,b)=>b.time-a.time);
}
function el(tag,cls,text){
  const n=document.createElement(tag);n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
}
function action(text,cls,handler){
  const b=el('button',cls,text);b.type='button';b.onclick=handler;return b;
}
function dialog(title) {
  const d=el('dialog','lb-dialog');
  d.setAttribute('aria-label',title);
  const head=el('div','lb-head'),x=action('×','lb-close',()=>d.close());
  x.setAttribute('aria-label','关闭');
  head.append(el('h2','',title),x);d.append(head);
  d.addEventListener('click',e=>{
    if(e.target!==d)return;
    const box=d.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)d.close();
  });
  d.addEventListener('close',()=>d.remove(),{once:true});
  document.body.append(d);
  return d;
}
function feedback(){
  const tip=el('div','lb-feedback');tip.setAttribute('role','status');return tip;
}
function share(record,tip,fromHome){
  return action('复制实验链接','lb-action lb-copy',async()=>{
    const url=new URL(labHref(record,fromHome),location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      tip.textContent='已复制，只含仿真参数'+(record.base?'和基准组':'')+'。';
    }catch{
      const input=el('input','lb-url');input.type='text';input.readOnly=true;input.value=url;
      input.setAttribute('aria-label','实验链接');
      tip.replaceChildren('请手动复制此链接',input);input.focus();input.select();
    }
  });
}
function recordTitle({id,params:p,base:b}){
  const compare=(k,unit)=>b&&b[k]!==p[k]?b[k]+' → '+p[k]+' '+unit:p[k]+' '+unit;
  switch(id){
    case 'range':return '间距 '+compare('sep','cm')+' · '+compare('bw','GHz');
    case 'speed':return 'A 车 '+compare('a','m/s')+' · '+compare('pri','μs');
    case 'angle':return compare('m','阵元')+' · 夹角 '+compare('sep','°');
    case 'cfar':return '小船 '+compare('range','m')+' · 回波 '+compare('echo','dB');
    case 'multipath':return ['无板','有板','叠加虚像'][p.view]+' · 反射板位置 '+p.plate+' m';
    case 'breath':return compare('rate','次/分')+' · '+compare('amp','mm')+' · '+['静卧','偶尔挪身','频繁挪身'][p.motion];
    case 'rd':return 'A '+compare('va','m/s')+' · B '+compare('vb','m/s')+(p.dc?' · 已去静态':'');
    case 'mapping':return '行驶 '+compare('travel','m')+' · '+(p.fit?'逐帧配准':'仅里程计');
    default:return labName(id);
  }
}
function exportText(){
  const records=entries();
  if(!records.length)return;
  const lines=['RadarLab Pro · 虚拟雷达实验记录','共 '+records.length+' 条，均为教学仿真。实验链接可恢复参数与基准组。'];
  for(const r of records)lines.push('',labName(r.id)+'  /  '+stamp(r.time),r.title,r.finding,
    '当前组  '+r.settings,...(r.base?['基准组  '+r.baseline]:[]),
    ...(r.note?['笔记  '+r.note]:[]),new URL(labHref(r,true),location.href).href);
  return '\uFEFF'+lines.join('\r\n')+'\r\n';
}
function editRecord(data,onSave){
  const editing=!!data.key;
  const d=dialog(editing?'编辑实验记录':'保存实验');
  const form=el('form','lb-form'), preview=el('div','lb-preview');
  preview.append(el('strong','',labName(data.id)+' · '+data.finding),el('p','',data.settings));
  if(data.base)preview.append(el('p','lb-base','基准组　'+data.baseline));
  const input=el('input','');input.maxLength=36;input.placeholder=recordTitle(data);
  input.value=data.title||'';input.autocomplete='off';
  const title=el('label','','实验名称');title.append(input);
  const note=el('textarea','');note.rows=3;note.maxLength=300;note.value=data.note||'';
  note.placeholder='你改了哪个参数？结果有什么变化？';
  const memo=el('label','','观察笔记（可选）');memo.append(note);
  const bar=el('div','lb-bar'),tip=feedback(),ok=el('button','lb-action lb-primary',editing?'保存修改':'保存到本机');
  ok.type='submit';
  bar.append(share(data,tip,editing),ok);
  form.append(preview,title,memo,el('p','lb-privacy','记录仅保存在当前浏览器。复制链接只包含仿真参数，不含名称和笔记。'),tip,bar);
  d.append(form);
  form.onsubmit=e=>{
    e.preventDefault();
    try{
      const record=packRecord(data,input.value.trim()||input.placeholder,note.value,editing?data.time:Date.now());
      if(editing){
        const found=entries().find(x=>x.key===data.key);
        if(!found||found.title!==data.title||found.note!==data.note){tip.textContent='该记录已在其他页面更改。请重新打开实验记录。';return}
      }
      const key=data.key||prefix+record.time+'-'+Math.random().toString(36).slice(2,9);
      localStorage.setItem(key,JSON.stringify(record));
    }catch{tip.textContent='未能保存，请检查浏览器的本地存储权限或可用空间。';return}
    d.close();onSave();
  };
  d.showModal();input.focus();
}
export function setupLabSave(read){
  const notice=el('div','lb-notice');notice.setAttribute('role','status');notice.hidden=true;
  document.body.append(notice);
  let timer;
  for(const actions of document.querySelectorAll('.intro .actions')){
    const save=action('保存实验','lb-save outline',()=>{
      const data=read();
      if(!data)return;
      editRecord(data,()=>{
        notice.replaceChildren('已保存到本机　');
        const back=el('a','','返回首页查看 →');back.href='../';notice.append(back);
        notice.hidden=false;clearTimeout(timer);timer=setTimeout(()=>notice.hidden=true,4800);
      });
    });
    actions.prepend(save);
  }
}
function openLink(r,label='打开实验'){
  const a=el('a','lb-action lb-primary',label);
  a.href=labHref(r,true);a.dataset.visit=labName(r.id);return a;
}
function listRecords(refresh){
  const d=dialog('我的实验记录'),list=el('div','lb-list');
  const download=action('导出全部 TXT','lb-action',()=>{
    const text=exportText();
    if(!text)return;
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    const a=el('a','');a.href=url;a.download='RadarLab-Pro-实验记录.txt';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  });
  d.querySelector('.lb-head').insertBefore(download,d.querySelector('.lb-close'));
  d.append(el('p','lb-privacy','本机记录，导出包含笔记和复现实验的链接。单独复制链接只带参数。'),list);
  function draw(){
    list.replaceChildren();
    for(const r of entries()){
      const item=el('article','lb-entry'),bar=el('div','lb-bar'),tip=feedback();
      item.append(el('small','',labName(r.id)+'　·　'+stamp(r.time)),el('h3','',r.title),
        el('strong','lb-finding',r.finding),el('p','',r.settings));
      if(r.base)item.append(el('p','lb-base','基准组　'+r.baseline));
      if(r.note)item.append(el('p','lb-note',r.note));
      const remove=action('删除','lb-quiet',()=>{
        const yes=action('确认删除','lb-quiet lb-danger',()=>{
          try{localStorage.removeItem(r.key)}catch{tip.textContent='删除失败，请检查本地存储权限。';return}
          draw();refresh();if(!list.children.length)d.close();
        });
        bar.replaceChildren(el('span','','删除这条记录？'),action('取消','lb-action',()=>draw()),yes);
      });
      bar.append(action('编辑','lb-quiet',()=>editRecord(r,()=>{draw();refresh()})),remove,share(r,tip,true),openLink(r));
      item.append(tip,bar);list.append(item);
    }
    if(!list.children.length&&d.open)d.close();
  }
  draw();d.showModal();
  const sync=e=>{if(!e.key||e.key.startsWith(prefix))draw()};
  window.addEventListener('storage',sync);d.addEventListener('close',()=>window.removeEventListener('storage',sync));
}
export function setupResume(){
  const shelf=document.getElementById('recentWork');
  const saved=document.getElementById('deskProgress');
  function tile(label,title,description,...controls) {
    const node=el('div','lb-tile'),copy=el('div','lb-meta');
    copy.append(el('small','',label),el('strong','',title),el('span','',description));
    copy.title=title+' · '+description;
    node.append(copy,...controls);shelf.append(node);
  }
  function refresh(){
    shelf.replaceChildren();
    // Reuse the analysis tool's own restore flow, including file verification.
    const row=saved.querySelector('.bp-row'),resume=row?.querySelector('.bp-open');
    if(resume)tile('上次分析',row.querySelector('.bp-copy strong').textContent,
      row.querySelector('.bp-copy span').textContent,action(resume.textContent,'lb-action lb-primary',()=>resume.click()));
    const records=entries(),latest=records[0];
    if(latest)tile('上次实验 · '+labName(latest.id),latest.title,latest.note||latest.finding,
      action('全部记录 ('+records.length+')','lb-quiet',()=>listRecords(refresh)),openLink(latest,'继续实验'));
    shelf.hidden=!shelf.children.length;
  }
  new MutationObserver(refresh).observe(saved,{childList:true});
  window.addEventListener('pageshow',refresh);
  window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith(prefix))refresh()});
  refresh();
}
