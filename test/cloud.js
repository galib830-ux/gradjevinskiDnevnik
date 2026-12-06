'use strict';
(() => {
const URL='https://kzkbzkxzhnxuxrjzzcur.supabase.co';
const KEY='sb_publishable_wHIFlEkqBb0uFTOAxw5XLA_Eol4Epp8';
const SESSION='smart-dnevnik-test-session-v2';
let session, profile, cache, busy=false, blocked=false, started=false, refreshed=null;
const layout=document.querySelector('.app-layout');
layout.hidden=true;
const gate=document.createElement('section');
gate.className='panel auth-panel no-print';
document.body.append(gate);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=()=> 'smart-dnevnik-test-workspace:'+session.user.id;
const storage=()=>localStorage.getItem(SESSION)?localStorage:sessionStorage;
const status=(text,error=false)=>{const e=document.getElementById('saveStatus');if(e){e.textContent=text;e.className='save-status'+(error?' error':'');}};
function remember(s,keep){localStorage.removeItem(SESSION);sessionStorage.removeItem(SESSION);(keep?localStorage:sessionStorage).setItem(SESSION,JSON.stringify(s));session=s;}
async function request(path,body,method='POST',auth=true){
 if(auth&&session&&session.expires_at*1000<Date.now()+60000){
  if(!refreshed)refreshed=(async()=>{const r=await fetch(URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:session.refresh_token})});const s=await r.json();if(!r.ok)throw Error('Sesija je istekla. Prijavite se ponovo.');remember(s,storage()===localStorage);})().finally(()=>refreshed=null);
  await refreshed;
 }
 const r=await fetch(URL+path,{method,headers:{apikey:KEY,'Content-Type':'application/json',...(auth&&session?{Authorization:'Bearer '+session.access_token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await r.json().catch(()=>null);
 if(!r.ok)throw Error(data?.error_description||data?.msg||data?.message||data?.error||'Veza sa bazom nije dostupna.');
 return data;
}
const admin=body=>request('/functions/v1/account-admin',body);
function login(message=''){
 layout.hidden=true;gate.hidden=false;
 gate.innerHTML='<img class="brand-logo" src="./smart-dnevnik-logo.png" alt="Smart Dnevnik"><h1>Prijava</h1><p><a href="../reset.html">Zaboravljena lozinka?</a></p><p>Testna verzija · Koristite postojeći nalog. Podaci se čuvaju u vašoj Supabase bazi.</p><form id="cloudLogin"><label>E-mail<input name="email" type="email" autocomplete="username" required></label><label>Lozinka<input name="password" type="password" autocomplete="current-password" required></label><label class="remember"><input type="checkbox" name="remember"> Zapamti me</label><button class="primary">Prijavi se</button></form><p role="alert" id="authError">'+escape(message)+'</p>';
 document.getElementById('cloudLogin').onsubmit=async e=>{e.preventDefault();const f=e.target;const b=f.querySelector('button');b.disabled=true;try{const d=await request('/auth/v1/token?grant_type=password',{email:f.email.value.trim(),password:f.password.value},'POST',false);remember({...d,expires_at:d.expires_at||Math.floor(Date.now()/1000)+d.expires_in},f.remember.checked);await open();}catch(err){document.getElementById('authError').textContent=err.message;}finally{b.disabled=false;}};
}
function password(){
 gate.hidden=false;layout.hidden=true;
 gate.innerHTML='<h1>Promena lozinke</h1><p>Pre nastavka postavite svoju lozinku.</p><form id="passwordForm"><label>Trenutna lozinka<input name="current" type="password" autocomplete="current-password" required></label><label>Nova lozinka<input name="next" type="password" minlength="12" autocomplete="new-password" required></label><button class="primary">Promeni lozinku</button></form><p role="alert" id="authError"></p>';
 document.getElementById('passwordForm').onsubmit=async e=>{e.preventDefault();try{await admin({action:'change_password',current_password:e.target.current.value,password:e.target.next.value});localStorage.removeItem(SESSION);sessionStorage.removeItem(SESSION);location.reload();}catch(err){document.getElementById('authError').textContent=err.message;}};
}
async function getRemote(){const rows=await request('/rest/v1/user_workspaces?select=*',undefined,'GET');return rows[0]||{revision:0,data:null};}
function saveCache(){localStorage.setItem(key(),JSON.stringify(cache));}
function conflict(){
 blocked=true;status('Sukob izmena — lokalna kopija je sačuvana.',true);
  document.getElementById('view').inert=true;
 let el=document.getElementById('syncConflict');if(el)return;
 el=document.createElement('div');el.id='syncConflict';el.className='panel no-print';
 el.innerHTML='<p>Na drugom uređaju postoje novije izmene. Pre nastavka preuzmite lokalnu kopiju, pa učitajte podatke iz baze. Nijedna verzija nije prepisana.</p><button id="downloadConflict">Preuzmi lokalnu kopiju</button> <button id="reloadCloud">Učitaj iz baze</button>';
 document.querySelector('.app-shell').prepend(el);
 document.getElementById('downloadConflict').onclick=()=>download(cache.data,'Smart-Dnevnik-lokalna-kopija.json');
 document.getElementById('reloadCloud').onclick=async()=>{try{localStorage.setItem(key()+':conflict:'+Date.now(),JSON.stringify(cache));const remote=await getRemote();cache={data:remote.data,revision:remote.revision,dirty:false};saveCache();location.reload();}catch(e){status(e.message,true);}};
}
function download(data,name){const a=document.createElement('a');a.href=URLglobal.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URLglobal.revokeObjectURL(a.href),1000);}
const URLglobal=window.URL;
async function sync(){
 if(busy||blocked||!session||!cache)return;
 busy=true;
 try{
  const ps=await request('/rest/v1/account_profiles?select=*',undefined,'GET');
  profile=ps[0];if(!profile?.active||(profile.expires_at&&Date.parse(profile.expires_at)<=Date.now()))throw Error('Pristup nalogu je istekao ili je deaktiviran.');
  if(profile.must_change_password){password();return;}
  if(!await request('/rest/v1/rpc/current_access',{}))throw Error('Sesija više nije aktivna. Prijavite se ponovo.');
  if(cache.dirty){
   status('Čuvanje izmena…');
   const sent=JSON.stringify(cache.data);
   const rows=await request('/rest/v1/rpc/save_workspace',{expected_revision:cache.revision,payload:cache.data});
   if(!rows.length){conflict();return;}
   cache.revision=rows[0].revision;
   cache.dirty=JSON.stringify(cache.data)!==sent;
   saveCache();status(cache.dirty?'Čuvanje izmena…':'Sve izmene sačuvane u bazi.');
  }else{
   const remote=await getRemote();
   if(remote.revision!==cache.revision){
    if(window.smartEditing?.()){status('Novije izmene su dostupne. Izađite iz uređivanja za učitavanje.');return;}
    cache={data:remote.data,revision:remote.revision,dirty:false};saveCache();window.smartReceive?.(cache.data);
   }
   status('Sve izmene sačuvane u bazi.');
  }
 }catch(e){status('Lokalna kopija sačuvana; '+e.message,true);if(profile&&(!profile.active||(profile.expires_at&&Date.parse(profile.expires_at)<=Date.now()))){layout.hidden=true;login('Pristup nalogu nije aktivan.');}}
 finally{busy=false;}
}
window.SmartCloud={
 get initial(){return cache?.data;},
 get storageKey(){return key()+':data';},
 save(data){if(blocked)throw Error('Sukob izmena');cache.data=JSON.parse(JSON.stringify(data));cache.dirty=true;saveCache();status('Čuvanje izmena…');void sync();},
 get profile(){return profile;}
};
async function open(){
 const ps=await request('/rest/v1/account_profiles?select=*',undefined,'GET');profile=ps[0];
 if(!profile?.active||(profile.expires_at&&Date.parse(profile.expires_at)<=Date.now()))throw Error('Pristup nije aktivan.');
 if(profile.must_change_password){password();return;}
 if(!await request('/rest/v1/rpc/current_access',{}))throw Error('Sesija više nije aktivna. Prijavite se ponovo.');
 const remote=await getRemote();
 const local=JSON.parse(localStorage.getItem(key())||'null');
 cache=local?.dirty?local:{data:remote.data,revision:remote.revision,dirty:false};
 if(!cache.data)cache.data={projects:[]};
 saveCache();gate.hidden=true;layout.hidden=false;
 if(!started){started=true;const script=document.createElement('script');script.src='./app.js';script.onload=()=>{toolbar();if(local?.dirty&&local.revision!==remote.revision)conflict();else sync();};document.body.append(script);}
 else{window.smartReceive?.(cache.data);toolbar();}
}
function toolbar(){
 let el=document.getElementById('accountTools');if(!el){el=document.createElement('div');el.id='accountTools';el.className='actions no-print';document.querySelector('.app-shell').prepend(el);}
 el.innerHTML='<span>'+escape(profile.username)+'</span> <button id="accountPassword">Promeni lozinku</button> <button id="accountLogout">Odjavi se</button>'+(profile.is_admin?'<button id="accountAdmin">Korisnici</button><button id="legacyImport">Prenesi stare lokalne podatke</button>':'');
 document.querySelector('.storage-card').innerHTML='<div><strong>Supabase baza</strong><small>Automatsko čuvanje i sinhronizacija</small></div>';
 document.getElementById('accountPassword').onclick=()=>password();
 document.getElementById('accountLogout').onclick=async()=>{window.smartFlush?.();await sync();if(cache.dirty&&!confirm('Postoje izmene koje još nisu u bazi. Ostaće sačuvane na ovom uređaju za vaš nalog. Odjaviti se?'))return;await request('/auth/v1/logout',{},'POST').catch(()=>{});localStorage.removeItem(SESSION);sessionStorage.removeItem(SESSION);location.reload();};
 if(profile.is_admin){
 document.getElementById('accountAdmin').onclick=showAdmin;
 document.getElementById('legacyImport').onclick=()=>{const raw=localStorage.getItem('kst-gradjevinski-dnevnik-v4');if(!raw){alert('Na ovom uređaju nema prethodnih podataka. Otvorite aplikaciju u pregledaču u kojem ste ranije radili.');return;}const old=JSON.parse(raw);download(old,'Smart-Dnevnik-pre-prenosa.json');if(cache.data.projects?.length){alert('Baza već sadrži gradilišta. Koristite postojeći uvoz rezervne kopije nakon provere sadržaja; postojeći podaci nisu prepisani.');return;}if(confirm('Preneti lokalne podatke u vaš nalog? Originalna lokalna kopija ostaje sačuvana.')){window.smartReceive(old);window.SmartCloud.save(old);}};
 }
}
async function showAdmin(){
 window.smartFlush?.();
 let el=document.getElementById('adminPanel');if(el){el.remove();return;}
 el=document.createElement('section');el.id='adminPanel';el.className='panel no-print';document.querySelector('.app-shell').prepend(el);
 async function refresh(){
 const d=await admin({action:'list'});
 el.innerHTML='<h2>Korisnici</h2><form id="createAccount" class="grid"><label>Korisničko ime<input name="username" pattern="[a-z0-9_]{3,32}" required></label><label>Privremena lozinka<input name="password" type="password" minlength="12" required autocomplete="new-password"></label><label>Pristup važi do<input name="expires" type="date"></label><button class="primary">Kreiraj korisnika</button></form><p id="adminMessage" role="status"></p><div class="list">'+d.users.map(u=>'<div class="list-item"><div><strong>'+escape(u.username)+'</strong><p>'+ (u.active?'Aktivan':'Deaktiviran')+' · '+escape(u.expires_at?new Date(u.expires_at).toLocaleDateString('sr-Latn-RS'):'Bez isteka')+'</p></div>'+(u.is_admin?'<span>Administrator</span>':'<div class="list-actions"><button data-user="'+u.user_id+'" data-active="'+u.active+'">Aktiviraj / deaktiviraj</button><button data-expiry="'+u.user_id+'">Datum isteka</button><button data-reset="'+u.user_id+'">Resetuj lozinku</button></div>')+'</div>').join('')+'</div>';
 const expiry=s=>s?new Date(s+'T23:59:59').toISOString():null;
 document.getElementById('createAccount').onsubmit=async e=>{e.preventDefault();const f=e.target;try{await admin({action:'create',username:f.username.value,password:f.password.value,expires_at:expiry(f.expires.value)});await refresh();document.getElementById('adminMessage').textContent='Korisnik je kreiran. Privremenu lozinku mu dostavite bezbedno.';}catch(e){document.getElementById('adminMessage').textContent=e.message;}};
 el.querySelectorAll('[data-user],[data-expiry],[data-reset]').forEach(b=>b.onclick=async()=>{try{
 const id=b.dataset.user||b.dataset.expiry||b.dataset.reset;const u=d.users.find(x=>x.user_id===id);
 if(b.dataset.reset){const pass=prompt('Nova privremena lozinka (najmanje 12 znakova):');if(!pass)return;await admin({action:'reset',user_id:id,password:pass});}
 else if(b.dataset.expiry){const date=prompt('Datum isteka YYYY-MM-DD; prazno znači bez isteka:',u.expires_at?.slice(0,10)||'');if(date===null)return;await admin({action:'update',user_id:id,active:u.active,expires_at:expiry(date)});}
 else await admin({action:'update',user_id:id,active:!u.active,expires_at:u.expires_at});
 await refresh();
 }catch(e){document.getElementById('adminMessage').textContent=e.message;}});
 }
 try{await refresh();}catch(e){el.textContent=e.message;}
}
setInterval(()=>{if(started&&!document.hidden)void sync();},5000);
window.addEventListener('online',()=>void sync());
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.smartFlush?.();else if(started)void sync();});
window.addEventListener('pagehide',()=>window.smartFlush?.());
window.addEventListener('beforeunload',e=>{window.smartFlush?.();if(cache?.dirty){e.preventDefault();e.returnValue='';}});
try{session=JSON.parse(localStorage.getItem(SESSION)||sessionStorage.getItem(SESSION)||'null');if(session)open().catch(e=>login(e.message));else login();}catch{login();}
})();
