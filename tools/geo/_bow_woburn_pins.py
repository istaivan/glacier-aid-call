import json, math
def load(p):
    t=json.load(open(p,encoding='utf-8')); sc=1e5 if abs(t['lat'][0])>1000 else 1; return t,sc
def hav(a,b,c,d):
    R=6371000; p1,p2=math.radians(a),math.radians(c)
    dphi=math.radians(c-a); dl=math.radians(d-b)
    x=math.sin(dphi/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*R*math.asin(math.sqrt(x))

# Bow end of chuckanut (first 15%) vs I-5
tc,sc=load('live/data/track_chuckanut_sr11.json')
th,sh=load('live/data/track_harborview_i5.json')
best=1e18; bi=bj=0
imax=int(tc['count']*0.20)
for i in range(0, imax, 2):
    la=tc['lat'][i]/sc; lo=tc['lon'][i]/sc
    for j in range(0, th['count'], 6):
        lb=th['lat'][j]/sh; lob=th['lon'][j]/sh
        d=hav(la,lo,lb,lob)
        if d<best: best=d; bi=i; bj=j
# refine
for i in range(max(0,bi-10), min(imax,bi+11)):
    la=tc['lat'][i]/sc; lo=tc['lon'][i]/sc
    for j in range(max(0,bj-20), min(th['count'],bj+21)):
        lb=th['lat'][j]/sh; lob=th['lon'][j]/sh
        d=hav(la,lo,lb,lob)
        if d<best: best=d; bi=i; bj=j
print('Bow band nearest ?', best, 'chuck frac', bi*tc['stepM']/tc['lengthM'], 'I5 frac', bj*th['stepM']/th['lengthM'])
print('chuck', tc['lat'][bi]/sc, tc['lon'][bi]/sc, 'i5', th['lat'][bj]/sh, th['lon'][bj]/sh)

# Woburn: north end chuckanut last 10% vs baker last 5% / low MP
tb,sb=load('live/data/track_baker_stjoe.json')
best=1e18; bi=bj=0
imin=int(tc['count']*0.90)
for i in range(imin, tc['count'], 2):
    la=tc['lat'][i]/sc; lo=tc['lon'][i]/sc
    for j in range(int(tb['count']*0.90), tb['count'], 2):
        lb=tb['lat'][j]/sb; lob=tb['lon'][j]/sb
        d=hav(la,lo,lb,lob)
        if d<best: best=d; bi=i; bj=j
print('Woburn band nearest ?', best, 'chuck frac', bi*tc['stepM']/tc['lengthM'], 'baker frac', bj*tb['stepM']/tb['lengthM'], 'baker mp', 56.79 - (bj*tb['stepM']/1609.344))
