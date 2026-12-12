import {safeURL} from './store.mjs';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function setupPapers(store,refresh,announce) {
  const curated=document.getElementById('curatedGrid'), custom=document.getElementById('customGrid');
  function link(label,url){const a=el('a',label);a.href=safeURL(url);a.target='_blank';a.rel='noopener noreferrer';return a;}
  function card(p,personal=false){
    const root=el('article',undefined,'card paper');root.dataset.id=p.id;root.dataset.key=[p.title,p.area,p.sensor,p.priority,p.use,p.caution].join(' ');
    const head=el('div',undefined,'paperhead');head.append(el('span',(p.priority?p.priority+' · ':'')+(p.area||'个人论文'),'tag'));
    const read=el('button','标记已读','readbtn');read.type='button';head.append(read);root.append(head,el('h3',p.title));
    if(p.venue)root.append(el('p',p.venue));
    for(const [label,key]of [['观测','sensor'],['输入输出','io'],['适合你的地方','use'],['限制','caution'],['最小实验','experiment'],['资源状态','availability']])if(p[key]){const details=el('p');details.append(el('b',label+'：'),document.createTextNode(p[key]));root.append(details);}
    const links=el('div',undefined,'links');if(safeURL(p.paper))links.append(link('论文原文 ↗',p.paper));if(safeURL(p.code))links.append(link('代码／项目 ↗',p.code));root.append(links);
    if(personal){const remove=el('button','删除个人条目','btn');remove.type='button';remove.addEventListener('click',()=>{if(!confirm('删除此个人论文及其阅读笔记？'))return;if(store.update(s=>{s.custom=s.custom.filter(x=>x.id!==p.id);delete s.notes[p.id];delete s.read[p.id];delete s.favorites[p.id];})){renderCustom();refresh();}});root.append(remove);}
    return root;
  }
  function controls(){document.querySelectorAll('.paper').forEach(root=>{
    if(root.querySelector('.favorite'))return;
    const favorite=el('button','收藏','btn favorite');favorite.type='button';root.append(favorite);
    const label=el('label','阅读笔记');const area=el('textarea');area.rows=3;area.maxLength=30000;area.value=store.get().notes[root.dataset.id]||'';label.append(area);root.append(label);
    const save=el('button','保存笔记','btn');save.type='button';save.addEventListener('click',()=>{if(store.update(s=>s.notes[root.dataset.id]=area.value)){document.querySelectorAll('.paper').forEach(c=>{if(c.dataset.id===root.dataset.id&&c!==root)c.querySelector('textarea').value=area.value;});announce('笔记已保存');filter();}});root.append(save);
  });filter();}
  function renderCustom(){custom.replaceChildren(...store.get().custom.map(p=>card(p,true)));controls();}
  function filter(){const q=document.getElementById('paperSearch').value.trim().toLowerCase(),mode=document.getElementById('paperFilter').value,s=store.get();let count=0;
    document.querySelectorAll('.paper').forEach(root=>{const id=root.dataset.id,match=(root.textContent+' '+root.dataset.key+' '+(s.notes[id]||'')).toLowerCase().includes(q);
      const show=match&&(mode==='all'||mode==='favorite'&&s.favorites[id]||mode==='unread'&&!s.read[id]||mode==='noted'&&s.notes[id]?.trim());root.classList.toggle('hidden',!show);if(show)count++;
      const b=root.querySelector('.favorite');if(b){b.textContent=s.favorites[id]?'已收藏 ★':'收藏 ☆';b.setAttribute('aria-pressed',String(!!s.favorites[id]));}
    });document.getElementById('paperResults').textContent=`当前显示 ${count} 条（含核心库与专题条目）`;}
  document.getElementById('paperSearch').addEventListener('input',filter);document.getElementById('paperFilter').addEventListener('change',filter);
  document.getElementById('papers').addEventListener('click',e=>{if(!e.target.closest('.favorite'))return;const id=e.target.closest('.paper').dataset.id;if(store.update(s=>s.favorites[id]=!s.favorites[id]))filter();});
  document.getElementById('addPaper').addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget,fd=new FormData(f),paper=String(fd.get('url')||'');if(!String(fd.get('title')||'').trim()){announce('请填写论文标题');return;}if(paper&&!safeURL(paper)){announce('论文链接须为有效 HTTPS 地址');return;}
    if(store.update(s=>s.custom.push({id:'custom-'+crypto.randomUUID(),title:String(fd.get('title')).trim(),paper,area:'个人论文'}))){f.reset();renderCustom();refresh();announce('论文已加入本地库');}});
  renderCustom();controls();
  fetch('./data/rf-reading.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{curated.replaceChildren(...data.papers.map(p=>card(p)));controls();refresh();}).catch(()=>{curated.textContent='专题加载失败，请刷新或下载完整整理文档。';});
  return {filter,reload:()=>{renderCustom();document.querySelectorAll('.paper textarea').forEach(a=>a.value=store.get().notes[a.closest('.paper').dataset.id]||'');refresh();filter();}};
}
