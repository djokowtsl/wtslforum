import io, os, sys, json, numpy as np
from PIL import Image
import mh, hairfit, glb, glbw
OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True)
CURRENT=dict(gender=1,age=0.46,muscle=0.43,weight=0.49,proportions=0.58,height=0.5,caucasian=0.7,asian=0.2,african=0.1)
GLB=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/models/dmo-humans/native-player.glb')
js,b=glb.load(GLB); N=glb.acc(js,b,js['meshes'][0]['primitives'][0]['attributes']['POSITION'])
V,F,G=mh.load_obj(); body=sorted({i for f,g in zip(F,G) if g=='body' for i in f})
cur,_=mh.build(V,CURRENT); yoff=N[:,1].min()-(cur[body,1]*0.1).min()
TEX=dict(afro01='afro_diffuse.png')
info={}
# Styles used on the Forum (see components/DmoPlayerHair.ts).
for style in ['short01','short02','short04','ponytail01']:
    HV,VT,HF=hairfit.read_obj(f'{hairfit.A}/{style}/{style}.obj')
    P=hairfit.fit(style,cur)*0.1; P[:,1]+=yoff
    key={}; pos=[];uvs=[];tri=[]
    for f in HF:
        ids=[]
        for v,t in f:
            k=(v,t)
            if k not in key: key[k]=len(pos); pos.append(P[v]); uvs.append(VT[t] if t>=0 else (0,0))
            ids.append(key[k])
        for i in range(1,len(ids)-1): tri.append((ids[0],ids[i],ids[i+1]))
    pos=np.array(pos); uv=np.array(uvs); uv[:,1]=1-uv[:,1]; tri=np.array(tri)
    n=np.zeros_like(pos); fn=np.cross(pos[tri[:,1]]-pos[tri[:,0]],pos[tri[:,2]]-pos[tri[:,0]])
    for k in range(3): np.add.at(n,tri[:,k],fn)
    n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
    img=Image.open(f'{hairfit.A}/{style}/{TEX.get(style,style+"_diffuse.png")}').convert('RGBA').resize((1024,1024),Image.LANCZOS)
    a=np.asarray(img).astype(float)/255; lum=(a[...,:3]@[0.3,0.59,0.11])
    m=lum[a[...,3]>0.5].mean() if (a[...,3]>0.5).any() else lum.mean()
    # Neutral strands: keep the light and dark streaks, brightened so any colour can tint them.
    L=np.clip(lum/m*0.78,0,1)
    out=np.dstack([L*255,a[...,3]*255]).astype(np.uint8)
    buf=io.BytesIO(); Image.fromarray(out,'LA').save(buf,'PNG',optimize=True)
    glbw.write(f'{OUT}/{style}.glb',pos,n,uv,tri,buf.getvalue(),f'makehuman-hair-{style}')
    info[style]=dict(vertices=len(pos),triangles=len(tri),bytes=os.path.getsize(f'{OUT}/{style}.glb'))
    print(style,info[style])
