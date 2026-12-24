// One frame in chirp / sample / receiver / I,Q order on disk.
// In memory each receiver has its own interleaved I,Q sequence.
import {defaultConfig,validateConfig,parseIQ,iqCSV} from './rd-core.mjs?v=2';

const four='I0,Q0,I1,Q1,I2,Q2,I3,Q3';
const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/;
const splitLines=/\r\n?|\n/;
const columns=line=>line.split(',').map(s=>s.trim());
const allocate=(count,rx)=>Array.from({length:rx},()=>new Float64Array(2*count));
const number=v=>Object.is(v,-0)?'-0':String(v);

export function parseText(text,c=defaultConfig){
  validateConfig(c);
  if(typeof text!=='string'||!text.trim())throw Error('请提供一帧复数 I、Q 采样文本。');
  const body=text.trim(), first=body.split(splitLines,1)[0];
  const header=columns(first).join(',').toLowerCase();
  const indexed=header==='chirp,sample,'+four.toLowerCase();
  if(!indexed&&header!==four.toLowerCase()){
    const names=header.split(/[,\s]+/);
    if(['x','y','z'].every(k=>names.includes(k)))
      throw Error('这是点云数据，请到“三维点云”打开。此处需要原始 I、Q 样本。');
    if(names.length>=8||names.some(k=>/^[iq]\d+$/.test(k)))
      throw Error('四通道 CSV 必须使用表头 '+four+'，可在最前面加 chirp,sample。请按通道编号交替排列 I、Q。');
    return [parseIQ(body,c)];
  }
  const rows=body.split(splitLines), count=c.n*c.m, offset=indexed?2:0;
  if(rows.length-1!==count)
    throw Error('四通道需要 '+c.m+' 条 chirp × '+c.n+' 点，共 '+count+' 行样本，当前有 '+(rows.length-1)+' 行。');
  const channels=allocate(count,4);
  let base;
  for(let k=0;k<count;k++){
    const row=columns(rows[k+1]), where='第 '+(k+2)+' 行';
    if(row.length!==offset+8)throw Error(where+'需要 '+(offset+8)+' 列，请检查分隔符、缺列或空行。');
    if(indexed){
      if(!k)base=Number(row[0]);
      if((base!==0&&base!==1)||!/^\d+$/.test(row[0])||!/^\d+$/.test(row[1])||
         Number(row[0])!==base+Math.floor(k/c.n)||Number(row[1])!==base+k%c.n)
        throw Error(where+'索引不连续。chirp 与 sample 须同时从 0 或 1 开始，每条 chirp 重置 sample。');
    }
    for(let j=0;j<8;j++){
      const s=row[offset+j], v=Number(s);
      if(!decimal.test(s)||!Number.isFinite(v))
        throw Error(where+'的 '+(j%2?'Q':'I')+Math.floor(j/2)+' 必须为有限十进制数。');
      channels[j>>1][2*k+j%2]=v;
    }
  }
  return channels;
}

export function parseBin(buffer,c=defaultConfig,rx=1){
  validateConfig(c);
  if(rx!==1&&rx!==4)throw Error('BIN 接收通道数只支持 1 或 4。');
  if(!(buffer instanceof ArrayBuffer))throw Error('请传入一个完整的 BIN 文件缓冲区（ArrayBuffer）。');
  const count=c.n*c.m, bytes=count*rx*4;
  if(buffer.byteLength!==bytes)
    throw Error(rx+' 通道应有 '+bytes+' 字节，当前有 '+buffer.byteLength+' 字节。请检查采样参数、通道数，以及文件是否为无头单帧小端 int16 I/Q。');
  const view=new DataView(buffer), channels=allocate(count,rx);
  for(let k=0,p=0;k<count;k++)for(const iq of channels){
    iq[2*k]=view.getInt16(p,true);
    iq[2*k+1]=view.getInt16(p+2,true);
    p+=4;
  }
  return channels;
}

export function frameCSV(channels,c=defaultConfig){
  validateConfig(c);
  if(!Array.isArray(channels)||![1,4].includes(channels.length))
    throw Error('导出一帧需要 1 或 4 个接收通道。');
  const count=c.n*c.m;
  for(const [r,iq] of channels.entries()){
    if((!Array.isArray(iq)&&!ArrayBuffer.isView(iq))||iq.length!==2*count)
      throw Error('通道 '+r+' 需要 '+count+' 个 I、Q 交替排列的复数样本。');
  }
  if(channels.length===1)return iqCSV(channels[0],c);
  const rows=['chirp,sample,'+four];
  for(let k=0;k<count;k++){
    const row=[Math.floor(k/c.n),k%c.n];
    for(let r=0;r<4;r++){
      const iq=channels[r], i=iq[2*k], q=iq[2*k+1];
      if(!Number.isFinite(i)||!Number.isFinite(q))
        throw Error('通道 '+r+' 第 '+(k+1)+' 个样本的 I、Q 必须为有限数值。');
      row.push(number(i),number(q));
    }
    rows.push(row.join(','));
  }
  return rows.join('\n')+'\n';
}

function checkHits(hits){
  if(!Array.isArray(hits))throw Error('请提供检测目标列表。');
}
function checkMetrics(h,k){
  if(!h||![h.range,h.speed,h.snr].every(Number.isFinite)||h.range<0)
    throw Error('第 '+(k+1)+' 个目标的距离、速度或信噪比无效。');
}

export function hitsCSV(hits){
  checkHits(hits);
  const rows=['doppler_bin,range_bin,range_m,speed_m_s,power_dB,threshold_dB,snr_dB,x_m,y_m,z_m,az_deg,el_deg'];
  for(const [k,h] of hits.entries()){
    checkMetrics(h,k);
    if(![h.i,h.j].every(i=>Number.isSafeInteger(i)&&i>=0)||![h.db,h.threshold].every(Number.isFinite))
      throw Error('第 '+(k+1)+' 个目标的网格编号、功率或门限无效。');
    const spatial=[h.x,h.y,h.z,h.az,h.el];
    const absent=spatial.every(v=>v==null);
    if(!absent&&!spatial.every(Number.isFinite))
      throw Error('第 '+(k+1)+' 个目标的坐标和角度必须同时给出或全部留空。');
    const values=[h.i,h.j,h.range,h.speed,h.db,h.threshold,h.snr].map(number);
    rows.push(values.concat(absent?Array(5).fill(''):spatial.map(number)).join(','));
  }
  return rows.join('\n')+'\n';
}

export function cloudCSV(hits){
  checkHits(hits);
  const rows=['frame,x,y,z,range_m,speed_m_s,snr_dB'];
  for(const [k,h] of hits.entries()){
    if(!h||![h.x,h.y,h.z].every(Number.isFinite))continue;
    checkMetrics(h,k);
    rows.push([0,h.x,h.y,h.z,h.range,h.speed,h.snr].map(number).join(','));
  }
  return rows.join('\n')+'\n';
}

