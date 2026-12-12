import {safeURL} from "./store.mjs";
export async function loadLatestFeed(){
  const root=document.getElementById("latestFeed");
  const stamp=document.getElementById("feedUpdated");
  if(!root)return;
  try{
   const response=await fetch("./data/latest-papers.json?ts="+Date.now(),{cache:"no-store"});
   if(!response.ok)throw new Error("feed unavailable");
   const data=await response.json();
   const papers=Array.isArray(data.papers)?data.papers:[];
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
   papers.slice(0,10).forEach(item=>{
    const card=document.createElement("article");card.className="feedcard";
    const tag=document.createElement("span");tag.className="tag";tag.textContent="arXiv 预印本";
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
