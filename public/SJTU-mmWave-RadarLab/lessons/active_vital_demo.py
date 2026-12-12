"""Synthetic active sensing demonstration. NumPy required.
Simplified candidate geometry; no actual robot, path planner or clinical data."""
import numpy as np
rng=np.random.default_rng(91)
a=np.arange(0,360,15)*np.pi/180
q=np.column_stack((1.3*np.cos(a),1.3*np.sin(a)))
quality=(.12+.88*np.maximum(0,-np.cos(a))**2)
cost=np.linalg.norm(q-np.array([-3.4,0]),axis=1)
best=np.argmax(quality/(1+.15*cost))
t=np.arange(600)/20
bins=[]
for j,(amp,gain,bias) in enumerate(zip([1.7,.65,1,.75,.4],[.18,.8,1,.7,.5],[1.1,.2,.3,.5,.65])):
    x=quality[best]*(1.1*np.sin(2*np.pi*.25*t)+.13*gain*np.sin(2*np.pi*1.2*t+.1*j))+.025*np.sin(2*np.pi*1.25*t)+.02*np.sin(2*np.pi*1.05*t)
    z=bias+amp*np.exp(1j*(4*np.pi*x/5+.4*j))+.04*(rng.normal(size=len(t))+1j*rng.normal(size=len(t)))
    p=np.unwrap(np.angle(z-bias));bins.append(p)
f=np.fft.rfftfreq(len(t),1/20);m=(f>=.8)&(f<=2)
p=np.abs(np.fft.rfft((np.array(bins)-np.mean(bins,axis=1,keepdims=True))*np.hanning(len(t)),axis=1))[:,m]**2
p/=p.sum(axis=1,keepdims=True)
w=p.max(axis=1);s=np.average(p,axis=0,weights=w)
print('candidate',q[best],'quality',quality[best],'synthetic HR candidate',60*f[m][s.argmax()])
