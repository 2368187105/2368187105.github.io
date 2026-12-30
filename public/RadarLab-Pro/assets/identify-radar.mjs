import {decodeText, parseSignalText} from './signal-import.mjs?v=4';

const unknown=detail=>({kind:'unknown',title:'暂时无法导入',detail});
const cloud=()=>({kind:'cloud',title:'XYZ 三维点云',detail:'可查看空间分布、逐帧点数和帧号连续性。'});
const signal=detail=>({kind:'signal',title:'时域采样',detail});
const hasXYZ=names=>['x','y','z'].every(k=>names.includes(k));
const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/;
const numeric=v=>typeof v==='number'?Number.isFinite(v):typeof v==='string'&&decimal.test(v.trim())&&Number.isFinite(+v);
const lineBreak=/\r\n?|\n/;
const four='i0,q0,i1,q1,i2,q2,i3,q3';
const normalize=s=>s.trim().replace(/^"|"$/g,'').trim().toLowerCase();

function processed(names){
  const keys=new Set(names.map(k=>k.replace(/[\s_\-]+/g,'')));
  if(keys.has('点云文件')||keys.has('点数')&&['采集标识','原始帧号','有效帧','帧号'].some(k=>keys.has(k)))
    return unknown('这是点云索引或逐帧统计表。请打开含 x、y、z 坐标的原始点云文件。');
  if(keys.has('dopplerbin')||keys.has('thresholddb')||keys.has('snrdb')&&keys.has('rangem'))
    return unknown('这是检测表或门限结果。请改用原始 I/Q 采样，或导出含 x、y、z 的点云。');
  if(['relativedb','relativepowerdb','powerdb','rangebin','beathz','rangem','frequencyhz','freqhz'].some(k=>keys.has(k)))
    return unknown('这是已处理的距离或频谱结果。请导入 FFT 之前的时域采样。');
}

// Verify all chirp/sample pairs before suggesting the two dimensions.
// The same row count can describe several different acquisition layouts.
function inspectIQ(text,rx,indexed,separator){
  const lines=text.trim().split(lineBreak,262146), rows=lines.length-1;
  if(!rows)return unknown('仅有 I/Q 表头，请补充采样数据。');
  if(rows>262144)return unknown('超出单帧 262144 行上限，请按帧拆分。');
  const offset=indexed?2:0;
  let base, n, chirp, len=0, m=1;
  for(let l=1;l<=rows;l++){
    const line=lines[l].trim();
    if(line.length>4096)return unknown('第 '+(l+1)+' 行过长，请检查分隔符。');
    const row=line.split(separator).map(v=>v.trim());
    if(row.length!==offset+2*rx || !row.slice(offset).every(numeric))
      return unknown('第 '+(l+1)+' 行采样有误，请核对列数、空值和 I/Q 数值。');
    if(!indexed)continue;
    const c=+row[0], sample=+row[1];
    if(l===1)base=chirp=c;
    const error=()=>unknown('第 '+(l+1)+' 行索引不连续。chirp 和 sample 需同时从 0 或 1 开始，每条 chirp 重置 sample。');
    if((base!==0&&base!==1)||!/^\d+$/.test(row[0])||!/^\d+$/.test(row[1]))return error();
    if(c!==chirp){
      if(c!==chirp+1)return error();
      if(n===undefined)n=len;
      if(n!==len)return error();
      len=0; chirp=c; m++;
    }
    if(sample!==base+len||len===n)return error();
    len++;
  }
  if(n!==undefined&&n!==len)return unknown('最后一条 chirp 有 '+len+' 点，前面每条有 '+n+' 点。请检查采样是否截断。');
  if(!indexed&&rx===1&&rows<256)
    return {...signal('仅有 '+rows+' 个复数样本，可选择一段连续采样查看距离谱。'),rows,rx};
  const frame={kind:'frame',title:rx+' 通道 I/Q 采样',rows,rx};
  if(!indexed)return {...frame,detail:'共 '+rows+' 行，缺少索引，请按采集设置填写每条点数和 chirp 数。'};
  n??=len;
  const ok=n>=32&&n<=1024&&!(n&(n-1))&&m>=8&&m<=256&&!(m&(m-1));
  return {...frame,n,m,detail:m+' 条 chirp × '+n+' 点。'+(ok?'请核对采样率、斜率、PRI 和载频。':'本页要求每条 32–1024 点、8–256 条 chirp，二者均为 2 的幂。')};
}

function inspectSignal(text,name){
  const {headers,rows,i,q}=parseSignalText(text,name);
  const derived=processed(headers.map(normalize));
  if(derived)return derived;
  const valid=rows.some(row=>i<0?row.some(numeric):numeric(row[i])&&(q<0||numeric(row[q])));
  if(!valid)return unknown('未找到有效数值，请检查信号列、空值和分隔符。');
  return signal(i<0?'检测到多列数值，请先选择信号列，再查看距离谱。':'请核对信号列、采样率和调频斜率，再查看距离谱。');
}

function inspectJSON(text){
  let obj;
  try{obj=JSON.parse(text)}catch{return unknown('JSON 格式有误，请检查引号、括号和逗号。')}
  const records=Array.isArray(obj)?obj:obj?.rows??obj?.samples;
  if(!Array.isArray(records)||!records.length)return unknown('请提供非空数组或含 rows、samples 的 JSON 文件。');
  const first=records[0];
  if(first&&typeof first==='object'&&!Array.isArray(first)){
    const names=Object.keys(first).map(normalize);
    if(hasXYZ(names))return Array.isArray(obj)||Array.isArray(obj.rows)?cloud():unknown('XYZ 点云请保存为对象数组或使用 rows 字段。');
    const derived=processed(names);
    if(derived)return derived;
  }
  return inspectSignal(JSON.stringify(records.slice(0,64)),'sample.json');
}

export async function identifyRadar(file){
  if(!file?.size)return unknown('文件为空，请选择有数据的文件。');
  if(file.size>32*1024*1024)return unknown('文件超过 32 MB，请按帧分段后导入。');
  const ext=/\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  if(['bin','adc','raw','dat'].includes(ext))
    return {kind:'binary',title:'二进制数据',detail:'仅凭文件大小无法确定通道与采样格式，请核对采集布局。'};
  if(ext==='cfg')return {kind:'config',title:'雷达配置文件',detail:'可检查 TI 普通帧参数、时序和采样窗口。'};
  if(!['csv','txt','tsv','pcd','json'].includes(ext))return unknown('请选择 CSV、TXT、TSV、JSON、ASCII PCD、CFG 或二进制采样文件。');
  try{
    if(ext==='json')return inspectJSON(decodeText(await file.arrayBuffer()));
    const header=file.slice(0,65536);
    const head=decodeText(await header.arrayBuffer());
    if(ext==='pcd'){
      if(!/^DATA[ \t]+ascii[ \t]*$/im.test(head))return unknown('PCD 需要 DATA ascii 格式，请先转为 ASCII 点云。');
      const fields=/^FIELDS[ \t]+(.+)$/im.exec(head)?.[1].trim().toLowerCase().split(/\s+/)??[];
      return hasXYZ(fields)?cloud():unknown('PCD 的 FIELDS 中需要 x、y、z 三列。');
    }
    const partial=header.size<file.size;
    const boundary=Math.max(head.lastIndexOf('\n'),head.lastIndexOf('\r'));
    const prefix=(partial&&boundary>0?head.slice(0,boundary):head).trim();
    if(!prefix||prefix.includes('\0'))return unknown('未读到有效文本，请核对文件编码和采样格式。');
    const first=prefix.split(lineBreak,1)[0];
    if(/^frame,bin_spacing_m,rp_0,/i.test(first))
      return {kind:'signal',title:'TI 距离谱记录',detail:'已记录各距离单元的数值，可直接逐帧查看。'};
    const sep=first.includes(',')?',':/[ \t]+/;
    const fields=first.split(sep).map(normalize);
    if(hasXYZ(fields))return ext==='csv'&&sep===','?cloud():unknown('检测到 XYZ 点云，请保存为逗号分隔的 CSV 文件。');
    const derived=processed(fields);
    if(derived)return derived;
    const indexed=fields[0]==='chirp'&&fields[1]==='sample';
    const iq=fields.slice(indexed?2:0).join(',');
    if(iq==='i,q'||iq===four){
      if(first.includes('"')||iq===four&&sep!==',')
        return unknown('请移除 I/Q 列名的引号，四通道数据需要逗号分隔。');
      return inspectIQ(partial?decodeText(await file.arrayBuffer()):prefix,iq===four?4:1,indexed,sep);
    }
    if(indexed||fields.some(k=>/^[iq]\d+$/.test(k)))
      return unknown('请按 I,Q 或 I0,Q0,I1,Q1,I2,Q2,I3,Q3 排列采样列，可在开头加 chirp,sample。');
    // A pair of unlabelled columns can also be time and amplitude. Keep
    // the spectrum route, and let the user explicitly opt into I/Q.
    if(fields.length===2&&fields.every(numeric)){
      const body=partial?decodeText(await file.arrayBuffer()).trim():prefix;
      const lines=body.split(lineBreak,262145);
      if(lines.length>=256&&lines.length<=262144&&lines.every(line=>{
        const pair=line.trim().split(sep);
        return pair.length===2&&pair.every(numeric);
      })){
        return {kind:'signal',title:'两列无表头数据',rows:lines.length,rx:1,iqCandidate:true,
          detail:'共 '+lines.length+' 行。若为时间与幅度，请在距离谱中选择信号列。若为 I、Q 两路，请核对列顺序和采集参数。'};
      }
    }
    return inspectSignal(prefix,file.name);
  }catch(e){
    return unknown(e instanceof Error?e.message:'读取失败，请检查文件格式。');
  }
}
