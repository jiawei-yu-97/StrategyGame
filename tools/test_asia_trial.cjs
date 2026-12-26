'use strict';
const assert=require('node:assert/strict');
const trial=require('../asia-trial.js');
const n=18,m=12,city=(name,k)=>({name,type:'city',tiles:[k,...trial.neighbors(k,n,m)]});
const map={n,m,land:Array(n*m).fill('平原'),height:Array(n*m).fill(100),labels:[],
 sites:[city('甲城',5*n+4),city('乙城',5*n+12)],access:{},waters:{},edges:{}};
const config={title:'测试',names:['甲军','乙军'],bases:['甲城','乙城'],
 mode:'capture',limit:40,rosters:[[{name:'刘备',kind:0,hp:6000}],[{name:'曹操',kind:1,hp:5000}]]};
const officers={刘备:{},曹操:{}};
const changed=(value,fn)=>{const copy=JSON.parse(JSON.stringify(value));fn(copy);return copy};
const build=(m=map,c=config)=>trial.build(m,c,officers);
assert.deepEqual(build().scenario.bases,['甲城','乙城']);
assert.equal(build().scenario.units.刘备[1],6000);
for(const terrain of ['草地','戈壁'])assert.doesNotThrow(()=>build(changed(map,m=>m.land.fill(terrain))));
assert.throws(()=>build(changed(map,m=>m.sites[1].name='甲城')),/名称重复/);
assert.throws(()=>build(changed(map,m=>m.sites[1].tiles=m.sites[0].tiles)),/占地重叠/);
assert.throws(()=>build(changed(map,m=>m.sites[0].tiles.pop())),/占地无效/);
assert.throws(()=>build(changed(map,m=>m.land[0]='未知')),/地形无效/);
assert.throws(()=>build(changed(map,m=>m.height[0]=NaN)),/高程无效/);
assert.throws(()=>build(changed(map,m=>m.labels.push({name:'<script>',i:0}))),/地名无效/);
assert.throws(()=>build(changed(map,m=>m.labels.push({name:'山',i:-1}))),/地名无效/);
assert.throws(()=>build(changed(map,m=>m.edges['0-99']=1)),/格边数据无效/);
assert.throws(()=>build(changed(map,m=>m.access['999']=1)),/附加数据无效/);
assert.throws(()=>build(map,changed(config,c=>c.rosters[1][0].name='刘备')),/武将重复/);
assert.throws(()=>build(map,changed(config,c=>c.bases=['甲城','甲城'])),/不同的基地/);
const blocked=changed(map,m=>{for(let r=0;r<m.m;r++)m.land[r*m.n+8]='水域'});
assert.throws(()=>build(blocked),/没有可通行路线/);
assert.throws(()=>build({...map,n:50000}),/四万格/);
console.log('东亚试玩输入、重名、占地与路线检查通过');
