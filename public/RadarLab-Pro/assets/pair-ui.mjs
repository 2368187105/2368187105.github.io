import {compareClouds, demoPair, pairCSV} from './pair-core.mjs';
import {drawPair} from './pair-plot.mjs';
import {cloudData} from './bench-data.mjs?v=7';
import {populated,processCloud,ruleText,isFiltered} from './cloud-tools.mjs';
import {decodeText} from './signal-import.mjs?v=4';
import {cloudHealth} from './cloud-health.mjs';
import {report} from './import-bridge.mjs';

const fileTypes='.csv,.json,.pcd';
const num=n=>n.toLocaleString('zh-CN');
const percent=v=>(v*100).toFixed(1)+'%';
const diff=v=>(v>0?'+':'')+(v*100).toFixed(1);
const names={xy:'XY 俯视',xz:'XZ 正视',yz:'YZ 侧视'};
const slot=k=>`<div class="pc-slot" id="pcSlot${k}">
  <label><b>${k}</b><span><strong></strong><small></small></span>
    <input type="file" multiple aria-label="选择${k}组点云" accept="${fileTypes}">
  </label><button type="button" title="在三维点云中打开" aria-label="查看${k}组三维点云">三维 ↗</button>
</div>`;
const layout=`
<div class="bx-card pc-files">
  <div class="bx-heading"><h3>两次采集，哪里变了？ <small id="pcType"></small></h3>
    <div class="pc-buttons"><button id="pcDemo">教学示例</button><button id="pcClear">清空</button>
    <label class="pc-both">选择两份点云<input type="file" multiple accept="${fileTypes}" aria-label="选择两份点云"></label></div>
  </div>
  <div id="pcFilter" hidden><span></span><button type="button" id="pcOriginal">改用两组原始点云</button></div>
  <div class="pc-inputs">${slot('A')}<button id="pcSwap" aria-label="交换 A、B 两组" title="交换 A、B 两组">⇄</button>${slot('B')}</div>
  <p class="pc-note">点击或拖入 CSV、JSON、ASCII PCD · 每份 ≤ 8 MB、10 万点。请用同一坐标系和米制单位，雷达移动过请先做 <a href="./algorithms/#icp">点云配准 ↗</a>。</p>
  <p id="pcError" role="alert"></p><p id="pcLoading" role="status"></p>
</div>
<div id="pcEmpty" class="bx-card" hidden><strong></strong><p>每个点需要 x、y、z 三列。带 frame 列可以比较两个时段的出现频率。</p></div>
<div id="pcResult" class="pc-result" hidden>
  <div class="bx-card pc-map">
    <div class="bx-heading"><h3 id="pcTitle">空间差异</h3>
      <div id="pcMode" role="group" aria-label="对比视图"><button data-mode="a">A 组</button><button data-mode="b">B 组</button><button data-mode="delta">变化 B − A</button></div>
    </div>
    <div class="pc-legend"><span id="pcKey"><i></i>增加<i></i>减少<i></i>未达阈值</span><span id="pcRate" hidden>有点的帧占比　低 <em></em> 高</span>
      <button id="pcFocus" aria-pressed="false">聚焦变化区</button>
    </div>
    <canvas id="pcMap" role="img" tabindex="0" aria-label="点云差异图，左右键切换网格"></canvas>
    <div id="pcRead" aria-live="polite"><strong></strong><span></span></div>
    <p id="pcSummary" role="status"></p>
    <div class="bx-actions"><button class="bx-main" id="pcReport">下载对比报告</button><button id="pcCSV">导出网格 CSV</button><button id="pcBook">记到工作簿</button></div>
  </div>
  <div class="bx-card pc-panel">
    <h3>对比设置</h3>
    <div class="pc-fields"><label>投影平面<select id="pcPlane">${Object.entries(names).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select></label>
    <label>网格边长<select id="pcStep"><option>0.1 m</option><option selected>0.2 m</option><option>0.5 m</option><option>1 m</option></select></label></div>
    <label class="pc-threshold">变化阈值 <output id="pcMin"></output>
    <input type="range" id="pcThreshold" min="1" max="100" step="1" value="15"></label>
    <div class="pc-stats"><div>增加 <b></b></div><div>减少 <b></b></div><div>未达阈值 <b></b></div></div>
    <div class="bx-heading"><h4>变化最大的网格</h4><small>差值 / 百分点</small></div>
    <div id="pcRank"></div>
    <p id="pcTip"></p>
    <details id="pcHelp"><summary>占比怎么计算？</summary>
    <p>一个网格中至少出现一个点就记一次。同一帧落入多个点也只计一次。分别除以 A、B 各自含有效点的帧数，再算 B 减 A。例如 20% 到 50% 是增加 30 个百分点。差值绝对值达到阈值的格子才着色。</p>
    <p>按雷达原点划分网格，每格包含下界，不含上界。只统计至少一组出现过的格子。缺失帧号不当作空帧。投影会合并不同深度的点，变化也可能来自遮挡、噪声或采集参数。图上可点选，键盘可用左右键。密集区域缩略显示，完整数据见 CSV。</p></details>
  </div>
  <div id="pcChecks" class="bx-card"><h3>两组数据诊断</h3><div class="health"></div><div class="health"></div></div>
</div>`;

async function entry(file){
  if(!file.size||file.size>8388608)throw Error('文件为空或超过 8 MB。');
  if(!/\.(csv|json|pcd)$/i.test(file.name))throw Error('仅支持带 XYZ 坐标的 CSV、JSON 和 ASCII PCD。');
  const data=cloudData(decodeText(await file.arrayBuffer()),file.name,100000);
  return {data,name:file.name,file};
}
function center(c,r){
  return r.plane.toUpperCase()+' ('+[(c.i+.5)*r.step,(c.j+.5)*r.step].map(n=>+n.toFixed(2)).join(', ')+') m';
}
function limits(c,r){
  return [c.i,c.j].map((v,k)=>r.plane[k].toUpperCase()+' ['+(v*r.step).toFixed(1)+', '+((v+1)*r.step).toFixed(1)+')').join('　')+' m';
}
function quality(groups){
  const tips=[];
  if(groups.some(g=>g.data.frames.length<2))tips.push('有单帧数据，只能比较该次快照的有无。');
  if(groups.some(g=>g.data.gaps))tips.push('存在帧号跳跃，仅计入有有效点的帧。');
  if(groups.some(g=>g.data.skipped))tips.push('已跳过部分无效记录。');
  return tips.join('');
}

export function mountPair(host,{download,openNotebook,viewCloud}){
  host.innerHTML=layout;
  const $=id=>host.querySelector('#pc'+id);
  const slots=[$('SlotA'),$('SlotB')],canvas=$('Map'),modes=[...$('Mode').children];
  let rule=null,originals=[null,null],groups=[null,null],isDemo=false,serial=0,mode='delta',focus=false;
  let result,rank,selected,locate,task;
  function fail(message){$('Error').textContent=message}
  function reset(){
    mode='delta';focus=false;
    $('Plane').value='xy';$('Step').selectedIndex=1;$('Threshold').value=15;
  }
  function set(inputs,demo=false,request=null){
    // Apply the same physical cut-off (not the same slider fraction) to
    // both original inputs. Swap and replacement never re-filter a result.
    const active=request&&isFiltered(request)?request:null;
    let next;
    try{
      next=inputs.map((g,i)=>{
        if(!g||!active)return g;
        const clean=processCloud(g.data,active);
        if(!clean.count)throw Error((i?'B':'A')+' 组筛选后没有点，请放宽条件或改用原始点云。');
        return {...g,data:populated(clean)};
      });
    }catch(e){fail(e.message);return}
    rule=active;originals=inputs;
    $('Filter').hidden=!rule;
    $('Filter').querySelector('span').textContent=rule?'两组统一筛选 · '+ruleText(rule)+'。仅计筛选后仍有点的帧。':'';
    serial++;groups=next;isDemo=demo;fail('');$('Loading').textContent='';
    const ready=groups.every(Boolean);
    $('Type').textContent=demo?'教学示例':ready?'本机数据':'等待导入';
    $('Swap').disabled=!ready;
    slots.forEach((slot,i)=>{
      const g=groups[i];
      const title=slot.querySelector('strong');
      title.title=g?.name||'';
      // Keep the meaningful name visible on small screens with timestamped captures.
      title.textContent=g?g.name.replace(/^(\d{8})_(\d{6})_(.+)$/,'$3 · $1 $2'):'选择或拖入'+(i?'第二份点云':'基准点云');
      slot.querySelector('small').textContent=g?num(g.data.frames.length)+' 帧 · '+num(g.data.count)+' 点':'x, y, z · 可选 frame';
      slot.querySelector('button').hidden=!g?.file;
      slot.classList.toggle('empty',!g);
    });
    $('Empty').hidden=ready;$('Result').hidden=!ready;
    $('Empty').querySelector('strong').textContent=groups.some(Boolean)?'再放入一份点云，即可查看差异。':'选择两份点云，或试试教学示例。';
    $('Checks').hidden=demo;
    $('Checks').querySelectorAll('.health').forEach((box,i)=>{
      report(box,!demo&&groups[i]?cloudHealth(groups[i].data):null,i?'B 组':'A 组');
    });
    selected=null;result=null;rank=[];locate=null;focus=false;
    if(ready)compute();
  }
  function showDemo(){
    reset();set(demoPair().map((data,i)=>({data,name:i?'移动后 · 反射体偏右':'移动前 · 反射体偏左'})),true);
  }
  async function load({base,files,side,rule:incoming}){
    if(base){
      const other=originals[1]?.file===base.file?originals[0]:originals[1];
      set([base,!isDemo&&other?.file!==base.file?other:null],false,incoming);return;
    }
    if(!files?.length)return;
    const token=++serial;
    $('Loading').textContent='正在核对数据…';fail('');
    try{
      if(files.length>2)throw Error('一次最多选两份点云。');
      const parsed=await Promise.all(files.map(async(f,i)=>{
        try{return await entry(f)}catch(e){throw Error('「'+f.name+'」'+e.message)}
      }));
      if(token!==serial)return;
      if(parsed.length===2){set(parsed);return}
      const next=isDemo?[null,null]:originals.slice();
      const index=side?Number(side==='B'):next.indexOf(null);
      if(index===-1)throw Error('已有两份数据，请点选 A 或 B 组单独替换。');
      next[index]=parsed[0];set(next,false,rule);
    }catch(e){if(token===serial)fail('导入未完成，当前数据已保留。'+e.message)}
    finally{if(token===serial)$('Loading').textContent=''}
  }
  function compute(){
    cancelAnimationFrame(task);
    if(!groups.every(Boolean))return;
    const step=parseFloat($('Step').value),plane=$('Plane').value,minDelta=+$('Threshold').value/100;
    const old=result;
    result=compareClouds(groups[0].data,groups[1].data,{step,plane,minDelta});
    const r=result;
    const byChange=(p,q)=>Math.abs(q.delta)-Math.abs(p.delta);
    rank=r.cells.filter(c=>c.kind!=='stable').sort(byChange).slice(0,5);
    if(!rank.length)focus=false;
    const prev=selected;
    selected=(prev&&old?.plane===plane&&old?.step===step&&r.cells.find(c=>c.i===prev.i&&c.j===prev.j))||r.peak||r.cells[0];
    if(focus&&selected.kind==='stable')selected=r.peak;
    const counts=[r.increased,r.decreased,r.stable];
    host.querySelectorAll('.pc-stats b').forEach((el,i)=>el.textContent=num(counts[i]));
    $('Min').textContent=$('Threshold').value+' 个百分点';
    $('Focus').disabled=!rank.length;
    const up=rank.length&&r.cells.reduce((max,c)=>Math.max(max,c.delta),0);
    const down=rank.length&&r.cells.reduce((max,c)=>Math.max(max,-c.delta),0);
    const describe=[up?'最多增加 '+(up*100).toFixed(1)+' 个百分点':'',down?'最多减少 '+(down*100).toFixed(1)+' 个百分点':''].filter(Boolean).join('，');
    $('Summary').textContent='共 '+num(r.cells.length)+' 个有点的网格，'+(rank.length?num(r.increased+r.decreased)+' 格达到变化阈值。'+describe+'。':r.peak?'没有网格达到变化阈值。':'两组在当前投影下的占比一致。');
    $('Tip').textContent=isDemo?'试着切换 A、B 组。示例里反射体换了位置，墙和立柱保持不动。':quality(groups)||'先核对安装位置与采集参数。图中变化无法直接判定物体类别。';
    const list=$('Rank');list.replaceChildren();
    if(!rank.length)list.textContent=r.peak?'当前没有突出变化，可降低阈值。':'未发现占比差异。';
    for(const cell of rank){
      const btn=document.createElement('button');
      btn.innerHTML='<span>'+center(cell,r)+'</span><b class="'+cell.kind+'">'+diff(cell.delta)+'</b>';
      btn.onclick=()=>{select(cell);if(canvas.getBoundingClientRect().bottom<90)canvas.scrollIntoView({block:'center'})};
      list.append(btn);
    }
    updateView();
  }
  function paint(){
    if(!result||!canvas.clientWidth)return;
    const {step,plane,minDelta}=result;
    locate=drawPair(canvas,result,{step,plane,minDelta,mode,selected,focus});
  }
  function select(c){
    if(!c)return;
    selected=c;
    const r=result,read=$('Read');
    read.firstChild.textContent=limits(c,r);
    read.lastChild.textContent='A '+percent(c.a)+' ('+c.na+'/'+r.statsA.frames+')　B '+percent(c.b)+' ('+c.nb+'/'+r.statsB.frames+')　相差 '+diff(c.delta)+' 个百分点';
    [...$('Rank').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(rank[i]===c)));
    paint();
  }
  function updateView(){
    modes.forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.mode)));
    $('Title').textContent=mode==='delta'?'空间差异':mode.toUpperCase()+' 组出现率';
    $('Key').hidden=mode!=='delta';$('Rate').hidden=mode==='delta';
    $('Focus').setAttribute('aria-pressed',String(focus));
    $('Focus').textContent=focus?'显示全图':'聚焦变化区';
    select(selected);
  }
  $('Demo').onclick=showDemo;
  $('Clear').onclick=()=>{reset();set([null,null])};
  $('Original').onclick=()=>set(originals);
  $('Swap').onclick=()=>set(originals.slice().reverse(),isDemo,rule);
  slots.forEach((slot,i)=>{
    const side=i?'B':'A';
    slot.querySelector('button').onclick=()=>viewCloud({...originals[i],rule:rule||undefined});
    const input=slot.querySelector('input');
    input.onchange=()=>{load({files:[...input.files],side});input.value=''};
    slot.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();slot.classList.add('drag')}};
    slot.ondragleave=()=>slot.classList.remove('drag');
    slot.ondrop=e=>{e.preventDefault();slot.classList.remove('drag');load({files:[...e.dataTransfer.files],side})};
  });
  const both=host.querySelector('.pc-both input');
  both.onchange=()=>{load({files:[...both.files]});both.value=''};
  $('Plane').onchange=$('Step').onchange=compute;
  $('Threshold').oninput=()=>{
    $('Min').textContent=$('Threshold').value+' 个百分点';
    cancelAnimationFrame(task);task=requestAnimationFrame(compute);
  };
  $('Threshold').onchange=compute;
  $('Focus').onclick=()=>{focus=!focus;if(focus&&selected.kind==='stable')selected=result.peak;updateView()};
  modes.forEach(b=>b.onclick=()=>{mode=b.dataset.mode;updateView()});
  canvas.onclick=e=>select(locate?.(e.clientX,e.clientY));
  canvas.onkeydown=e=>{
    if(!result||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    const cells=focus?result.cells.filter(c=>c.kind!=='stable'):result.cells;
    select(cells[(cells.indexOf(selected)+(e.key==='ArrowLeft'?-1:1)+cells.length)%cells.length]);
  };
  $('CSV').onclick=()=>download('radarlab-'+result.plane+'-comparison.csv',pairCSV(result));
  $('Book').onclick=()=>{
    const {plane,step,minDelta,statsA,statsB,increased,decreased,stable}=result;
    openNotebook({title:'点云对比 · '+names[plane]+(isDemo?' · 教学示例':''),
      parameters:{filter:rule,plane,grid_m:step,threshold_pp:Math.round(minDelta*100),source:isDemo?'demo':'local',statsA,statsB,increased,decreased,stable},
      summary:$('Summary').textContent+' 增加 '+increased+' 格，减少 '+decreased+' 格。所选网格 '+$('Read').innerText});
  };
  $('Report').onclick=()=>{
    const previous=mode,zoom=focus;
    try{
      mode='delta';focus=false;paint();
      saveReport({groups,isDemo,rule,result,rank,png:canvas.toDataURL('image/png'),summary:$('Summary').textContent});
    }catch{fail('报告导出失败。请重新打开对比页再试，或导出网格 CSV。')}
    finally{mode=previous;focus=zoom;paint()}
  };
  new ResizeObserver(paint).observe(canvas);
  showDemo();
  return {load};
}

// Local, self-contained, printable document. Escape user-provided filenames by
// inserting text nodes only. Never include samples or executable page scripts.
function saveReport({groups,isDemo,rule,result:r,rank,png,summary}){
  const page=document.implementation.createHTMLDocument('点云对比报告 · RadarLab Pro');
  const put=(root,tag,txt)=>{
    const el=page.createElement(tag);el.textContent=txt;root.append(el);return el;
  };
  const meta=page.createElement('meta');meta.setAttribute('charset','utf-8');page.head.prepend(meta);
  const viewport=page.createElement('meta');viewport.name='viewport';viewport.content='width=device-width,initial-scale=1';page.head.append(viewport);
  put(page.head,'style',`body{margin:auto;padding:4%;max-width:780px;color:#10314a;font:15px/1.65 system-ui,sans-serif;overflow-wrap:anywhere}
    header{display:flex;justify-content:space-between;color:#00796c;font-weight:650}h1{font-size:26px;margin:8px 0}h2{font-size:16px}
    img{max-width:100%;max-height:400px;display:block;margin:14px auto;border-radius:10px}strong{display:block;background:#ebf8f6;padding:12px}
    table{width:100%;font-size:14px;border-collapse:collapse}td,th{border-bottom:1px solid #cee1eb;text-align:right;padding:6px 3px}td:first-child,th:first-child{text-align:left}
    p{margin:7px 0}small{color:#486878}tr{break-inside:avoid}
    @media print{body{padding:0;font-size:12px}img{max-height:280px}td,th{font-size:11px;padding:3px}h1{font-size:21px}}`);
  const body=page.body;
  const header=put(body,'header','RadarLab Pro');
  put(header,'span',new Date().toLocaleString('zh-CN'));
  put(body,'h1','点云对比报告'+(isDemo?' · 教学示例':''));
  groups.forEach(({name,data},i)=>put(body,'p',(i?'B':'A')+' 组 · '+name+'　'+data.frames.length+' 帧 / '+data.count+' 点 / 跳过 '+data.skipped+' 条'));
  if(rule)put(body,'p','两组统一筛选 · '+ruleText(rule)+'。仅计筛选后仍有点的帧。');
  put(body,'p',names[r.plane]+' · 网格 '+r.step+' m · 阈值 '+Math.round(100*r.minDelta)+' 个百分点 · 变化方向 B − A');
  put(body,'strong',summary+' 增加 '+r.increased+' 格，减少 '+r.decreased+' 格，未达阈值 '+r.stable+' 格。');
  const image=put(body,'img','');image.alt='空间差异图';image.src=png;
  put(body,'small','青色为增加，橙色为减少，灰蓝为未达阈值。白框为选中网格。');
  if(rank.length){
    put(body,'h2','变化最大的网格');
    const table=put(body,'table','');
    for(const row of [['范围 / m','A','B','差值 / 百分点'],...rank.map(c=>[limits(c,r),percent(c.a),percent(c.b),diff(c.delta)])]){
      const tag=table.rows.length?'td':'th',tr=table.insertRow();
      row.forEach(v=>put(tr,tag,v));
    }
  }
  put(body,'p',quality(groups)+'每个网格有点的帧数除以本组有效帧数，同一帧只记一次。两组需使用相同坐标系和一致的采集条件。结果受遮挡、投影和噪声影响，无法直接确定物体类别。');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['<!doctype html>',page.documentElement.outerHTML],{type:'text/html;charset=utf-8'}));
  a.download='RadarLab-'+r.plane+'-点云对比报告.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
