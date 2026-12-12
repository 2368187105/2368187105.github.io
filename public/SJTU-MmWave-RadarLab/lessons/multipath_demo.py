"""Synthetic Doppler static-point estimation, not a hardware reproduction."""
import numpy as np
import matplotlib.pyplot as plt
from itertools import combinations
rng=np.random.default_rng(123)
v_true=np.array([.3,1.])
theta=np.deg2rad(rng.uniform(-55,55,47))
A=np.column_stack((np.sin(theta),np.cos(theta)))
kind=np.array(["static"]*24+["dynamic"]*12+["ghost"]*6+["false"]*5)
vr=-A@v_true+rng.normal(0,.08,len(theta))
vr[kind=="dynamic"]+=A[kind=="dynamic"]@np.array([1.1,.7])
vr[kind=="false"]=rng.uniform(-2,2,5)
ls=np.linalg.lstsq(A,-vr,rcond=None)[0]
gate=.2
best=None
for i,j in combinations(range(len(theta)),2):
    B=A[[i,j]]
    if np.linalg.cond(B)>30: continue
    v=np.linalg.solve(B,-vr[[i,j]])
    res=np.abs(vr+A@v)
    mask=res<=gate
    score=(mask.sum(),-np.sum(res[mask]**2))
    if best is None or score>best[0]:best=(score,mask)
if best is None:raise RuntimeError("No nondegenerate hypothesis")
v=np.linalg.lstsq(A[best[1]],-vr[best[1]],rcond=None)[0]
for _ in range(2):
    mask=np.abs(vr+A@v)<=gate
    if np.linalg.matrix_rank(A[mask])<2:raise RuntimeError("Degenerate consensus")
    v=np.linalg.lstsq(A[mask],-vr[mask],rcond=None)[0]
mask=np.abs(vr+A@v)<=gate
print("Truth, LS, robust:",v_true,ls,v)
for k in np.unique(kind):print(k,"retained:",mask[kind==k].mean())
t=np.linspace(-np.pi/2,np.pi/2,181)
U=np.column_stack((np.sin(t),np.cos(t)))
for k in np.unique(kind):plt.scatter(np.rad2deg(theta[kind==k]),vr[kind==k],label=k)
for name,est in [("truth",v_true),("LS",ls),("robust",v)]:plt.plot(np.rad2deg(t),-U@est,label=name)
plt.xlabel("Azimuth (deg)");plt.ylabel("Radial velocity (m/s)");plt.legend();plt.tight_layout();plt.savefig("multipath_velocity.png",dpi=200);plt.show()
