"""Synthetic vital-sign spectrum demo; not medical validation."""
import numpy as np
import matplotlib.pyplot as plt
fs=20
t=np.arange(600)/fs
rng=np.random.default_rng(123)
f=np.fft.rfftfreq(len(t),1/fs)
h=(f>=.8)&(f<=2)
spectra=[]
for gain,amp,offset,harm in zip([.15,.65,1,.8,.5],[1.8,.8,1.1,.6,.35],[1.2,.4,.2,.6,.8],[.9,.35,.1,.25,.5]):
    x=1.1*np.sin(2*np.pi*.25*t)+.12*gain*np.sin(2*np.pi*1.2*t)+.35*harm*np.sin(2*np.pi*1.25*t)
    z=offset+amp*np.exp(1j*4*np.pi*x/5)+.04*(rng.normal(size=len(t))+1j*rng.normal(size=len(t)))
    p=np.unwrap(np.angle(z-offset))
    s=np.abs(np.fft.rfft((p-p.mean())*np.hanning(len(t))))**2
    s=s[h]/max(s[h].sum(),1e-12)
    spectra.append(s)
    plt.plot(f[h],s,alpha=.4)
s=np.array(spectra)
w=s.max(axis=1)
fused=np.average(s,axis=0,weights=w)
plt.plot(f[h],fused,label="Fusion",linewidth=2)
print("Estimated BPM:",60*f[h][fused.argmax()])
plt.xlabel("Frequency (Hz)");plt.ylabel("Normalized band power");plt.legend();plt.tight_layout();plt.show()
