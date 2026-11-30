/* Shared OSM nodes distinguish connected roads from nearby/overpassing roads.
 * Evidence only: multiple junctions, divided roads and ramps still need review.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.window=globalThis;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'live',url),'utf8'))});
for(const name of ['track','game'])(0,eval)(fs.readFileSync(path.join(root,'live/js/'+name+'.js'),'utf8'));
const sources={baker_stjoe:'sr542',smith_rd:'smith',noon_rd:'noon',kelly_rd:'kelly',kline_rd:'kline',hannegan_lynden:'hannegan_farm',bakerview_rd:'bakerview',division_st:'division',irongate_rd:'irongate',midway_ln:'midway',bakerview_spur:'bakerview_spur',vanwyck_rd:'vanwyck',dewey_rd:'dewey',hemmi_rd:'hemmi',guide_meridian:'sr539',everson_north:'sr9',sumas_north:'sr9',nooksack_sr9:'sr9',kendall_sr547:'sr547',polerd_west:'sr544',lynden_west:'sr546',axton_west:'axton',southpass_rd:'southpass',silverlake_rd:'silverlake',hannegan_rd:'hannegan',church_mtn_rd:'churchmtn',harborview_i5:'i5',i5_north_peacearch:'i5',skagit_sr20:'sr20',chuckanut_sr11:'sr11',peacearch_vgh:'bc99',sumas_abbotsford:'bc11',fraser_valley:'bc1'};
// Read the actual build recipes without executing the terrain builder.
const recipes=JSON.parse(execFileSync('python',['-c',
  "import ast,pathlib,json; m=ast.parse(pathlib.Path('tools/geo/build_track.py').read_text(encoding='utf-8')); n=next(n for n in m.body if isinstance(n,ast.Assign) and isinstance(n.targets[0],ast.Name) and n.targets[0].id=='STAGES'); print(json.dumps({k:v[0] for k,v in ast.literal_eval(n.value).items()}))"],{cwd:root,encoding:'utf8'}));
for(const [id,routes] of Object.entries(recipes))sources[id]=[routes].flat().join('+');
sources.chuckanut_sr11+='+'+recipes.chuckanut_south_stub.join('+');
delete sources.guide_meridian;delete sources.fraser_valley;
const tracks={},nodes={};
for(const id of AidTrack.available())tracks[id]=await AidTrack.load(id);
for(const source of new Set(Object.values(sources))){
  const map=new Map();
  for(const route of new Set(source.split('+'))){
  const data=JSON.parse(fs.readFileSync(path.join(root,'tools/geo/cache/osm_'+route+'.json'),'utf8'));
  for(const way of data.ways||data.elements||[]){
    if(!way.tags?.highway||!way.geometry||!way.nodes)continue;
    for(let i=0;i<way.nodes.length;i++){
      if(!way.geometry[i])continue;
      const node=map.get(way.nodes[i])||{...way.geometry[i],ways:[]};
      node.ways.push({id:way.id,name:way.tags.name,highway:way.tags.highway,layer:way.tags.layer,bridge:way.tags.bridge});
      map.set(way.nodes[i],node);
    }
  }
  }
  nodes[source]=map;
}
function project(track,p){
  let best={gapM:Infinity};const cos=Math.cos(p.lat*Math.PI/180);
  for(let i=0;i<track.n-1;i++){
    const a=track.geographicAt(i*track.step),b=track.geographicAt((i+1)*track.step);
    const ax=(a.lon-p.lon)*cos,ay=a.lat-p.lat,dx=(b.lon-a.lon)*cos,dy=b.lat-a.lat;
    const u=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
    const gapM=Math.hypot(ax+u*dx,ay+u*dy)*111320;
    if(gapM<best.gapM)best={gapM,metres:(i+u)*track.step};
  }
  return best;
}
const pairs=new Map();
for(const [from,stage] of Object.entries(AidGame.STAGES))for(const fork of stage.forks||(stage.fork?[stage.fork]:[]))for(const side of ['left','right']){
  const to=fork[side];if(!to||to===from)continue;
  const key=[from,to].sort().join('>');if(pairs.has(key))continue;
  const a=sources[from],b=sources[to],row={from,to,sourceA:a,sourceB:b,candidates:[]};pairs.set(key,row);
  if(!a||!b){row.status='source mapping pending';continue;}
  // Shared-route nodes are retained as overlap evidence, not labelled junctions.
  row.sharedRoute=a===b;
  for(const [id,node] of nodes[a]){
    const other=nodes[b].get(id);if(!other)continue;
    const pa=project(tracks[from],node),pb=project(tracks[to],node);
    if(pa.gapM>100||pb.gapM>100)continue;
    row.candidates.push({node:id,lat:node.lat,lon:node.lon,a:pa,b:pb,waysA:node.ways,waysB:other.ways});
  }
  row.status=row.candidates.length?'shared nodes near both shipped tracks; review overlap endpoints':'no direct shared-node evidence in cached routes';
}
const output=path.join(root,'docs/diagnostics/junction_topology.json');
fs.writeFileSync(output,JSON.stringify({note:'Cached OSM topology evidence, not current legal routing certification. Absence can mean missing connector ways or truncated shipped geometry. No gameplay choices removed.',pairs:[...pairs.values()]},null,2)+'\n');
console.log('Wrote '+pairs.size+' road-pair investigations to '+output);
