import {defaultConfig,validateConfig} from './rd-core.mjs?v=2';
import {parseText,parseBin,hitsCSV} from './flow-io.mjs';
import {transform,detect} from './flow-core.mjs?v=2';

const maxFrames=256,maxRows=524288;
const finiteDecimal=s=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)&&Number.isFinite(+s);
const cap=()=>Error('每次最多处理 256 帧，请按完整帧分段。');
export function binaryFrames(size,c,rx){
  validateConfig(c);
  if(![1,4].includes(rx))throw Error('请先选择 1 或 4 个接收通道。');
  const bytes=c.n*c.m*rx*4;
  if(!Number.isSafeInteger(size)||size<bytes||size%bytes)
    throw Error('每帧需 '+bytes+' 字节，文件含 '+size+' 字节。请检查帧头、截断、通道与采样参数。');
  if(size>33554432)throw Error('文件超过 32 MB，请先按帧拆分。');
  if(size/bytes>maxFrames)throw cap();
  return {bytes,frames:size/bytes};
}
export function binarySeries(buffer,c,rx){
  const {bytes,frames}=binaryFrames(buffer.byteLength,c,rx);
  return {ids:Array.from({length:frames},(_,i)=>i),rx,read(i){
    if(!Number.isInteger(i)||i<0||i>=frames)throw Error('帧号超出文件范围。');
    return parseBin(buffer.slice(i*bytes,(i+1)*bytes),c,rx);
  }};
}

// Scan once, retaining only frame boundaries. A skipped frame ID remains a
// gap, and each chirp and sample index must reset at the right boundary.
function scan(text){
  const header=/^([^\n\r]+)(?:\r\n?|\n)/.exec(text);
  const names=header?.[1].split(',').map(k=>k.trim().toLowerCase()).join(',');
  const rx=names==='frame,chirp,sample,i,q'?1:names==='frame,chirp,sample,i0,q0,i1,q1,i2,q2,i3,q3'?4:0;
  if(!rx)throw Error('多帧 CSV 需要 frame,chirp,sample 加 I,Q 或 I0,Q0 至 I3,Q3。');
  const bounds=[];
  let n,m,base,rows=0,id=-1,last,chirps=0,samples=0;
  function endChirp(){
    n??=samples;
    if(n!==samples)throw Error('帧 '+id+' 的 chirp '+last+' 含 '+samples+' 点，应有 '+n+' 点。请核对缺行或截断。');
    samples=0;
  }
  function endFrame(){
    endChirp();m??=chirps;
    if(m!==chirps)throw Error('帧 '+id+' 含 '+chirps+' 条 chirp，其他帧有 '+m+' 条。请检查是否截断。');
    chirps=0;
  }
  const line=/([^\r\n]*)(?:\r\n?|\n|$)/gy;
  line.lastIndex=header[0].length;
  while(line.lastIndex<text.length){
    const at=line.lastIndex,values=line.exec(text)[1];
    if(++rows>maxRows)throw Error('多帧 CSV 超过 524288 行，请按帧拆分。');
    const where='第 '+(rows+1)+' 行';
    if(values.length>4096)throw Error(where+'过长，请检查换行。');
    const row=values.split(',').map(v=>v.trim());
    if(row.length!==3+rx*2||!row.slice(0,3).every(s=>/^\d+$/.test(s)&&Number.isSafeInteger(+s))||!row.slice(3).every(finiteDecimal))
      throw Error(where+'需要非负整数帧号、chirp、sample 以及完整的 I/Q 数值。');
    const f=+row[0],c=+row[1],j=+row[2];
    base??=c;
    if(f!==id){
      if(f<id)throw Error(where+'帧号倒退或重复，请按采集顺序排列。');
      if(id!==-1)endFrame();
      if(bounds.length===maxFrames)throw cap();
      id=f;bounds.push({id,at});last=undefined;
    }
    if(c!==last){
      if(last!==undefined)endChirp();
      if(base>1||c!==base+chirps)throw Error(where+'的 chirp 编号不连续，每帧应从 0 或 1 重新开始。');
      last=c;chirps++;
    }
    if(j!==base+samples)throw Error(where+'的 sample 编号不连续，起点应与 chirp 相同。');
    samples++;
  }
  if(!rows)throw Error('没有 I/Q 数据行。');
  endFrame();
  validateConfig({...defaultConfig,n,m,pri:Math.max(defaultConfig.pri,n/defaultConfig.fs)});
  return {bounds,rx,n,m,rows,header:header[1].slice(header[1].indexOf(',')+1)};
}
export function inspectSeries(input){
  const {bounds,rx,n,m,rows}=scan(input.trim()),frames=bounds.length;
  return {kind:'series',title:rx+' 通道 · 带帧号的 I/Q 采样',n,m,rx,rows,frames,
    detail:frames+' 帧，每帧 '+m+' 条 chirp × '+n+' 点。保留原帧号，请核对采集参数。'};
}
export function textSeries(input,c){
  const text=input.trim(),{bounds,rx,n,m,header}=scan(text);
  validateConfig(c);
  if(n!==c.n||m!==c.m)throw Error('文件索引与采集参数不符。');
  return {ids:bounds.map(b=>b.id),rx,read(i){
    if(!bounds[i])throw Error('找不到指定帧。');
    const body=text.slice(bounds[i].at,bounds[i+1]?.at).trimEnd().replace(/^[^\r\n,]*,/gm,'');
    return parseText(header+'\n'+body,c);
  }};
}

export function analyzeFrame(channels,c,settings){
  const d=transform(channels,c,!!settings.dc,settings);
  return detect(d,settings);
}
export async function collectFrames(series,c,settings,notify=()=>{},cancelled=()=>false){
  const rows=[],opts={...settings};
  let checkpoint=performance.now();
  for(let i=0;i<series.ids.length;i++){
    if(cancelled())return null;
    const {hits,total}=analyzeFrame(series.read(i),c,opts);
    rows.push({frame:series.ids[i],hits,total});
    if(performance.now()-checkpoint>18){
      notify(i+1);
      await new Promise(resolve=>setTimeout(resolve,0));
      checkpoint=performance.now();
    }
  }
  return cancelled()?null:rows;
}
export function sequenceCSV(rows,cloud,sim=false){
  const csv=[cloud?'frame,x,y,z,range_m,speed_m_s,snr_dB':'frame,'+hitsCSV([]).trim()];
  if(sim)csv[0]+=',simulated';
  for(const {frame,hits} of rows){
    const lines=cloud?hits.filter(h=>[h.x,h.y,h.z].every(Number.isFinite)).map(h=>[h.x,h.y,h.z,h.range,h.speed,h.snr].join(','))
      :hitsCSV(hits).trimEnd().split('\n').slice(1);
    for(const l of lines)csv.push(frame+','+l+(sim?',1':''));
  }
  return csv.join('\n')+'\n';
}
