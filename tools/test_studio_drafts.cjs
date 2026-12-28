const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../studio.js'),'utf8');
const clone=x=>JSON.parse(JSON.stringify(x));
async function run(){
 const nodes={},handlers={},storage={'studio.draft.v1':JSON.stringify({revision:'old',data:{old:1}})},downloads=[];
 const localStorage=new Proxy({getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]}, {ownKeys:()=>Reflect.ownKeys(storage),getOwnPropertyDescriptor:()=>({enumerable:true,configurable:true})});
 function node(id=''){return {id,children:[],style:{},dataset:{},tagName:'DIV',hidden:false,disabled:false,textContent:'',append(x){this.children.push(x)},replaceChildren(){this.children=[]},setAttribute(){},querySelector(){return node()},showModal(){this.open=true},click(){if(this.download)downloads.push(this.download);this.onclick?.()},focus(){this.focused=true},select(){}}}
 const el=id=>nodes[id]??=node(id),pages=['officers','map','rules','scenarios','colors'].map(x=>Object.assign(node(),{dataset:{page:x}}));
 const search=node(),document={getElementById:el,createElement:()=>node(),querySelectorAll:s=>s==='[data-page]'?pages:[],querySelector:s=>s==='.oe-search'?search:null,addEventListener:(k,f)=>handlers[k]=f,body:{append(){}}};
 const data={officers:{a:{command:1}},scenarios:{},rules:{terrain:{城池:1,草地:2,城寨:1,戈壁:2}},grain:{}};
 let api;
 const context={document,localStorage,location:{hostname:'127.0.0.1',search:'',reload(){}},history:{replaceState(){}},fetch:async()=>({ok:true,json:async()=>({revision:'current',data:clone(data)})}),structuredClone,URLSearchParams,URL:{createObjectURL:()=>'',revokeObjectURL(){}},Blob,setTimeout,StudioScenarioRuntime:{ids:['hanzhong'],modeFor:()=> 'full',resolve:()=>({scenario:{title:'测试'}})},renderOfficers:(root,a)=>api=a,renderRules(){},renderScenarios(){},confirm:()=>true};
 vm.runInNewContext(source,context);await new Promise(r=>setImmediate(r));
 assert.equal(el('draftCount').textContent,'未保存 0');assert.equal(el('draftCount').hidden,false);
 assert.equal(el('draftRecovery').children.length,2);el('draftRecovery').children[1].click();assert.equal(downloads.length,1);
 api.data.officers.a.command=2;api.changed();assert.equal(el('draftCount').textContent,'未保存 1');
 const key=(k,target='DIV',extra={})=>{let prevented=false;handlers.keydown({key:k,ctrlKey:true,metaKey:false,altKey:false,isComposing:false,target:{tagName:target},preventDefault(){prevented=true},...extra});return prevented};
 assert(key('z'));assert.equal(el('draftCount').textContent,'未保存 0');assert(key('y'));assert.equal(el('draftCount').textContent,'未保存 1');
 assert(!key('z','INPUT'));assert.equal(el('draftCount').textContent,'未保存 1');assert(key('f'));assert(search.focused);assert(key('s'));assert(el('changes').open);
 pages.find(p=>p.dataset.page==='map').click();assert.equal(el('draftCount').textContent,'未保存 1');assert(!key('z'));
 console.log('studio drafts: ok');
}
run().catch(e=>{console.error(e);process.exitCode=1});
