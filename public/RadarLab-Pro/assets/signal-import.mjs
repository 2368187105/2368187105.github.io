// Parse sampled signals independently of the smaller attachment preview table.
export const maxSamples=65536;
const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const numeric=v=>typeof v==='number'?Number.isFinite(v):typeof v==='string'&&number.test(v.trim())&&Number.isFinite(+v);
const token=s=>s.trim().toLowerCase().replace(/[\s._/-]+/g,'').replace(/[\[(（].*$/,'');
function splitRow(s,sep){
  if(!sep)return s.trim().split(/\s+/);
  if(!s.includes('"'))return s.split(sep).map(v=>v.trim());
  let field='',quoted=false;
  const cols=[];
  for(let i=0;i<s.length;i++){
    if(s[i]==='"'){
      if(quoted&&s[i+1]==='"'){field+='"';i++}
      else quoted=!quoted;
    }else if(s[i]===sep&&!quoted){cols.push(field.trim());field=''}
    else field+=s[i];
  }
  if(quoted)throw Error('引号未闭合，请检查表格。');
  cols.push(field.trim());return cols;
}

function jsonRows(text){
  let value;
  try{value=JSON.parse(text)}catch{throw Error('JSON 语法有误，请检查括号、引号和逗号。')}
  const rows=Array.isArray(value)?value:value?.rows??value?.samples;
  if(!Array.isArray(rows)||!rows.length)throw Error('请提供 JSON 数组，或包含 rows / samples 的对象。');
  if(rows.length>250000)throw Error('JSON 超过 25 万行，请先分段。');
  const first=rows[0];
  if(Array.isArray(first))return {rows,head:[]};
  if(first&&typeof first==='object'){
    const head=Object.keys(first);
    if(head.length>128||head.length*rows.length>2000000)throw Error('表格过大，请只导出需要的通道。');
    return {head,rows:rows.map(r=>head.map(k=>r?.[k]))};
  }
  return {rows:rows.map(v=>[v]),head:[]};
}

function delimited(text){
  if(text.includes('\0'))throw Error('无法按文本解析。二进制 ADC 请使用 .bin、.raw、.dat 或 .adc。');
  const lines=text.split(/\r\n?|\n/,250003);
  if(lines.length>250002)throw Error('文本超过 25 万行，请先分段。');
  const rows=[];
  let sep,head=[],lineNumber=0,cells=0;
  for(let line of lines){
    lineNumber++;line=line.trim();
    if(!line||/^(#|%|\/\/)/.test(line))continue;
    if(!rows.length&&/^sep=[,;\t]$/i.test(line)){sep=line.at(-1);continue}
    if(!rows.length&&/^[^,;\t]+[:=]\s*[^,;\t]+$/.test(line))continue;
    if(sep===undefined)sep=['\t',';',',','，'].find(s=>line.includes(s))||'';
    if(line.length>1500000)throw Error('单行过长，请将采样点按行保存。');
    const fields=splitRow(line,sep);
    if(!head.length&&!rows.length&&fields.every(x=>!numeric(x))&&fields.some(v=>/[a-z\u4e00-\u9fff]/i.test(v))){
      head=fields;continue;
    }
    cells+=fields.length;
    if(cells>2000000)throw Error('表格过大，请只导出需要的通道。');
    if(fields.length!==(head.length||rows[0]?.length||fields.length))throw Error(`第 ${lineNumber} 行列数不一致，请检查分隔符或缺失值。`);
    rows.push(fields);
  }
  if(rows.length>250000)throw Error('文本超过 25 万行，请先分段。');
  if(rows.length===1&&!head.length&&rows[0].length>=8){
    if(rows[0].length>250000)throw Error('单行最多 25 万个采样点。');
    return {head,rows:rows[0].map(v=>[v])};
  }
  return {head,rows};
}

export function parseSignalText(text,name){
  text=text.replace(/^\uFEFF/,'');
  const {rows,head}= /\.json$/i.test(name)?jsonRows(text):delimited(text);
  if(!rows.length)throw Error('没有找到数据行，支持带表头或无表头的采样数据。');
  const width=rows[0].length;
  if(!width||width>128||rows.some(row=>!Array.isArray(row)||row.length!==width))throw Error('每行需包含相同数量的列，最多 128 列。');
  const headers=Array.from({length:width},(_,k)=>head[k]||'第 '+(k+1)+' 列');
  const keys=headers.map(token);
  if(['x','y','z'].every(key=>keys.includes(key)))throw Object.assign(Error('识别到 XYZ 点云。'),{code:'XYZ'});
  if(keys.includes('relativedb')&&keys.includes('bin'))throw Error('当前文件是已导出的频谱。请导入 FFT 之前的时域信号。');
  const q=keys.findIndex(x=>/^(q|adcq|qdata|qvalue|imag|imaginary|quadrature|虚部|q路|q通道)$/.test(x));
  let i=keys.findIndex(x=>/^(i|real|inphase|adci|idata|ivalue|实部|i路|i通道)$/.test(x));
  if(i<0)i=keys.findIndex(x=>/^(adc|adcdata|adcvalue|value|signal|amplitude|voltage|电压|信号|采样值|幅值)$/.test(x));
  const candidates=keys.map((_,k)=>k).filter(k=>k!==q&&!/^(time|timestamp|time[mun]?s|t|index|序号|时间|采样序号|frame|sampleindex|sampleid|n)$/.test(keys[k]));
  if(i<0&&candidates.length===1)i=candidates[0];
  if(i<0&&width===1&&q<0)i=0;
  return {rows,headers,i,q};
}

export function readColumns(table,i,q,start,count){
  if(i<0||i>=table.headers.length)throw Error('请对照下方数据预览，选择实数或 I 信号列。');
  if(i===q)throw Error('I 和 Q 需要选择不同的列。');
  return table.rows.slice(start,start+count).map((row,j)=>{
    if(!numeric(row[i])||q>=0&&!numeric(row[q]))throw Error(`第 ${j+start+1} 个采样存在空值或非数值，请检查列或调整起点。`);
    return [+row[i],q>=0?+row[q]:0];
  });
}

export function decodeText(bytes){
  const a=new Uint8Array(bytes);
  if(a[0]===255&&a[1]===254)return new TextDecoder('utf-16le').decode(a);
  if(a[0]===254&&a[1]===255)return new TextDecoder('utf-16be').decode(a);
  try{return new TextDecoder('utf-8',{fatal:true}).decode(a)}
  catch{return new TextDecoder('gb18030').decode(a)}
}

export function rejectPackets(bytes){
  const a=new Uint8Array(bytes),magic=[2,1,4,3,6,5,8,7];
  for(let i=0;i+40<=a.length;i++){
    if(a[i]===2&&magic.every((v,k)=>a[i+k]===v)){
      throw Error('检测到 TI 串口帧头。该文件含协议数据，请先解帧。距离谱可读连续 ADC 样本，点云 CSV 请用「三维点云」。');
    }
  }
}
export function binaryLayout(mode,bytes,offset,stride,channel){
  const size=mode==='real'?2:4;
  if(!Number.isSafeInteger(offset)||offset<0||offset>=bytes)throw Error('文件头字节数应为小于文件大小的非负整数。');
  if(!Number.isInteger(stride)||stride<1||stride>32||!Number.isInteger(channel)||channel<1||channel>stride)throw Error('请检查通道数（1–32）和通道编号（从 1 开始）。');
  const block=size*stride;
  if((bytes-offset)%block)throw Error('剩余字节数不能整除每组采样大小，请检查格式、文件头和通道数。');
  return {total:(bytes-offset)/block,block,size,channel,offset,mode};
}
export function unpack(bytes,layout,little=true){
  const {block,channel,size,mode}=layout,view=new DataView(bytes);
  return Array.from({length:bytes.byteLength/block},(_,j)=>{
    const k=j*block+(channel-1)*size;
    const a=view.getInt16(k,little),b=size===4?view.getInt16(k+2,little):0;
    return mode==='qi'?[b,a]:[a,b];
  });
}
