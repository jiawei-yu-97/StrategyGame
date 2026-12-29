'use strict';
const assert=require('node:assert/strict');
const E=require('../asia-editor.js');
const g={n:6,m:5,inside:k=>Number.isInteger(k)&&k>=0&&k<30,neighbors(k){
 const c=k%6,r=Math.floor(k/6),d=c&1?1:-1;
 return [[c,r-1],[c,r+1],[c-1,r],[c+1,r],[c-1,r+d],[c+1,r+d]]
  .filter(([x,y])=>x>=0&&x<6&&y>=0&&y<5).map(([x,y])=>y*6+x);
}};
const site={id:'test',type:'fort',name:'渡口城',k:14,port:{kind:'ferry',water:'汉水',waterTiles:[15]}};
const state={version:1,n:6,m:5,edits:{},access:{},waters:{15:'汉水'},sites:[site],mapNames:[],review:[],profiles:[{name:'默认',data:{}}]};
const terrain={terrain:Array(30).fill(0),height:Array(30).fill(0)};
E.validateSave(state,g);E.validateSite(site,{sites:[]},g);
assert.throws(()=>E.validateSite({...site,port:{...site.port,waterTiles:[29]}},{sites:[]},g));
const map=E.crop(state,terrain,g,{left:2,top:0,right:5,bottom:4},'测试');
assert.deepEqual(map.sites[0].port.waterTiles,[9]);
assert.equal(map.land[9],'水域');
const clipped=E.crop(state,terrain,g,{left:0,top:0,right:2,bottom:4},'裁切');
assert.equal(clipped.sites[0].port,undefined);
console.log('港渡格网校验与裁切通过');
