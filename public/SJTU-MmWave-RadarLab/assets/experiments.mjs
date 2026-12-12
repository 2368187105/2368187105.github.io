import {setupCurves} from './curves.mjs';
import {putFile,getFile,deleteFile,download,MAX_FILE_SIZE} from './files.mjs';
import {normalize} from './store.mjs';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function setupExperiments(store,announce,onRestore){
  const form=document.getElementById('experimentForm'),list=document.getElementById('experimentList');let editing=null;const preview=setupCurves(announce);
  function reset(){editing=null;form.reset();document.getElementById('experimentSave').textContent='保存实验';}
  const button=(text,handler)=>{const b=el('button',text,'btn');b.type='button';b.addEventListener('click',handler);return b;};
  function render(){list.replaceChildren();const all=store.get().experiments;if(!all.length)list.append(el('p','还没有实验记录，填写上方表单开始。'));
    all.forEach(e=>{const card=el('article',undefined,'card');card.append(el('h3',e.title),el('p',`关联论文：${e.paper||'未填写'} · 更新：${e.updated}`));
      card.append(el('b','实验配置／软件版本'),el('pre',(e.configuration||'未填写')+'\n'+(e.software||'未填写')));const params=el('pre',e.parameters),results=el('pre',e.results);card.append(el('b','参数'),params,el('b','结果与失败分析'),results);
      for(const file of e.files){const row=el('div',undefined,'links');row.append(button(`${file.name}（${Math.ceil(file.size/1024)} KB）· 下载`,async()=>{try{const blob=await getFile(file.id);if(!blob)throw Error('此设备没有该附件。JSON 备份不包含附件内容，请从原设备单独下载。');download(blob,file.name);}catch(err){announce(err.message||'附件读取失败');}}));
        row.append(button('预览／加入对比',()=>preview(file,e.title)));row.append(button('移除附件',async()=>{if(!confirm('从此实验移除附件？'))return;if(store.update(s=>{const row=s.experiments.find(x=>x.id===e.id);row.files=row.files.filter(f=>f.id!==file.id);})){render();try{await deleteFile(file.id);}catch{announce('附件关联已移除，但本地文件清理失败。');}}}));card.append(row);}
      const actions=el('div',undefined,'links');actions.append(button('编辑',()=>{editing=e.id;for(const name of ['title','paper','parameters','results','configuration','software'])form.elements[name].value=e[name]||'';document.getElementById('experimentSave').textContent='保存修改';form.scrollIntoView({behavior:'smooth'});}),button('删除实验',async()=>{if(!confirm('删除此实验及本地附件？'))return;if(store.update(s=>s.experiments=s.experiments.filter(x=>x.id!==e.id))){if(editing===e.id)reset();render();const cleaned=await Promise.allSettled(e.files.map(f=>deleteFile(f.id)));if(cleaned.some(x=>x.status==='rejected'))announce('实验已删除，部分本地附件清理失败。');}}));card.append(actions);list.append(card);});}
  form.addEventListener('submit',async event=>{event.preventDefault();const save=document.getElementById('experimentSave');save.disabled=true;const created=[];
    try{const data=new FormData(form),params=String(data.get('parameters'));const parsed=JSON.parse(params);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('参数须填写 JSON 对象，如 {"voxel":0.1}');
      const files=[...form.elements.files.files];if(files.some(f=>f.size>MAX_FILE_SIZE))throw Error('单个附件不能超过 20 MB');if(files.length>10)throw Error('每次最多添加 10 个附件');
      for(const file of files){const id=crypto.randomUUID();await putFile(id,file);created.push({id,name:file.name,size:file.size});}
      const entry={id:editing||crypto.randomUUID(),title:String(data.get('title')).trim(),paper:String(data.get('paper')).trim(),parameters:JSON.stringify(parsed,null,2),configuration:String(data.get('configuration')||''),software:String(data.get('software')||''),results:String(data.get('results')),updated:new Date().toISOString(),files:[]};
      if(!entry.title)throw Error('请填写实验标题');
      if(!store.update(s=>{const i=s.experiments.findIndex(x=>x.id===entry.id);entry.files=[...(i>=0?s.experiments[i].files:[]),...created];if(i>=0)s.experiments[i]=entry;else s.experiments.unshift(entry);}))throw Error('实验未保存，已取消本次附件添加');
      created.length=0;reset();render();announce('实验及附件已保存在此浏览器');
    }catch(err){await Promise.allSettled(created.map(f=>deleteFile(f.id)));announce(err.message||'保存失败');}finally{save.disabled=false;}});
  document.getElementById('experimentCancel').addEventListener('click',reset);
  document.getElementById('exportWorkspace').addEventListener('click',()=>{download(new Blob([JSON.stringify({format:'radarlab-backup-v1',exported:new Date().toISOString(),state:store.get()},null,2)],{type:'application/json'}),'radarlab-backup.json');announce('已导出记录 JSON；附件内容须逐个下载备份。');});
  document.getElementById('importWorkspace').addEventListener('change',async event=>{const input=event.target,file=input.files[0];if(!file)return;
    try{if(file.size>5*1024*1024)throw Error('备份不能超过 5 MB');const raw=JSON.parse(await file.text());if(raw.format!=='radarlab-backup-v1')throw Error('不是 RadarLab 备份格式');const imported=normalize(raw.state);
      if(!confirm(`导入 ${imported.custom.length} 篇个人论文和 ${imported.experiments.length} 条实验。相同 ID 的笔记与记录将使用备份版本，其他本地记录保留。附件需从原设备单独转移。继续？`))return;
      if(store.update(s=>{for(const key of ['read','steps','favorites','notes'])Object.assign(s[key],imported[key]);for(const key of ['custom','experiments']){const map=new Map(s[key].map(x=>[x.id,x]));imported[key].forEach(x=>map.set(x.id,x));s[key]=[...map.values()];}})){reset();render();onRestore();announce('记录已合并导入；附件仅在原设备可用，缺失时下载会明确提示。');}
    }catch(err){announce(err.message||'备份解析失败，现有记录未改变');}finally{input.value='';}});
  render();
}
