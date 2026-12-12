"""SJTU-RadarLab: synthetic single-channel Range-Doppler experiment.
Requirements: Python 3, numpy, matplotlib. Fixed-range separable model;
does not simulate range migration, Doppler coupling or noise.
"""
import numpy as np
import matplotlib.pyplot as plt
C = 299792458.0
WAVELENGTH = C / 60e9
N, M = 128, 64
B, T, TR = 2e9, 32e-6, 240e-6
FS, S = N/T, B/T
TARGETS = [(2.0, 1.2, 1.0, 0.0), (2.0, -0.8, 0.8, np.pi/3)]
SLOW_WINDOW = "rect" # "hann"
fast = np.arange(N)[None,:] / FS
slow = np.arange(M)[:,None] * TR
x = np.zeros((M,N), dtype=complex)
for r,v,a,phase in TARGETS:
    x += a*np.exp(1j*(2*np.pi*(2*S*r/C*fast+2*v/WAVELENGTH*slow)+phase))
range_fft = np.fft.fft(x*np.hanning(N)[None,:],axis=1)[:,:N//2]
win = np.hanning(M) if SLOW_WINDOW=="hann" else np.ones(M)
rd = np.fft.fftshift(np.fft.fft(range_fft*win[:,None],axis=0),axes=0)
amplitude = np.abs(rd)
db = 20*np.log10(np.maximum(amplitude/amplitude.max(),1e-6))
ranges = np.arange(N//2)*C/(2*B)
velocities = np.fft.fftshift(np.fft.fftfreq(M,TR))*WAVELENGTH/2
vmax = WAVELENGTH/(4*TR)
print("Unambiguous speed (m/s):",vmax)
print("Velocity resolution (m/s):",WAVELENGTH/(2*M*TR))
for r,v,*_ in TARGETS:
    print("Target range, true and aliased speed:",r,v,(v+vmax)%(2*vmax)-vmax)
dr,dv = ranges[1]-ranges[0],velocities[1]-velocities[0]
plt.pcolormesh(np.r_[ranges-dr/2,ranges[-1]+dr/2],np.r_[velocities-dv/2,velocities[-1]+dv/2],db,vmin=-55,vmax=0,shading="flat")
plt.xlim(0,4)
plt.xlabel("Range (m)")
plt.ylabel("Radial velocity (m/s)")
plt.colorbar(label="Normalized amplitude (dB)")
plt.tight_layout()
plt.savefig("doppler_rd.png",dpi=200)
plt.show()
