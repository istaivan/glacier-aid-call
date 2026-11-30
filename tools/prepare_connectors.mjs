/* Map surveyed ramp ends to the game's shared carriageway reference line.
 * This is a local rendering adaptation, not newly surveyed pavement. Keep the
 * original OSM chains and report every displacement. No long road is rebuilt. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
(0,eval)(fs.readFileSync(path.join(root,'live/js/track.js'),'utf8'));
const args=process.argv.slice(2);
const option=(key,fallback)=>{const i=args.indexOf('--'+key);return i<0?fallback:args[i+1];};
const audit=JSON.parse(fs.readFileSync(path.resolve(root,option('audit','docs/diagnostics/sunset_connector_candidates.json'))));
const input=path.resolve(root,option('input','_out/connector-candidates'));
const output=path.resolve(root,option('output','_out/connector-ready'));
const report=path.resolve(root,option('report','docs/diagnostics/sunset_connector_ready.json'));
for(const route of audit.paths)if(fs.existsSync(path.join(output,'track_'+route.id+'.json')))throw Error('Existing prepared geometry retained: '+route.id);
const mix=(a,b,f)=>a+(b-a)*f;
function sample(values,q){const i=Math.max(0,Math.min(values.length-2,Math.floor(q)));return mix(values[i],values[i+1],Math.max(0,Math.min(1,q-i)));}
function smooth(values,passes){for(let p=0;p<passes;p++){const src=values.slice();for(let i=1;i<values.length-1;i++)values[i]=.25*src[i-1]+.5*src[i]+.25*src[i+1];}return values;}
const ready=[],rows=[],review=[];
for(const route of audit.paths){
  const data=JSON.parse(fs.readFileSync(path.join(input,'track_'+route.id+'.json')));
  const roundabout=route.ways.some(w=>w.tags?.junction==='roundabout');
  const spacing=roundabout?5:20,originalCount=data.count;
  const from=await AidTrack.load(route.fromRoad),to=await AidTrack.load(route.toRoad);
  const latitude=data.origin.lat,longitude=data.origin.lon;
  const sx=111320*Math.cos(latitude*Math.PI/180),sz=111320;
  const xy=p=>[(p.lon-longitude)*sx,(p.lat-latitude)*sz];
  // Recover full-precision surveyed centreline; candidate quantization must not
  // make a 20m sample zigzag and create an artificial tight corner.
  const surveyed=route.coordinates.map(([lon,lat])=>xy({lat,lon}));
  const dist=[0];for(let i=1;i<surveyed.length;i++)dist.push(dist[i-1]+Math.hypot(surveyed[i][0]-surveyed[i-1][0],surveyed[i][1]-surveyed[i-1][1]));
  function pointAt(m){let i=0;while(i<dist.length-2&&dist[i+1]<m)i++;const f=(m-dist[i])/(dist[i+1]-dist[i]||1);return [mix(surveyed[i][0],surveyed[i+1][0],f),mix(surveyed[i][1],surveyed[i+1][1],f)];}
  const pins=[route.sourcePin.metres,route.destinationPin.metres];
  const hosts=[from,to],ends=[0,1];
  const offsets=ends.map((end)=>{
    const host=hosts[end],pin=pins[end],target=xy(host.geographicAt(pin));
    const original=surveyed[end?surveyed.length-1:0],at=end?data.count-1:0;
    const delta=[target[0]-original[0],target[1]-original[1]];
    const dz=sample(Array.from(host.roadZ),pin/host.step)-data.roadZ[at]/4;
    let limit=route.id==='sunset_i5_nb_entry'&&end===1?23:
      route.id==='sunset_i5_nb_exit'&&end===0?16:2;
    // An end already inside the ordinary 2 m guard needs no adaptation at
    // all (2026-09-17, exit 275: the NB exit leaves the I-5 carriageway
    // 19.5 m off the reference line but lands 0.04 m from the two-way SR-543
    // mainline); the declared figure is only validated where it is used.
    const declaredEnd=route.carriagewayAdaptation&&route.carriagewayAdaptation[end?'destinationGapM':'sourceGapM'];
    if(route.carriagewayAdaptation&&Number.isFinite(declaredEnd)&&declaredEnd<=2){
      if(Math.abs(declaredEnd-Math.hypot(...delta))>.05)
        throw Error('Carriageway adaptation does not match authored measurement '+route.id+' '+end);
    } else if(route.carriagewayAdaptation){
      const declared=route.carriagewayAdaptation[end?'destinationGapM':'sourceGapM'];
      const shared=route.sharedCorridor&&route.ways.every(w=>w.tags?.ref===route.sharedCorridor.ref);
      // DIVIDED CARRIAGEWAY (2026-09-17, Meridian exit 256 / Burlington exit 230):
      // the shipped I-5 tracks follow one carriageway and the arterials are one
      // two-way reference line, so a ramp leaving the OTHER carriageway/lane is
      // displaced by one roadway width. The Sunset ramps carried this as two
      // hard-coded exceptions (16 m / 23 m); a declared, per-end, measured
      // adaptation generalises it without widening the ordinary 2 m guard. It
      // is only honoured when the terminal way at that end is one-way pavement.
      const terminalWay=route.ways[end?route.ways.length-1:0],terminalOneWay=terminalWay&&terminalWay.tags&&
        (terminalWay.tags.oneway==='yes'||/^(motorway|motorway_link|trunk_link)$/.test(terminalWay.tags.highway||''));
      const divided=route.carriagewayAdaptation.kind==='dividedCarriageway'&&terminalOneWay;
      const maximum=shared?21:divided?25:18;
      if((!roundabout&&!shared&&!divided)||!Number.isFinite(declared)||declared>maximum||
          route.carriagewayAdaptation.maximumM>maximum||Math.abs(declared-Math.hypot(...delta))>.05)
        throw Error('Carriageway adaptation does not match authored measurement '+route.id+' '+end);
      limit=Math.max(2,declared+.05);
    }
    // Both aliases of Wiser Lake's southbound exit meet an older reference
    // profile 2.28-2.52m above the fresh, laterally separated DEM sample.
    // Tie this measured local datum difference to the existing road; retain
    // the normal 2m guard elsewhere and still enforce the final 9% grade.
    const wiserExit=end===1&&['guide_sr539_circle_121297328_reverse','lynden_vgh_circle_121297328_reverse'].includes(route.id);
    // HOST STRUCTURE APPROACH (2026-09-18, exit 231): when the host road's
    // sample at the pin lies on a structure approach (its deck ease lifted it
    // above bare earth) a ramp end draped on bare DEM sits 2-4 m below it.
    // The Wiser Lake datum above was the first instance, hard-coded; this is
    // the declared, per-end form: honoured only when the host carries a
    // bridge flag within 400 m of the pin, capped at 4 m, and recorded.
    const datum=route.seamDatum&&route.seamDatum.end===end?route.seamDatum:null;
    let datumLimit=2;
    if(datum){
      const hb=host.bridge||[],pi=Math.round(pin/host.step),reach=Math.round(400/host.step);
      let nearStructure=false;for(let k=Math.max(0,pi-reach);k<=Math.min(hb.length-1,pi+reach);k++)if(hb[k]){nearStructure=true;break;}
      // MEASURED form (2026-09-18, exit 226): a gore on an elevated freeway
      // mainline (I-5 through Mount Vernon) sits 3-9 m above the bare-earth
      // ramp drape. Here the declaration must state the measured runtime
      // difference to 0.3 m and the host must be a divided freeway; the
      // 120 m blend then IS the ramp descending from the viaduct.
      const measured=Number.isFinite(datum.measuredM)&&host.divided&&Math.abs(Math.abs(dz)-datum.measuredM)<=.3&&datum.heightLimitM<=9;
      if(!measured&&(!nearStructure||!(datum.heightLimitM>2&&datum.heightLimitM<=4)))
        throw Error('Seam datum declaration not supported by the host geometry '+route.id+' '+end+' dz '+dz.toFixed(2));
      datumLimit=datum.heightLimitM;
    }
    const heightLimit=wiserExit?2.55:datumLimit;
    if(Math.hypot(...delta)>limit||Math.abs(dz)>heightLimit)
      review.push({id:route.id,end,planarM:Math.hypot(...delta),heightM:dz,reason:'Unreviewed seam'});
    return {delta,dz,host:host.id,metres:pin,planarM:Math.hypot(...delta)};
  });
  // STRUCTURE APPROACH EASE (2026-09-17, Burlington exit 230 flyover ramps):
  // 3DEP samples the fill embankment of a ramp climbing onto a viaduct mid
  // slope, so the draped approach reaches the levelled deck at 10-11%. Apply
  // build_track.py's own rule -- ease the APPROACH up to each OSM-tagged
  // structure at a declared maximum grade, never digging and never raising
  // any sample above the deck -- and report the lift. The 9% guard below is
  // unchanged; a ramp that still fails it is still refused.
  let approachLiftM=0;
  if(route.structureApproach){
    // No-dig slope limiter: walking away from every higher sample, no sample
    // may sit more than maxGrade*step below its uphill neighbour. Fill is
    // added, cut is never made, and no sample rises above the crest it eases
    // toward. Bridge-flagged decks are already levelled by build_track.py.
    const g=route.structureApproach.maxGrade,zs=data.roadZ.map(v=>v/4),st=data.stepM;
    for(let pass=0;pass<data.count;pass++){
      let changed=false;
      // The two terminal samples are the seams: they are tied to their host
      // roads by the blend below (whose dz was measured before this ease),
      // so they are never lifted here (2026-09-17, Hwy 99 exit 2A SB entry:
      // the 8 Avenue end rose 2.13 m and the seam would not close).
      for(let i=1;i<data.count-1;i++){
        for(const j of [i-1,i+1]){
          if(j<0||j>=data.count)continue;
          const floor=zs[j]-g*st;
          if(zs[i]<floor-1e-9){approachLiftM+=floor-zs[i];zs[i]=floor;changed=true;}
        }
      }
      if(!changed)break;
    }
    data.roadZ=zs.map(v=>v*4);
  }
  const length=dist.at(-1),blend=Math.min(120,length*.4);
  // A declared, measured viaduct descent may take a longer blend (2026-09-18,
  // exit 226: 8 m over 120 m peaks at 10 % through the smoothstep; the real
  // ramp descends over ~200 m). Capped at 60 % of the ramp, per end.
  const blendFor=end=>{const d=route.seamDatum&&route.seamDatum.end===end?route.seamDatum:null;
    return d&&Number.isFinite(d.blendM)&&Number.isFinite(d.measuredM)?Math.min(d.blendM,length*.6):blend;};
  const points=[],heights=[],samples=roundabout?Math.ceil(length/spacing)+1:data.count;
  for(let i=0;i<samples;i++){
    const m=length*i/(samples-1),p=pointAt(m);let height=sample(data.roadZ,i/(samples-1)*(originalCount-1))/4;
    offsets.forEach((o,end)=>{const u=Math.max(0,1-(end?length-m:m)/blendFor(end)),w=u*u*(3-2*u);p[0]+=o.delta[0]*w;p[1]+=o.delta[1]*w;height+=o.dz*w;});
    points.push(p);heights.push(height);
  }
  // Reparameterize after adaptation: physics, junction stations and shape all
  // use the same actual distance. Preserve both endpoints exactly.
  const cum=[0];for(let i=1;i<points.length;i++)cum.push(cum[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const n=Math.ceil(cum.at(-1)/spacing)+1,step=cum.at(-1)/(n-1),res=[],qs=[];
  for(let i=0,j=0;i<n;i++){const m=i*step;while(j<cum.length-2&&cum[j+1]<m)j++;const f=(m-cum[j])/(cum[j+1]-cum[j]||1);qs.push(j+f);res.push([mix(points[j][0],points[j+1][0],f),mix(points[j][1],points[j+1][1],f)]);}
  const z=qs.map(q=>sample(heights,q)),curv=Array(n).fill(0),grade=[];
  for(let i=1;i<n-1;i++){const a=[res[i][0]-res[i-1][0],res[i][1]-res[i-1][1]],b=[res[i+1][0]-res[i][0],res[i+1][1]-res[i][1]];curv[i]=Math.atan2(a[0]*b[1]-a[1]*b[0],a[0]*b[0]+a[1]*b[1])/step;}
  curv[0]=curv[1];curv[n-1]=curv[n-2];smooth(curv,2);
  for(let i=0;i<n;i++){const a=Math.max(0,i-1),b=Math.min(n-1,i+1);grade.push((z[b]-z[a])/((b-a)*step));}
  const minRadius=roundabout?8:25;
  // SIGNAL TURN AT AN ARTERIAL TERMINAL (2026-09-18, exit 253 Lakeway /
  // King Street; the class first met at Hwy 99 exit 2A). The 25 m guard is
  // a freeway gore rule. A ramp that ends (or begins) at a signalised
  // junction with a surface street turns at R 10-22 m there, in reality.
  // Declared per end, honoured only when the terminal way at that end is a
  // surface street (never motorway/motorway_link/trunk_link), only inside
  // the declared window from that end, never below 10 m.
  const turns=(route.terminalTurns||[]).filter(t=>{
    const way=route.ways[t.end?route.ways.length-1:0],hw=way&&way.tags&&way.tags.highway||'';
    if(/^(motorway|motorway_link|trunk|trunk_link)$/.test(hw))throw Error('Terminal turn declared at a freeway end '+route.id+' '+t.end);
    if(!(t.minRadiusM>=10&&t.minRadiusM<minRadius&&t.withinM>0&&t.withinM<=150))throw Error('Terminal turn declaration out of range '+route.id+' '+t.end);
    return true;});
  const allowedRadius=i=>{const m=i*step;let r=minRadius;for(const t of turns){const d=t.end?cum.at(-1)-m:m;if(d<=t.withinM)r=Math.min(r,t.minRadiusM);}return r;};
  const radiusBreach=curv.some((c,i)=>Math.abs(c)>1/allowedRadius(i));
  if(Math.max(...grade.map(Math.abs))>.09||radiusBreach)
    review.push({id:route.id,maxGrade:Math.max(...grade.map(Math.abs)),minRadiusM:1/Math.max(...curv.map(Math.abs))});
  const originalQs=qs.map(q=>q/(samples-1)*(originalCount-1));
  for(const key of ['limitNow','wayName','bridge'])data[key]=originalQs.map(q=>data[key][Math.min(data.count-1,Math.round(q))]);
  data.corridor=data.corridor.map(lane=>originalQs.map(q=>sample(lane,q)));
  // Tight circulating lanes retain surveyed coordinates in the renderer;
  // curvature integration/smoothing would turn a small ring into a broad arc.
  if(roundabout||route.twoWay||route.sharedCorridor){data.source.connector.worldFromGeography=true;curv.forEach((v,i)=>curv[i]=-v);}
  if(route.twoWay){
    data.source.connector.directed=false;
    data.source.connector.twoWay=true;
  }
  Object.assign(data,{count:n,stepM:step,lengthM:cum.at(-1),roadZ:z.map(v=>v*4),
    lat:res.map(p=>(latitude+p[1]/sz)*1e5),lon:res.map(p=>(longitude+p[0]/sx)*1e5),
    curv:curv.map(v=>Math.round(v*1e5)),grade:grade.map(v=>Math.round(v*1e4)),
    bank:curv.map(v=>Math.round(Math.max(roundabout?-.025:-.08,Math.min(roundabout?.025:.08,v*225))*1e4))});
  data.source.connector.adaptation={reason:'Blend short connector ends to existing game road reference lines, retaining the exact directed surveyed route as provenance. No long corridor is rebuilt.',blendM:blend,blendEndsM:[blendFor(0),blendFor(1)],ends:offsets,surveyedCoordinates:route.coordinates};
  const track=new AidTrack.Track(data,null),gaps=ends.map(end=>{
    const p=xy(track.geographicAt(end?data.lengthM:0)),h=xy(hosts[end].geographicAt(pins[end]));
    return {planarM:Math.hypot(p[0]-h[0],p[1]-h[1]),heightM:Math.abs(track.roadZ[end?n-1:0]-sample(Array.from(hosts[end].roadZ),pins[end]/hosts[end].step))};
  });
  if(gaps.some(g=>g.planarM>.001||g.heightM>.001))throw Error('Unclosed seam '+route.id+' '+JSON.stringify(gaps)+' lift '+approachLiftM);
  rows.push({id:route.id,lengthM:data.lengthM,count:n,maxGrade:Math.max(...grade.map(Math.abs)),minRadiusM:1/Math.max(...curv.map(Math.abs)),adaptation:offsets,gaps,structureApproachLiftM:approachLiftM,terminalTurns:turns,seamDatum:route.seamDatum||null});
  ready.push(data);
}
if(review.length){
  fs.writeFileSync(report.replace(/\.json$/,'-review.json'),JSON.stringify({review,rows},null,2)+'\n');
  throw Error('Geometry needs review; no payload installed: '+JSON.stringify(review));
}
fs.mkdirSync(output,{recursive:true});
for(const data of ready){
  fs.writeFileSync(path.join(output,'track_'+data.id+'.json'),JSON.stringify(data)+'\n');
  const furniture={id:data.id,source:{centreline:data.source.centreline,note:'Short directed interchange ramp. Junction ownership is in the calibrated game registry; no unaudited named buildings or transmission crossings invented.'},crossroads:[],fsroads:[],crossings:[],limits:[],exits:[],places:[],developments:[],junctions:[],mileposts:[]};
  fs.writeFileSync(path.join(output,'furniture_'+data.id+'.json'),JSON.stringify(furniture)+'\n');
}
fs.writeFileSync(report,JSON.stringify({note:'Prepared geometry only; runtime registration and driving checks are separate. No existing corridor changed.',rows},null,2)+'\n');
console.log(JSON.stringify(rows.map(({id,lengthM,gaps})=>({id,lengthM,gaps})),null,2));
