import numpy as np, os, functools
# A checkout of github.com/makehumancommunity/makehuman (CC0): set MAKEHUMAN_DATA to its makehuman/data folder.
D=os.environ.get('MAKEHUMAN_DATA', '/tmp/mh/makehuman/data')
def load_obj():
    V=[];F=[];grp=None;G=[]
    for line in open(f'{D}/3dobjs/base.obj'):
        if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '): grp=line.split()[1]
        elif line.startswith('f '):
            F.append([int(t.split('/')[0])-1 for t in line.split()[1:]]); G.append(grp)
    return np.array(V,np.float64),F,G
@functools.lru_cache(None)
def target(rel):
    p=f'{D}/targets/{rel}'
    if not os.path.exists(p): return None
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter("ignore"); a=np.loadtxt(p,comments="#")
    if a.size==0: return None
    a=a.reshape(-1,4); return a[:,0].astype(int),a[:,1:]
def two(v,lo,hi):
    if v<0.5: return {lo:max(0,1-v*2),'average':1-max(0,1-v*2)}
    return {hi:max(0,(v-0.5)*2),'average':1-max(0,(v-0.5)*2)}
def ages(a):
    if a<0.5:
        young=max(0,(a-0.1875)*3.2); baby=max(0,1-a*5.333); child=max(0,min(1,5.333*a)-young)
        return {'baby':baby,'child':child,'young':young}
    old=max(0,a*2-1); return {'young':1-old,'old':old}
def weights(p):
    W={}
    g={'male':p['gender'],'female':1-p['gender']}
    A=ages(p['age']); M=two(p['muscle'],'minmuscle','maxmuscle'); Wt=two(p['weight'],'minweight','maxweight')
    H=two(p['height'],'minheight','maxheight'); P=two(p['proportions'],'uncommonproportions','idealproportions')
    race={k:p.get(k,1/3) for k in ('african','asian','caucasian')}; s=sum(race.values()); race={k:v/s for k,v in race.items()}
    for gn,gv in g.items():
        for an,av in A.items():
            for rn,rv in race.items():
                W[f'macrodetails/{rn}-{gn}-{an}.target']=W.get(f'macrodetails/{rn}-{gn}-{an}.target',0)+gv*av*rv
            for mn,mv in M.items():
                mm='averagemuscle' if mn=='average' else mn
                for wn,wv in Wt.items():
                    ww='averageweight' if wn=='average' else wn
                    base=gv*av*mv*wv
                    W[f'macrodetails/universal-{gn}-{an}-{mm}-{ww}.target']=base
                    for hn,hv in H.items():
                        if hn!='average': W[f'macrodetails/height/{gn}-{an}-{mm}-{ww}-{hn}.target']=base*hv
                    for pn,pv in P.items():
                        if pn!='average': W[f'macrodetails/proportions/{gn}-{an}-{mm}-{ww}-{pn}.target']=base*pv
    return {k:v for k,v in W.items() if v>1e-6}
def build(base,p):
    V=base.copy(); missing=[]
    for rel,w in weights(p).items():
        t=target(rel)
        if t is None: missing.append(rel); continue
        V[t[0]]+=w*t[1]
    return V,missing
