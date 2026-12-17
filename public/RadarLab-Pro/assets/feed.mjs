import {safeURL} from './store.mjs';
const rank={P0:3,P1:2,P2:1};
export function feedPriority(item){
 const t=(item.title||'').toLowerCase().replace(/[–—]/g,'-'),s=t+' '+(item.summary||'').toLowerCase();
 const specific=/\b(?:mmwave|mm-wave|millimet(?:er|re)[- ]wave|4[- ]?d (?:imaging )?radar|60 ghz|77 ghz|79 ghz|rf-based slam|fmcw radar)\b/.test(s);
 if(!(/\bradar\b/.test(s)||s.includes('rf-based slam')))return 'P9';
 if(/\b(?:synthetic aperture radar|sar image|sar imagery|remote sensing|satellite|isar|isac|beam prediction|beam tracking|channel estimation|wireless communication|base station|radio slam|radio channel|joint multipath parameter estimation|pinching antenna)\b/.test(t))return 'P9';
 if(/\b(?:object detection|target detection|vehicle detection|object tracking|human pose|human activity|scene flow|extrinsic calibration|perception)\b/.test(t)&&!/\b(?:slam|odometry|relocalization|place recognition|scan matching|loop closure)\b/.test(t))return 'P9';
 if(/\b(?:lidar|laser)[- ]inertial odometry\b/.test(t)&&!/\bradar\b/.test(t))return 'P9';
 if(/\b(?:slam|odometry|ego[- ]?motion|ego[- ]?velocity|radar[- ]inertial|scan matching|loop closure|place recognition|relocalization|relocalisation|simultaneous localization and mapping)\b/.test(t))return specific?'P0':'P1';
 if(/\bradar\b/.test(t)&&/\b(?:mapping|localization|localisation)\b/.test(t))return specific?'P0':'P1';
 if(specific&&/\b(?:robot|robotics|robotic|indoor|navigation|autonomous vehicle)\b/.test(s)&&/\b(?:localization|localisation|mapping|pose estimation)\b/.test(t))return 'P2';
 return 'P9';
}
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
function hardware(p){const s=(p.title+' '+p.summary).toLowerCase();if(/\b(?:4[- ]?d (?:imaging )?radar)\b/.test(s))return '4D 成像雷达';if(/spinning radar|rotating radar|scanning radar|navtech/.test(s))return '旋转/扫描雷达';if(/awr6843|iwr6843|awr1843|iwr1443|fmcw radar|mmwave radar|millimeter.wave radar|millimetre.wave radar/.test(s))return 'FMCW/mmWave（具体型号待核对）';return '硬件待核对'}
// Both public editions use the daily feed. Fetch it once for this page and its search index.
let feedRequest;
export function latestFeed(){
 return feedRequest ??= fetch('../SJTU-mmWave-RadarLab/data/latest-papers.json',{cache:'no-cache'}).then(response=>{
   if(!response.ok)throw Error('feed');
   return response.json();
 });
}
export async function loadLatestFeed(){
 const root=document.getElementById('latestFeed'),stamp=document.getElementById('feedUpdated');if(!root)return;
 try{
 const d=await latestFeed(),papers=(Array.isArray(d.papers)?d.papers:[]).map(p=>({...p,priority:feedPriority(p),hardware:hardware(p),codeMention:/github\.com|gitlab\.com|\bcode (?:is|will be) (?:publicly )?available|\bopen.source code\b/i.test(p.summary||'')})).filter(p=>rank[p.priority]).sort((a,b)=>rank[b.priority]-rank[a.priority]||(b.published||'').localeCompare(a.published||''));
 stamp.textContent='arXiv · 最近成功更新：'+(d.updated_at?new Date(d.updated_at).toLocaleString('zh-CN'):'尚未更新')+(d.fetch_status==='stale_fallback'?' · 本次抓取失败，保留历史':'')+' · 最近尝试：'+(d.last_attempt_at||'尚未尝试');
 const search=document.getElementById('feedSearch'),priority=document.getElementById('feedPriority'),topic=document.getElementById('feedTopic'),code=document.getElementById('feedCode'),hw=document.getElementById('feedHardware'),watch=document.getElementById('feedWatch'),status=document.getElementById('feedResults');
 for(const [select,values] of [[topic,papers.map(p=>p.research_category)],[hw,papers.map(p=>p.hardware)]])if(select)for(const value of [...new Set(values.filter(Boolean))].sort()){const o=el('option',value);o.value=value;select.append(o)}
 let settings={};try{settings=JSON.parse(localStorage.getItem('radarlab-pro-feed-watch-v1')||'{}')}catch{}
 if(watch)watch.value=settings.keyword||'';
 function save(){if(!watch)return;settings.keyword=watch.value.trim();try{localStorage.setItem('radarlab-pro-feed-watch-v1',JSON.stringify(settings))}catch{}render()}
 function render(){
 const term=(search?.value||'').trim().toLowerCase(),keywords=(watch?.value||'').toLowerCase().split(/[,，;；]/).map(x=>x.trim()).filter(Boolean);
 const matches=papers.filter(p=>{const s=(p.title+' '+p.summary+' '+p.hardware+' '+p.research_category).toLowerCase();return(!term||s.includes(term))&&(!priority?.value||p.priority===priority.value)&&(!topic?.value||p.research_category===topic.value)&&(!hw?.value||p.hardware===hw.value)&&(!code?.value||p.codeMention)});
 const watched=p=>keywords.some(k=>(p.title+' '+p.summary).toLowerCase().includes(k));
 const recent=p=>{const t=Date.parse(p.published);return Number.isFinite(t)&&t>Date.now()-7*86400000};
 const hits=papers.filter(p=>watched(p)&&recent(p)).length;
 if(status)status.textContent='符合条件 '+matches.length+' 篇 · 显示前30篇'+(keywords.length?' · 关注关键词近7日命中 '+hits+' 篇（打开本站时计算）':'');
 root.replaceChildren();if(!matches.length){root.append(el('p','没有匹配的论文；可清空筛选或打开外部检索。','hint'));return}
 for(const item of matches.slice(0,30)){const card=el('article',undefined,'feedcard');card.append(el('span',({P0:'P0 · 毫米波雷达 SLAM/里程计',P1:'P1 · 雷达 SLAM/里程计',P2:'P2 · 相关机器人定位'})[item.priority]+' · arXiv','tag'),el('h3',item.title));
 if(watched(item))card.append(el('p','关键词关注'+(recent(item)?' · 近7日首次提交':''),'hint'));
 card.append(el('p',[item.published?.slice(0,10),(item.authors||[]).slice(0,4).join(', '),item.research_category,item.hardware,item.codeMention?'摘要提及代码（待核验）':'代码状态未知'].filter(Boolean).join(' · '),'feedmeta'));
 const summary=el('details');summary.append(el('summary','摘要摘录与原文（非人工精读）'),el('p',item.summary||'暂无摘要','feedsummary'));card.append(el('p',(item.summary||'暂无摘要').slice(0,230)+(item.summary?.length>230?'…':''),'feedsummary'),summary);
 const a=el('a','查看 arXiv 原文 ↗','feedlink');a.href=safeURL(item.url)||'https://arxiv.org';a.target='_blank';a.rel='noopener noreferrer';card.append(a);root.append(card)}
 }
 [search,priority,topic,code,hw].filter(Boolean).forEach(n=>n.addEventListener(n===search?'input':'change',render));if(watch)watch.addEventListener('change',save);render();
 }catch(e){if(stamp)stamp.textContent='暂时无法读取自动更新索引';root.replaceChildren(el('p','自动论文列表暂不可用，可通过外部检索入口继续。','hint'))}
}
