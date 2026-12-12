"""Ideal grid exploration baseline; standard library only.
Not real radar SLAM. No drift, dynamic objects or scan matching."""
import math,heapq
W,H=32,24
walls={(x,y) for x in range(W) for y in range(H) if x in (0,W-1) or y in (0,H-1) or (x==15 and y not in (6,7,17,18))}
pos=(3,3);m={};steps=0
def nb(p):
    x,y=p
    return [(a,b) for a,b in [(x+1,y),(x-1,y),(x,y+1),(x,y-1)] if 0<=a<W and 0<=b<H]
def scan(p):
    free={p};hits=set()
    for k in range(72):
        th=k*math.pi/36
        for j in range(1,25):
            q=(p[0]+round(j*.25*math.cos(th)),p[1]+round(j*.25*math.sin(th)))
            if not (0<=q[0]<W and 0<=q[1]<H):break
            if q in walls:hits.add(q);break
            free.add(q)
    for q in free-hits:m[q]=max(-4,m.get(q,0)-.55)
    for q in hits:m[q]=min(4,m.get(q,0)+1.1)
def astar(start,goal):
    def h(p):return abs(p[0]-goal[0])+abs(p[1]-goal[1])
    heap=[(h(start),0,start)];dist={start:0};prev={}
    while heap:
        _,d,p=heapq.heappop(heap)
        if d!=dist[p]:continue
        if p==goal:
            path=[p]
            while p in prev:p=prev[p];path.append(p)
            return path[::-1]
        for q in nb(p):
            if m.get(q,0)<-.5 and d+1<dist.get(q,float('inf')):
                dist[q]=d+1;prev[q]=p;heapq.heappush(heap,(d+1+h(q),d+1,q))
    return []
scan(pos)
for steps in range(400):
    best=None
    for p in m:
        if p==pos or m[p]>=-.5 or not any(abs(m.get(q,0))<=.5 for q in nb(p)):continue
        path=astar(pos,p)
        if len(path)<2:continue
        gain=sum(abs(m.get((p[0]+dx,p[1]+dy),0))<=.5 for dx in range(-2,3) for dy in range(-2,3) if 0<=p[0]+dx<W and 0<=p[1]+dy<H)
        score=gain/(1+.3*(len(path)-1))
        if best is None or score>best[0]:best=score,path
    if best is None:break
    pos=best[1][1]
    if pos in walls:raise RuntimeError('collision')
    scan(pos)
free=W*H-len(walls)
print('steps',steps,'free coverage',sum(v<-.5 and p not in walls for p,v in m.items())/free)
for y in reversed(range(H)):
    print(''.join('R' if (x,y)==pos else '#' if m.get((x,y),0)>.5 else '.' if m.get((x,y),0)<-.5 else '?' for x in range(W)))
