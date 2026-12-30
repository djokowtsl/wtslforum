import json, struct, numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(path):
    b=open(path,'rb').read()
    assert b[:4]==b'glTF'
    off=12; js=None; binc=None
    while off<len(b):
        ln,ty=struct.unpack('<II',b[off:off+8]); c=b[off+8:off+8+ln]; off+=8+ln
        if ty==0x4E4F534A: js=json.loads(c)
        elif ty==0x004E4942: binc=c
    return js,binc
def acc(js,binc,i):
    a=js['accessors'][i]; v=js['bufferViews'][a['bufferView']]
    dt=CT[a['componentType']]; n=NC[a['type']]
    start=v.get('byteOffset',0)+a.get('byteOffset',0)
    stride=v.get('byteStride',0); isz=np.dtype(dt).itemsize*n
    if stride and stride!=isz:
        raw=np.frombuffer(binc,np.uint8,count=stride*(a['count']-1)+isz,offset=start)
        idx=np.arange(a['count'])[:,None]*stride+np.arange(isz)
        arr=raw[idx].copy().view(dt).reshape(a['count'],n)
    else:
        arr=np.frombuffer(binc,dt,count=a['count']*n,offset=start).reshape(a['count'],n)
    if a.get('normalized'):
        arr=arr.astype(np.float32)/np.iinfo(dt).max
    return arr
