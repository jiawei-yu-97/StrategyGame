'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-map-'));
try {
 const source=JSON.parse(fs.readFileSync(path.join(root,'maps','东亚地图V2.asia'),'utf8'));
 const site=source.sites.find(s=>s.id==='city:henan'); assert.ok(site);
 site.name=site.displayName='自定义城关';
 const input=path.join(tmp,'source.asia'),output=path.join(tmp,'map.js');fs.writeFileSync(input,JSON.stringify(source));
 execFileSync(process.execPath,[path.join(root,'tools/build_asia_v2_game.cjs'),input,output],{cwd:root});
 const context={};vm.runInNewContext(fs.readFileSync(output,'utf8'),context);
 assert.equal(context.AsiaV03Map.sites.find(s=>s.id==='city:henan').name,'自定义城关');
 const renderer=require('./studio-map-render.cjs');assert.throws(()=>renderer.verify(root,'../unsafe'));
 console.log('地图编译保留用户城关；非法版本被拒绝');
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
