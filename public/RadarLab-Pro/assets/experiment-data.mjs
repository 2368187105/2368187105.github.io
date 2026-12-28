export function parseTable(text,name,limit=5000){
 let rows;
 if(/\.json$/i.test(name)){const value=JSON.parse(text);rows=Array.isArray(value)?value:value.rows;if(!Array.isArray(rows)||!rows.every(r=>r&&typeof r==='object'&&!Array.isArray(r)))throw Error('JSON 须为对象数组或 {rows:[…]}');}
 else if(/\.csv$/i.test(name)){const records=[];let row=[],field='',quoted=false;text=text.replace(/^\uFEFF/,'');for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(field);field='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(x=>x.trim()))records.push(row);row=[];field='';}else field+=c;}if(quoted)throw Error('CSV 引号未闭合');row.push(field);if(row.some(x=>x.trim()))records.push(row);const headers=records.shift()?.map(x=>x.trim());if(!headers?.length||new Set(headers).size!==headers.length)throw Error('CSV 列名须唯一');rows=records.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]??''])));}
 else throw Error('仅支持 CSV 或 JSON 表格预览');
 if(!rows.length)throw Error('文件没有数据行');const columns=[...new Set(rows.slice(0,limit).flatMap(Object.keys))];if(columns.length>100)throw Error('最多支持 100 列');return {rows:rows.slice(0,limit),columns,total:rows.length};
}
export function numeric(value){return (typeof value==='number'||typeof value==='string'&&value.trim()!=='')&&Number.isFinite(Number(value));}
export function numericColumns(table){return table.columns.filter(c=>table.rows.some(r=>numeric(r[c])));}
export function curvePoints(table,x,y){return table.rows.filter(r=>numeric(r[x])&&numeric(r[y])).map(r=>[Number(r[x]),Number(r[y])]);}
