"""Train a small CNN and PointNet-style classifier on synthetic line images.
Requires torch, numpy. Not actual radar data or full PointNet.
"""
import torch
from torch import nn
import numpy as np
torch.manual_seed(89)
torch.set_num_threads(2)
def data(n,seed,noise):
    r=np.random.default_rng(seed)
    y,x=np.mgrid[:16,:16];imgs=[];labels=[]
    for i in range(n):
        cx,cy=r.uniform(3,13,2);amp=r.uniform(.65,1)
        h=amp*np.exp(-((y-cy)**2/1.2+(x-cx)**2/25))
        v=amp*np.exp(-((x-cx)**2/1.2+(y-cy)**2/25))
        imgs.append((h if i%2==0 else v)+noise*r.random((16,16)));labels.append(i%2)
    return torch.tensor(np.array(imgs),dtype=torch.float32)[:,None],torch.tensor(labels)
def points(x):
    vals,idx=x.flatten(1).topk(32,dim=1)
    return torch.stack(((idx%16-7.5)/7.5,(idx//16-7.5)/7.5,vals),dim=-1)
class PointModel(nn.Module):
    def __init__(self):
        super().__init__();self.mlp=nn.Sequential(nn.Linear(3,32),nn.ReLU(),nn.Linear(32,32),nn.ReLU());self.head=nn.Linear(32,2)
    def forward(self,x):
        return self.head(self.mlp(x).amax(dim=1))
cnn=nn.Sequential(nn.Conv2d(1,8,3),nn.ReLU(),nn.AdaptiveMaxPool2d(1),nn.Flatten(),nn.Linear(8,2))
train=data(256,11,.15);test=data(128,22,.15);ood=data(128,33,.7)
for name,model,encode in [('CNN',cnn,lambda x:x),('PointNet-style',PointModel(),points)]:
    opt=torch.optim.Adam(model.parameters(),lr=.003)
    for epoch in range(30):
        model.train()
        for idx in torch.randperm(len(train[1])).split(32):
            loss=nn.functional.cross_entropy(model(encode(train[0][idx])),train[1][idx]);opt.zero_grad();loss.backward();opt.step()
    model.eval()
    with torch.no_grad():
        for split,(x,y) in [('train',train),('test',test),('noise test',ood)]:
            pred=model(encode(x));print(name,split,(pred.argmax(1)==y).float().mean().item())
        if name=='PointNet-style':
            p=points(test[0]);print('permutation max error',(model(p)-model(p.flip(1))).abs().max().item())
