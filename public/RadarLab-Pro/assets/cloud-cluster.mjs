// DBSCAN on one visible frame. Distances are in metres in the horizontal plane.
// Query each neighbourhood at most once, using O(n) temporary storage.
export function clusterXY(points,eps,minPts=4){
  if(!Array.isArray(points))throw new TypeError('请传入当前帧的点云数组。');
  const n=points.length;
  if(n>2000)throw new RangeError('当前帧可见点超过 2,000 个，请缩小距离范围后再聚类。');
  if(!Number.isFinite(eps)||eps<=0)throw new RangeError('邻域半径须为正数，单位为米。');
  if(!Number.isSafeInteger(minPts)||minPts<1)throw new RangeError('最少邻域点数须为正整数。');
  const x=new Float64Array(n),y=new Float64Array(n);
  for(let i=0;i<n;i++){
    const p=points[i];
    if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y))throw new TypeError('点云的 x、y 坐标须为有限数值。');
    x[i]=p.x;
    y[i]=p.y;
  }
  const visited=new Uint8Array(n), labels=new Int32Array(n).fill(-1);
  const neighbors=new Int32Array(n), queue=new Int32Array(n);
  // Leave room for rounding at an inclusive radius boundary (e.g. 0.3 − 0.1).
  const limit=eps*eps*(1+8*Number.EPSILON);
  function query(i){
    visited[i]=1;
    let count=0;
    for(let j=0;j<n;j++){
      const dx=x[i]-x[j],dy=y[i]-y[j];
      if(dx*dx+dy*dy<=limit)neighbors[count++]=j; // includes the point itself
    }
    return count;
  }
  let groups=0, noise=n;
  for(let seed=0;seed<n;seed++){
    if(visited[seed])continue;
    let count=query(seed);
    if(count<minPts)continue;
    let head=0,tail=0;
    while(true){
      if(count>=minPts){
        for(let k=0;k<count;k++){
          const j=neighbors[k];
          if(labels[j]!==-1)continue;
          // A point previously marked noise may now join as a border point.
          labels[j]=groups;
          noise--;
          if(!visited[j])queue[tail++]=j;
        }
      }
      if(head===tail)break;
      count=query(queue[head++]);
    }
    groups++;
  }
  return {labels,groups,noise};
}

// Two mirrored 14-point groups and two isolated returns. The innermost
// points are 40 cm apart. Convert the integer centimetres to metres once.
export function clusterDemo(){
  const pattern=[[-18,0],[-12,9],[-11,-8],[-8,16],[-6,2],[-3,-16],[0,10],
    [2,-5],[6,17],[7,-13],[10,5],[12,-4],[18,0],[4,0]];
  const points=[
    ...pattern.map(([x,y])=>[x-38,280+y]),
    ...pattern.map(([x,y])=>[38-x,280-y]),
    [-121,307],[121,253]
  ];
  return ['frame,x,y,z',...points.map(([x,y])=>'0,'+(x/100).toFixed(2)+','+(y/100).toFixed(2)+',0')].join('\n');
}
