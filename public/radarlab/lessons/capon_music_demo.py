"""Synthetic ULA DOA: Bartlett, Capon and MUSIC. Requires numpy, matplotlib."""
import numpy as np
import matplotlib.pyplot as plt
M,L,Q=8,64,2
SNR,GAP,LOAD=12,10,.01
COHERENT=False
rng=np.random.default_rng(12345)
cn=lambda shape:(rng.standard_normal(shape)+1j*rng.standard_normal(shape))/np.sqrt(2)
angles=np.array([-8,-8+GAP])
steer=lambda t:np.exp(1j*np.pi*np.arange(M)[:,None]*np.sin(np.deg2rad(t))[None,:])
A=steer(angles)
S=cn((2,L))
if COHERENT:S[1]=S[0]
X=A@S+10**(-SNR/20)*cn((M,L))
R=X@X.conj().T/L
vals,U=np.linalg.eigh(R)
En=U[:,:M-Q]
theta=np.linspace(-90,90,721)
a=steer(theta)
delta=LOAD*R.trace().real/M
B=np.sum(a.conj()*(R@a),axis=0).real/M**2
C=1/np.maximum(np.sum(a.conj()*np.linalg.solve(R+delta*np.eye(M),a),axis=0).real,1e-14)
P=1/np.maximum(np.sum(np.abs(En.conj().T@a)**2,axis=0),1e-14)
for name,v in [('Bartlett',B),('Capon',C),('MUSIC',P)]:
    plt.plot(theta,10*np.log10(np.maximum(v/v.max(),1e-9)),label=name)
for t in angles:plt.axvline(t,ls='--',color='gray')
plt.ylim(-55,2);plt.xlabel('Azimuth (deg)');plt.ylabel('Normalized spectrum (dB)')
plt.legend();plt.grid(alpha=.2);plt.tight_layout()
plt.savefig('capon_music_spectra.png',dpi=200);plt.show()
print('Eigenvalues (descending):',vals[::-1])
