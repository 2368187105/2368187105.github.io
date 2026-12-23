// The editor owns its draft. No sample, file, or experiment is persisted here.
let beginDraft;
export function bindNotebook(handler){
  beginDraft=handler;
}

export function openNotebook({title,parameters,summary,lesson}={}){
  try{
    if(!beginDraft)throw Error('实验工作簿还未就绪，请稍后再试。');
    if(typeof title!=='string'||!title.trim()||typeof summary!=='string')
      throw Error('请先完成分析，再将结果记到实验工作簿。');
    const json=JSON.stringify(parameters,null,2);
    if(!json?.startsWith('{'))throw Error('实验参数需要一组键值对。');
    // Use the lesson only as a local reading link, never as markup or a redirect.
    const link=typeof lesson==='string'&&/^(?:\.\/)?lessons\/[a-z0-9-]+\.html(?:#[a-z0-9_-]+)?$/i.test(lesson)?lesson:'';
    return beginDraft({title:title.trim(),parameters:json,results:summary},link);
  }catch(error){
    alert(error instanceof TypeError?'实验参数无法转换为 JSON，请检查后重试。':error.message);
    return false;
  }
}
