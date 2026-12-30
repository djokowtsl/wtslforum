"""Web skins for native-player.glb from MakeHuman's CC0 skin packs (same UV layout)."""
import os, sys, json, numpy as np
from PIL import Image, ImageFilter
import mh
# Unzipped MakeHuman asset packs (makehuman_system_assets, skins01, skins02), CC0:
# https://static.makehumancommunity.org/assets/assetpacks/index.html
X=os.environ.get('MAKEHUMAN_ASSETS','/tmp/mhassets/x'); OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True)
SKINS={
 'light-male': ('makehuman_system_assets/skins/young_caucasian_male2/young_lightskinned_male_diffuse2.png','MakeHuman system assets (young caucasian male 2)','male'),
 'tan-male': ('skins02/skins/toigo_light_skin_male_bronze/young_lightskinned_male_diffuse_Bronze.png','MargaretToigo (toigo_light_skin_male_bronze)','male'),
 'dark-male': ('makehuman_system_assets/skins/young_african_male/young_darkskinned_male_diffuse.png','MakeHuman system assets (young african male)','male'),
 'light-female': ('makehuman_system_assets/skins/young_caucasian_female2/young_lightskinned_female_diffuse2.png','MakeHuman system assets (young caucasian female 2)','female'),
 'tan-female': ('skins01/skins/toigo_light_skin_female_bronze/young_lightskinned_female_diffuse_Bronze.png','MargaretToigo (toigo_light_skin_female_bronze)','female'),
 'dark-female': ('makehuman_system_assets/skins/young_african_female/young_darkskinned_female_diffuse.png','MakeHuman system assets (young african female)','female'),
 'medium': ('skins01/skins/cutoff3d_indian_female_skin/indian_skin2e.png','cutoff3d (cutoff3d_indian_female_skin)','both'),
 'medium-dark': ('skins01/skins/callharvey3d_midtoned_female/harvey_midtoned_female_diffuse.png','callharvey3d (callharvey3d_midtoned_female)','both'),
}
S=2048
# Where each texel is on the body (MakeHuman UVs, current native shape).
V,F,G=mh.load_obj(); VT=[];FT=[]
for l in open(mh.D+'/3dobjs/base.obj'):
    if l.startswith('vt '): VT.append([float(x) for x in l.split()[1:3]])
    elif l.startswith('f '): FT.append([int(t.split('/')[1])-1 for t in l.split()[1:]])
VT=np.array(VT)
cur,_=mh.build(V,dict(gender=1,age=0.46,muscle=0.43,weight=0.49,proportions=0.58,height=0.5,caucasian=0.7,asian=0.2,african=0.1))
P=cur*0.1; body=[i for i,g in enumerate(G) if g=='body']; ymin=min(P[F[i]][:,1].min() for i in body); P[:,1]-=ymin
region=np.zeros((S,S),np.uint8)  # 0 none, 1 hidden under shorts, 2 limbs, 3 other skin
for fi in body:
    f=F[fi]; ft=FT[fi]
    for k in range(1,len(f)-1):
        tri=[0,k,k+1]; uv=VT[[ft[t] for t in tri]]*S; uv[:,1]=S-uv[:,1]; p=P[[f[t] for t in tri]]
        c=p.mean(0); x,y=abs(c[0]),c[1]
        lab=1 if (0.70<y<1.04 and x<0.21) else 4 if (1.36<y<1.50 and x<0.09) else 2 if (x>0.21 or y<0.70) else 3
        x0,y0=np.floor(uv.min(0)).astype(int); x1,y1=np.ceil(uv.max(0)).astype(int)
        xs,ys=np.meshgrid(np.arange(max(x0,0),min(x1+1,S)),np.arange(max(y0,0),min(y1+1,S)))
        if xs.size==0: continue
        a,b,cc=uv; d=(b[1]-cc[1])*(a[0]-cc[0])+(cc[0]-b[0])*(a[1]-cc[1])
        if abs(d)<1e-9: continue
        l1=((b[1]-cc[1])*(xs+.5-cc[0])+(cc[0]-b[0])*(ys+.5-cc[1]))/d; l2=((cc[1]-a[1])*(xs+.5-cc[0])+(a[0]-cc[0])*(ys+.5-cc[1]))/d
        inside=(l1>=-0.02)&(l2>=-0.02)&(1-l1-l2>=-0.02)
        region[ys[inside],xs[inside]]=lab
from scipy.ndimage import gaussian_filter
def inpaint(img,mask):
    """Fill masked texels with the surrounding skin (normalized Gaussian fill, coarse to fine)."""
    a=img.astype(float); w=(~mask).astype(float); out=a.copy(); filled=~mask
    for sigma in (6,16,40,120):
        num=np.dstack([gaussian_filter(a[...,c]*w,sigma) for c in range(3)]); den=gaussian_filter(w,sigma)[...,None]
        est=num/np.maximum(den,1e-6); ok=(den[...,0]>0.02)&~filled
        out[ok]=est[ok]; filled|=ok
    out[~filled]=a[~mask].mean(0)
    return out
manifest=dict(version=1,size=S,skins=[])
for key,(path,credit,gender) in SKINS.items():
    im=np.asarray(Image.open(f'{X}/{path}').convert('RGB').resize((S,S),Image.LANCZOS))
    hidden=(region==1)|(region==0)
    out=inpaint(im,hidden)
    # Soften the fill's edge.
    blur=np.asarray(Image.fromarray(out.astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(float)
    edge=np.asarray(Image.fromarray((hidden*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10))).astype(float)[...,None]/255
    out=out*(1-edge)+blur*edge
    Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(f'{OUT}/{key}.jpg',quality=84,optimize=True,progressive=True)
    # The neck meets the face, so the tint is set where they join.
    neck=im[region==4].reshape(-1,3).astype(float); mean=np.median(neck,0)/255
    manifest['skins'].append(dict(key=key,file=f'{key}.jpg',gender=gender,mean=[round(float(v),4) for v in mean],credit=credit))
    print(key, (mean*255).round(), os.path.getsize(f'{OUT}/{key}.jpg')//1024,'KB')
# Fine skin detail: a normal map from a light skin's pore-scale luminance.
ref=np.asarray(Image.open(f'{X}/{SKINS["light-male"][0]}').convert('L').resize((1024,1024),Image.LANCZOS)).astype(float)/255
hp=ref-np.asarray(Image.fromarray((ref*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))).astype(float)/255
gy,gx=np.gradient(hp*6.0); n=np.dstack([-gx,-gy,np.ones_like(gx)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
Image.fromarray(((n*0.5+0.5)*255).astype(np.uint8)).save(f'{OUT}/skin-detail-normal.jpg',quality=88)
json.dump(manifest,open(f'{OUT}/player-skins.json','w'),indent=1)
