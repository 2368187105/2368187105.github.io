export const STORAGE_KEY = 'radarlab-pro-v1';
const isObject = x => x && typeof x === 'object' && !Array.isArray(x);
const cleanMap = (x, type) => Object.fromEntries(Object.entries(isObject(x) ? x : {}).filter(([k,v]) => !['__proto__','constructor','prototype'].includes(k) && typeof v === type));
export function normalize(x) {
  if (!isObject(x)) throw new Error('备份必须是 JSON 对象');
  return {read:cleanMap(x.read,'boolean'),steps:cleanMap(x.steps,'boolean'),favorites:cleanMap(x.favorites,'boolean'),notes:cleanMap(x.notes,'string'),
    custom:Array.isArray(x.custom)?x.custom.filter(p=>isObject(p)&&typeof p.id==='string'&&p.id.startsWith('custom-')&&typeof p.title==='string'&&p.title.trim()).map(p=>({id:p.id,title:p.title.slice(0,500),paper:safeURL(p.paper),area:String(p.area||'个人论文').slice(0,100)})):[],
    experiments:Array.isArray(x.experiments)?x.experiments.filter(e=>isObject(e)&&typeof e.id==='string'&&typeof e.title==='string').map(e=>({id:e.id,title:e.title.slice(0,500),paper:String(e.paper||'').slice(0,500),parameters:String(e.parameters||'{}').slice(0,50000),configuration:String(e.configuration||'').slice(0,50000),software:String(e.software||'').slice(0,5000),results:String(e.results||'').slice(0,50000),updated:String(e.updated||''),files:Array.isArray(e.files)?e.files.filter(f=>isObject(f)&&typeof f.id==='string'&&typeof f.name==='string').map(f=>({id:f.id,name:f.name.slice(0,500),size:Number(f.size)||0})):[]})):[]};
}
export function safeURL(value) { try {const u=new URL(value);return u.protocol==='https:'?u.href:'';}catch{return '';}}
export function createStore(storage, onError=()=>{}) {
  let state;
  try {state=normalize(JSON.parse(storage.getItem(STORAGE_KEY)||'{}'));}catch {state=normalize({});onError('本地记录无法读取，未覆盖原始数据。请检查浏览器存储或先导出备份。');}
  return {get:()=>structuredClone(state), update(fn) {
    const next=structuredClone(state);fn(next);const validated=normalize(next);
    try {storage.setItem(STORAGE_KEY,JSON.stringify(validated));state=validated;return true;}catch {onError('保存失败：浏览器存储不可用或空间不足。本次修改未保存，请导出备份后重试。');return false;}
  }};
}
