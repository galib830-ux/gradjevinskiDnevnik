import { createClient } from "npm:@supabase/supabase-js@2.49.8";
const url=Deno.env.get("SUPABASE_URL")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const headers={"Access-Control-Allow-Origin":"https://galib830-ux.github.io","Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
const valid=(p:any)=>p&&p.active&&(!p.expires_at||Date.parse(p.expires_at)>Date.now());
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try {
 const body=await req.json();
 const token=req.headers.get("Authorization")?.replace(/^Bearer /i,"")||"";
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user)return reply({error:"Prijava je obavezna."},401);
 const scoped=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:allowed,error:ae}=await scoped.rpc("current_access");
 if(ae||!allowed)return reply({error:"Sesija više nije aktivna. Prijavite se ponovo."},403);
 const {data:p}=await db.from("account_profiles").select("*").eq("user_id",user.id).single();
 if(!valid(p))return reply({error:"Pristup nije aktivan."},403);
 if(body.action==="change_password"){
 if(typeof body.password!=="string"||body.password.length<12)return reply({error:"Lozinka mora imati najmanje 12 znakova."},400);
 const check=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:verified,error:ve}=await check.auth.signInWithPassword({email:user.email!,password:String(body.current_password||"")});
 if(ve||!verified.user||verified.user.id!==user.id)return reply({error:"Trenutna lozinka nije ispravna."},403);
 await check.auth.signOut();
 const {error:e}=await db.auth.admin.updateUserById(user.id,{password:body.password});
 if(e)throw e;
 const {error:pe}=await db.from("account_profiles").update({must_change_password:false}).eq("user_id",user.id);
 if(pe)throw pe;
 return reply({ok:true});
 }
 if(!p.is_admin||p.must_change_password)return reply({error:"Pristup nije dozvoljen."},403);
 if(body.action==="list"){
 const {data,error:e}=await db.from("account_profiles").select("user_id,username,active,expires_at,must_change_password,is_admin").order("username");
 if(e)throw e;return reply({users:data});
 }
 if(body.action==="create"){
 const name=String(body.username||"").toLowerCase();
 if(!/^[a-z0-9_]{3,32}$/.test(name))return reply({error:"Neispravno korisničko ime."},400);
 if(typeof body.password!=="string"||body.password.length<12)return reply({error:"Lozinka mora imati najmanje 12 znakova."},400);
 const expires=body.expires_at?new Date(body.expires_at).toISOString():null;
 const {data,error:e}=await db.auth.admin.createUser({email:name+"@users.smart-dnevnik.invalid",password:body.password,email_confirm:true});
 if(e)throw e;
 const {error:pe}=await db.from("account_profiles").insert({user_id:data.user.id,username:name,is_admin:false,active:true,must_change_password:true,expires_at:expires});
 if(pe){await db.auth.admin.deleteUser(data.user.id);throw pe;}
 return reply({ok:true});
 }
 if(!["update","reset"].includes(body.action))return reply({error:"Nepoznata operacija."},400);
 if(body.user_id===user.id)return reply({error:"Sopstveni administratorski nalog se ovde ne menja."},400);
 const {data:target}=await db.from("account_profiles").select("user_id,is_admin").eq("user_id",body.user_id).single();
 if(!target||target.is_admin)return reply({error:"Nalog nije dostupan za izmenu."},403);
 if(body.action==="reset"){
 if(typeof body.password!=="string"||body.password.length<12)return reply({error:"Lozinka mora imati najmanje 12 znakova."},400);
 // Block data access before resetting credentials; all RLS policies read this flag.
 const {error:pe}=await db.from("account_profiles").update({must_change_password:true,access_after:new Date().toISOString()}).eq("user_id",target.user_id);if(pe)throw pe;
 const {error:e}=await db.auth.admin.updateUserById(target.user_id,{password:body.password});if(e)throw e;
 } else {
 if(typeof body.active!=="boolean")return reply({error:"Neispravan status."},400);
 const {error:e}=await db.from("account_profiles").update({active:body.active,expires_at:body.expires_at?new Date(body.expires_at).toISOString():null,...(!body.active?{access_after:new Date().toISOString()}:{})}).eq("user_id",target.user_id);if(e)throw e;
 }
 return reply({ok:true});
 }catch{return reply({error:"Operacija nije uspela. Proverite podatke i pokušajte ponovo."},400);}
});

