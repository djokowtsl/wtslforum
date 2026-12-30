import os, numpy as np, mh
# The hair folder of MakeHuman's CC0 system assets pack.
A=os.path.join(os.environ.get('MAKEHUMAN_ASSETS','/tmp/mhassets/x'),'makehuman_system_assets/hair')
def read_obj(path):
    V=[];VT=[];F=[]
    for l in open(path):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): VT.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('f '):
            F.append([tuple(int(p) - 1 if p else -1 for p in (t.split('/') + ['', ''])[:2]) for t in l.split()[1:]])
    return np.array(V),np.array(VT),F
def read_mhclo(path):
    scales={};refs=[];inv=False
    for l in open(path):
        s=l.split()
        if not s or s[0].startswith('#'): continue
        if inv and s[0] in ('material','delete_verts','name','tag'): continue
        if s[0] in ('x_scale','y_scale','z_scale'): scales[s[0][0]]=(int(s[1]),int(s[2]),float(s[3]))
        elif s[0]=='verts': inv=True; continue
        elif inv:
            if len(s)==9: refs.append(([int(x) for x in s[:3]],[float(x) for x in s[3:6]],[float(x) for x in s[6:9]]))
            elif len(s)==1: refs.append(([int(s[0])]*3,[1,0,0],[0,0,0]))
            elif len(s)==2 and not s[0].lstrip('-').replace('.','').isdigit(): continue
            else: continue
    return scales,refs
def fit(style, basecoords):
    scales,refs=read_mhclo(f'{A}/{style}/{style}.mhclo')
    sc=np.array([abs(basecoords[scales[a][0]][i]-basecoords[scales[a][1]][i])/scales[a][2] for i,a in enumerate('xyz')])
    out=np.array([sum(w*basecoords[v] for v,w in zip(vs,ws))+np.array(off)*sc for vs,ws,off in refs])
    return out
