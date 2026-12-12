"""Synthetic masked ZNCC registration, NumPy only.
No radar hardware data. Search is local coarse-to-fine.
"""
import numpy as np
n=40;d=.12;o=-(n-1)*d/2
x,y=np.meshgrid(o+np.arange(n)*d,o+np.arange(n)*d)
truth=np.array([.43,-.31,11.])
def field(x,y):
    return .05+.8*np.exp(-((x+1.2)/.23)**2-((y+.6)/1.4)**2)+.7*np.exp(-((x-.1)/1.45)**2-((y-1.35)/.21)**2)+.95*np.exp(-((x-.95)/.35)**2-((y+.8)/.27)**2)+.55*np.exp(-((x-.3)/.4)**2-((y-.4)/.35)**2)
A=np.where(np.hypot(x,y)<=2.65,field(x,y),np.nan)
c,s=np.cos(np.deg2rad(truth[2])),np.sin(np.deg2rad(truth[2]))
u=c*x-s*y+truth[0];v=s*x+c*y+truth[1]
rng=np.random.default_rng(91)
B=np.where((np.hypot(x,y)<=2.65)&~((x>1.68)&(y>-.5)),1.15*field(u,v)+.08+.025*(rng.random(x.shape)-.5),np.nan)
def sample(g,x,y):
    u=(x-o)/d;v=(y-o)/d
    valid=(u>=0)&(v>=0)&(u<=n-1)&(v<=n-1)
    i=np.clip(np.floor(u).astype(int),0,n-2);j=np.clip(np.floor(v).astype(int),0,n-2)
    a=u-i;b=v-j
    val=np.zeros_like(x)
    for q,w in [(g[j,i],(1-a)*(1-b)),(g[j,i+1],a*(1-b)),(g[j+1,i],(1-a)*b),(g[j+1,i+1],a*b)]:
        active=w>1e-10;valid&=(~active)|np.isfinite(q)
        val+=np.where(active,np.nan_to_num(q)*w,0)
    return np.where(valid,val,np.nan)
def score(t):
    c,s=np.cos(np.deg2rad(t[2])),np.sin(np.deg2rad(t[2]))
    u=x-t[0];v=y-t[1]
    z=sample(B,c*u+s*v,-s*u+c*v)
    m=np.isfinite(A)&np.isfinite(z)
    if m.sum()<.45*np.isfinite(A).sum():return -np.inf
    a=A[m]-A[m].mean();b=z[m]-z[m].mean()
    den=np.linalg.norm(a)*np.linalg.norm(b)
    return a@b/den if den>1e-10 else -np.inf
from itertools import product
best=np.zeros(3)
for steps,span in [((.24,.24,6),4),((.08,.08,2),2),((.04,.04,1),2)]:
    candidates=[best+np.array(k)*steps for k in product(range(-span,span+1),repeat=3)]
    best=max(candidates,key=score)
    print('best',best,'ZNCC',score(best))
print('truth',truth,'translation error',np.linalg.norm(best[:2]-truth[:2]),'angle error',abs(best[2]-truth[2]))
