const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/../test/cloud.js','utf8');
const SESSION='smart-dnevnik-test-session-v2';
const disk=new Map(),remote=new Map();
const storage=map=>({getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)});
const clone=x=>JSON.parse(JSON.stringify(x));
const settle=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));};
async function device(id,local=disk){
 const session={user:{id},access_token:id,refresh_token:'fixture',expires_at:Date.now()/1000+3600};
 local.set(SESSION,JSON.stringify(session));
 const nodes=new Map();function node(id){if(!nodes.has(id))nodes.set(id,{hidden:false,innerHTML:'',textContent:'',className:'',inert:false,prepend(){},querySelector(){return node('button')},querySelectorAll(){return []}});return nodes.get(id)}
 let tick,offline=false;
 const document={hidden:false,querySelector:node,getElementById:node,createElement:()=>({}),addEventListener(){},body:{append(e){if(e.src)e.onload?.()}}};
 const window={URL,addEventListener(){},smartReceive(d){window.received=d},smartEditing:()=>false,smartFlush(){}};
 const ctx={document,window,localStorage:storage(local),sessionStorage:storage(new Map()),URL,Blob,console,Date,JSON,setTimeout,confirm:()=>true,alert(){},location:{reload(){}},setInterval:f=>tick=f,
 fetch:async(url,opt)=>{
 if(offline)throw Error('offline');
 const owner=opt.headers.Authorization?.slice(7),path=new URL(url).pathname,body=opt.body?JSON.parse(opt.body):{};
 let data;
 if(path.endsWith('account_profiles'))data=[{user_id:owner,username:owner,active:true,is_admin:false}];
 else if(path.endsWith('current_access'))data=true;
 else if(path.endsWith('user_workspaces'))data=remote.has(owner)?[clone(remote.get(owner))]:[];
 else if(path.endsWith('save_workspace')){const row=remote.get(owner)||{revision:0,data:null};if(row.revision!==body.expected_revision)data=[];else{const next={revision:row.revision+1,data:body.payload};remote.set(owner,clone(next));data=[next];}}
 else if(path.endsWith('logout'))data={};
 else throw Error('Unexpected request '+path);
 return {ok:true,json:async()=>data};
 }};
 vm.runInNewContext(source,ctx);await settle();
 return {window,nodes,local,offline(v){offline=v},async sync(){tick();await settle()},async save(d){window.SmartCloud.save(d);await settle()},async logout(){await node('accountLogout').onclick();await settle()}};
}
const fixture=note=>({companies:[{id:'same-company',name:'Isti izvođač'}],projects:[{id:'same-project',investor:'Isti investitor',name:'Isti objekat',journals:[{id:'same-journal',workType:'Isti radovi',entries:[{id:'same-entry',description:note}]}]}]});
(async()=>{
 const a=await device('A');await a.save(fixture('Samo A'));
 const b=await device('B');await b.save(fixture('Samo B'));
 assert.notDeepEqual(remote.get('A').data,remote.get('B').data);
 assert.equal(a.window.SmartCloud.storageKey,'smart-dnevnik-test-workspace:A:data');
 assert.equal(b.window.SmartCloud.storageKey,'smart-dnevnik-test-workspace:B:data');
 const aPhone=await device('A',new Map());assert.deepEqual(clone(aPhone.window.SmartCloud.initial),fixture('Samo A'));
 await a.save(fixture('Izmena A'));await aPhone.sync();assert.deepEqual(aPhone.window.received,fixture('Izmena A'));assert.deepEqual(remote.get('B').data,fixture('Samo B'));
 a.offline(true);await a.save(fixture('A bez mreže'));await a.logout();
 assert(!disk.has(SESSION));assert(JSON.parse(disk.get('smart-dnevnik-test-workspace:A')).dirty);
 const bAgain=await device('B');assert.deepEqual(clone(bAgain.window.SmartCloud.initial),fixture('Samo B'));
 await bAgain.logout();
 const aAgain=await device('A');await aAgain.sync();assert.deepEqual(remote.get('A').data,fixture('A bez mreže'));
 const stale=await device('A',new Map());await aAgain.save(fixture('Novija verzija'));await stale.save(fixture('Zastarela verzija'));
 assert.deepEqual(remote.get('A').data,fixture('Novija verzija'));assert(stale.nodes.get('view').inert);
 console.log('PASS: identical names and IDs, isolated caches, fresh device load, polling sync, offline logout/relogin, queued save, stale revision conflict.');
})().catch(e=>{console.error(e);process.exitCode=1});
