(function(root){
 'use strict';
 // Keep map keys and saved names unchanged. Only format names for display.
 function countyName(value){
  const text=String(value||'').trim();
  if(!text)return '';
  const base=text.endsWith('县')?text.slice(0,-1):text;
  return Array.from(base).length===1?base+'县':base;
 }
 function format(site){
  if(typeof site==='string')site={name:site};
  if(!site)return '';
  const name=site.name||'';
  if(site.displayOverride)return format(site.displayOverride);
  if(site.unitName&&site.county)return countyName(site.county)+'（'+site.unitName+'）';
  // Older exports may put the pair in displayName, with a province prefix.
  const label=site.displayName||name;
  const pair=label.replace(/^[^州]+州(?=.+郡[-－])/, '').match(/^(.+(?:郡|国|尹|冯翊|扶风))[-－]([^－-]+)$/);
  if(pair)return countyName(pair[2])+'（'+pair[1]+'）';
  return name;
 }
 const api={countyName,format};
 root.PlaceName=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
