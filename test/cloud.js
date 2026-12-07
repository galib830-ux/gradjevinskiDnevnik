'use strict';
(() => {
const URL='https://kzkbzkxzhnxuxrjzzcur.supabase.co';
const KEY='sb_publishable_wHIFlEkqBb0uFTOAxw5XLA_Eol4Epp8';
const SESSION='smart-dnevnik-test-session-v2';
let lastSync='';
let session, profile, cache, busy=false, blocked=false, started=false, refreshed=null;
const layout=document.querySelector('.app-layout');
layout.hidden=true;
const gate=document.createElement('section');
gate.className='panel auth-panel no-print';
document.body.append(gate);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=()=> 'smart-dnevnik-test-workspace:'+session.user.id;
const storage=()=>localStorage.getItem(SESSION)?localStorage:sessionStorage;
const syncIcons={saved:'<path d="M7 18h10a5 5 0 0 0 .5-10A6 6 0 0 0 6 7a5.5 5.5 0 0 0 1 11"/><path d="m9 12 2 2 4-4"/>',saving:'<path d="M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5M4 13a8 8 0 0 0 14 5l3-3m0 5v-5h-5"/>',offline:'<path d="m3 3 18 18M20 16a5 5 0 0 0-3-8A6 6 0 0 0 7 5M5 8a5 5 0 0 0 2 10h9"/>',error:'<path d="M7 18h10a5 5 0 0 0 .5-10A6 6 0 0 0 6 7a5.5 5.5 0 0 0 1 11"/><path d="M12 9v4m0 2h.01"/>'};
const syncSvg=kind=>'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+syncIcons[kind]+'</svg>';
const status=(text,error=false,kind=null)=>{
 if(text==='Sve izmene sačuvane u bazi.')lastSync=new Date().toLocaleString('sr-Latn-RS');
 kind=kind||(!navigator.onLine?'offline':error?'error':text==='Sve izmene sačuvane u bazi.'?'saved':'saving');
 if(blocked)kind='error';
 if(kind==='saved'&&cache?.dirty)kind='saving';
 if(kind==='offline')text=blocked?'Sukob izmena — lokalna kopija je sačuvana.':'Nema internet veze. Izmene se čuvaju lokalno.';
 const st=document.getElementById('settingsSyncStatus'),ls=document.getElementById('settingsLastSync');if(st)st.textContent=text;if(ls)ls.textContent='Poslednja potvrđena sinhronizacija: '+(lastSync||'—');
 const e=document.getElementById('saveStatus'),button=document.getElementById('syncIndicator'),time=document.getElementById('syncTime'),warning=document.getElementById('syncWarning');
 if(e)e.textContent=text;
 if(button){button.dataset.state=kind;button.innerHTML=syncSvg(kind);button.title=text;button.setAttribute('aria-label',text);}
 if(time)time.textContent='Poslednja potvrđena sinhronizacija: '+(lastSync||'—');
 if(warning){warning.hidden=kind!=='offline'&&kind!=='error';if(!warning.hidden){warning.innerHTML=syncSvg(kind)+'<div><strong></strong><small></small></div>';warning.querySelector('strong').textContent=kind==='offline'?'Nema internet veze':'Problem sa sinhronizacijom';warning.querySelector('small').textContent=text;}}
};
window.smartSyncStatus=status;
const syncButton=document.getElementById('syncIndicator'),syncDetails=document.getElementById('syncDetails');
if(syncButton&&syncDetails){syncButton.addEventListener('click',()=>{syncDetails.hidden=!syncDetails.hidden;syncButton.setAttribute('aria-expanded',String(!syncDetails.hidden));});document.addEventListener('click',e=>{if(!e.target.closest('.sync-indicator')){syncDetails.hidden=true;syncButton.setAttribute('aria-expanded','false');}});document.addEventListener('keydown',e=>{if(e.key==='Escape'){syncDetails.hidden=true;syncButton.setAttribute('aria-expanded','false');}});}
status('Provera veze sa bazom…',false,'saving');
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
 gate.innerHTML='<div class="login-brand"><img class="brand-logo" src="./smart-dnevnik-logo.png" alt="Smart Dnevnik"></div><div class="login-heading"><h1>Dobro došli</h1><p>Prijavite se na svoj nalog.</p></div><form id="cloudLogin"><label>Email adresa<input name="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="ime@firma.rs" required></label><label>Lozinka<input name="password" type="password" autocomplete="current-password" placeholder="Unesite lozinku" required></label><div class="login-options"><label class="remember"><input type="checkbox" name="remember"> Zapamti me</label><a href="../reset.html">Zaboravljena lozinka?</a></div><button class="primary login-submit" type="submit">Prijavi se</button></form><p role="alert" id="authError">'+escape(message)+'</p><footer class="login-footer"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg> Bezbedan pristup vašim podacima</footer><p class="login-copyright">© 2026 Smart Dnevnik</p>';
 document.getElementById('cloudLogin').onsubmit=async e=>{e.preventDefault();const f=e.target;const b=f.querySelector('button.primary');b.disabled=true;try{const d=await request('/auth/v1/token?grant_type=password',{email:f.email.value.trim(),password:f.password.value},'POST',false);remember({...d,expires_at:d.expires_at||Math.floor(Date.now()/1000)+d.expires_in},f.remember.checked);await open();}catch(err){document.getElementById('authError').textContent=err.message;}finally{b.disabled=false;}};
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
    // A local edit may have begun while the network request was in flight.
    if(cache.dirty){conflict();return;}
    if(window.smartEditing?.()){status('Novije izmene su dostupne. Učitavanje nakon završetka uređivanja.');return;}
    cache={data:remote.data,revision:remote.revision,dirty:false};saveCache();window.smartReceive?.(cache.data,true);
   }
   status('Sve izmene sačuvane u bazi.');
  }
 }catch(e){status('Lokalna kopija sačuvana; '+e.message,true);if(profile&&(!profile.active||(profile.expires_at&&Date.parse(profile.expires_at)<=Date.now()))){layout.hidden=true;login('Pristup nalogu nije aktivan.');}}
 finally{busy=false;}
}
window.SmartCloud={
 get initial(){return cache?.data;},
 get isSynced(){return !!session&&!!cache&&!cache.dirty&&!blocked;},
 get storageKey(){return key()+':data';},
 save(data){if(blocked)throw Error('Sukob izmena');cache.data=JSON.parse(JSON.stringify(data));cache.dirty=true;saveCache();status('Čuvanje izmena…');void sync();},
 get profile(){return profile;},
 get email(){return session?.user?.email||'';},
 get lastSync(){return lastSync;},
 get displayName(){return String(session?.user?.user_metadata?.full_name || session?.user?.email || 'Korisnik').trim() || 'Korisnik';},
 get fullName(){return String(session?.user?.user_metadata?.full_name || '').trim();}
};
async function open(){
 const ps=await request('/rest/v1/account_profiles?select=*',undefined,'GET');profile=ps[0];
 if(!profile?.active||(profile.expires_at&&Date.parse(profile.expires_at)<=Date.now()))throw Error('Pristup nije aktivan.');
 if(profile.must_change_password){password();return;}
 if(!await request('/rest/v1/rpc/current_access',{}))throw Error('Sesija više nije aktivna. Prijavite se ponovo.');
 const user=await request('/auth/v1/user',undefined,'GET');
 remember({...session,user},storage()===localStorage);
 const remote=await getRemote();
 const local=JSON.parse(localStorage.getItem(key())||'null');
 cache=local?.dirty?local:{data:remote.data,revision:remote.revision,dirty:false};
 if(!cache.data)cache.data={projects:[]};
 saveCache();gate.hidden=true;layout.hidden=false;
 if(!started){started=true;const script=document.createElement('script');script.src='./app.js?v=dashboard-responsive-20261207';script.onload=()=>{toolbar();if(local?.dirty&&local.revision!==remote.revision)conflict();else sync();};document.body.append(script);}
 else{window.smartReceive?.(cache.data);toolbar();}
}
function toolbar(){
 let el=document.getElementById('accountTools');if(!el){el=document.createElement('div');el.id='accountTools';el.className='actions no-print';el.hidden=true;document.querySelector('.app-shell').prepend(el);}
 el.hidden=true;el.innerHTML='<button id="accountProfile">Moj profil</button> <button id="accountPassword">Promeni lozinku</button> <button id="accountLogout">Odjavi se</button>'+(profile.is_admin?'<button id="accountAdmin">Korisnici</button><button id="legacyImport">Prenesi stare lokalne podatke</button>':'');
 document.querySelector('.storage-card').innerHTML='<div><strong>Supabase baza</strong><small>Automatsko čuvanje i sinhronizacija</small></div>';
 document.getElementById('accountProfile').onclick=editProfile;
 document.getElementById('accountPassword').onclick=()=>password();
 document.getElementById('accountLogout').onclick=async()=>{window.smartFlush?.();await sync();if(cache.dirty&&!confirm('Postoje izmene koje još nisu u bazi. Ostaće sačuvane na ovom uređaju za vaš nalog. Odjaviti se?'))return;await request('/auth/v1/logout',{},'POST').catch(()=>{});localStorage.removeItem(SESSION);sessionStorage.removeItem(SESSION);location.reload();};
 if(profile.is_admin){
 document.getElementById('accountAdmin').onclick=showAdmin;
 document.getElementById('legacyImport').onclick=()=>{const raw=localStorage.getItem('kst-gradjevinski-dnevnik-v4');if(!raw){alert('Na ovom uređaju nema prethodnih podataka. Otvorite aplikaciju u pregledaču u kojem ste ranije radili.');return;}const old=JSON.parse(raw);download(old,'Smart-Dnevnik-pre-prenosa.json');if(cache.data.projects?.length){alert('Baza već sadrži gradilišta. Koristite postojeći uvoz rezervne kopije nakon provere sadržaja; postojeći podaci nisu prepisani.');return;}if(confirm('Preneti lokalne podatke u vaš nalog? Originalna lokalna kopija ostaje sačuvana.')){window.smartReceive(old);window.SmartCloud.save(old);}};
 }
}
function editProfile(){
 const dialog=document.createElement('dialog');dialog.className='password-dialog';
 dialog.innerHTML='<h2>Moj profil</h2><form><label>Ime i prezime<input name="full_name" maxlength="120" autocomplete="name" required value="'+escape(window.SmartCloud.fullName)+'"></label><p role="alert"></p><div class="actions"><button type="button" class="cancel">Otkaži</button><button class="primary">Sačuvaj</button></div></form>';
 document.body.append(dialog);dialog.showModal();dialog.querySelector('.cancel').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('.primary'),name=f.elements.full_name.value.trim();if(!name){f.querySelector('[role="alert"]').textContent='Unesite ime i prezime.';return;}b.disabled=true;try{const user=await request('/auth/v1/user',{data:{full_name:name}},'PUT');remember({...session,user},storage()===localStorage);toolbar();window.smartRefreshProfile?.();dialog.close();}catch(err){f.querySelector('[role="alert"]').textContent=err.message;b.disabled=false;}};
}
async function showAdmin(){
 window.smartFlush?.();
 let el=document.getElementById('adminPanel');if(el){el.remove();return;}
 el=document.createElement('section');el.id='adminPanel';el.className='panel admin-panel no-print';document.querySelector('.app-shell').prepend(el);
 const stamp=s=>s?new Date(s).toLocaleString('sr-Latn-RS'):'—';
 const expiry=s=>s?new Date(s+'T23:59:59').toISOString():null;
 async function refresh(notice=''){
 const d=await admin({action:'list'});
 el.innerHTML='<h2>Upravljanje korisnicima</h2><p class="muted">Pristup aplikaciji, status naloga i lozinke.</p><form id="createAccount" class="account-grid"><label>Ime i prezime<input name="full_name" maxlength="120" autocomplete="name" required></label><label>Email<input name="email" type="email" autocomplete="email" required></label><label>Lozinka<input name="password" type="password" minlength="12" required autocomplete="new-password"></label><label>Potvrda lozinke<input name="confirmation" type="password" minlength="12" required autocomplete="new-password"></label><label>Pristup važi do<input name="expires" type="date"></label><button class="primary">Kreiraj korisnika</button></form><p id="adminMessage" role="status">'+escape(notice)+'</p><div class="users-table-wrap"><table class="users-table"><thead><tr><th>Korisnik</th><th>Kreiran</th><th>Poslednja prijava</th><th>Status / istek</th><th>Radnje</th></tr></thead><tbody>'+d.users.map(u=>'<tr><td><strong>'+escape(u.full_name||u.username)+'</strong><small>'+escape(u.email)+'</small></td><td>'+stamp(u.created_at)+'</td><td>'+stamp(u.last_sign_in_at)+'</td><td><span class="account-badge">'+(u.is_admin?'Administrator':!u.active?'Suspendovan':u.expires_at&&Date.parse(u.expires_at)<=Date.now()?'Istekao':'Aktivan')+'</span><small>'+stamp(u.expires_at)+'</small></td><td>'+(u.is_admin?'<small>Zaštićen nalog</small>':'<div class="user-actions"><button data-action="toggle" data-id="'+u.user_id+'">'+(u.active?'Suspenduj':'Aktiviraj')+'</button><button data-action="expiry" data-id="'+u.user_id+'">Rok pristupa</button><button data-action="reset" data-id="'+u.user_id+'">Nova lozinka</button><button class="danger" data-action="delete" data-id="'+u.user_id+'">Obriši</button></div>')+'</td></tr>').join('')+'</tbody></table></div>';
 document.getElementById('createAccount').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('button[type="submit"],button.primary');if(f.password.value!==f.confirmation.value){document.getElementById('adminMessage').textContent='Lozinke se ne poklapaju.';return;}b.disabled=true;try{await admin({action:'create',full_name:f.full_name.value,email:f.email.value,password:f.password.value,confirmation:f.confirmation.value,expires_at:expiry(f.expires.value)});await refresh('Korisnik je uspešno kreiran i aktivan. Pri prvoj prijavi menja privremenu lozinku.');}catch(e){document.getElementById('adminMessage').textContent=e.message;b.disabled=false;}};
 el.querySelectorAll('[data-action]').forEach(b=>b.onclick=async()=>{
 const u=d.users.find(x=>x.user_id===b.dataset.id),action=b.dataset.action;
 try{
 if(action==='reset'){passwordDialog(u,async values=>{await admin({action:'reset',user_id:u.user_id,...values});await refresh('Nova privremena lozinka je postavljena.');});return;}
 if(action==='delete'){
 if(!confirm('Trajno obrisati nalog '+u.email+' i sve njegove podatke? Ova radnja se ne može poništiti.'))return;
 const email=prompt('Druga potvrda: upišite tačan email korisnika za trajno brisanje:');if(email!==u.email){document.getElementById('adminMessage').textContent='Brisanje je otkazano.';return;}
 await admin({action:'delete',user_id:u.user_id,confirm_delete:true,confirm_email:email});
 await refresh('Korisnik i njegovi podaci su trajno obrisani.');return;
 }
 let expires=u.expires_at;
 if(action==='expiry'){const date=prompt('Datum isteka YYYY-MM-DD; prazno znači bez isteka:',expires?.slice(0,10)||'');if(date===null)return;if(date&&!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Unesite datum YYYY-MM-DD.');expires=expiry(date);}
 await admin({action:'update',user_id:u.user_id,active:action==='toggle'?!u.active:u.active,expires_at:expires});
 await refresh('Pristup korisnika je ažuriran.');
 }catch(e){document.getElementById('adminMessage').textContent=e.message;}
 });
 }
 try{await refresh();}catch(e){el.textContent=e.message;}
}
function passwordDialog(user,save){
 const dialog=document.createElement('dialog');dialog.className='password-dialog';
 dialog.innerHTML='<h2>Nova privremena lozinka</h2><p>'+escape(user.email)+'</p><form><label>Lozinka<input name="password" type="password" minlength="12" autocomplete="new-password" required></label><label>Potvrda lozinke<input name="confirmation" type="password" minlength="12" autocomplete="new-password" required></label><p role="alert"></p><div class="actions"><button type="button" class="cancel">Otkaži</button><button class="primary">Postavi lozinku</button></div></form>';
 document.body.append(dialog);dialog.showModal();dialog.querySelector('.cancel').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('.primary');if(f.password.value!==f.confirmation.value){f.querySelector('[role="alert"]').textContent='Lozinke se ne poklapaju.';return;}b.disabled=true;try{await save({password:f.password.value,confirmation:f.confirmation.value});dialog.close();}catch(e){f.querySelector('[role="alert"]').textContent=e.message;b.disabled=false;}};
}
setInterval(()=>{if(started&&!document.hidden)void sync();},5000);
window.addEventListener('online',()=>{if(!blocked)status('Ponovno povezivanje…');void sync();});
window.addEventListener('offline',()=>status('Nema internet veze.',false,'offline'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.smartFlush?.();else if(started)void sync();});
window.addEventListener('pagehide',()=>window.smartFlush?.());
window.addEventListener('beforeunload',e=>{window.smartFlush?.();if(cache?.dirty){e.preventDefault();e.returnValue='';}});
try{session=JSON.parse(localStorage.getItem(SESSION)||sessionStorage.getItem(SESSION)||'null');if(session)open().catch(e=>login(e.message));else login();}catch{login();}
})();
