import {collectFrames,sequenceCSV} from './flow-series.mjs';
import {sendRadarFile} from './import-bridge.mjs?v=3';

const $=id=>document.getElementById(id);
const keys=['dc','removeMean','mti','fastWindow','slowWindow','method','factor','percentile','train','guard','pfa'];
export function seriesPanel({change,download,demo,tell}){
  const pos=$('framePos'),status=$('seriesStatus'),view=$('viewSequence');
  let source=null,revision=0,last='',out=null,timer;
  function reset(sequence){
    clearTimeout(timer);revision++;source=sequence;last='';out=null;
    $('sequenceBar').hidden=!source;
    $('sequenceDemo').hidden=!!source;
    if(!source)return;
    pos.min=0;pos.max=sequence.ids.length-1;pos.value=0;
    $('seriesPoints').hidden=sequence.rx!==4;
    $('sequenceHeads').textContent=sequence.sim?'多帧仿真':'本地序列';
    $('seqLayout').textContent=sequence.rx===1?'单通道仅输出距离和径向速度。三维定位需要阵列相位。':
      '每帧保留最多 128 个强峰。无有效点的帧不写入点云，其他帧号保持原样。';
    label();
  }
  function label(){
    const i=+pos.value;
    $('seqIndex').textContent=(i+1)+' / '+source.ids.length;
    $('seqId').textContent='帧号 '+source.ids[i];
    $('frameBack').disabled=!i;$('frameAhead').disabled=i===source.ids.length-1;
    pos.setAttribute('aria-valuetext',$('seqId').textContent);
  }
  function seek(i){
    if(!source||i<0||i>=source.ids.length)return;
    pos.value=i;change(source.read(i),source.ids[i]);label();
  }
  pos.oninput=()=>seek(+pos.value);
  $('frameBack').onclick=()=>seek(+pos.value-1);
  $('frameAhead').onclick=()=>seek(+pos.value+1);
  $('sequenceDemo').onclick=demo;
  $('seriesPeaks').onclick=()=>{if(out)download(out.peaks,out.prefix+'-detections.csv')};
  $('seriesPoints').onclick=()=>{if(out)download(out.cloud,out.prefix+'-cloud.csv')};
  view.onclick=()=>{
    if(!out||!out.valid)return;
    const file=new File([out.cloud],out.prefix+'-cloud.csv',{type:'text/csv'});
    sendRadarFile('../',file,out.valid>1?'track':'cluster',tell,{frame:source.ids[+pos.value]});
  };
  function sync(state){
    if(!source)return;
    const opts=Object.fromEntries(keys.map(k=>[k,state[k]]));
    const key=JSON.stringify(opts);
    if(key===last)return;
    clearTimeout(timer);
    const id=++revision,c=state.cfg,seq=source,stale=()=>revision!==id;
    out=null;last=key;
    view.disabled=$('seriesPeaks').disabled=$('seriesPoints').disabled=true;
    view.hidden=seq.rx!==4;view.textContent='查看整段轨迹 ↗';
    const total=seq.ids.length;
    const progress=k=>{if(!stale())status.textContent='整段计算中　'+k+' / '+total+' 帧'};
    progress(0);
    timer=setTimeout(async()=>{
      try{
        const rows=await collectFrames(seq,c,opts,progress,stale);
        if(!rows||stale())return;
        const usable=h=>Number.isFinite(h.x);
        const valid=rows.filter(r=>r.hits.some(usable)).length;
        const count=rows.reduce((n,r)=>n+r.hits.length,0);
        const points=rows.reduce((n,r)=>n+r.hits.filter(usable).length,0);
        const dropped=rows.filter(r=>r.total>r.hits.length).length;
        const gaps=seq.ids.at(-1)-seq.ids[0]-(total-1);
        out={valid,prefix:seq.sim?'sim-sequence':'local-sequence',cloud:sequenceCSV(rows,true,seq.sim),peaks:sequenceCSV(rows,false,seq.sim)};
        status.textContent='整段 '+total+' 帧 · '+count+' 个检测峰'+(seq.rx===4?' · '+points+' 个有效点':'')+
          (gaps?' · 缺 '+gaps+' 个帧号':'')+(dropped?' · '+dropped+' 帧超过峰数上限':'')+
          (seq.rx===4&&valid<total?' · '+(total-valid)+' 帧无坐标':'');
        $('seriesPeaks').disabled=!count;$('seriesPoints').disabled=!points;
        view.hidden=seq.rx!==4||!valid;view.disabled=!valid;
        if(valid===1)view.textContent='仅一帧有点，查看聚类 ↗';
      }catch(e){if(!stale()){last='';status.textContent='整段计算未完成。'+e.message}}
    },120);
  }
  return {reset,sync};
}
