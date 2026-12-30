import {parseConfig,evaluateConfig} from './bench-data.mjs?v=7';
import {validateConfig} from './rd-core.mjs?v=2';

const configName=/\.(cfg|json)$/i;
const sampleName=/\.(csv|txt|tsv|bin|adc|dat|raw)$/i;

// Check the two-cloud case first in the caller. A JSON + CSV pair can be two clouds.
export function isConfigPair(files){
  if(files?.length!==2)return false;
  const a=files[0]?.name,b=files[1]?.name;
  return (configName.test(a)&&sampleName.test(b))||(configName.test(b)&&sampleName.test(a));
}

function readReport(text){
  let p;
  try{p=JSON.parse(text)}catch{throw Error('JSON 格式有误，请重新导出处理参数。')}
  const fields=['samples','chirps','fs_Msps','slope_MHz_us','fc_GHz','pri_us','rx'];
  if(!p||typeof p!=='object'||Array.isArray(p)||'rows' in p||'points' in p||
     fields.some(k=>!Number.isFinite(p[k]))||('tx' in p&&p.tx!==1&&!(p.source==='bench-config'&&[2,3].includes(p.tx))))
    throw Error('请使用本站处理页导出的「处理参数 JSON」，采样和点云 JSON 不能用作配置。');
  if(!Number.isInteger(p.rx)||p.rx<1||p.rx>4)throw Error('接收通道数 rx 应为 1 至 4 的整数。');
  // Keep the processing controls independent of the report's window and CFAR settings.
  const cfg={n:p.samples,m:p.chirps,fs:p.fs_Msps,slope:p.slope_MHz_us,fc:p.fc_GHz,pri:p.pri_us};
  if(p.source==='bench-config')return {cfg,rx:p.rx,tx:p.tx||1,source:'来自参数对比 · 当前方案。'+(p.tx>1?p.tx+' TX，请确认已按同一发射通道拆分。':'')};
  return {cfg,rx:p.rx,tx:1,source:'本站处理参数 JSON，仅预填采集参数。'};
}

function readTI(text){
  const p=parseConfig(text);
  const {slope}=evaluateConfig(p);
  // interval already spans one TDM loop. Each TX contributes one chirp per loop.
  const cfg={n:p.samples,m:p.chirps,fs:p.fs,slope,fc:p.ghz,pri:p.interval};
  const source=p.tx>1
    ?'TI 普通帧，'+p.tx+' TX 均匀 TDM。PRI 按同一 TX 计算。请确认已拆出同一 TX 的采样，不能直接读取打包数据。'
    :'TI 普通帧，单 TX。';
  return {cfg,rx:p.rx,tx:p.tx,source};
}

export async function readFrameConfig(file){
  if(!configName.test(file?.name))throw Error('请选择 TI .cfg 或本站处理参数 JSON 文件。');
  if(!Number.isSafeInteger(file.size)||file.size<=0)throw Error('配置文件为空或无效。');
  if(file.size>256*1024)throw Error('配置文件不能超过 256 KB。');
  let text;
  try{text=(await file.text()).trim()}catch{throw Error('无法读取配置文件，请重新选择。')}
  if(!text||text.includes('\0'))throw Error('配置文件应包含有效文本。');
  const result=/\.cfg$/i.test(file.name)?readTI(text):readReport(text);
  validateConfig(result.cfg);
  if(result.rx===2||result.rx===3)
    result.source+='配置含 '+result.rx+' RX，请先拆分并选取一个接收通道。';
  return result;
}
