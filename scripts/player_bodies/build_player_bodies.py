"""Build per-gender MakeHuman body-shape fields for native-player.glb (all CC0 MakeHuman data)."""
import json, struct, sys, numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as R
import mh, glb
import os
GLB=os.path.join(os.path.dirname(__file__),'../../public/models/dmo-humans/native-player.glb')
OUT=sys.argv[1]
CURRENT=dict(gender=1,age=0.46,muscle=0.43,weight=0.49,proportions=0.58,height=0.5,caucasian=0.7,asian=0.2,african=0.1)
MUSCLES=[0.5,1.0]; WEIGHTS=[0.0,0.5,1.0]
js,b=glb.load(GLB); prim=js['meshes'][0]['primitives'][0]
N=glb.acc(js,b,prim['attributes']['POSITION']).astype(float)
J=glb.acc(js,b,prim['attributes']['JOINTS_0']).astype(int); W=glb.acc(js,b,prim['attributes']['WEIGHTS_0']).astype(float)
skin=js['skins'][0]; joints=skin['joints']; names=[js['nodes'][j]['name'] for j in joints]
parent={c:i for i,n in enumerate(js['nodes']) for c in n.get('children',[])}
def local(i):
    n=js['nodes'][i]; M=np.eye(4)
    if 'matrix' in n: return np.array(n['matrix']).reshape(4,4).T
    M[:3,:3]=R.from_quat(n.get('rotation',[0,0,0,1])).as_matrix()*np.array(n.get('scale',[1,1,1]))
    M[:3,3]=n.get('translation',[0,0,0]); return M
def world(i):
    M=local(i)
    while i in parent: i=parent[i]; M=local(i)@M
    return M
jpos=np.array([world(j)[:3,3] for j in joints])
V,F,G=mh.load_obj(); body=np.array(sorted({i for f,g in zip(F,G) if g=='body' for i in f}))
tris=np.array([[f[0],f[i],f[i+1]] for f,g in zip(F,G) if g=='body' for i in range(1,len(f)-1)])
cur,_=mh.build(V,CURRENT); off=np.array([0,N[:,1].min()-(cur[body,1]*0.1).min(),0])
d,idx=cKDTree(cur[body]*0.1+off).query(N,k=4)
iw=1/np.maximum(d,1e-4)**2; iw/=iw.sum(1,keepdims=True)
print('fit median/p99 mm',np.median(d[:,0])*1e3,np.percentile(d[:,0],99)*1e3)
hj=names.index('head'); headW=(W*(J==hj)).sum(1)
vt=cKDTree(N)
def mass(M):
    P=M*0.1; a,bb,c=P[tris[:,0]],P[tris[:,1]],P[tris[:,2]]
    v=abs(np.einsum('ij,ij->i',a,np.cross(bb,c)).sum()/6); h=np.ptp(P[body,1]); return v*1010,h
manifest=dict(version=1,vertexCount=int(len(N)),joints=names,muscles=MUSCLES,weights=WEIGHTS,unit=1e-4,
              source='MakeHuman 1.1 macro targets (CC0), github.com/makehumancommunity/makehuman',genders={})
for gname,g in (('male',1),('female',0)):
    fields=[];jo=[];bmi=[]
    for m in MUSCLES:
        for w in WEIGHTS:
            p=dict(CURRENT,gender=g,age=0.5,muscle=m,weight=w)
            M,_=mh.build(V,p); kg,h=mass(M); bmi.append(round(kg/h**2,3))
            # Same stature as the native body: height comes from the character's own scale.
            hb=M[body]; base_y=hb[:,1].min(); k=np.ptp(cur[body,1])/np.ptp(hb[:,1])
            M=M.copy(); M[:,1]=(M[:,1]-base_y)*k+cur[body,1].min(); M[:,0]*=k; M[:,2]*=k
            C=(M[body]-cur[body])*0.1
            f=(C[idx]*iw[...,None]).sum(1)
            # Joints move with the surface around them.
            _,near=vt.query(jpos,k=24); jf=f[near].mean(1)
            neck=jf[names.index('neck_01')]
            jf[hj]=neck
            f=f*(1-headW[:,None])+headW[:,None]*neck   # the head moves rigidly; faces come from the head library
            fields.append(np.round(f/1e-4).astype(np.int16)); jo.append(jf.astype(np.float32))
            print(gname,m,w,'max mm',np.abs(f).max()*1e3,'bmi',bmi[-1])
    data=b'WTBS'+struct.pack('<III',1,len(N),len(names))+b''.join(x.tobytes() for x in fields)+b''.join(x.tobytes() for x in jo)
    open(f'{OUT}/{gname}.bin','wb').write(data)
    manifest['genders'][gname]=dict(file=f'{gname}.bin',bmi=bmi,heightM=round(h,3))
json.dump(manifest,open(f'{OUT}/player-bodies.json','w'),indent=1)
