import {mergePapers, paperMetadata} from './research.mjs';
import {safeURL} from './store.mjs';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function setupPapers(store,refresh,announce) {
  const curated=document.getElementById('curatedGrid'), custom=document.getElementById('customGrid');
  function link(label,url){const a=el('a',label);a.href=safeURL(url);a.target='_blank';a.rel='noopener noreferrer';return a;}
  function card(p,personal=false){
    const root=el('article',undefined,'card paper');root.dataset.id=p.id;p=paperMetadata(p);root.dataset.priority=p.priority;root.dataset.area=p.area;root.dataset.radar=p.radar;root.dataset.scope=p.scope;root.dataset.key=JSON.stringify(p);
    const head=el('div',undefined,'paperhead');head.append(el('span',(p.priority?p.priority+' · ':'')+(p.area||'个人论文'),'tag'));
    const read=el('button','标记已读','readbtn');read.type='button';head.append(read);root.append(head,el('h3',p.title));
    root.append(el('p',`${p.year} · ${p.sensor||'硬件待核对'}`),el('p',p.use||'个人研究条目'));const expanded=el('details');expanded.append(el('summary','输入输出、限制与复现实验'));if(p.venue)expanded.append(el('p',p.venue));
    for(const [label,key]of [['输入输出','io'],['限制','caution'],['最小实验','experiment'],['资源状态','availability']])if(p[key]){const details=el('p');details.append(el('b',label+'：'),document.createTextNode(p[key]));expanded.append(details);}
    root.append(expanded);
    if(safeURL(p.paper)){const draft=el('details');draft.append(el('summary','引用草稿（缺失字段请核对原文）'));const bib=el('textarea');bib.readOnly=true;bib.rows=5;const clean=v=>String(v||'').replace(/[{}\\]/g,'');const key=String(p.id||'paper').replace(/[^a-zA-Z0-9_-]/g,'');const url=safeURL(p.paper);const doi=url.startsWith('https://doi.org/')?url.slice(16):'';const year=String(p.year||'').match(/^\d{4}$/)?.[0];bib.value='@misc{'+key+',\n  title = {'+clean(p.title)+'},\n  url = {'+clean(url)+'}'+(year?',\n  year = {'+year+'}':'')+(doi?',\n  doi = {'+clean(doi)+'}':'')+'\n}';draft.append(bib,el('p','仅使用本站现有元数据；作者、正式期刊卷页等缺失时不猜测，引用前须从出版社导出并核对。','hint'));const copy=el('button','复制 BibTeX 草稿','btn');copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText(bib.value);announce('已复制引用草稿，请核对正式书目信息。')}catch{bib.focus();bib.select();announce('请手动复制选中的引用草稿。')}};draft.append(copy);root.append(draft);}
    const links=el('div',undefined,'links');if(safeURL(p.paper))links.append(link('论文原文 ↗',p.paper));if(safeURL(p.code))links.append(link('代码／项目 ↗',p.code));for(const url of p.links||[])if(url!==p.paper&&url!==p.code&&safeURL(url))links.append(link('补充原始资源 ↗',url));root.append(links);
    if(personal){const remove=el('button','删除个人条目','btn');remove.type='button';remove.addEventListener('click',()=>{if(!confirm('删除此个人论文及其阅读笔记？'))return;if(store.update(s=>{s.custom=s.custom.filter(x=>x.id!==p.id);delete s.notes[p.id];delete s.read[p.id];delete s.favorites[p.id];})){renderCustom();refresh();}});root.append(remove);}
    return root;
  }
  function controls(){document.querySelectorAll('.paper').forEach(root=>{
    if(root.querySelector('.favorite'))return;
    const favorite=el('button','收藏','btn favorite');favorite.type='button';root.append(favorite);
    const label=el('label','阅读笔记');const area=el('textarea');area.rows=3;area.maxLength=30000;area.value=store.get().notes[root.dataset.id]||'';area.placeholder='研究问题｜硬件与数据｜方法与公式｜评价协议｜主要结果｜局限与可借鉴点';label.append(area);const notes=el('details');notes.append(el('summary','阅读笔记'),label);root.append(notes);
    const save=el('button','保存笔记','btn');save.type='button';save.addEventListener('click',()=>{if(store.update(s=>s.notes[root.dataset.id]=area.value)){document.querySelectorAll('.paper').forEach(c=>{if(c.dataset.id===root.dataset.id&&c!==root)c.querySelector('textarea').value=area.value;});announce('笔记已保存');filter();}});notes.append(save);
  });filter();}
  function renderCustom(){custom.replaceChildren(...store.get().custom.map(p=>card(p,true)));controls();}
  function filter(){const q=document.getElementById('paperSearch').value.trim().toLowerCase(),mode=document.getElementById('paperFilter').value,s=store.get();let count=0;
    document.querySelectorAll('.paper').forEach(root=>{const id=root.dataset.id,match=(root.textContent+' '+root.dataset.key+' '+(s.notes[id]||'')).toLowerCase().includes(q);
      const dimensions=['priority','area','radar','scope'].every(key=>{const v=document.getElementById(key+'Filter').value;return !v||root.dataset[key]===v;});const show=dimensions&&match&&(mode==='all'||mode==='favorite'&&s.favorites[id]||mode==='unread'&&!s.read[id]||mode==='noted'&&s.notes[id]?.trim());root.classList.toggle('hidden',!show);if(show)count++;
      const b=root.querySelector('.favorite');if(b){b.textContent=s.favorites[id]?'已收藏 ★':'收藏 ☆';b.setAttribute('aria-pressed',String(!!s.favorites[id]));}
    });document.getElementById('paperResults').textContent=`当前显示 ${count} / ${document.querySelectorAll(".paper").length} 篇（已去重）`;}
  document.getElementById('paperSearch').addEventListener('input',filter);document.getElementById('paperFilter').addEventListener('change',filter);for(const key of ['priority','area','radar','scope'])document.getElementById(key+'Filter').addEventListener('change',filter);
  document.getElementById('papers').addEventListener('click',e=>{if(!e.target.closest('.favorite'))return;const id=e.target.closest('.paper').dataset.id;if(store.update(s=>s.favorites[id]=!s.favorites[id]))filter();});
  document.getElementById('addPaper').addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget,fd=new FormData(f),paper=String(fd.get('url')||'');if(!String(fd.get('title')||'').trim()){announce('请填写论文标题');return;}if(paper&&!safeURL(paper)){announce('论文链接须为有效 HTTPS 地址');return;}
    if(store.update(s=>s.custom.push({id:'custom-'+crypto.randomUUID(),title:String(fd.get('title')).trim(),paper,area:'个人论文'}))){f.reset();renderCustom();refresh();announce('论文已加入本地库');}});
  renderCustom();controls();
  Promise.all(['core-papers.json','rf-reading.json'].map(name=>fetch('./data/'+name).then(r=>{if(!r.ok)throw Error();return r.json();}))).then(([core,data])=>{const all=mergePapers(core,data.papers).map(paperMetadata);document.getElementById('paperGrid').replaceChildren(...all.map(p=>card(p)));for(const key of ['area','radar']){const select=document.getElementById(key+'Filter');for(const value of [...new Set(all.map(p=>p[key]))].sort()){const opt=el('option',value);opt.value=value;select.append(opt);}}controls();refresh();}).catch(()=>{curated.textContent='论文索引加载失败，请刷新；原有个人记录仍保留。';});
  return {filter,reload:()=>{renderCustom();document.querySelectorAll('.paper textarea').forEach(a=>a.value=store.get().notes[a.closest('.paper').dataset.id]||'');refresh();filter();}};
}
