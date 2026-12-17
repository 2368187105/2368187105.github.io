"""Synthetic monostatic coherent backprojection; NumPy/Matplotlib."""
import numpy as np
import matplotlib.pyplot as plt
lam=.005;B=4e9;c=3e8;L=.12
s=np.linspace(-L/2,L/2,int(np.ceil(L/(lam/4)))+1)
rng=np.random.default_rng(83);err_mm=0
sy=rng.normal(0,err_mm/1000,len(s))
x,y=np.meshgrid(np.linspace(-.2,.2,81),np.linspace(1.85,2.15,61))
coh=np.zeros(x.shape,complex);inc=np.zeros(x.shape)
for sx,ey in zip(s,sy):
    r=np.hypot(x-sx,y)
    z=np.zeros(x.shape,complex)
    for tx in [-.03,.03]:
        d=np.hypot(tx-sx,2-ey)
        z+=np.sinc(2*B*(r-d)/c)*np.exp(-1j*4*np.pi*d/lam)
    coh+=z*np.exp(1j*4*np.pi*r/lam);inc+=abs(z)**2
coh=abs(coh/len(s))**2;inc/=len(s)
fig,ax=plt.subplots(1,2,figsize=(9,4))
for a,z,t in zip(ax,[inc,coh],['Incoherent','Coherent']):
    a.imshow(10*np.log10(np.maximum(z/z.max(),1e-12)),origin='lower',extent=[-.2,.2,1.85,2.15],vmin=-25,vmax=0)
    a.scatter([-.03,.03],[2,2],facecolors='none',edgecolors='white');a.set_title(t);a.set_xlabel('x (m)');a.set_ylabel('y (m)')
plt.tight_layout();plt.show()
