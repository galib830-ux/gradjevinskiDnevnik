import { createClient } from "npm:@supabase/supabase-js@2.49.8";
const url=Deno.env.get("SUPABASE_URL")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const headers={"Access-Control-Allow-Origin":"https://galib830-ux.github.io","Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
Deno.serve(async req=>{
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
 const b=await req.json();
 const name=String(b.username||"").trim().toLowerCase();
 if(!/^[a-z0-9_]{3,32}$/.test(name)||typeof b.password!=="string"||b.password.length>256)return reply({error:"Neispravno korisničko ime ili lozinka."},401);
 const {data:p}=await db.from("account_profiles").select("*").eq("username",name).maybeSingle();
 let email=name+"@users.smart-dnevnik.invalid";
 if(p){const {data}=await db.auth.admin.getUserById(p.user_id);email=data.user?.email||email;}
 const auth=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await auth.auth.signInWithPassword({email,password:b.password});
 if(error||!p||!p.active||(p.expires_at&&Date.parse(p.expires_at)<=Date.now()))return reply({error:"Neispravni podaci ili pristup nije aktivan."},401);
 return reply({session:data.session,profile:p});
 }catch{return reply({error:"Prijava nije uspela."},400);}
});
