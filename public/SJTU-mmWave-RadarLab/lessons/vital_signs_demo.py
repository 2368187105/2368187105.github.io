"""Synthetic vital-signs IQ and multi-bin spectrum. NumPy, Matplotlib. Not clinical data."""
import numpy as np
import matplotlib.pyplot as plt
fs=20
t=np.arange(600)/fs
f=np.fft.rfftfreq(len(t),1/fs)
rng=np.random.default_rng(923)
band=(f>=.8)&(f<=2)
ps=[]; weights=[]
for k,(a,c,h,b,n) in enumerate([(.7,3.5,.08,1.4,.08),(1,.12,.18,1.2,.035),(.13,.04,.14,1.1,.12),(.85,.2,.1,1.5,.04),(.8,.3,.15,1.1,.05)]):
    d=b*np.sin(2*np.pi*.3*t)+h*np.sin(2*np.pi*1.3*t+.3*k)+(.16 if k==3 else .024)*np.sin(2*np.pi*1.2*t+.7)
    z=c*(1+.25j)+a*np.exp(1j*(4*np.pi*d/5+.55*k))+n*(rng.normal(size=len(t))+1j*rng.normal(size=len(t)))
    if k==4:z+=.73*np.exp(1j*(1.7-4*np.pi*.75*d/5))
    u=np.unwrap(np.angle(z))
    p=abs(np.fft.rfft((u-np.polyval(np.polyfit(t,u,1),t))*np.hanning(len(t))))**2
    i=np.flatnonzero(band)[np.argmax(p[band])]
    total=max(p[band].sum(),1e-15)
    w=p[band&(abs(f-f[i])<=1.01*fs/len(t))].sum()/total*(1-np.mean(abs(z)<.15))**2*(1-np.mean(abs(np.diff(u))>2.5))**2
    print(k+1, 'candidate BPM',60*f[i], 'quality weight',w)
    ps.append(p/total);weights.append(w)
    plt.plot(f,p/max(p),alpha=.6,label=f'Bin {k+1}')
p=np.average(ps,axis=0,weights=weights)
print('Fused candidate',60*f[band][np.argmax(p[band])])
plt.plot(f,p/max(p),lw=2,label='Fused')
plt.axvline(1.3,ls='--',color='gray');plt.xlim(0,2.5);plt.xlabel('Hz');plt.ylabel('Normalized power');plt.legend();plt.tight_layout();plt.savefig('vital_signs.png',dpi=200);plt.show()
