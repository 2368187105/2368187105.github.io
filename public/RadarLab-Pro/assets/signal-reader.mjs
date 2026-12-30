import {parseSignalText,decodeText,readColumns,binaryLayout,unpack,maxSamples} from './signal-import.mjs?v=5';
import {uartProfile,packetStart,profileCSV} from './range-record.mjs';
import {cloudData} from './bench-data.mjs?v=7';
import {demoSignal} from './bench-plots.mjs?v=3';
import {fmcwScenario} from './fmcw-scenario.mjs?v=1';

const extensions='.csv,.txt,.tsv,.json,.bin,.adc,.raw,.dat';
export const signalPicker=`<div class="bx-card bx-controls" id="signalPicker">
  <h3>数据来源</h3>
  <p>自动识别时域信号、XYZ 点云 CSV / JSON 和 TI SDK 3.6 OOB 距离谱。点云显示检测点的距离分布，限 8 MB、10 万行。</p>
  <label class="bx-drop"><input type="file" multiple id="fftFile" accept="${extensions}">
    <strong>选择或拖入文件</strong><small>CSV · TXT · TSV · JSON<br>BIN · ADC · RAW · DAT</small></label>
  <div class="bx-actions"><button id="fftDemo">载入示例</button><button id="fftSample">下载示例 CSV</button></div>
  <a class="bx-case-link" href="./lessons/fmcw.html#lab">双目标实验 · 相隔 6 cm 怎么分开？ ↗</a>
  <label hidden id="fftBatch">切换文件<select id="fftFiles"></select></label>
  <button id="fftPairClouds" hidden>对比这两份点云 →</button>
  <button id="fftProcessFile" hidden>带原文件进入处理流程 ↗</button>
  <p id="fftInfo" class="bx-info" role="status"></p>
  <p id="fftError" role="alert"></p>
  <div id="fftColumns" hidden>
    <div class="bx-pair"><label>信号 / I 列<select id="fftI"></select></label><label>Q 列<select id="fftQ"></select></label></div>
    <details id="fftPeek"><summary>预览前 3 行</summary><pre id="fftPreview"></pre></details>
  </div>
  <div id="fftBinary" hidden>
    <label>原始 ADC 格式<select id="fftMode"><option value="real">实数 · int16</option><option value="iq">交错 I,Q · int16</option><option value="qi">交错 Q,I · int16</option></select></label>
    <div class="bx-pair">
      <label>字节序<select id="fftEndian"><option value="le">小端</option><option value="be">大端</option></select></label>
      <label>跳过头部字节<input type="number" min="0" step="1" value="0" id="fftOffset"></label>
      <label>通道总数<input type="number" min="1" max="32" value="1" id="fftChannels"></label>
      <label>读取通道<input type="number" min="1" max="32" value="1" id="fftChannel"></label>
    </div>
    <p>仅支持连续 int16。多通道按采样时刻依次排列，每个复数的 I、Q 相邻。请核对实际存储顺序。</p>
  </div>
  <div id="fftSlice" hidden>
    <div class="bx-pair">
      <label>起始点（从 1 起）<input id="fftStart" type="number" min="1" value="1"></label>
      <label>分析点数<input id="fftCount" type="number" min="8" max="65536" placeholder="自动"></label>
    </div>
    <div class="bx-actions"><button id="fftPrev">上一段</button><button id="fftNext">下一段</button></div>
    <p id="fftSliceNote"></p>
  </div>
  <details><summary>文件格式说明</summary><p>文本最多 16 MB、25 万行，可用逗号、分号、空格或制表符分隔。每行一个采样时刻，首行可带列名。JSON 支持数值数组或逐行对象。二进制按区间读取。每次取单通道、单个 chirp，8 至 65,536 点。有 chirp、sample 索引时按每条扫频切换，无索引时请手动核对分析点数。直接拖入多个文件可逐个切换。</p></details>
</div>`;

export function setupSignalReader($,{clear,show,error,download,records,setScenario,compare,processFrame}){
  let files=[],version=0,request=0,source=null;
  const input=$('fftFile'),list=$('fftFiles'),drop=input.parentElement;
  const info=$('fftInfo'),issue=$('fftError'),start=$('fftStart'),count=$('fftCount');
  const iCol=$('fftI'),qCol=$('fftQ');
  const value=id=>$(id).valueAsNumber;
  function choices(el,headers,placeholder,pick){
    el.replaceChildren(new Option(placeholder,'-1'),...headers.map((name,k)=>new Option((k+1)+' · '+name,String(k))));
    el.value=String(pick);
  }
  function resetSlice(){
    start.value=1;count.value='';$('fftSliceNote').textContent='';
  }
  async function apply(){
    if(!source)return;
    const ticket=++request;
    const {file,table,demo}=source;
    issue.textContent='';
    clear();
    $('fftNext').disabled=$('fftPrev').disabled=true;
    $('fftSliceNote').textContent='';
    info.textContent=file.name;
    try{
      const layout=table?null:binaryLayout($('fftMode').value,file.size,value('fftOffset'),value('fftChannels'),value('fftChannel'));
      const total=table?table.rows.length:layout.total;
      const sweep=table?.layout;
      info.textContent=file.name+' · '+total.toLocaleString('zh-CN')+' 个采样点';
      $('fftPrev').textContent=sweep?'上一条 chirp':'上一段';
      $('fftNext').textContent=sweep?'下一条 chirp':'下一段';
      if(sweep){
        info.textContent+=' · '+total/sweep.n+' 条 chirp × '+sweep.n+' 点';
        if(sweep.n<8)throw Error('每条 chirp 只有 '+sweep.n+' 个采样点，距离谱至少需要同一条 chirp 内的 8 个点。');
      }
      if(total<8)throw Error('当前只有 '+total+' 个点，距离谱至少需要 8 个连续采样点。');
      const first=start.valueAsNumber-1;
      const auto=sweep?Math.min(sweep.n,maxSamples):total>maxSamples?256:total;
      count.placeholder=String(auto);
      const n=count.value===''?auto:count.valueAsNumber;
      if(!Number.isSafeInteger(first)||first<0||first>=total)throw Error('起始点请填写 1 至 '+total+' 的整数。');
      if(!Number.isSafeInteger(n)||n<8||n>maxSamples)throw Error('分析点数请填写 8 至 65,536 的整数。');
      const step=sweep?.n??n;
      $('fftPrev').disabled=sweep?first<step:first===0;
      if(sweep&&first%step+n>step)throw Error('所选区间跨越了 chirp 边界。从当前起点到本条末尾还剩 '+(step-first%step)+' 点，请调整起点或分析点数。');
      if(first+n>total)throw Error('从当前起点还剩 '+(total-first)+' 个点，请减小分析点数或调整起点。');
      $('fftNext').disabled=first+step+n>total;
      const row=table?.rows[first];
      $('fftSliceNote').textContent=(sweep?(sweep.f<0?'':'帧号 '+row[sweep.f]+' · ')+'chirp '+row[sweep.c]+' · ':'')+
        `当前读取第 ${first+1}–${first+n} 点。`+
        (sweep?'':total>maxSamples&&!count.value?'长文件暂取 256 点，请按实际 chirp 长度修改。':'请确认所选区间在同一个 chirp 内。');
      let samples;
      if(table)samples=readColumns(table,+iCol.value,+qCol.value,first,n);
      else{
        const offset=layout.offset+first*layout.block;
        const block=await file.slice(offset,offset+n*layout.block).arrayBuffer();
        if(ticket!==request)return;
        samples=unpack(block,layout,$('fftEndian').value==='le');
      }
      show(samples,demo);
    }catch(e){
      if(ticket===request){issue.textContent=e.message;error('请检查文件或采样区间。')}
    }
  }
  async function open(file,demo=false,saved=null){
    const seq=++version;
    $('fftPairClouds').hidden=true;
    const forward=$('fftProcessFile');
    forward.hidden=true;
    function allowFrame(){
      if(!processFrame||demo||seq!==version||file.size>33554432||/\.json$/i.test(file.name))return;
      forward.hidden=false;forward.onclick=()=>processFrame(file);
    }
    ++request;source=null;records.reset();clear();resetSlice();
    setScenario(null);
    $('fftNfft').value='auto';$('fftMean').value='on';
    $('fftColumns').hidden=$('fftBinary').hidden=$('fftSlice').hidden=true;
    issue.textContent='';info.textContent='正在读取 '+file.name;
    $('fftParams').textContent=demo?'示例为两个合成目标，可调整参数查看变化。':'请按实际采集配置核对采样率、斜率与拍频方向。';
    try{
      if(!file.size)throw Error('文件为空，请检查采集是否成功。');
      if(!extensions.split(',').some(x=>file.name.toLowerCase().endsWith(x)))throw Error('不支持此扩展名，请查看下方文件格式说明。');
      let table=null;
      if(/\.(bin|adc|raw|dat)$/i.test(file.name)){
        const head=await file.slice(0,65536).arrayBuffer();
        if(seq!==version)return;
        if(packetStart(head)>=0){
          if(file.size>64*1024*1024)throw Error('串口距离谱文件超过 64 MB，请按完整帧分段。');
          const bytes=await file.arrayBuffer();
          if(seq!==version)return;
          records.show({name:file.name,file,profile:uartProfile(bytes)},saved);
          return;
        }
        $('fftBinary').hidden=false;
      }else{
        if(file.size>16*1024*1024)throw Error('文本文件超过 16 MB，请分段导出或使用原始 ADC。');
        const text=demo?file.text:decodeText(await file.arrayBuffer());
        if(seq!==version)return;
        const profile=profileCSV(text);
        if(profile){records.show({name:file.name,file,profile},saved);return}
        try{table=parseSignalText(text,file.name)}
        catch(e){
          if(e.code!=='XYZ'||!/\.(csv|json)$/i.test(file.name))throw e;
          if(file.size>8388608)throw Error('点云文件超过 8 MB，请按帧拆分。');
          records.show({name:file.name,file,cloud:cloudData(text,file.name,100000)},saved);
          if(compare&&files.length===2&&files.includes(file)&&files.every(f=>/\.(csv|json|pcd)$/i.test(f.name))){
            $('fftPairClouds').hidden=false;
            $('fftPairClouds').onclick=()=>compare(files.slice());
          }
          return;
        }
        if(table.headers.slice(-8).join(',').toLowerCase()==='i0,q0,i1,q1,i2,q2,i3,q3'){
          allowFrame();
          throw Error('检测到四通道 I/Q。请带原文件进入「从 ADC 到点云」，核对接收阵列后查看各通道。');
        }
        if(table.headers.slice(-2).join(',').toLowerCase()==='i,q'&&table.rows.length>=256)allowFrame();
        choices(iCol,table.headers,'请选择',table.i);
        choices(qCol,table.headers,'无（实数）',table.q);
        $('fftPreview').textContent=[table.headers,...table.rows.slice(0,3)].map(row=>row.map(v=>String(v??'').slice(0,32)).join('   ')).join('\n');
        $('fftPeek').open=table.i<0;
        $('fftColumns').hidden=demo;
      }
      if(!table)allowFrame();
      $('fftSlice').hidden=demo;
      source={file,table,demo};
      if(demo){
        $('fftFs').value=5;$('fftSlope').value=60;$('fftSign').value='1';$('fftWindow').value='hann';
      }
      if(saved){
        for(const id of fields(saved.kind,demo))if(saved.settings[id]!=null)$(id).value=saved.settings[id];
        $('fftPeek').open=false;
        $('fftParams').textContent='已恢复保存时的采集参数与分析设置。';
      }
      await apply();
      if(saved&&issue.textContent)throw Error(issue.textContent);
    }catch(e){
      if(seq===version){info.textContent=file.name;issue.textContent=e.message;error('文件未导入，请查看具体原因。')}
      if(saved)throw e;
    }
  }
  function select(incoming){
    if(!incoming.length)return;
    files=Array.from(incoming);
    list.replaceChildren(...files.map((file,i)=>new Option((i+1)+' · '+file.name,String(i))));
    $('fftBatch').hidden=files.length<2;
    open(files[0]);
  }
  list.onchange=()=>open(files[+list.value]);
  input.onchange=()=>{select(input.files);input.value=''};
  const page=$('bx-fft');
  page.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();drop.classList.add('drag')}};
  page.ondragleave=e=>{if(!page.contains(e.relatedTarget))drop.classList.remove('drag')};
  page.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');select(e.dataTransfer.files)};
  for(const el of [iCol,qCol,start,count,$('fftMode'),$('fftEndian'),$('fftOffset'),$('fftChannels'),$('fftChannel')]){
    el.oninput=()=>{if(el===$('fftMode')||el===$('fftChannels')||el===$('fftOffset'))resetSlice();apply()};
  }
  for(const [id,dir] of [['fftPrev',-1],['fftNext',1]]){
    $(id).onclick=()=>{
      const step=source?.table?.layout?.n??Number(count.value||count.placeholder);
      start.value=Math.max(1,start.valueAsNumber+dir*step);apply();
    };
  }
  function fields(kind,demo){
    const ids=['fftFs','fftSlope','fftSign','fftWindow','fftNfft','fftMean'];
    if(demo)return ids;
    return ids.concat('fftStart','fftCount',kind==='binary'?
      ['fftMode','fftEndian','fftOffset','fftChannels','fftChannel']:['fftI','fftQ']);
  }
  function snapshot(){
    const record=records.snapshot();
    if(record)return record;
    if(!source||issue.textContent||$('fftExport').disabled)throw Error('请先载入可用的数据并完成分析。');
    if(source.scenario){
      return {file:null,state:{kind:'course',bw:source.scenario.bw,sep:source.scenario.sep,
        nfft:Number($('fftNfft').value),win:$('fftWindow').value}};
    }
    const {file,demo,table}=source,kind=table?'table':'binary';
    const settings=Object.fromEntries(fields(kind,demo).map(id=>[id,$(id).value]));
    return {file:demo?null:file,state:{kind,settings}};
  }
  function loadScenario(scenario){
    $('fftProcessFile').hidden=$('fftPairClouds').hidden=true;
    files=[];list.replaceChildren();$('fftBatch').hidden=true;
    version++;request++;records.reset();clear();resetSlice();
    $('fftColumns').hidden=$('fftBinary').hidden=$('fftSlice').hidden=true;
    source={scenario};issue.textContent='';
    info.textContent='课程仿真 · 256 个复采样 · 双目标';
    setScenario(scenario);
    $('fftFs').value=scenario.fs;$('fftSlope').value=scenario.slope;
    $('fftSign').value='1';$('fftWindow').value=scenario.win;
    $('fftNfft').value=String(scenario.nfft);$('fftMean').value='off';
    $('fftParams').textContent='采集参数来自课堂仿真，保持原始均值。可切换窗函数和 FFT 点数。';
    show(scenario.samples,true);
  }
  function restore(saved,file){
    if(saved?.kind==='course')return loadScenario(fmcwScenario(saved));
    files=[];list.replaceChildren();$('fftBatch').hidden=true;
    if(file)return open(file,false,saved);
    const text=demoSignal();
    return open({name:'示例.csv',size:text.length,text},true,saved);
  }
  $('fftDemo').onclick=()=>restore(null,null);
  $('fftSample').onclick=()=>download('fft-sample.csv',demoSignal());
  $('fftDemo').click();
  return {snapshot,restore,loadScenario};
}
