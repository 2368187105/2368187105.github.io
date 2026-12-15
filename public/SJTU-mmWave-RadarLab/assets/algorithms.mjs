export const C=299792458;
export function spectrum(samples){const n=samples.length;return samples.map((_,k)=>{let re=0,im=0;for(let i=0;i<n;i++){const a=2*Math.PI*k*i/n;re+=samples[i]*Math.cos(a);im-=samples[i]*Math.sin(a);}return Math.hypot(re,im)/n;});}
export function rangeLesson(range,bandwidthGHz){const n=256,T=40e-6,fs=n/T,B=bandwidthGHz*1e9,slope=B/T,beat=2*slope*range/C,max=C*fs/(4*slope);if(range>=max)throw Error(`目标超过实采样无混叠范围 ${max.toFixed(2)} m，请减小距离或带宽。`);
  const samples=Array.from({length:n},(_,i)=>Math.cos(2*Math.PI*beat*i/fs)+.12*Math.sin(i*2.37)+.08*Math.cos(i*.91));const bins=spectrum(samples).slice(0,n/2);let peak=1;for(let i=2;i<bins.length;i++)if(bins[i]>bins[peak])peak=i;return {bins,peak,estimate:peak*C/(2*B),resolution:C/(2*B),beat,max};}
export function dopplerLesson(velocity,fcGHz=60){const n=64,T=1e-4,lambda=C/(fcGHz*1e9),fd=2*velocity/lambda,max=lambda/(4*T);if(Math.abs(velocity)>=max)throw Error('速度超过无模糊范围');const bins=Array.from({length:n},(_,k)=>{const signed=k-n/2;let re=0,im=0;for(let i=0;i<n;i++){const angle=2*Math.PI*(fd*T-signed/n)*i;re+=Math.cos(angle);im+=Math.sin(angle);}return Math.hypot(re,im)/n;});let peak=0;for(let i=1;i<n;i++)if(bins[i]>bins[peak])peak=i;return{bins,peak,estimate:(peak-n/2)*lambda/(2*n*T),resolution:lambda/(2*n*T),max};}
export function transform(points,theta,tx,ty){return points.map(([x,y])=>[Math.cos(theta)*x-Math.sin(theta)*y+tx,Math.sin(theta)*x+Math.cos(theta)*y+ty]);}
export function nearestPairs(source,target,maxDistance=2){
  return source.map(p=>{let nearest=null,d=Infinity;for(const q of target){const distance=Math.hypot(p[0]-q[0],p[1]-q[1]);if(distance<d){d=distance;nearest=q;}}return{p,q:nearest,d};}).filter(x=>x.d<=maxDistance);
}
export function icpStep(source,target,maxDistance=2){
  const pairs=nearestPairs(source,target,maxDistance);
  if(pairs.length<3)throw Error('有效匹配少于三个，请增加匹配距离或重置。');
  const center=key=>pairs.reduce((a,v)=>[a[0]+v[key][0]/pairs.length,a[1]+v[key][1]/pairs.length],[0,0]);const a=center('p'),b=center('q');let dot=0,cross=0;for(const{p,q}of pairs){dot+=(p[0]-a[0])*(q[0]-b[0])+(p[1]-a[1])*(q[1]-b[1]);cross+=(p[0]-a[0])*(q[1]-b[1])-(p[1]-a[1])*(q[0]-b[0]);}
  const theta=Math.atan2(cross,dot),tx=b[0]-Math.cos(theta)*a[0]+Math.sin(theta)*a[1],ty=b[1]-Math.sin(theta)*a[0]-Math.cos(theta)*a[1],points=transform(source,theta,tx,ty);
  const rmse=Math.sqrt(pairs.reduce((sum,{p,q})=>{const moved=transform([p],theta,tx,ty)[0];return sum+(moved[0]-q[0])**2+(moved[1]-q[1])**2;},0)/pairs.length);const before=Math.sqrt(pairs.reduce((s,p)=>s+p.d*p.d,0)/pairs.length);
  return{points,theta,tx,ty,rmse,before,matches:pairs.length};
}

export function icpExample(repeated=false) {
  const target = repeated
    ? Array.from({length:12},(_,i)=>[2*(i%4)-3,2*Math.floor(i/4)-2])
    : [[-3,-2],[-2,-2],[0,-2],[2,-2],[3,-1],[3,1],[3,3],[1,3],[-1,3],[-3,2],[-3,0],[0,1]];
  const source = repeated ? transform(target,0,2.25,0) : transform(target,6*Math.PI/180,.6,-.3);
  return {target,source};
}
