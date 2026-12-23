import {drawSpectrum} from './bench-plots.mjs?v=3';
import {openNotebook} from './bench-notes.mjs?v=1';
import {spectrumPack} from './spectrum-pack.mjs?v=1';

export const processingPanel=`<div class="rx-controls">
  <label>窗函数<select id="fftWindow"><option value="hann">Hann 窗</option><option value="rect">矩形窗</option></select></label>
  <label>FFT 点数<select id="fftNfft"><option value="auto">自动</option>${Array.from({length:14},(_,i)=>'<option>'+2**(i+3)+'</option>').join('')}</select></label>
  <button id="fftPin" class="bx-main">固定为 A</button><button id="fftUnpin" hidden>清除 A</button>
</div>
<div class="rx-compare" id="fftCompare" hidden aria-live="polite"></div>`;
export const scenarioBar=`<div class="rx-case" id="fftCase" hidden>
  <div class="bx-heading"><strong id="fftCaseTitle"></strong><a id="fftBack" href="./lessons/fmcw.html#lab">返回实验 ↗</a></div>
  <p id="fftCaseHint"></p>
</div>`;
export const spectrumFooter=`<div class="bx-actions rx-tools">
   <button id="fftNoteBtn" class="bx-main">记到工作簿</button>
   <button id="fftPython">下载 Python 复现包</button>
   <button id="fftZoom" hidden>查看全谱</button>
</div>
<p id="fftArchive">复现包包含当前片段的 I/Q 样本和 Python 脚本，仅下载到本机。</p>
<details class="rx-help"><summary>峰值不对，怎么排查？</summary>
  <p><b>距离成比例偏移</b>　核对采样率、斜率与单位。更改横轴不能增加已采集信号的带宽。</p>
  <p><b>找不到弱目标</b>　固定矩形窗为 A，再换 Hann 窗。旁瓣降低的同时主瓣也会变宽。两条曲线各自按本侧最大值归一化。</p>
  <p><b>补零后仍然分不开</b>　观察网格与理想分辨率的差别，补零只加密频率轴。<a href="./lessons/fmcw.html#lab">进入 6 cm 双目标实验 →</a></p>
  <p><b>复现方法</b>　解压后在该目录运行 <code>python radarlab_spectrum.py</code>。如已固定 A，再运行 <code>python radarlab_reference.py</code> 对比。需要 Python 3.8 或更高版本。</p>
</details>`;

export function spectrumTools($){
  let example=null,current=null,baseline=null,zoom=false,coursePrior=null;
  const nfft=$('fftNfft');
  const name=opt=>opt.window==='hann'?'Hann 窗':'矩形窗';
  const cm=v=>Number((100*v).toPrecision(4))+' cm';
  function describe(r){
    const {data:d,options:o}=r;
    return [name(o),d.size+' 点',o.removeMean?'去均值':'保留均值',o.sign===1?'正频':'负频',o.fs+' MS/s',o.slope+' MHz/μs','峰值 '+(d.peak*d.dr).toFixed(4)+' m'].join(' · ');
  }
  function display(){
    const panel=$('fftCompare');
    $('fftPin').textContent=baseline?'替换 A':'固定为 A';
    $('fftUnpin').hidden=!baseline;
    panel.hidden=!baseline||!current;
    panel.replaceChildren();
    if(!panel.hidden){
      for(const [key,row] of [['A',baseline],['B',current]]){
        const line=document.createElement('div'),swatch=document.createElement('b');
        swatch.textContent=key;
        line.append(swatch,describe(row));panel.append(line);
      }
    }
    $('fftArchive').textContent='复现包包含当前片段的 I/Q 样本和'+(baseline?' A、B 两份':'一份')+'脚本，仅下载到本机。'+(baseline?' A 仅在当前页面保留。':'');
  }
  function paint(cursor){
    if(!current)return;
    let focus;
    if(example&&zoom)focus=example.sep<=15&&example.bw>=1?[.7,1.4]:[0,2.2];
    drawSpectrum($('fftPlot'),current.data,cursor,{baseline:baseline?.data,targets:example?.targets,focus});
  }
  function controls(signal){
    for(const option of nfft.options){
      const size=Number(option.value);
      option.disabled=example?![256,512,1024].includes(size):size<signal.length;
    }
    if(nfft.selectedOptions[0]?.disabled)nfft.value=example?'256':'auto';
    return {fs:$('fftFs').valueAsNumber,slope:$('fftSlope').valueAsNumber,window:$('fftWindow').value,sign:Number($('fftSign').value),
      nfft:nfft.value==='auto'?null:Number(nfft.value),removeMean:$('fftMean').value==='on'};
  }
  function show(samples,data,settings){
    current={samples,data,options:{...settings,nfft:data.size}};
    $('fftPin').disabled=false;
    $('fftMethod').textContent=(settings.removeMean?'先去除均值':'保留原始均值')+'，'+samples.length+' 个样本，FFT 长度 '+data.size+'，距离网格 '+cm(data.dr)+'。';
    $('fftGrid').textContent='距离网格 '+cm(data.dr);
    if(example){
      const {bw,sep,targets}=example;
      const params=new URLSearchParams({bw,sep,nfft:data.size,win:settings.window});
      $('fftBack').href='./lessons/fmcw.html?'+params+'#lab';
      $('fftCaseTitle').textContent='双目标仿真 · 相隔 '+sep+' cm · '+bw+' GHz';
      $('fftCaseHint').textContent='虚线标记 '+targets.map(x=>x.toFixed(2)).join(' m 和 ')+' m。'+(settings.window==='hann'?'尝试矩形窗，观察主瓣变窄后能否分开两峰。':'固定为 A，切换至 Hann 窗，对比主瓣宽度与旁瓣。');
      if(location.hash.startsWith('#bench/fft?lab=fmcw'))history.replaceState(history.state,'','#bench/fft?lab=fmcw&'+params);
    }
    display();paint();
  }
  function reset(){
    current=null;baseline=null;$('fftPin').disabled=true;display();
  }
  function setScenario(value){
    if(!example&&value)coursePrior=['fftFs','fftSlope','fftSign','fftWindow','fftMean'].map(id=>[id,$(id).value]);
    if(example&&!value&&coursePrior)for(const [id,v] of coursePrior)$(id).value=v;
    if(example&&!value&&location.hash.startsWith('#bench/fft?lab=fmcw'))history.replaceState(history.state,'','#bench/fft');
    example=value;zoom=!!value;
    $('fftZoom').hidden=$('fftCase').hidden=!value;
    $('fftZoom').textContent='查看全谱';
    for(const key of ['fftFs','fftSlope','fftSign','fftMean'])$(key).disabled=!!value;
  }
  $('fftPin').onclick=()=>{if(!current)return;baseline=current;display();paint()};
  $('fftUnpin').onclick=()=>{baseline=null;display();paint()};
  $('fftZoom').onclick=()=>{zoom=!zoom;$('fftZoom').textContent=zoom?'查看全谱':'聚焦目标';paint()};
  $('fftPlot').onpointermove=$('fftPlot').onpointerdown=e=>paint(e.offsetX);
  $('fftPlot').onpointerleave=e=>{if(e.pointerType==='mouse')paint()};
  $('fftPython').onclick=()=>{
    if(!current)return;
    try{
      const blob=spectrumPack(current.samples,current.options,baseline?.options??null);
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='radarlab-spectrum.zip';a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    }catch(e){$('fftIssue').textContent=e.message}
  };
  function note(state){
    if(!current)return;
    const {data:d,samples,options}=current;
    const parameters={method:'Range FFT v2',...state,samples:samples.length,options,binM:d.dr,peakBin:d.peak,peakM:d.dr*d.peak};
    if(baseline)parameters.reference={...baseline.options,peakM:baseline.data.peak*baseline.data.dr};
    openNotebook({title:example?'双目标实验 · 间距 '+example.sep+' cm':'距离谱 · '+(state.settings.fftStart?'采样从第 '+state.settings.fftStart+' 点开始':'合成示例'),
      parameters,lesson:'./lessons/fmcw.html#lab',summary:(baseline?'基准 A · '+describe(baseline)+'\n当前 B · ':'')+describe(current)+'。理想分辨率 '+cm(d.nominal)+'。'});
  }
  return {paint,show,controls,reset,setScenario,note,isCourse:()=>!!example,
    invalid(){current=null;$('fftPin').disabled=true;display()}};
}
