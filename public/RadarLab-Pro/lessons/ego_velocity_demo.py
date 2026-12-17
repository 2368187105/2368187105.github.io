"""Synthetic Doppler ego-velocity estimation. NumPy required."""
import numpy as np
rng=np.random.default_rng(73)
dim=3
az=np.deg2rad(rng.uniform(-55,55,100))
el=np.deg2rad(rng.uniform(-15,15,100)) if dim==3 else np.zeros(100)
A=np.column_stack((np.cos(el)*np.sin(az),np.cos(el)*np.cos(az),np.sin(el)))[:,:dim]
truth=np.array([.35,1.15,.2])[:dim]
sigma=.06*(1+np.arange(100)%2)
dynamic=rng.random(100)<.2
d=-A@truth+sigma*rng.normal(size=100)+dynamic*(A@np.array([1.2,-.6,.35])[:dim])
def fit(ids,w):
    a=A[ids]*np.sqrt(w)[:,None]
    b=-d[ids]*np.sqrt(w)
    v,_,rank,_=np.linalg.lstsq(a,b,rcond=None)
    return v if rank==dim else None
ids=np.arange(100);w=1/sigma**2
ls=fit(ids,np.ones(100));v=fit(ids,w)
h=v.copy()
for _ in range(15):
    r=(d+A@h)/sigma
    h=fit(ids,w*np.minimum(1,1.5/np.maximum(abs(r),1e-12)))
best=None
for _ in range(250):
    j=rng.choice(ids,dim,replace=False)
    if np.linalg.cond(A[j]/sigma[j,None])>80:continue
    u=fit(j,w[j])
    if u is None:continue
    r=(d+A@u)/sigma
    k=ids[abs(r)<=2.5]
    score=(len(k),-np.sum(r[k]**2))
    if best is None or score>best[0]:best=score,k
for name,u in [('LS',ls),('WLS',v),('Huber',h),('RANSAC',fit(best[1],w[best[1]]) if best else None)]:
    print(name,u,'error',np.linalg.norm(u-truth) if u is not None else 'degenerate')
