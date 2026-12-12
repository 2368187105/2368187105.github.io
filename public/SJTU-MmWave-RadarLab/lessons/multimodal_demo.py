"""Synthetic projection and asynchronous 1D sensor fusion, NumPy only.
Not a full 3D multimodal SLAM implementation."""
import numpy as np
rng=np.random.default_rng(13)
p=np.column_stack((rng.uniform(-1.2,1.2,25),rng.uniform(2,6,25),rng.uniform(-.85,.85,25)))
def project(p,yaw=0,tx=0,offset=0,speed=1):
    c,s=np.cos(np.deg2rad(yaw)),np.sin(np.deg2rad(yaw))
    x=c*p[:,0]-s*p[:,1]+.06+tx-speed*offset/1000
    y=-p[:,2]+.03;z=s*p[:,0]+c*p[:,1]+.1
    return np.column_stack((420*x/z+320,420*y/z+240))
print("Projection RMSE:",np.sqrt(np.mean(np.sum((project(p,3,.08,80)-project(p))**2,axis=1))))
dt=.05;F=np.array([[1,dt,-dt**2/2],[0,1,-dt],[0,0,1]])
G=np.array([dt**2/2,dt,0]);Q=.06**2*np.outer(G,G)+np.diag([0,0,1e-7])
rows=[];p=v=0.
for k in range(1,801):
    t=k*dt;a=.17*np.sin(.45*(t-dt))+.10*np.cos(.18*(t-dt))
    p+=v*dt+a*dt**2/2;v+=a*dt
    am=a+.035+.06*rng.normal()
    zr=v+.10*rng.normal() if k%10==0 else None
    zv=p+.16*rng.normal() if k%20==0 and not 10<=t<=25 else None
    if zr is not None and 20<=t<=32:zr+=.8
    rows.append((t,p,v,am,zr,zv))
for name,use_r,use_v in [('IMU',False,False),('IMU+radar',True,False),('IMU+vision',False,True),('all',True,True)]:
    x=np.zeros(3);P=np.diag([.001,.001,.01]);errors=[]
    for t,p,v,am,zr,zv in rows:
        x=F@x+G*am;P=F@P@F.T+Q
        for z,H,sig,use in [(zr,np.array([0,1,0]),1.2 if 20<=t<=32 else .1,use_r),(zv,np.array([1,0,0]),.16,use_v)]:
            if not use or z is None:continue
            R=sig**2;S=H@P@H+R;e=z-H@x
            if abs(e)>3*np.sqrt(S):continue
            K=P@H/S;x+=K*e;L=np.eye(3)-np.outer(K,H);P=L@P@L.T+R*np.outer(K,K)
        errors.append(x[0]-p)
    print(name,'position RMSE',np.sqrt(np.mean(np.square(errors))))
