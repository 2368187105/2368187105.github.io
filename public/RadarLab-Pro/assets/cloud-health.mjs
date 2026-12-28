// cloudData sorts frame IDs and keeps only valid points. A missing ID need
// not mean a dropped frame: exports may omit frames without detections.
export function cloudHealth({frames, map, count, skipped = 0, invalidRows = [], hasFrame}){
  const issues=[], examples=[];
  let min=Infinity, max=0, breaks=0, absent=0;
  // Walk recorded frames only. Never expand a large gap into individual IDs.
  for(let i=0;i<frames.length;i++){
    const f=frames[i], size=map.get(f).length;
    min=Math.min(min,size);
    max=Math.max(max,size);
    if(i===0 || f===frames[i-1]+1) continue;
    const start=frames[i-1]+1, end=f-1;
    breaks++;
    absent+=end-start+1;
    if(examples.length<3) examples.push(start===end ? String(start) : start+'–'+end);
  }

  let summary;
  if(hasFrame===false){
    summary='没有 frame 列，所有有效点合并为一帧。';
    issues.push({level:'info',text:'无法检查帧号连续性。如需逐帧回放，请导出带 frame 列的点云。'});
  }else if(frames.length===1){
    summary=(hasFrame===true?'有效点仅来自帧号 '+frames[0]:'按单帧展示')+'，无法判断帧间连续性。';
  }else{
    summary='帧号 '+frames[0]+'–'+frames.at(-1)+'，'+(breaks?'有 '+breaks+' 处跳号':'编号连续')+'。';
  }
  if(skipped){
    const shown=invalidRows.slice(0,3);
    const where=shown.length ? '（'+(skipped>shown.length?'例如':'')+'第 '+shown.join('、')+' 条数据）' : '';
    const frameCheck=hasFrame===false?'':'，并确认 frame 是非负整数';
    issues.push({level:'warn',text:'已跳过 '+skipped+' 条无效记录'+where+'。请检查 x、y、z 有无空值、非数字或越界值'+frameCheck+'。'});
  }
  if(breaks){
    const missing=examples.join('、')+(breaks>examples.length?' 等':'');
    issues.push({level:'warn',text:'有 '+absent+' 个帧号未见有效点（'+missing+'）。空帧未导出、记录无效或抽帧都可能造成跳号，请对照采集日志。'});
  }
  const facts=[
    {label:'有效点',value:String(count)},
    {label:'有效帧',value:String(frames.length)},
    {label:'每帧点数',value:min===max ? String(min) : min+'–'+max},
    {label:'跳过记录',value:String(skipped)}
  ];
  return {summary, facts, issues};
}
