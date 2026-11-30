import json, math, re

def load(path):
    t=json.load(open(path,encoding='utf-8'))
    sc=1e5 if abs(t['lat'][0])>1000 else 1
    return t,sc

def hav(a,b,c,d):
    R=6371000
    p1,p2=math.radians(a),math.radians(c)
    dphi=math.radians(c-a); dl=math.radians(d-b)
    x=math.sin(dphi/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*R*math.asin(math.sqrt(x))

def nearest_pair(ta,sa,tb,sb, step_a=5, step_b=5):
    best=1e18; bi=bj=0
    for i in range(0, ta['count'], step_a):
        la=ta['lat'][i]/sa; lo=ta['lon'][i]/sa
        for j in range(0, tb['count'], step_b):
            lb=tb['lat'][j]/sb; lob=tb['lon'][j]/sb
            d=hav(la,lo,lb,lob)
            if d<best: best=d; bi=i; bj=j
    # refine neighborhood
    for i in range(max(0,bi-step_a), min(ta['count'], bi+step_a+1)):
        la=ta['lat'][i]/sa; lo=ta['lon'][i]/sa
        for j in range(max(0,bj-step_b), min(tb['count'], bj+step_b+1)):
            lb=tb['lat'][j]/sb; lob=tb['lon'][j]/sb
            d=hav(la,lo,lb,lob)
            if d<best: best=d; bi=i; bj=j
    return best, bi, bj

pairs=[
 ('baker_stjoe','harborview_i5'),
 ('baker_stjoe','track_sr9_north','everson'),
 ('nooksack_sr9','skagit_sr20'),
 ('skagit_sr20','harborview_i5'),
 ('chuckanut_sr11','harborview_i5'),
 ('chuckanut_sr11','baker_stjoe'),
]
# fix paths
checks=[
 ('baker I-5', 'live/data/track_baker_stjoe.json', 'live/data/track_harborview_i5.json', (56.79,-1)),
 ('Nugent everson', 'live/data/track_baker_stjoe.json', 'live/data/track_sr9_north.json', (56.79,-1)),
 ('Sedro 9x20', 'live/data/track_nooksack_sr9.json', 'live/data/track_skagit_sr20.json', (79.4,-1)),
 ('Cook/Burlington', 'live/data/track_skagit_sr20.json', 'live/data/track_harborview_i5.json', (65.07,-1)),
 ('Chuck Lakeway', 'live/data/track_chuckanut_sr11.json', 'live/data/track_harborview_i5.json', (0,1)),
 ('Chuck Woburn542', 'live/data/track_chuckanut_sr11.json', 'live/data/track_baker_stjoe.json', (0,1)),
 ('Chuck Bow I5', 'live/data/track_chuckanut_sr11.json', 'live/data/track_harborview_i5.json', (0,1)),
]

for name, pa, pb, scale_a in checks:
    ta,sa=load(pa); tb,sb=load(pb)
    best,i,j=nearest_pair(ta,sa,tb,sb, 8, 8)
    fa=i*ta['stepM']/ta['lengthM']; fb=j*tb['stepM']/tb['lengthM']
    # mp for a if scale
    start,d=scale_a
    if start:
        mpa = start + d * (i*ta['stepM']/1609.344)
    else:
        mpa = fa
    print(f"{name:18s} nearest Δ={best:6.0f}m  A frac={fa:.4f} mp~={mpa:.2f}  B frac={fb:.4f}  A=({ta['lat'][i]/sa:.5f},{ta['lon'][i]/sa:.5f}) B=({tb['lat'][j]/sb:.5f},{tb['lon'][j]/sb:.5f})")
