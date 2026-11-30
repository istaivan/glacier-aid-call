/* Inspect the actual renderer triangles, independent of groundAt's assumptions. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args=process.argv.slice(2);
function option(name,fallback){const i=args.indexOf(name);return i<0?fallback:args[i+1];}
const stage=option('--stage','baker_stjoe');
const fromMP=Number(option('--from-mp','55')),toMP=Number(option('--to-mp','49'));
const stepMP=Number(option('--step-mp','.25'));
if(!Number.isFinite(fromMP)||!Number.isFinite(toMP)||!(stepMP>0)||!Number.isFinite(stepMP))
  throw new Error('Finite mileposts and a positive step are required');
const require=createRequire(import.meta.url);
globalThis.window=globalThis;
globalThis.THREE=require(path.join(root,'live/vendor/three.min.js'));
globalThis.fetch=async url=>{const p=path.join(root,'live',url);return {ok:fs.existsSync(p),json:async()=>JSON.parse(fs.readFileSync(p,'utf8'))};};
// 2026-09-18: worldsurface.js is part of the runtime now; --ribbon restores
// the A/B fallback so the baseline can still be reproduced.
if(args.includes('--ribbon'))globalThis.__aidDebug={ribbonTerrain:true};
for(const name of ['track','worldsurface','render3d']) (0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const t=await AidTrack.load(stage);
const r=Object.assign(Object.create(AidRender.Renderer.prototype),{
  track:t,era:{snow:0xffffff,rock:0x777777,meadow:0x447744,forest:0x224422},
  scene:new THREE.Scene(),rebuildRoad(){},rebuildProps(){}
});
r.buildCorridor();
// Diagnostic only: test the proposed local-radius clamp before changing the
// shared positioning API. A local non-inverting strip need not be globally
// non-overlapping at switchbacks; actual mesh intersections decide the result.
const radiusExperiment=args.includes('--radius-clamp-experiment');
if(radiusExperiment){
  const original=r.posAtMetres;
  r.posAtMetres=function(m,lat,out){
    const a=this.centreAt(m-2,{}),b=this.centreAt(m,{}),c=this.centreAt(m+2,{});
    const ax=b.x-a.x,az=b.z-a.z,bx=c.x-b.x,bz=c.z-b.z;
    const length=(Math.hypot(ax,az)+Math.hypot(bx,bz))*.5;
    const k=length>1e-6?Math.atan2(bx*az-bz*ax,bx*ax+bz*az)/length:0;
    if(k*lat>.95)lat=.95/k;
    return original.call(this,m,lat,out);
  };
}
function surfaces(x,z){
  const p=r.terrPos, hits=[];
  for(let i=0;i<p.length;i+=9){
    const ax=p[i],az=p[i+2],bx=p[i+3],bz=p[i+5],cx=p[i+6],cz=p[i+8];
    if(x<Math.min(ax,bx,cx)||x>Math.max(ax,bx,cx)||z<Math.min(az,bz,cz)||z>Math.max(az,bz,cz))continue;
    const den=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
    if(Math.abs(den)<1e-8)continue;
    const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/den;
    const v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/den,w=1-u-v;
    if(u< -1e-6||v< -1e-6||w< -1e-6)continue;
    hits.push({y:u*p[i+1]+v*p[i+4]+w*p[i+7],triangle:i/9});
  }
  return hits;
}
const rows=[];
const direction=toMP>=fromMP?1:-1;
for(let index=0;index<=Math.floor(Math.abs(toMP-fromMP)/stepMP+1e-8);index++){
  const mp=fromMP+direction*index*stepMP;
  const s=t.metresAtMilepost(mp),st=s/t.step;
  r.rebuild(Math.floor(st));
  const road=r.posAtMetres(s,0,{}),above=surfaces(road.x,road.z).filter(h=>h.y>road.y+2);
  const props=[];
  for(const lateral of [-170,-90,-40,-18,18,40,90,170]){
    const p=r.posAtMetres(s,lateral,{}),y=p.y+t.groundAt(st,lateral);
    const hits=surfaces(p.x,p.z);
    const nearest=hits.sort((a,b)=>Math.abs(a.y-y)-Math.abs(b.y-y))[0];
    props.push({lateral,placementY:y,nearestSurfaceY:nearest?.y??null,errorM:nearest?y-nearest.y:null});
  }
  rows.push({mp,station:st,roadY:road.y,overhead:above,props});
}
const summary={samples:rows.length,roadSamplesObscured:rows.filter(r=>r.overhead.length).length,
  overheadHits:rows.reduce((n,r)=>n+r.overhead.length,0),
  maxOverheadM:Math.max(0,...rows.flatMap(r=>r.overhead.map(h=>h.y-r.roadY))),
  missingPropSurfaces:rows.flatMap(r=>r.props).filter(p=>p.errorM===null).length,
  maxPropErrorM:Math.max(0,...rows.flatMap(r=>r.props).filter(p=>p.errorM!==null).map(p=>Math.abs(p.errorM)))};
const out={note:'Actual rendered triangle intersections; no props or scenery instantiated. Ground-only diagnostic, not a visual acceptance result.',stage,radiusExperiment,summary,rows};
const output=path.resolve(root,option('--report','docs/diagnostics/terrain_surface_baseline.json'));
fs.writeFileSync(output,JSON.stringify(out,null,2)+'\n');
console.log('Wrote '+output);
console.log(JSON.stringify(summary));
