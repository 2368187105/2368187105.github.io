"""CFAR: ideal exponential power calibration and independent Monte Carlo.
Requires numpy and matplotlib. Synthetic data, not hardware performance."""
import math
import numpy as np
import matplotlib.pyplot as plt

METHODS = ["CA", "GO", "SO", "OS"]
M, G, PFA, K = 8, 2, 1e-3, 12
def theoretical(method, alpha, m=M, k=K):
    n=2*m
    if method=="CA": return (1+alpha/n)**(-n)
    if method=="OS": return math.prod(j/(j+alpha) for j in range(n-k+1,n+1))
    q=m/(2*m+alpha)
    L=(m/(m+alpha))**m
    F=sum(math.comb(2*m-1,j)*q**j*(1-q)**(2*m-1-j) for j in range(m,2*m))
    return 2*L*(F if method=="GO" else 1-F)
def calibrate(method):
    lo,hi=0.,1.
    while theoretical(method,hi)>PFA: hi*=2
    for _ in range(70):
        mid=(lo+hi)/2
        if theoretical(method,mid)>PFA: lo=mid
        else: hi=mid
    return (lo+hi)/2
def estimate(method,l,r):
    if method=="OS": return np.sort(np.concatenate([l,r],axis=-1),axis=-1)[...,K-1]
    a,b=l.mean(axis=-1),r.mean(axis=-1)
    return (a+b)/2 if method=="CA" else np.maximum(a,b) if method=="GO" else np.minimum(a,b)
rng=np.random.default_rng(999)
trials=100000
cut=rng.exponential(size=trials)
l=rng.exponential(size=(trials,M))
r=rng.exponential(size=(trials,M))
for method in METHODS:
    alpha=calibrate(method)
    count=np.count_nonzero(cut>alpha*estimate(method,l,r))
    print(f"{method}: alpha={alpha:.4f}, empirical Pfa={count/trials:.6g}, count={count}")
power=rng.exponential(size=192)
power[96]+=10
power[103]+=100
db=lambda p:10*np.log10(np.maximum(p,1e-12))
plt.plot(db(power),label="Synthetic power",color="gray",alpha=.7)
for method in METHODS:
    threshold=np.full(len(power),np.nan)
    for i in range(M+G,len(power)-M-G):
        threshold[i]=calibrate(method)*estimate(method,power[i-G-M:i-G],power[i+G+1:i+G+M+1])
    plt.plot(db(threshold),label=method)
plt.xlabel("Range bin");plt.ylabel("Power (dB)");plt.legend();plt.tight_layout()
plt.savefig("cfar_comparison.png",dpi=200);plt.show()
