"""Synthetic 2D registration demonstration (not PCL NDT or real radar).
Requirements: numpy, matplotlib.
"""
import numpy as np
import matplotlib.pyplot as plt
from itertools import product
rng=np.random.default_rng(99)
A=np.vstack([np.column_stack((np.linspace(-2,2.6,45),np.full(45,-1.5))),
             np.column_stack((np.full(35,-2),np.linspace(-1.5,2,35))),
             np.column_stack((np.linspace(-2,.8,30),np.full(30,2))),
             np.column_stack((np.linspace(.8,2.6,20),np.full(20,.5)))])
def R(a):
    return np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]])
def tf(q,t):return q@R(t[2]).T+t[:2]
truth=np.array([.48,.25,np.deg2rad(12)])
B=(A[rng.random(len(A))<.8]-truth[:2])@R(truth[2])
B+=rng.normal(0,.025,B.shape)
B=np.vstack((B,rng.uniform([-3,-2],[3,2],(8,2))))
def fit(q,p):
    x=q-q.mean(0);y=p-p.mean(0)
    a=np.arctan2(np.sum(x[:,0]*y[:,1]-x[:,1]*y[:,0]),np.sum(x*y))
    return np.r_[p.mean(0)-R(a)@q.mean(0),a]
t=np.zeros(3)
for i in range(35):
    d=((tf(B,t)[:,None,:]-A[None,:,:])**2).sum(2)
    j=d.argmin(1);mask=d[np.arange(len(B)),j]<.65**2
    if mask.sum()<3:break
    new=fit(B[mask],A[j[mask]])
    if np.linalg.norm(new-t)<1e-5:t=new;break
    t=new
size=.6;cells={}
for p in A:cells.setdefault(tuple(np.floor(p/size).astype(int)),[]).append(p)
grid={}
for k,p in cells.items():
    if len(p)>=3:
        p=np.asarray(p);grid[k]=(p.mean(0),np.linalg.inv(np.cov(p.T,bias=True)+.0025*np.eye(2)))
def score(t):
    values=[]
    for p in tf(B,t):
        c=grid.get(tuple(np.floor(p/size).astype(int)))
        values.append(12 if c is None else min(12,(p-c[0])@c[1]@(p-c[0])))
    return np.mean(values)
u=np.zeros(3);step=.2;rot=np.deg2rad(5)
for i in range(80):
    candidates=[u+np.array([x*step,y*step,z*rot]) for x,y,z in product([-1,0,1],repeat=3)]
    best=min(candidates,key=score)
    if score(best)<score(u)-1e-9:u=best
    else:step/=2;rot/=2
    if step<.004:break
for name,v in [('ICP',t),('simplified NDT',u)]:
    print(name,v,'translation error',np.linalg.norm(v[:2]-truth[:2]),'angle error (deg)',np.rad2deg(np.arctan2(np.sin(v[2]-truth[2]),np.cos(v[2]-truth[2]))))
plt.scatter(*A.T,s=8,label='reference A')
plt.scatter(*tf(B,t).T,s=8,label='ICP')
plt.scatter(*tf(B,u).T,s=8,label='simplified NDT')
plt.axis('equal');plt.legend();plt.tight_layout();plt.savefig('registration.png',dpi=180);plt.show()
