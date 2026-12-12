import {safeURL} from "./store.mjs";
export async function loadLatestFeed(){
  const root=document.getElementById("latestFeed");
  const stamp=document.getElementById("feedUpdated");
  if(!root)return;
  try{
   const response=await fetch("./data/latest-papers.json?ts="+Date.now(),{cache:"no-store"});
   if(!response.ok)throw new Error("feed unavailable");
   const data=await response.json();
   const rank={P0:3,P1:2,P2:1};
   const fallbackPriority=item=>{
    const t=(item.title||"").toLowerCase(),s=t+" "+(item.summary||"").toLowerCase();
    const specific=/\b(mmwave|mm-wave|millimeter.wave|millimetre.wave|fmcw|4d (imaging )?radar|60 ghz|77 ghz|rf-based slam)\b/i.test(s);
    const direct=/\b(slam|odometry|ego[- ]?motion|ego[- ]?velocity|radar[- ]inertial|scan matching|loop closure|place recognition|simultaneous localization and mapping)\b/i;
    if(!(/\bradar\b/.test(s)||specific))return "P9";
    if(/\b(synthetic aperture radar|sar image|sar imagery|remote sensing|satellite|isar|isac|beam tracking|channel estimation|wireless communication|base station)\b/.test(t)&&!direct.test(t))return "P9";
    if(direct.test(t)||(direct.test(s)&&/\bradar\b|mmwave|fmcw|millimeter.wave/.test(t)))return specific?"P0":"P1";
    if(specific&&/\b(robot|robotics|robotic|indoor|navigation|autonomous vehicle)\b/.test(s)&&/\b(localization|localisation|mapping|pose estimation)\b/.test(t))return "P2";
    return "P9";
   };
   const papers=(Array.isArray(data.papers)?data.papers:[]).map(item=>({...item,priority:item.priority||fallbackPriority(item)})).filter(item=>rank[item.priority]).sort((a,b)=>rank[b.priority]-rank[a.priority]||(b.published||"").localeCompare(a.published||""));
   if(stamp){
    const updated=data.updated_at?new Date(data.updated_at).toLocaleString("zh-CN"):"尚未更新";
    stamp.textContent="来源：arXiv · 最近成功更新："+updated+(data.fetch_status==="stale_fallback"?" · 本次抓取失败，显示历史数据":"")+" · 最近尝试："+(data.last_attempt_at||"尚未尝试");
   }
   root.replaceChildren();
   if(!papers.length){
    const empty=document.createElement("div");empty.className="card";
    const msg=document.createElement("p");msg.textContent="当前没有检索到符合筛选条件的记录。可以使用上方 arXiv / Google Scholar 入口继续检索。";
    empty.append(msg);root.append(empty);return;
   }
   papers.slice(0,15).forEach(item=>{
    const card=document.createElement("article");card.className="feedcard";
    const tag=document.createElement("span");tag.className="tag";tag.textContent=({P0:"P0 · 毫米波雷达 SLAM/里程计",P1:"P1 · 雷达 SLAM/里程计",P2:"P2 · 相关机器人定位建图"})[item.priority]+" · arXiv 预印本";
    const title=document.createElement("h3");title.textContent=item.title||"未命名论文";
    const meta=document.createElement("p");meta.className="feedmeta";
    const authorText=Array.isArray(item.authors)?item.authors.slice(0,4).join(", "):"";
    meta.textContent=[item.published?item.published.slice(0,10):"",authorText,"更新 "+(item.updated||"").slice(0,10),item.research_category||"研究分类待核对",item.category||""].filter(Boolean).join(" · ");
    const summary=document.createElement("p");summary.className="feedsummary";summary.textContent=item.summary||"暂无摘要。";
    const link=document.createElement("a");link.className="feedlink";link.href=safeURL(item.url)||"https://arxiv.org";link.target="_blank";link.rel="noopener";link.textContent="查看 arXiv 原文 ↗";
    card.append(tag,title,meta,summary,link);root.append(card);
   });
  }catch(error){
   if(stamp)stamp.textContent="暂时无法读取自动更新索引";
   root.replaceChildren();
   const fallback=document.createElement("div");fallback.className="card";
   const msg=document.createElement("p");msg.textContent="自动论文列表暂不可用。可通过页面上的 arXiv 和 Google Scholar 入口检索；网站其他功能不受影响。";
   fallback.append(msg);root.append(fallback);
  }
 }
