export const MAX_FILE_SIZE=20*1024*1024;
function database(){return new Promise((resolve,reject)=>{const req=indexedDB.open('radarlab-pro-files',1);req.onupgradeneeded=()=>req.result.createObjectStore('files');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('请关闭其他 RadarLab 标签页后重试'));});}
async function transaction(mode,operation){const db=await database();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('files',mode);let result;const request=operation(tx.objectStore('files'));request.onsuccess=()=>result=request.result;tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('附件事务中断'));tx.onerror=()=>reject(tx.error);});}finally{db.close();}}
export const putFile=(id,file)=>{if(file.size>MAX_FILE_SIZE)throw Error('单个附件不能超过 20 MB');return transaction('readwrite',s=>s.put(file,id));};
export const getFile=id=>transaction('readonly',s=>s.get(id));
export const deleteFile=id=>transaction('readwrite',s=>s.delete(id));
export function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
