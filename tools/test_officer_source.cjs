// officers.js 是武将属性的唯一来源。其他文件不得另存属性副本。
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..');
const files=fs.readdirSync(root).filter(f=>/\.(js|html)$/.test(f)&&f!=='officers.js');
// 属性字段（officers.js 的 JSON 写法）或开局名单的旧十列写法（含统帅、武力、智力、政治）。
const field=/"(command|strength|intelligence|politics)"\s*:\s*\d/;
const row=/\['[^']+',\d,'[^']+',\d,\d+,\d+,\d+,\d+,\d+,\d+\]/;
for(const f of files){
 const s=fs.readFileSync(path.join(root,f),'utf8');
 assert(!field.test(s),f+' contains a copy of officer attributes; read officers.js instead');
 assert(!row.test(s),f+' has a roster row with attributes; keep only name, side, home, kind, troops, xp');
}
console.log('officer source ok:',files.length,'files checked');
