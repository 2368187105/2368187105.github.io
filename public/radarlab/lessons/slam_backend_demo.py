"""Synthetic linear Radar-IMU fusion and fixed-orientation position graph.
Not a full ESKF or nonlinear SE(2) optimizer. Requires numpy, matplotlib.
"""
import numpy as np
import matplotlib.pyplot as plt
rng=np.random.default_rng(19)
dt=.05;F=np.array([[1,dt,-.5*dt*dt],[0,1,-dt],[0,0,1.]])
G=np.array([.5*dt*dt,dt,0]);Q=.06**2*np.outer(G,G)+np.diag([0,0,1e-7])
x=np.zeros(3);P=np.diag([.0001,.0001,.01]);H=np.array([0,1.,0]);R=.12**2
pt=vt=pi=vi=0.;rows=[]
for k in range(1,601):
    t=k*dt;a=.22*np.sin(.55*(t-dt))+.12*np.cos(.17*(t-dt));am=a+.04+.06*rng.normal()
    pt+=vt*dt+.5*a*dt*dt;vt+=a*dt;pi+=vi*dt+.5*am*dt*dt;vi+=am*dt
    x=F@x+G*am;P=F@P@F.T+Q
    if k%10==0:
        z=vt+.12*rng.normal()+(rng.choice([-1.4,1.4]) if rng.random()<.1 else 0)
        e=z-H@x;S=H@P@H+R
        if abs(e)<=3*np.sqrt(S):
            K=P@H/S;x+=K*e;L=np.eye(3)-np.outer(K,H);P=L@P@L.T+R*np.outer(K,K)
    rows.append([t,pi-pt,x[0]-pt,x[2]])
a=np.array(rows);plt.figure();plt.plot(a[:,0],a[:,1],label='IMU error');plt.plot(a[:,0],a[:,2],label='fused error');plt.legend();plt.xlabel('Time (s)');plt.ylabel('Position error (m)')
truth=np.vstack(([0,0],np.cumsum(np.repeat([[.4,0],[0,.4],[-.4,0],[0,-.4]],8,axis=0),axis=0)))
d=np.diff(truth,axis=0)+[.048,.024]+rng.normal(0,.018,(32,2))
odom=np.vstack(([0,0],np.cumsum(d,axis=0)))
edges=[(i,i+1,v,.06) for i,v in enumerate(d)]+[(0,32,np.zeros(2),.12)]
x=odom.copy()
for _ in range(15):
    A=[];B=[]
    for i,j,z,s in edges:
        r=np.linalg.norm(x[j]-x[i]-z)/s;w=np.sqrt(min(1,2.5/max(r,1e-12)))/s
        row=np.zeros(33);row[i]=-w;row[j]=w
        A.append(row[1:]);B.append(w*z)
    x=np.vstack(([0,0],np.linalg.lstsq(A,B,rcond=None)[0]))
plt.figure()
for name,p in [('truth',truth),('odometry',odom),('optimized',x)]:plt.plot(*p.T,label=name)
plt.axis('equal');plt.legend();plt.tight_layout();plt.show()
