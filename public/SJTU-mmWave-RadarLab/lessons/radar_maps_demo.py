"""Synthetic ADC -> RD -> RA -> XY -> sparse detections.
Requires numpy, matplotlib. Single TX, ULA; not hardware data."""
import numpy as np
import matplotlib.pyplot as plt
C=299792458.; B=2e9; FC=60e9
M,A,N=32,8,128
TR=160e-6
DR=C/(2*B); DV=C/FC/(2*M*TR)
MODE="sum" # or "zero"
CLUTTER=False
TH=-13
targets=[(1.1,-35,0,1),(2.3,8,0,.72),(3.5,-15,0,.48),(2.8,39,1.5,.85)]
m=np.arange(M)[:,None,None]; a=np.arange(A)[None,:,None]; n=np.arange(N)[None,None,:]
rng=np.random.default_rng(234)
adc=.4*(rng.normal(size=(M,A,N))+1j*rng.normal(size=(M,A,N)))/np.sqrt(2)
for r,t,v,amp in targets:
    adc+=amp*np.exp(1j*(2*np.pi*(r/DR*n/N+v/DV*m/M)+np.pi*a*np.sin(np.deg2rad(t))+.4*r))
X=np.fft.fft(adc*np.hanning(N),axis=2)[:,:,:N//2]
if CLUTTER:X-=X.mean(axis=0,keepdims=True)
D=np.fft.fftshift(np.fft.fft(X*np.hanning(M)[:,None,None],axis=0),axes=0)
rd=np.sum(abs(D)**2,axis=1)
theta=np.linspace(-60,60,73)
steer=np.exp(1j*np.pi*np.arange(A)[:,None]*np.sin(np.deg2rad(theta)))
beam=np.einsum('at,lak->ltk',steer.conj(),D)/A
power=abs(beam)**2
ra=power.sum(axis=0) if MODE=="sum" else power[M//2]
vel=power.argmax(axis=0) if MODE=="sum" else np.full(ra.shape,M//2)
peak=ra.max()
points=[]
for i in range(1,len(theta)-1):
    for k in range(1,N//2-1):
        p=ra[i,k]
        if p>=peak*10**(TH/10) and p==ra[i-1:i+2,k-1:k+2].max():
            r=k*DR;t=np.deg2rad(theta[i])
            points.append([r*np.sin(t),r*np.cos(t),(vel[i,k]-M//2)*DV,10*np.log10(p/peak)])
points=np.asarray(points).reshape(-1,4)
np.savetxt('synthetic_radar_points.csv',points,delimiter=',',header='x_m,y_m,radial_velocity_mps,relative_power_db',comments='')
xx,yy=np.meshgrid(np.linspace(-3,3,181),np.linspace(0,5,151))
ki=np.hypot(xx,yy)/DR
ti=(np.rad2deg(np.arctan2(xx,yy))+60)/120*(len(theta)-1)
valid=(ki<=N//2-1)&(ti>=0)&(ti<=len(theta)-1)
k=np.clip(np.floor(ki).astype(int),0,N//2-2)
i=np.clip(np.floor(ti).astype(int),0,len(theta)-2)
u=ti-i;v=ki-k
xy=(1-u)*((1-v)*ra[i,k]+v*ra[i,k+1])+u*((1-v)*ra[i+1,k]+v*ra[i+1,k+1])
db=lambda p:10*np.log10(np.maximum(p/max(np.max(p),1e-20),1e-12))
xy=np.where(valid,10*np.log10(np.maximum(xy/peak,1e-12)),np.nan)
fig,ax=plt.subplots(2,2,figsize=(10,8))
ax[0,0].imshow(db(rd),origin='lower',aspect='auto',extent=[-DR/2,(N//2-.5)*DR,(-M/2-.5)*DV,(M/2-.5)*DV],vmin=-45,vmax=0)
ax[0,0].set(xlabel='Range (m)',ylabel='Radial velocity (m/s)',title='RD')
ax[0,1].imshow(db(ra),origin='lower',aspect='auto',extent=[-DR/2,(N//2-.5)*DR,-60,60],vmin=-45,vmax=0)
ax[0,1].set(xlabel='Range (m)',ylabel='Azimuth (deg)',title='RA')
ax[1,0].imshow(xy,origin='lower',extent=[-3,3,0,5],vmin=-45,vmax=0)
ax[1,0].set(xlabel='x (m)',ylabel='y (m)',title='XY reflection')
ax[1,1].scatter(points[:,0],points[:,1],c=points[:,2],cmap='coolwarm')
ax[1,1].set(xlim=(-3,3),ylim=(0,5),aspect='equal',xlabel='x (m)',ylabel='y (m)',title='Detected points')
plt.tight_layout();plt.savefig('radar_maps.png',dpi=200);plt.show()
