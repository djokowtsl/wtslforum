import json, struct, numpy as np
def write(path, pos, nrm, uv, idx, png_bytes, name):
    bufs=[]; views=[]; accs=[]
    def add(arr, target, comp, typ, minmax=False):
        b=arr.tobytes(); off=sum(len(x) for x in bufs); pad=(-len(b))%4
        bufs.append(b+b'\0'*pad); views.append(dict(buffer=0,byteOffset=off,byteLength=len(b),**({'target':target} if target else {})))
        a=dict(bufferView=len(views)-1,componentType=comp,count=len(arr),type=typ)
        if minmax: a['min']=arr.min(0).tolist(); a['max']=arr.max(0).tolist()
        accs.append(a); return len(accs)-1
    P=add(pos.astype(np.float32),34962,5126,'VEC3',True); N=add(nrm.astype(np.float32),34962,5126,'VEC3'); T=add(uv.astype(np.float32),34962,5126,'VEC2')
    I=add(idx.astype(np.uint32).ravel(),34963,5125,'SCALAR')
    off=sum(len(x) for x in bufs); pad=(-len(png_bytes))%4; bufs.append(png_bytes+b'\0'*pad)
    views.append(dict(buffer=0,byteOffset=off,byteLength=len(png_bytes)))
    binc=b''.join(bufs)
    js=dict(asset=dict(version='2.0',generator='WTSL MakeHuman hair fit'),scene=0,scenes=[dict(nodes=[0])],
        nodes=[dict(mesh=0,name=name)],meshes=[dict(name=name,primitives=[dict(attributes=dict(POSITION=P,NORMAL=N,TEXCOORD_0=T),indices=I,material=0)])],
        materials=[dict(name=name,doubleSided=True,alphaMode='MASK',alphaCutoff=0.4,pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=0.55))],
        textures=[dict(source=0,sampler=0)],samplers=[dict(magFilter=9729,minFilter=9987,wrapS=33071,wrapT=33071)],
        images=[dict(bufferView=len(views)-1,mimeType='image/png')],
        accessors=accs,bufferViews=views,buffers=[dict(byteLength=len(binc))])
    j=json.dumps(js,separators=(',',':')).encode(); j+=b' '*((-len(j))%4)
    out=b'glTF'+struct.pack('<II',2,12+8+len(j)+8+len(binc))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(binc),0x004E4942)+binc
    open(path,'wb').write(out)
