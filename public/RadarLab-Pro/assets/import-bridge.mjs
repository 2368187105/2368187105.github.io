// Transfer a local File (or a comparison pair) once, in memory, to a same-origin tool.
export function sendRadarFile(url,file,target,notify,meta=null){
  const child=window.open(url+'#take-'+target,'_blank');
  if(!child){notify('新窗口未打开，请允许本站弹出窗口，或在对应工具中导入。');return false}
  function clear(){window.removeEventListener('message',onReady);clearTimeout(timer)}
  function onReady(event){
    if(event.origin!==location.origin||event.source!==child||event.data?.type!=='radar-ready-'+target)return;
    clear();child.postMessage({type:'radar-local-'+target,file,meta},location.origin);
  }
  const timer=setTimeout(()=>{clear();notify('未连接到新窗口。请返回这里重试。')},18000);
  window.addEventListener('message',onReady);
  return true;
}
export function acceptRadarFile(target,receive,notify){
  if(location.hash!=='#take-'+target)return;
  const parent=window.opener;
  history.replaceState(null,'',location.pathname+location.search);
  const fail=()=>notify('未收到本地文件，请重新导入。');
  if(!parent){fail();return}
  function clear(){clearTimeout(timer);window.removeEventListener('message',onFile);window.opener=null}
  function onFile(event){
    if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='radar-local-'+target)return;
    clear();
    const files=event.data.file;
    if(target==='compare'||target==='capture'){
      if(Array.isArray(files)&&files.length===2&&files.every(f=>f instanceof File))receive(files);
      else fail();
      return;
    }
    if(files instanceof File)receive(files,event.data.meta);
    else fail();
  }
  const timer=setTimeout(()=>{clear();fail()},18000);
  window.addEventListener('message',onFile);
  parent.postMessage({type:'radar-ready-'+target},location.origin);
}

export function report(node,health,label='数据诊断'){
  node.replaceChildren();node.hidden=!health;
  if(!health)return;
  const el=(root,tag,value)=>{const e=document.createElement(tag);e.textContent=value||'';root.append(e);return e};
  const box=el(node,'details');
  box.open=health.issues.length>0;
  const title=el(box,'summary',label+' · '+health.summary);
  if(health.issues.length)el(title,'b',health.issues.length+' 条提示');
  const facts=el(box,'dl');
  for(const {label,value} of health.facts){
    const field=el(facts,'div');el(field,'dt',label);el(field,'dd',value);
  }
  for(const {level,text} of health.issues)el(box,'p',text).className=level;
}
