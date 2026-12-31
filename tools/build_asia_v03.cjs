'use strict';
// Rebuild the V0.3 editor preset and playable maps from the shared sources.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const grid=require('../asia-grid.js');
require('../asia-terrain.js');
require('../asia-qinchuan.js');
const editor=require('../asia-editor.js');
const strategic=require('../asia-strategic.js');
const {places,changes,administrativeParents,fortCounties}=require('../asia-v03-places.js');
const terrain=globalThis.AsiaTerrain;
const box={left:530,top:260,right:716,bottom:395};
const rulesContext={};
vm.runInNewContext(['officers.js',...require('./scenario_source.cjs').files].map(file=>
 fs.readFileSync(path.join(root,file),'utf8')).join('\n;')+'\n;globalThis.v03Rules=rules;',rulesContext);
const rules=rulesContext.v03Rules;
const legacyNames={'散关':'大散关'};

function within(k,area=box){
 if(!grid.valid(k))return false;
 const c=k%grid.n,r=Math.floor(k/grid.n);
 return c>=area.left&&c<=area.right&&r>=area.top&&r<=area.bottom;
}
function distance(a,b){
 const [x,y]=grid.xy(a),[u,v]=grid.xy(b);
 return Math.hypot(x-u,y-v);
}
function sourceDistance(place,k){
 const [lon,lat]=grid.lonLat(k),rad=Math.PI/180;
 const a=Math.sin((lat-place.lat)*rad/2)**2+
  Math.cos(lat*rad)*Math.cos(place.lat*rad)*Math.sin((lon-place.lon)*rad/2)**2;
 return 2*grid.R*Math.asin(Math.sqrt(a));
}
function currentPlaces(year){
 const active=places.filter(p=>p.from<=year&&year<=p.to).map(p=>({
  ...p,...changes.find(c=>c.id===p.id&&c.from<=year&&year<=c.to)
 }));
 const units=new Map(active.filter(p=>p.type==='city').map(p=>[p.unitId,p]));
 return active.map(p=>{
  if(p.type!=='city'){
   let unitId=administrativeParents[p.id]??null;
   if(p.id==='fort:shangyong'&&year>=220)unitId='xincheng';
   const unit=units.get(unitId);
   p={...p,unitId:unit?.unitId??null,unitName:unit?.unitName??null,zhou:unit?.zhou??null,
    adminConfidence:unit?'regional':'unknown'};
  }
  if(p.type==='pass')return p;
  const [county,landmark,caveat]=fortCounties[p.id]&&p.type==='fort'?fortCounties[p.id]:[p.county,p.name];
  // Some forts have a known landmark but no securely identified county seat.
  if(!county&&p.type==='fort'&&landmark&&p.unitName)return {...p,county:null,landmark,
   name:p.unitName+'-'+landmark,note:caveat?p.note+'。'+caveat:p.note};
  if(!p.unitName||!county)throw Error('缺少郡县名称 · '+p.id);
  const countyName=county.endsWith('县')||county.endsWith('道')?county:county+'县';
  return {...p,county:countyName,landmark,name:p.unitName+'-'+countyName,
   note:caveat?p.note+'。'+caveat:p.note};
 });
}
function buildState(year=190){
 const state=editor.initial(grid,terrain,globalThis.AsiaQinchuan);
 const authoredWaters={...state.waters},authoredCoveredWaters={...state.coveredWaters};
 // The source map's existing edits remain the terrain basis. The historical
 // layer supplies sites afresh so the same county is never created twice.
 state.sites=[];
 // The inherited 武都 label points to the modern urban area.
 state.mapNames=state.mapNames.filter(label=>label.text!=='武都');
 editor.reconcileWater(state,grid);
 state.review=state.review.filter(item=>within(item.k)&&!/城关|城池|城下|占地/.test(item.reason));
 state.profiles=[{name:String(year)+' 年附近',data:{siteNames:{}}}];
 const occupied=new Set(),report=[];
 const legacySites=new Map(globalThis.AsiaQinchuan.sites.map(site=>[site.name,site]));
 const records=currentPlaces(year).sort((a,b)=>
  (a.type==='city'?0:a.type==='pass'?1:2)-(b.type==='city'?0:b.type==='pass'?1:2));
 for(const place of records){
  const sourceK=grid.at(place.lon,place.lat);
  if(!within(sourceK)){report.push({...place,sourceK,status:'范围外'});continue}
  const legacyName=place.landmark||place.name;
  const legacy=legacySites.get(legacyNames[legacyName]||legacyName);
  const inherited=legacy&&within(legacy.k)&&(legacy.type===place.type||legacy.type==='city'&&place.type==='fort');
  const preferredK=inherited?legacy.k:sourceK;
  const candidates=[preferredK],seen=new Set(candidates);
  for(let depth=0,frontier=[preferredK];depth<4;depth++){
   const next=[];
   for(const k of frontier)for(const n of grid.neighbors(k))if(!seen.has(n)&&within(n)){
    seen.add(n);candidates.push(n);next.push(n);
   }
   frontier=next;
  }
  let best=null,bestScore=Infinity;
  for(const k of candidates){
   const parts=editor.footprint({...place,k},grid);
   if(parts.some(t=>occupied.has(t)||!grid.inside(t)||!within(t)))continue;
   const preserve=inherited&&k===preferredK;
   if(preserve&&parts.some(t=>authoredWaters[t]||state.access[t]===0))continue;
   const center=editor.cell(state,terrain,k);
   if((center.water||!center.access)&&!(preserve&&authoredCoveredWaters[k]&&state.access[k]!==0))continue;
   const waterCount=parts.filter(t=>editor.cell(state,terrain,t).water&&!(preserve&&authoredCoveredWaters[t])).length;
   const blockedCount=parts.filter(t=>!editor.cell(state,terrain,t).access).length;
   const score=distance(preferredK,k)+waterCount*8+blockedCount*3;
   if(score<bestScore){best={k,parts,waterCount};bestScore=score}
   if(preserve)break;
  }
  if(!best){report.push({...place,sourceK,status:'未贴格'});continue}
  const {k,parts}=best;
  for(const tile of parts)occupied.add(tile);
  const snapKm=Math.round(sourceDistance(place,k)*10)/10;
  const site={...place,k,sourceK,preferredK,snapKm,displayName:place.name};
  state.sites.push(site);
  report.push({...place,sourceK,k,snapKm,status:'已贴格',waterFootprint:best.waterCount});
 }
 editor.reconcileWater(state,grid);
 // Preserve river names under fortifications, including rivers originating
 // in the base terrain rather than in the Qin migration's explicit water list.
 for(const site of state.sites)for(const k of editor.footprint(site,grid)){
  if(terrain.terrain[k]===5&&!state.edits[k]?.terrain&&state.edits[k]?.terrain!==0){
   state.coveredWaters[k]??='水域';
   state.edits[k]={...state.edits[k],terrain:0};
  }
  if(state.access[k]!==0)state.access[k]=1;
 }
 return {state,box,year,report};
}
function crop(preset,area,title,mapId){
 return editor.crop(preset.state,terrain,grid,area,title,0,{strategic:true,rules,mapId});
}
function writeScript(file,name,value){
 fs.writeFileSync(path.join(root,file),'// Generated by tools/build_asia_v03.cjs.\n'+
  'globalThis.'+name+'='+JSON.stringify(value)+';\n');
}
function run(){
 const preset=buildState(190);
 editor.validateSave(preset.state,grid);
 const map=crop(preset,box,'西部三国与中原 V0.3','asia-v03-190');
 const errors=strategic.validate(map,rules,map.strategicGeography);
 if(errors.length)throw Error(errors.slice(0,10).join('\n'));
 writeScript('maps/asia-v03-editor.js','AsiaV03Editor',{state:preset.state,box,year:190});
 writeScript('maps/asia-v03.js','AsiaV03Map',map);
 const later=buildState(228);
 const sampleBox={left:570,top:288,right:635,bottom:335};
 const sample=crop(later,sampleBox,'陇右 · 228 年裁切样本','asia-v03-longyou-228');
 const sampleErrors=strategic.validate(sample,rules,sample.strategicGeography);
 if(sampleErrors.length)throw Error(sampleErrors.slice(0,10).join('\n'));
 writeScript('maps/asia-v03-longyou.js','AsiaV03LongyouMap',sample);
 const summarize=(p,m)=>({
  year:p.year,sites:p.state.sites.length,
  types:p.state.sites.reduce((v,s)=>(v[s.type]=(v[s.type]||0)+1,v),{}),
  missing:p.report.filter(s=>s.status!=='已贴格'),
  isolated:m.strategicGeography.diagnostics.isolatedCities,
  routeCount:m.strategicGeography.diagnostics.routeCount,
  revision:m.strategicGeography.revision
 });
 console.log(JSON.stringify({main:summarize(preset,map),sample:{
  year:later.year,sites:sample.sites.length,types:sample.sites.reduce((v,s)=>(v[s.type]=(v[s.type]||0)+1,v),{}),
  isolated:sample.strategicGeography.diagnostics.isolatedCities,
  routeCount:sample.strategicGeography.diagnostics.routeCount,
  revision:sample.strategicGeography.revision
 },
  sampleSize:[sample.n,sample.m],sampleSites:sample.sites.map(s=>s.name)},null,2));
}
if(require.main===module)run();
module.exports={buildState,crop,box,currentPlaces};
