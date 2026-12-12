"""Strict 2D CSV evaluation. Standard library; no scale correction."""
import argparse,csv,math,bisect,json
def wrap(a):return math.atan2(math.sin(a),math.cos(a))
def rot(x,y,a):return (math.cos(a)*x-math.sin(a)*y,math.sin(a)*x+math.cos(a)*y)
def read(path):
    with open(path,encoding='utf-8-sig',newline='') as f:
        r=csv.reader(f)
        if next(r)!=['time_s','x_m','y_m','yaw_deg']:raise ValueError('bad header')
        p=[(float(t),float(x),float(y),math.radians(float(a))) for t,x,y,a in r]
    if len(p)<2 or any(not all(map(math.isfinite,q)) for q in p) or any(b[0]<=a[0] for a,b in zip(p,p[1:])):raise ValueError('invalid trajectory')
    return p
def evaluate(ref,est,offset,gap,mode,delta,tol):
    ts=[q[0] for q in ref];pairs=[]
    for e in est:
        t=e[0]+offset;k=bisect.bisect_left(ts,t)
        if k<len(ts) and abs(ts[k]-t)<1e-9:r=ref[k]
        elif 0<k<len(ts) and ts[k]-ts[k-1]<=gap+1e-10:
            a,b=ref[k-1],ref[k];f=(t-a[0])/(b[0]-a[0])
            r=(t,a[1]+f*(b[1]-a[1]),a[2]+f*(b[2]-a[2]),a[3]+f*wrap(b[3]-a[3]))
        else:continue
        pairs.append((r,e))
    if len(pairs)<2:raise ValueError('insufficient matches')
    a=tx=ty=0
    if mode=='origin':
        r,e=pairs[0];a=wrap(r[3]-e[3]);x,y=rot(e[1],e[2],a);tx=r[1]-x;ty=r[2]-y
    elif mode=='all':
        n=len(pairs);rx,ry,ex,ey=(sum(p[k][j] for p in pairs)/n for k,j in [(0,1),(0,2),(1,1),(1,2)])
        C=sum((e[1]-ex)*(r[1]-rx)+(e[2]-ey)*(r[2]-ry) for r,e in pairs)
        D=sum((e[1]-ex)*(r[2]-ry)-(e[2]-ey)*(r[1]-rx) for r,e in pairs)
        if math.hypot(C,D)<1e-12:raise ValueError('degenerate alignment')
        a=math.atan2(D,C);x,y=rot(ex,ey,a);tx=rx-x;ty=ry-y
    p=[]
    for r,e in pairs:
        x,y=rot(e[1],e[2],a);p.append((r,(e[0],x+tx,y+ty,wrap(e[3]+a))))
    ts=[e[0] for r,e in p];re=[];ra=[]
    for i,(r,e) in enumerate(p[:-1]):
        target=e[0]+delta;k=bisect.bisect_left(ts,target)
        ids=[j for j in (k-1,k) if i<j<len(p)]
        if not ids:continue
        j=min(ids,key=lambda j:abs(ts[j]-target))
        if abs(ts[j]-target)>tol+1e-9:continue
        s,f=p[j];u=rot(s[1]-r[1],s[2]-r[2],-r[3]);v=rot(f[1]-e[1],f[2]-e[2],-e[3])
        re.append(math.hypot(u[0]-v[0],u[1]-v[1]));ra.append(abs(math.degrees(wrap(f[3]-e[3]-s[3]+r[3]))))
    rms=lambda x:math.sqrt(sum(v*v for v in x)/len(x)) if x else None
    return dict(matched=len(p),association_ratio=len(p)/len(est),ape_rmse_m=rms([math.hypot(r[1]-e[1],r[2]-e[2]) for r,e in p]),rpe_rmse_m=rms(re),rpe_rmse_deg=rms(ra),rpe_pairs=len(re))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('reference');p.add_argument('estimate');p.add_argument('--offset',type=float,default=0);p.add_argument('--gap',type=float,default=.25);p.add_argument('--alignment',choices=['none','origin','all'],default='origin');p.add_argument('--delta',type=float,default=1);p.add_argument('--tol',type=float,default=.06);a=p.parse_args()
    if not all(map(math.isfinite,[a.offset,a.gap,a.delta,a.tol])) or a.gap<=0 or a.delta<=0 or a.tol<0:p.error('invalid parameters')
    print(json.dumps(evaluate(read(a.reference),read(a.estimate),a.offset,a.gap,a.alignment,a.delta,a.tol),indent=2))
