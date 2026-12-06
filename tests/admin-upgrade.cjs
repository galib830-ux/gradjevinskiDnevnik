const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{stripTypeScriptTypes}=require('node:module');
const source=stripTypeScriptTypes(fs.readFileSync(__dirname+'/../supabase/functions/account-admin/index.ts','utf8').replace(/^import .*;\n/,'')); 
async function run(body,{admin=true,targetAdmin=false,authorized=true}={}){
 let handler;const mutations=[];
 const db={auth:{getUser:async()=>({data:{user:authorized?{id:'caller'}:null}}),admin:{getUserById:async()=>({data:{user:{email:'test@example.invalid'}}}),createUser:async data=>{mutations.push(['create',data]);return {data:{user:{id:'new'}}};},deleteUser:async id=>{mutations.push(['deleteAuth',id]);return {};}}},rpc:async()=>({data:true}),from(table){let filter,operation='select',values;const q={select(){return q},update(v){operation='update';values=v;return q},delete(){operation='delete';return q},insert(v){mutations.push(['insert',table,v]);return Promise.resolve({})},eq(k,v){filter=v;return q},single:async()=>({data:filter==='caller'?{active:true,is_admin:admin}:{user_id:filter,is_admin:targetAdmin}}),then(resolve){if(operation!=='select')mutations.push([operation,table,filter,values]);resolve({})}};return q}};
 vm.runInNewContext(source,{createClient:()=>db,Deno:{env:{get:()=>''},serve:f=>handler=f},Response,crypto:require('node:crypto').webcrypto});
 const res=await handler(new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify(body)}));return {status:res.status,mutations};
}
(async()=>{
 assert.equal((await run({action:'list'},{authorized:false})).status,401);
 assert.equal((await run({action:'create'},{admin:false})).status,403);
 for(const action of ['delete','update','reset']){const r=await run({action,user_id:'target'},{targetAdmin:true});assert.equal(r.status,403);assert.equal(r.mutations.length,0);}
 let r=await run({action:'delete',user_id:'target'});assert.equal(r.status,400);assert.equal(r.mutations.length,0);
 r=await run({action:'delete',user_id:'target',confirm_delete:true,confirm_email:'test@example.invalid'});assert.equal(r.status,200);assert.equal(r.mutations[0][0],'update');assert.equal(r.mutations.filter(x=>x[0]==='delete').length,6);assert.equal(r.mutations.at(-1)[0],'deleteAuth');
 r=await run({action:'create',full_name:'Test User',email:'test@example.invalid',password:'abcdefghijkl',confirmation:'abcdefghijkl'});assert.equal(r.status,200);assert.equal(r.mutations[0][1].email,'test@example.invalid');assert.equal(r.mutations[1][2].is_admin,false);
 r=await run({action:'create',full_name:'Test User',email:'test@example.invalid',password:'short',confirmation:'short'});assert.equal(r.status,400);assert.equal(r.mutations.length,0);
 r=await run({action:'update',user_id:'target',active:false});assert.equal(r.status,200);assert(r.mutations[0][3].access_after);assert.equal(r.mutations[0][3].active,false);
 console.log('PASS: authorization, admin protection, double confirmation, ordered owner-only deletion, email creation, password length, suspension');
})().catch(e=>{console.error(e);process.exitCode=1});
