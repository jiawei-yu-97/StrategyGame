'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'), vm=require('node:vm');
const {spawn}=require('node:child_process');
const names={source:'source.asia',data:'map.js',full:'full.webp',image:'hanzhong.webp'};
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const valid=v=>{if(!/^[a-f0-9]{16}$/.test(v))throw Error('地图版本无效');};
function dimensions(b){
 if(b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP')throw Error('无效 WebP');
 const type=b.toString('ascii',12,16);
 if(type==='VP8X')return [1+b.readUIntLE(24,3),1+b.readUIntLE(27,3)];
 if(type==='VP8 ' && b[23]===0x9d && b[24]===1 && b[25]===0x2a)return [b.readUInt16LE(26)&0x3fff,b.readUInt16LE(28)&0x3fff];
 if(type==='VP8L' && b[20]===0x2f){const n=b.readUInt32LE(21);return [(n&0x3fff)+1,((n>>>14)&0x3fff)+1];}
 throw Error('无法识别 WebP 尺寸');
}
function cropSize(root,data){
 const c=vm.createContext({});
 for(const f of ['officers.js',...require('./scenario_source.cjs').files])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});
 vm.runInContext(fs.readFileSync(data,'utf8'),c);
 for(const f of ['asia-strategic.js','asia-map-crop.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});
 const m=vm.runInContext('AsiaMapCrop.hanzhong(AsiaV03Map, rules)',c); return [m.n,m.m];
}
function verify(root,version){
 valid(version); const dir=path.join(root,'maps','versions',version), m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
 if(m.version!==version || !Number.isInteger(m.rows)||!Number.isInteger(m.cols)||!m.hashes)throw Error('地图版本清单无效');
 for(const [key,name] of Object.entries(names)){
  if(m.files?.[key]!==`maps/versions/${version}/${name}`)throw Error('地图版本路径无效');
  if(hash(fs.readFileSync(path.join(dir,name)))!==m.hashes[key])throw Error('地图版本完整性校验失败: '+name);
 }
 const [n,h]=cropSize(root,path.join(dir,names.data));
 const full=dimensions(fs.readFileSync(path.join(dir,names.full))), image=dimensions(fs.readFileSync(path.join(dir,names.image)));
 if(full[0]!==m.cols*6 || full[1]!==Math.ceil((m.rows+.5)*7) || image[0]!==n*31 || image[1]!==Math.ceil((h+.5)*27))throw Error('地图图片尺寸不匹配');
 return m;
}
function list(root){const base=path.join(root,'maps','versions'); if(!fs.existsSync(base))return [];return fs.readdirSync(base,{withFileTypes:true}).filter(x=>x.isDirectory()&&/^[a-f0-9]{16}$/.test(x.name)).flatMap(x=>{try{return [verify(root,x.name)];}catch{return [];}}).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
function run(root,args,env){return new Promise((resolve,reject)=>{const child=spawn(process.execPath,args,{cwd:root,env:{...process.env,...env},windowsHide:true}); let out='';child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>out+=x);child.on('error',reject);child.on('close',code=>code===0?resolve(out):reject(Error(out||`渲染退出 ${code}`)));});}
async function render(root,source,progress=()=>{}){
 const version=crypto.randomBytes(8).toString('hex'),base=path.join(root,'maps','versions'),tmp=path.join(base,'.tmp-'+version),dir=path.join(base,version);
 fs.mkdirSync(tmp,{recursive:true});
 try{
  const file=k=>path.join(tmp,names[k]); fs.writeFileSync(file('source'),JSON.stringify(source));
  progress('编译地图数据'); await run(root,['tools/build_asia_v2_game.cjs',file('source'),file('data')]);
  const env={ASIA_MAP_DATA:file('data')};
  progress('绘制东亚全幅'); await run(root,['tools/render_asia_game.cjs',file('source'),file('full')],env);
  progress('绘制汉中裁切'); await run(root,['tools/render_asia_game.cjs','--hanzhong',file('source'),file('image')],env);
  const files={},hashes={}; for(const [key,name] of Object.entries(names)){files[key]=`maps/versions/${version}/${name}`;hashes[key]=hash(fs.readFileSync(file(key)));}
  const m={version,createdAt:new Date().toISOString(),rows:source.m,cols:source.n,files,hashes}; fs.writeFileSync(path.join(tmp,'manifest.json'),JSON.stringify(m,null,2));
  fs.renameSync(tmp,dir); try{return verify(root,version);}catch(e){fs.rmSync(dir,{recursive:true,force:true});throw e;}
 }catch(e){fs.rmSync(tmp,{recursive:true,force:true});throw e;}
}
module.exports={render,list,verify};
