"""Synthetic ULA beam scan and spatial DFT samples. Not AOP hardware data."""
import numpy as np
import matplotlib.pyplot as plt
M, K, d = 8, 64, 0.5
angles = [-10, 10]
m = np.arange(M)
a = lambda t: np.exp(2j*np.pi*d*m*np.sin(np.deg2rad(t)))
x = a(angles[0])+0.8*np.exp(1j*np.pi/3)*a(angles[1])
theta = np.linspace(-90,90,721)
p = np.abs(np.exp(-2j*np.pi*d*np.sin(np.deg2rad(theta[:,None]))*m)@x)
# For half-wavelength spacing, centered DFT covers the visible space.
u = np.fft.fftshift(np.fft.fftfreq(K))
g = np.abs(np.fft.fftshift(np.fft.fft(x,K)))
theta_g = np.rad2deg(np.arcsin(u/d))
norm = max(p.max(),g.max())
db = lambda a:20*np.log10(np.maximum(a/norm,1e-6))
plt.plot(theta,db(p),label="Continuous scan")
plt.plot(theta_g,db(g),"o",markersize=3,label="DFT grid")
for t in angles: plt.axvline(t,ls="--",color="gray")
plt.ylim(-50,2);plt.xlabel("Azimuth (deg)");plt.ylabel("Normalized amplitude (dB)")
plt.legend();plt.grid(alpha=.2);plt.tight_layout()
plt.savefig("aoa_spectrum.png",dpi=200);plt.show()
