"""SJTU-RadarLab: synthetic FMCW range spectrum. Requires numpy and matplotlib."""
import numpy as np
import matplotlib.pyplot as plt
C = 299792458.0
N = 256
T = 40e-6
FS = N / T
B = 1e9             # effective sweep bandwidth, Hz
S = B / T
TARGETS = [1.0, 1.2] # meters
NFFT = 512
WINDOW = "rect"      # try "hann"
t = np.arange(N) / FS
fb = 2 * S * np.array(TARGETS) / C
x = np.exp(2j*np.pi*fb[0]*t) + 0.8*np.exp(1j*(2*np.pi*fb[1]*t+np.pi/3))
w = np.hanning(N) if WINDOW == "hann" else np.ones(N)
X = np.abs(np.fft.fft(x*w, NFFT)[:NFFT//2])
r = C * np.arange(NFFT//2)*FS/(2*S*NFFT)
db = 20*np.log10(np.maximum(X / max(X), 1e-6))
print(f"Ideal range resolution: {C/(2*B)*100:.2f} cm")
print(f"Range grid: {C*FS/(2*S*NFFT)*100:.2f} cm")
print("Beat frequencies (Hz):", fb)
plt.plot(r, db, "o-", markersize=2, label="FFT")
for target in TARGETS:
    plt.axvline(target, linestyle="--", color="gray")
plt.xlim(0, 2.2)
plt.ylim(-60, 2)
plt.xlabel("Range (m)")
plt.ylabel("Normalized amplitude (dB)")
plt.grid(alpha=.25)
plt.tight_layout()
plt.savefig("fmcw_spectrum.png", dpi=200)
plt.show()
