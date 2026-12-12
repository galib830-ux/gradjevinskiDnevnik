'use strict';
(() => {
const URL='https://kzkbzkxzhnxuxrjzzcur.supabase.co';
const KEY='sb_publishable_wHIFlEkqBb0uFTOAxw5XLA_Eol4Epp8';
const SESSION='smart-dnevnik-test-session-v2';
let lastSync='';
let session, profile, cache, offerCompany={}, busy=false, blocked=false, started=false, refreshed=null;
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
  const priorLicense=JSON.stringify([profile?.company_limit,profile?.extra_company_price_rsd]);
  profile=ps[0];updateExpiryNotice();
  if(priorLicense!==JSON.stringify([profile?.company_limit,profile?.extra_company_price_rsd])&&!window.smartEditing?.())window.smartRefreshProfile?.();if(!profile?.active||(profile.expires_at&&Date.parse(profile.expires_at)<=Date.now()))throw Error('Pristup nalogu je istekao ili je deaktiviran.');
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
 get fullName(){return String(session?.user?.user_metadata?.full_name || '').trim();},
 get offerCompany(){return offerCompany;}
};
async function open(){
 const ps=await request('/rest/v1/account_profiles?select=*',undefined,'GET');profile=ps[0];
 if(!profile?.active||(profile.expires_at&&Date.parse(profile.expires_at)<=Date.now()))throw Error('Pristup nije aktivan.');
 if(profile.must_change_password){password();return;}
 if(!await request('/rest/v1/rpc/current_access',{}))throw Error('Sesija više nije aktivna. Prijavite se ponovo.');
 const user=await request('/auth/v1/user',undefined,'GET');
 remember({...session,user},storage()===localStorage);
 offerCompany=await request('/rest/v1/rpc/smart_offer_company',{}).catch(()=>({}));
 const remote=await getRemote();
 const local=JSON.parse(localStorage.getItem(key())||'null');
 cache=local?.dirty?local:{data:remote.data,revision:remote.revision,dirty:false};
 if(!cache.data)cache.data={projects:[]};
 saveCache();gate.hidden=true;layout.hidden=false;updateExpiryNotice();
 if(!started){started=true;const script=document.createElement('script');script.src='./app.js?v=offer-requests-20261212';script.onload=()=>{toolbar();void loadAdminMessages();void refreshOfferNotice();if(local?.dirty&&local.revision!==remote.revision)conflict();else sync();};document.body.append(script);}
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
 document.getElementById('accountAdmin').onclick=()=>window.smartOpenAdmin?.();
 document.getElementById('legacyImport').onclick=()=>{const raw=localStorage.getItem('kst-gradjevinski-dnevnik-v4');if(!raw){alert('Na ovom uređaju nema prethodnih podataka. Otvorite aplikaciju u pregledaču u kojem ste ranije radili.');return;}const old=JSON.parse(raw);download(old,'Smart-Dnevnik-pre-prenosa.json');if(cache.data.projects?.length){alert('Baza već sadrži gradilišta. Koristite postojeći uvoz rezervne kopije nakon provere sadržaja; postojeći podaci nisu prepisani.');return;}if(confirm('Preneti lokalne podatke u vaš nalog? Originalna lokalna kopija ostaje sačuvana.')){window.smartReceive(old);window.SmartCloud.save(old);}};
 }
}
function editProfile(){
 const dialog=document.createElement('dialog');dialog.className='password-dialog';
 dialog.innerHTML='<h2>Moj profil</h2><form><label>Ime i prezime<input name="full_name" maxlength="120" autocomplete="name" required value="'+escape(window.SmartCloud.fullName)+'"></label><p role="alert"></p><div class="actions"><button type="button" class="cancel">Otkaži</button><button class="primary">Sačuvaj</button></div></form>';
 document.body.append(dialog);dialog.showModal();dialog.querySelector('.cancel').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('.primary'),name=f.elements.full_name.value.trim();if(!name){f.querySelector('[role="alert"]').textContent='Unesite ime i prezime.';return;}b.disabled=true;try{const user=await request('/auth/v1/user',{data:{full_name:name}},'PUT');remember({...session,user},storage()===localStorage);toolbar();window.smartRefreshProfile?.();dialog.close();}catch(err){f.querySelector('[role="alert"]').textContent=err.message;b.disabled=false;}};
}

const offerRows=()=>request('/rest/v1/smart_offer_requests?select=*&order=created_at.desc&limit=200',undefined,'GET');
async function refreshOfferNotice(){if(!profile?.is_admin||!profile.active||profile.must_change_password)return;try{const rows=await request('/rest/v1/smart_offer_requests?select=id&status=eq.pending',undefined,'GET');let host=document.getElementById('offerAdminNotice');if(!host){host=document.createElement('div');host.id='offerAdminNotice';host.className='panel no-print';document.getElementById('adminAnnouncements').after(host);}host.hidden=!rows.length;host.style.cssText='padding:12px;margin-bottom:12px';host.replaceChildren();if(rows.length){const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='Novi zahtevi za ponudu ('+rows.length+')';b.onclick=()=>{window.smartOfferTab=true;window.smartOpenAdmin?.();};host.append(b);}}catch{}}
async function showOfferAdmin(host,refresh){if(!host)return;host.innerHTML='<p>Učitavanje zahteva…</p>';try{const rows=await offerRows();const status={pending:'Čeka uplatu / odluku',approved:'Odobren i aktiviran',rejected:'Odbijen'};const rate=(m,f)=>((({1:1900,6:6500,12:10000})[m]*(f+3))/400).toFixed(2);const planName=m=>({1:'Mesečni',6:'Polugodišnji',12:'Godišnji'})[m]||'Standard';
const firmLabel=n=>n+' '+(n===1?'firma':n>=2&&n<=4?'firme':'firmi');
const eur=c=>Number(c/100).toLocaleString('sr-Latn-RS',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
const counters=[['all','Svi zahtevi',rows.length],['pending','Na čekanju',rows.filter(r=>r.status==='pending').length],['approved','Odobreni',rows.filter(r=>r.status==='approved').length],['rejected','Odbijeni',rows.filter(r=>r.status==='rejected').length]];
const icons={refresh:'<path d="M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5M4 13a8 8 0 0 0 14 5l3-3m0 5v-5h-5"/>',inbox:'<path d="M4 4h16l2 9v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-6zM2 13h6l2 3h4l2-3h6"/>',chevron:'<path d="m9 18 6-6-6-6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'};
const svg=k=>'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+icons[k]+'</svg>';
const card=r=>{const initials=String(r.full_name||'?').trim().split(/\s+/).slice(0,2).map(s=>s.charAt(0).toUpperCase()).join('');const co=r.company||{};const fields=[['Naziv firme',co.name],['PIB',co.pib],['Matični broj',co.regNumber],['Adresa',co.address],['Mesto',co.city]].filter(x=>x[1]);return '<article class="offer-request-card" data-offer-state="'+escape(r.status)+'" data-offer-search="'+escape([r.full_name,r.email,r.phone,co.name,co.pib].join(' ').toLocaleLowerCase('sr-Latn'))+'"><div class="offer-card-top"><div class="offer-person"><span class="admin-avatar">'+escape(initials)+'</span><div><strong>'+escape(r.full_name)+'</strong><small>'+escape(r.email)+'</small><small>'+escape(r.phone)+'</small></div></div><span class="offer-state '+escape(r.status)+'">'+svg(r.status==='pending'?'clock':r.status==='approved'?'check':'close')+escape(status[r.status]||r.status)+'</span></div><div class="offer-card-plan"><div><small>Traženi paket</small><strong>'+escape(planName(r.months))+'</strong><span>'+escape(firmLabel(r.firms))+'</span></div><div class="offer-card-price"><small>Ukupna cena</small><strong>'+escape(eur(r.quoted_cents))+'</strong></div></div><div class="offer-card-company"><span>'+escape(co.name||'Firma nije navedena')+'</span><small>'+escape(new Date(r.created_at).toLocaleString('sr-Latn-RS'))+'</small></div><details class="offer-card-details"><summary>Detalji zahteva '+svg('chevron')+'</summary>'+(fields.length?'<dl>'+fields.map(([k,v])=>'<div><dt>'+escape(k)+'</dt><dd>'+escape(v)+'</dd></div>').join('')+'</dl>':'<p class="muted">Podaci firme nisu uneti.</p>')+(r.note?'<p class="offer-note"><small>Napomena korisnika</small>'+escape(r.note)+'</p>':'')+(r.status==='approved'?'<p>Odobren paket: '+escape(planName(r.approved_months))+' · '+escape(firmLabel(r.approved_firms))+'</p>':'')+(r.decision_note?'<p class="offer-note"><small>Napomena administratora</small>'+escape(r.decision_note)+'</p>':'')+'</details>'+(r.status==='pending'?'<div class="offer-card-actions"><button type="button" class="primary" data-offer-approve="'+escape(r.id)+'">'+svg('check')+'<span>Odobri i aktiviraj</span></button><button type="button" class="offer-reject" data-offer-reject="'+escape(r.id)+'">Odbij</button></div>':'')+'</article>';};
host.innerHTML='<div class="admin-section-title offer-section-heading"><div><h2>Zahtevi za ponudu</h2><p class="muted">Pregled prijava, uplata i odluka.</p></div><button type="button" id="reloadOffers" aria-label="Osveži zahteve">'+svg('refresh')+'<span>Osveži</span></button></div><div class="offer-filter-tabs" aria-label="Status zahteva">'+counters.map(([k,label,n])=>'<button type="button" data-offer-filter="'+k+'" aria-pressed="'+(k==='all')+'"><span>'+label+'</span><strong>'+n+'</strong></button>').join('')+'</div><div class="offer-search"><input id="offerAdminSearch" type="search" placeholder="Pretraži ime, email ili firmu" aria-label="Pretraži zahteve"></div><p class="offer-admin-message" role="status"></p><div class="offer-request-grid">'+rows.map(card).join('')+'</div><div class="offer-empty" hidden>'+svg('inbox')+'<strong>Nema zahteva za prikaz</strong><p>Nove prijave će se pojaviti ovde.</p></div>';
let selected='all';const search=host.querySelector('#offerAdminSearch');const applyFilter=()=>{let shown=0;const q=search.value.trim().toLocaleLowerCase('sr-Latn');host.querySelectorAll('.offer-request-card').forEach(el=>{const show=(selected==='all'||el.dataset.offerState===selected)&&el.dataset.offerSearch.includes(q);el.hidden=!show;if(show)shown++;});host.querySelector('.offer-empty').hidden=shown!==0;host.querySelectorAll('[data-offer-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.offerFilter===selected)));};host.querySelectorAll('[data-offer-filter]').forEach(b=>b.onclick=()=>{selected=b.dataset.offerFilter;applyFilter();});search.oninput=applyFilter;applyFilter();host.querySelector('#reloadOffers').onclick=()=>showOfferAdmin(host,refresh);
host.querySelectorAll('[data-offer-reject]').forEach(b=>b.onclick=async()=>{if(!confirm('Odbiti zahtev? Nalog neće biti aktiviran.'))return;const note=prompt('Razlog odbijanja (opciono):','');if(note===null)return;b.disabled=true;try{await request('/rest/v1/rpc/smart_offer_decide',{p_request:b.dataset.offerReject,p_approve:false,p_months:null,p_firms:null,p_paid_on:null,p_amount:null,p_currency:null,p_note:note});await refreshOfferNotice();await refresh('Zahtev je odbijen.');}catch(err){host.querySelector('[role=status]').textContent=err.message;b.disabled=false;}});
host.querySelectorAll('[data-offer-approve]').forEach(b=>b.onclick=()=>{const r=rows.find(x=>x.id===b.dataset.offerApprove);if(!r)return;const d=document.createElement('dialog');d.className='password-dialog admin-profile-dialog admin-create-dialog offer-approval-dialog';d.innerHTML='<h2>Odobri zahtev</h2><p>'+escape(r.full_name)+' · '+escape(r.email)+'</p><form class="account-grid"><label>Paket<select name="months">'+[1,6,12].map(m=>'<option value="'+m+'" '+(m===r.months?'selected':'')+'>'+m+' meseci</option>').join('')+'</select></label><label>Broj firmi<input name="firms" type="number" min="1" max="100" required value="'+r.firms+'"></label><p class="admin-wide" id="approvedPrice"></p><label>Uplaćeni iznos<input name="amount" type="number" min="0.01" max="99999999" step="0.01" required value="'+rate(r.months,r.firms)+'"></label><label>Valuta<select name="currency"><option>EUR</option><option>RSD</option></select></label><label>Datum uplate<input name="paid_on" type="date" required max="'+new Date().toLocaleDateString('sv-SE')+'" value="'+new Date().toLocaleDateString('sv-SE')+'"></label><label class="admin-wide">Privremena lozinka<input name="password" type="password" minlength="12" maxlength="72" autocomplete="new-password" required></label><label class="admin-wide">Potvrdi lozinku<input name="confirmation" type="password" minlength="12" maxlength="72" autocomplete="new-password" required></label><label class="admin-wide admin-renew"><input name="payment" type="checkbox" required> Potvrđujem da je uplata evidentirana.</label><label class="admin-wide">Napomena<textarea name="note" maxlength="1000"></textarea></label><p class="muted admin-wide">Nalog će biti aktiviran na odabrani period. Privremenu lozinku korisniku dostavite bezbednim putem; pri prvoj prijavi mora da je promeni.</p><p role="alert" class="admin-wide"></p><button class="primary admin-wide">Potvrdi uplatu i aktiviraj</button><button type="button" class="cancel admin-wide">Otkaži</button></form>';document.body.append(d);d.showModal();d.onclose=()=>d.remove();d.querySelector('.cancel').onclick=()=>d.close();const f=d.querySelector('form'),p=d.querySelector('#approvedPrice');const price=()=>{p.textContent='Cena izabranog paketa: '+rate(Number(f.elements.months.value),Number(f.elements.firms.value))+' €';};price();f.elements.months.onchange=f.elements.firms.oninput=price;f.onsubmit=async e=>{e.preventDefault();if(!f.reportValidity())return;const v=Object.fromEntries(new FormData(f)),err=d.querySelector('[role=alert]'),btn=f.querySelector('.primary');if(v.password!==v.confirmation){err.textContent='Lozinke se ne poklapaju.';return;}btn.disabled=true;err.textContent='';try{const list=await admin({action:'list'});const existing=list.users.find(u=>String(u.email).toLowerCase()===r.email.toLowerCase());if(!existing){await admin({action:'create',email:r.email,full_name:r.full_name,password:v.password,confirmation:v.confirmation,expires_at:'2000-01-01T00:00:00Z'});}else{if(existing.is_admin||!existing.must_change_password||!existing.expires_at||Date.parse(existing.expires_at)>Date.now())throw Error('Email već pripada postojećem nalogu. Obratite se administratoru za ručno rešavanje.');throw Error('Za ovaj email već postoji neaktivan nalog. Koristite nastavak odobrenja ispod, bez ponovnog kreiranja.');}await finish(v); }catch(error){err.textContent=error.message;btn.disabled=false;}};
async function finish(v){await request('/rest/v1/rpc/smart_offer_decide',{p_request:r.id,p_approve:true,p_months:Number(v.months),p_firms:Number(v.firms),p_paid_on:v.paid_on,p_amount:Number(v.amount),p_currency:v.currency,p_note:v.note||''});d.close();await refreshOfferNotice();await refresh('Uplata je evidentirana, zahtev odobren i nalog aktiviran.');}
const resume=document.createElement('button');resume.type='button';resume.className='admin-wide';resume.textContent='Nastavi odobrenje već pripremljenog neaktivnog naloga';f.append(resume);resume.onclick=async()=>{const v=Object.fromEntries(new FormData(f));if(!f.elements.payment.checked||!f.elements.amount.checkValidity()||!f.elements.paid_on.checkValidity()||!f.elements.firms.checkValidity())return d.querySelector('[role=alert]').textContent='Potvrdite uplatu i popunite paket, iznos i datum.';if(!confirm('Nastaviti samo ako je privremena lozinka već postavljena za ovaj zahtev?'))return;resume.disabled=true;try{await finish(v);}catch(error){d.querySelector('[role=alert]').textContent=error.message;resume.disabled=false;}};});
}catch(e){host.textContent=e.message;}}

async function showAdmin(host){
 if(!profile?.is_admin||!host||!host.isConnected)return;
 window.smartFlush?.();
 const el=document.createElement('section');el.id='adminPanel';el.className='panel admin-panel admin-redesign admin-page no-print';host.replaceChildren(el);
 el.innerHTML='<p role="status">Učitavanje administracije…</p>';
 const stamp=s=>s?new Date(s).toLocaleString('sr-Latn-RS'):'—', expiry=s=>s?new Date(s+'T23:59:59').toISOString():null, dateOnly=s=>s?new Date(s).toLocaleDateString('sr-Latn-RS'):'—';
 const plans={unspecified:'Nije određeno',trial:'Stari probni paket',free:'Free · 0 € / 1 dan',standard:'Standard · 7 € / 15 dana',monthly:'Mesečni · 19 € / 1 mesec',halfyear:'Polugodišnji · 65 € / 6 meseci',annual:'Godišnji · 100 € / 1 godina',unlimited:'Neograničen pristup'};
 const packageOptions=value=>Object.entries(plans).filter(([k])=>!['unspecified','trial'].includes(k)).map(([k,v])=>'<option value="'+k+'" '+(k===value?'selected':'')+'>'+v+'</option>').join('');
 const icons={offers:'<path d="M4 4h16l2 9v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-6zM2 13h6l2 3h4l2-3h6"/>',licenses:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h4"/>',overview:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',users:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M17 4a4 4 0 0 1 0 8m5 9v-3a6 6 0 0 0-4-5"/>',billing:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20m-16 5h3"/>',system:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',shield:'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>'};
 const ai=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(icons[k]||icons.overview)+'</svg>';
 const initials=u=>String(u.full_name||u.username||u.email||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0].toUpperCase()).join('');
 const statusClass=u=>({'Aktivan':'ok','Ističe uskoro':'soon','Suspendovan':'off','Istekao':'off','Administrator':'neutral'})[state(u)];
 const planCards=()=>'<div class="admin-plan-grid">'+[['free','Free','0 €','24 sata'],['standard','Standard','7 €','15 dana'],['monthly','Mesečni','19 €','1 mesec'],['halfyear','Polugodišnji','65 €','6 meseci'],['annual','Godišnji','100 €','12 meseci']].map(([k,n,p,t])=>'<div class="admin-plan-card"><small>'+n+'</small><strong>'+p+'</strong><span>'+t+'</span></div>').join('')+'</div>';
 const planOptions=value=>Object.entries(plans).map(([k,v])=>'<option value="'+k+'" '+(k===value?'selected':'')+'>'+v+'</option>').join('');
 const money=(n,c)=>Number(n).toLocaleString('sr-Latn-RS',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+c;
 let tab=window.smartOfferTab?'offers':'overview',query='',filter='all',d,o,offerCount=0;window.smartOfferTab=false;
 const state=u=>u.is_admin?'Administrator':!u.active?'Suspendovan':u.expires_at&&Date.parse(u.expires_at)<=Date.now()?'Istekao':u.expires_at&&Date.parse(u.expires_at)<=Date.now()+7*86400000?'Ističe uskoro':'Aktivan';
 const name=id=>{const u=d.users.find(x=>x.user_id===id);return u?u.full_name||u.username:'Obrisan / nepoznat nalog';};
 const stats=(label,value)=>'<div class="admin-stat"><div class="admin-stat-top"><small>'+escape(label)+'</small>'+ai(/istek|Ističe/i.test(label)?'clock':/baz/i.test(label)?'system':/RSD|EUR/.test(label)?'billing':'users')+'</div><strong>'+escape(String(value))+'</strong></div>';
 const client=id=>o.clients.find(x=>x.user_id===id)||{};
 const metric=id=>o.metrics.users.find(x=>x.user_id===id)||{};
 const userOptions=()=>d.users.filter(u=>!u.is_admin).map(u=>'<option value="'+escape(u.user_id)+'">'+escape(u.full_name||u.email)+'</option>').join('');
 const message=t=>{const e=el.querySelector('#adminMessage');if(e)e.textContent=t;};
 const create='<button type="button" class="primary admin-add-user" id="adminNewUser">+ Novi korisnik</button>';
 function createDialog(){
 const dialog=document.createElement('dialog');dialog.className='password-dialog admin-profile-dialog admin-create-dialog';
 dialog.innerHTML='<div class="admin-dialog-heading"><div><small>SMART DNEVNIK / ADMINISTRACIJA</small><h2>Novi korisnik</h2><p>Izaberite paket i kreirajte pristup.</p></div><button type="button" class="profile-close" aria-label="Zatvori">×</button></div><form id="createAccount" class="account-grid"><label>Ime i prezime<input name="full_name" maxlength="120" autocomplete="name" required></label><label>Email<input name="email" type="email" autocomplete="email" required></label><label>Lozinka<input name="password" type="password" minlength="12" required autocomplete="new-password"></label><label>Potvrda lozinke<input name="confirmation" type="password" minlength="12" required autocomplete="new-password"></label><label class="admin-wide">Paket<select name="plan" required>'+packageOptions('free')+'</select></label><p class="muted admin-wide">Rok pristupa računa se automatski od kreiranja naloga. Plaćanje se evidentira odvojeno.</p><p role="alert" class="admin-wide"></p><button class="primary admin-wide">Kreiraj korisnika</button></form>';
 document.body.append(dialog);dialog.showModal();dialog.onclose=()=>dialog.remove();dialog.querySelector('.profile-close').onclick=()=>dialog.close();
 const form=dialog.querySelector('form');form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector('.primary'),err=form.querySelector('[role=alert]');btn.disabled=true;try{const data=Object.fromEntries(new FormData(form));if(data.password!==data.confirmation)throw Error('Lozinke se ne poklapaju.');await admin({action:'create',...data});dialog.close();await refresh('Korisnik je kreiran i paket aktiviran.');}catch(e){err.textContent=e.message;btn.disabled=false;}};
 }
 function rows(){return d.users.filter(u=>(filter==='all'||state(u)===filter)&&[u.full_name,u.email,client(u.user_id).company].join(' ').toLocaleLowerCase('sr-Latn').includes(query.toLocaleLowerCase('sr-Latn'))).map(u=>'<tr><td><button class="admin-user-link" data-action="profile" data-id="'+u.user_id+'"><span class="admin-avatar">'+escape(initials(u))+'</span><span class="admin-user-info"><strong>'+escape(u.full_name||u.username)+'</strong><small>'+escape(u.email)+'</small><small>'+escape(client(u.user_id).company||'')+'</small></span></button></td><td>'+dateOnly(u.last_sign_in_at)+'</td><td><span class="account-badge admin-status '+statusClass(u)+'">'+state(u)+'</span></td><td>'+dateOnly(u.expires_at)+'</td><td>'+escape(plans[client(u.user_id).plan]||'—')+'</td><td>'+(u.is_admin?'Zaštićen':'<button data-action="profile" data-id="'+u.user_id+'" aria-label="Detalji korisnika">•••</button>')+'</td></tr>').join('')||'<tr><td colspan="6">Nema korisnika za izabrani filter.</td></tr>';}
 function draw(notice=''){
 const totals=Object.fromEntries(['RSD','EUR'].map(k=>[k,o.payments.filter(p=>p.currency===k).reduce((n,p)=>n+Number(p.amount),0)]));
 const nav=[['overview','Pregled'],['users','Korisnici'],['offers','Zahtevi'],['billing','Pretplate i uplate'],['licenses','Licence firmi'],['system','Sistem']];
 const overview='<div class="admin-stats">'+stats('Zahtevi na čekanju',offerCount)+stats('Ukupno korisnika',d.users.length)+stats('Aktivni',d.users.filter(u=>['Aktivan','Ističe uskoro'].includes(state(u))).length)+stats('Ističe u 7 dana',d.users.filter(u=>state(u)==='Ističe uskoro').length)+stats('Suspendovani',d.users.filter(u=>state(u)==='Suspendovan').length)+stats('Istekli',d.users.filter(u=>state(u)==='Istekao').length)+stats('Danas otvorili aplikaciju',o.metrics.daily)+stats('Ovog meseca otvorili aplikaciju',o.metrics.monthly)+stats('Baza (MB)',(o.metrics.database_bytes/1048576).toFixed(2))+'</div><p class="muted">Aktivnost se meri od uvođenja ove funkcije, pri otvaranju aplikacije.</p><div class="actions"><button data-admin-tab="users">Upravljaj korisnicima</button><button data-admin-tab="billing">Evidencija uplata</button></div>';
 const users='<div class="admin-section-title"><div><h2>Korisnički nalozi</h2><p class="muted">Pretraga, paketi i pristup korisnika.</p></div>'+create+'</div><div class="admin-filter"><input id="adminSearch" type="search" placeholder="Ime, email ili firma" value="'+escape(query)+'"><select id="adminFilter">'+['all','Aktivan','Ističe uskoro','Suspendovan','Istekao','Administrator'].map(k=>'<option value="'+k+'" '+(filter===k?'selected':'')+'>'+(k==='all'?'Svi statusi':k)+'</option>').join('')+'</select></div><div class="users-table-wrap"><table class="users-table"><thead><tr><th>Korisnik</th><th>Poslednja prijava</th><th>Status</th><th>Pristup do</th><th>Plan</th><th></th></tr></thead><tbody id="adminRows">'+rows()+'</tbody></table></div>';
 const billing='<h2>Paketi i cene</h2>'+planCards()+'<h2>Evidencija uplata</h2><div class="admin-stats">'+stats('Evidentirano RSD',money(totals.RSD,'RSD'))+stats('Evidentirano EUR',money(totals.EUR,'EUR'))+'</div><p class="muted">Ručna evidencija poslednjih 500 uplata. Uplate ne aktiviraju paket automatski; paket aktivirajte u profilu korisnika.</p><details class="admin-box"><summary>+ Evidentiraj uplatu</summary><form id="adminPayment" class="account-grid"><label>Korisnik<select name="user_id" required>'+userOptions()+'</select></label><label>Iznos<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Valuta<select name="currency"><option>RSD</option><option>EUR</option></select></label><label>Datum<input name="paid_on" type="date" required></label><label>Način plaćanja<input name="method" maxlength="100"></label><label>Napomena<input name="note" maxlength="500"></label><button class="primary">Sačuvaj uplatu</button></form></details><div class="users-table-wrap"><table class="users-table"><thead><tr><th>Korisnik</th><th>Datum</th><th>Iznos</th><th>Način / napomena</th></tr></thead><tbody>'+o.payments.map(p=>'<tr><td>'+escape(name(p.user_id))+'</td><td>'+escape(p.paid_on)+'</td><td>'+money(p.amount,p.currency)+'</td><td>'+escape(p.method)+' · '+escape(p.note)+'</td></tr>').join('')+'</tbody></table></div>';
 const system='<div class="admin-stats">'+stats('Zauzeće baze (MB)',(o.metrics.database_bytes/1048576).toFixed(2))+stats('Otvorene prijave',o.support.filter(x=>x.status==='open').length)+'</div><details class="admin-box" open><summary>Obaveštenja korisnicima</summary><form id="adminAnnouncement" class="account-grid"><label>Naslov<input name="title" maxlength="150" required></label><label>Poruka<textarea name="body" maxlength="2000" required></textarea></label><button class="primary">Objavi obaveštenje</button></form>'+o.messages.map(m=>'<div class="admin-record"><div><strong>'+escape(m.title)+'</strong><p>'+escape(m.body)+'</p><small>'+stamp(m.created_at)+'</small></div><button data-action="message" data-id="'+m.id+'" data-active="'+m.active+'">'+(m.active?'Povuci':'Objavi')+'</button></div>').join('')+'</details><details class="admin-box"><summary>Prijavljeni problemi</summary>'+ (o.support.length?o.support.map(t=>'<div class="admin-record"><div><strong>'+escape(t.subject)+'</strong><small>'+escape(name(t.user_id))+' · '+stamp(t.created_at)+'</small><p>'+escape(t.body)+'</p></div>'+(t.status==='open'?'<button data-action="support" data-id="'+t.id+'">Zatvori prijavu</button>':'Zatvorena')+'</div>').join(''):'<p>Nema prijava.</p>')+'</details><details class="admin-box"><summary>Istorija administratorskih aktivnosti (100)</summary>'+o.events.map(e=>'<div class="admin-record"><strong>'+escape(({create:'Kreiran nalog',update:'Izmenjen pristup',reset:'Reset lozinke',delete:'Obrisan nalog',client_save:'Izmenjen profil',apply_plan:'Aktiviran paket',payment_add:'Uplata',message_add:'Obaveštenje',message_toggle:'Status obaveštenja',support_close:'Zatvorena prijava'})[e.action]||e.action)+'</strong><small>'+escape(e.target_id?name(e.target_id):'')+' · '+stamp(e.created_at)+'</small></div>').join('')+'</details>';
 el.innerHTML='<div class="admin-header"><div class="admin-header-icon">'+ai('shield')+'</div><div><small>SMART DNEVNIK / ADMINISTRACIJA</small><h1>Upravljanje korisnicima</h1><p class="muted">Nalozi, pretplate i sistem</p></div><button id="adminClose" type="button">Radna površina</button></div><nav class="admin-tabs" aria-label="Administracija">'+nav.map(([k,v])=>'<button data-admin-tab="'+k+'" class="'+(tab===k?'active':'')+'" aria-current="'+(tab===k?'page':'false')+'">'+ai(k)+'<span>'+v+'</span>'+(k==='offers'&&offerCount?'<span class="admin-nav-count">'+offerCount+'</span>':'')+'</button>').join('')+'</nav><p id="adminMessage" role="status">'+escape(notice)+'</p>'+({overview,users,billing,system,offers:'<div id="offerAdminHost">Učitavanje zahteva…</div>',licenses:'<div id="companyAdminHost">Učitavanje licenci…</div>'})[tab];
 if(tab==='offers')void showOfferAdmin(el.querySelector('#offerAdminHost'),refresh);
 if(tab==='licenses')void showCompanyAdmin(el.querySelector('#companyAdminHost'),d.users);
  el.querySelector('#adminClose').onclick=()=>document.querySelector('#primaryNav [data-go="dashboard"]')?.click();const newUser=el.querySelector('#adminNewUser');if(newUser)newUser.onclick=createDialog;
 el.querySelectorAll('[data-admin-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.adminTab;draw();});
 const search=el.querySelector('#adminSearch'),select=el.querySelector('#adminFilter');if(search)search.oninput=()=>{query=search.value;el.querySelector('#adminRows').innerHTML=rows();};if(select)select.onchange=()=>{filter=select.value;el.querySelector('#adminRows').innerHTML=rows();};
 const submit=(id,action,prepare,success)=>{const form=el.querySelector('#'+id);if(!form)return;form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector('button.primary');btn.disabled=true;try{const data=Object.fromEntries(new FormData(form));await admin({action,...prepare(data)});await refresh(success);}catch(err){message(err.message);btn.disabled=false;}};};
 submit('createAccount','create',data=>{if(data.password!==data.confirmation)throw Error('Lozinke se ne poklapaju.');return {...data,expires_at:expiry(data.expires)};},'Korisnik je kreiran.');
 submit('adminPayment','payment_add',x=>x,'Uplata je evidentirana.');submit('adminAnnouncement','message_add',x=>x,'Obaveštenje je objavljeno.');
 }
 async function refresh(notice=''){[d,o]=await Promise.all([admin({action:'list'}),admin({action:'overview'})]);try{offerCount=(await request('/rest/v1/smart_offer_requests?select=id&status=eq.pending',undefined,'GET')).length;}catch{offerCount=0;}if(el.isConnected)draw(notice);}
 function detail(u){
 const m=metric(u.user_id),cl=client(u.user_id),dialog=document.createElement('dialog');dialog.className='password-dialog admin-profile-dialog';
 dialog.innerHTML='<h2>'+escape(u.full_name||u.username)+'</h2><p>'+escape(u.email)+' · '+state(u)+'</p><dl class="summary-list"><div><dt>Kreiran</dt><dd>'+stamp(u.created_at)+'</dd></div><div><dt>Poslednja prijava</dt><dd>'+stamp(u.last_sign_in_at)+'</dd></div><div><dt>Pristup do</dt><dd>'+stamp(u.expires_at)+'</dd></div><div><dt>Dnevnici / listovi</dt><dd>'+(m.journals||0)+' / '+(m.pages||0)+'</dd></div></dl>'+(!u.is_admin?'<form id="clientForm"><label>Firma<input name="company" maxlength="200" value="'+escape(cl.company||'')+'"></label><input type="hidden" name="plan" value="'+escape(cl.plan||'unspecified')+'"><p class="muted">Trenutni paket: '+escape(plans[cl.plan]||'Nije određeno')+'</p><label>Interne napomene<textarea name="notes" maxlength="3000">'+escape(cl.notes||'')+'</textarea></label><button class="primary">Sačuvaj profil</button></form><hr><form id="planForm"><h3>Aktivacija / produženje paketa</h3><label>Izaberite paket<select name="plan">'+packageOptions(cl.plan||'monthly')+'</select></label><label class="admin-renew"><input type="checkbox" name="renew" checked> Dodaj period na važeći rok (ako postoji)</label><p class="muted">Aktivira nalog i automatski računa rok. Ne evidentira uplatu.</p><button class="primary">Aktiviraj paket</button></form><hr><details class="admin-box"><summary>Ručna izmena roka</summary><form id="expiryForm"><label>Pristup do (prazno = bez isteka)<input type="date" name="expires" value="'+escape(u.expires_at?new Date(u.expires_at).toLocaleDateString('sv-SE'):'')+'"></label><div class="actions"><button type="button" data-term="7">7 dana</button><button type="button" data-term="14">14 dana</button><button type="button" data-term="30">30 dana</button><button type="button" data-term="month">+ Mesec</button><button type="button" data-term="year">+ Godina</button><button type="button" data-term="none">Bez isteka</button></div><button class="primary">Sačuvaj rok pristupa</button></form></details><div class="actions"><button type="button" data-profile-action="toggle">'+(u.active?'Suspenduj':'Aktiviraj')+'</button><button type="button" data-profile-action="reset">Resetuj lozinku</button><button type="button" class="danger" data-profile-action="delete">Trajno obriši nalog</button></div>':'<p>Zaštićen administratorski nalog.</p>')+'<p role="alert"></p><button type="button" class="profile-close">Zatvori</button>';
 document.body.append(dialog);dialog.showModal();dialog.onclose=()=>dialog.remove();dialog.querySelector('.profile-close').onclick=()=>dialog.close();
 const run=async(action,data,btn)=>{btn.disabled=true;try{await admin({action,user_id:u.user_id,...data});dialog.close();await refresh('Izmene su sačuvane.');}catch(err){dialog.querySelector('[role=alert]').textContent=err.message;btn.disabled=false;}};
 const pf=dialog.querySelector('#planForm');if(pf)pf.onsubmit=e=>{e.preventDefault();if(confirm('Aktivirati izabrani paket i promeniti rok pristupa?'))run('apply_plan',{plan:pf.elements.plan.value,renew:pf.elements.renew.checked},pf.querySelector('.primary'));};const cf=dialog.querySelector('#clientForm'),ef=dialog.querySelector('#expiryForm');if(cf)cf.onsubmit=e=>{e.preventDefault();run('client_save',Object.fromEntries(new FormData(cf)),cf.querySelector('.primary'));};if(ef){ef.onsubmit=e=>{e.preventDefault();run('update',{active:u.active,expires_at:expiry(ef.elements.expires.value)},ef.querySelector('.primary'));};ef.querySelectorAll('[data-term]').forEach(btn=>btn.onclick=()=>{const t=btn.dataset.term;if(t==='none'){ef.elements.expires.value='';return;}const dt=new Date(Math.max(Date.now(),Date.parse(u.expires_at)||0));if(t==='month'||t==='year'){const day=dt.getDate();dt.setDate(1);dt.setMonth(dt.getMonth()+(t==='month'?1:12));const last=new Date(dt.getFullYear(),dt.getMonth()+1,0).getDate();dt.setDate(Math.min(day,last));}else dt.setDate(dt.getDate()+Number(t));ef.elements.expires.value=dt.toLocaleDateString('sv-SE');});}
 dialog.querySelectorAll('[data-profile-action]').forEach(btn=>btn.onclick=()=>{const a=btn.dataset.profileAction;if(a==='reset'){dialog.close();passwordDialog(u,async values=>{await admin({action:'reset',user_id:u.user_id,...values});await refresh('Privremena lozinka je postavljena.');});}else if(a==='toggle'){if(confirm('Promeniti status naloga?'))run('update',{active:!u.active,expires_at:u.expires_at},btn);}else if(a==='delete'){if(!confirm('Trajno obrisati nalog i njegove dnevnike?'))return;const email=prompt('Upišite tačan email za potvrdu:');if(email===u.email)run('delete',{confirm_delete:true,confirm_email:email},btn);}});
 }
 el.addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;if(a==='profile'){const u=d.users.find(x=>x.user_id===b.dataset.id);if(u)detail(u);return;}b.disabled=true;try{if(a==='message')await admin({action:'message_toggle',id:b.dataset.id,active:b.dataset.active!=='true'});if(a==='support')await admin({action:'support_close',id:b.dataset.id});await refresh('Izmena je sačuvana.');}catch(err){message(err.message);b.disabled=false;}});
 el.textContent='Učitavanje administracije…';try{await refresh();}catch(err){el.textContent=err.message;}
}
window.smartShowAdmin=showAdmin;
function showSupport(){
 const d=document.createElement('dialog');d.className='password-dialog';d.innerHTML='<h2>Prijavi problem</h2><form><label>Naslov<input name="subject" maxlength="150" required></label><label>Opis<textarea name="body" maxlength="3000" required></textarea></label><p class="muted">Ne unosite lozinke niti poverljive podatke.</p><p role="status"></p><div class="actions"><button type="button" class="cancel">Zatvori</button><button class="primary">Pošalji</button></div></form>';document.body.append(d);d.showModal();d.onclose=()=>d.remove();d.querySelector('.cancel').onclick=()=>d.close();d.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('.primary');b.disabled=true;try{await admin({action:'support_submit',...Object.fromEntries(new FormData(f))});f.querySelector('[role=status]').textContent='Prijava je poslata administratoru.';}catch(err){f.querySelector('[role=status]').textContent=err.message;b.disabled=false;}};
}
window.smartSupport=showSupport;
const companyFields=(c={})=>[['name','Poslovno ime',250,''],['address','Adresa sedišta',250,''],['city','Mesto',150,''],['pib','PIB',9,'[0-9]{9}'],['regNumber','Matični broj',8,'[0-9]{8}']].map(([key,label,max,pattern])=>'<label>'+label+'<input name="'+key+'" maxlength="'+max+'" required '+(pattern?'inputmode="numeric" pattern="'+pattern+'"':'')+' value="'+escape(c[key]||'')+'"></label>').join('');
const companyRequestLabels={expand:'Proširenje licence',change:'Promena podataka firme',successor:'Prelazak na pravnog naslednika',archive:'Arhiviranje firme'};
const requestStateLabels={pending:'Čeka odobrenje',approved:'Odobreno',rejected:'Odbijeno'};
const identitySummary=c=>c?[c.name,c.address,c.city,c.pib?'PIB '+c.pib:'',c.regNumber?'MB '+c.regNumber:'',c.archived?'Arhivirana':''].filter(Boolean).map(escape).join(' · '):'';
const identityHistory=r=>r.previous_company?'<p><strong>Pre promene:</strong> '+identitySummary(r.previous_company)+'</p><p><strong>Posle promene:</strong> '+identitySummary(r.resulting_company)+'</p>':'';
function companyDialog(title,content){
 const d=document.createElement('dialog');d.className='password-dialog';d.innerHTML='<h2>'+escape(title)+'</h2>'+content+'<p role="status" aria-live="polite"></p><button type="button" class="cancel">Zatvori</button>';
 document.body.append(d);d.showModal();d.onclose=()=>d.remove();d.querySelector('.cancel').onclick=()=>d.close();return d;
}
async function showCompanyRequest(action,company){
 if(action==='licenseHistory'){
   const d=companyDialog('Zahtevi i istorija promena','<div class="company-request-list">Učitavanje…</div>');
   try{
     const rows=await request('/rest/v1/company_license_requests?select=*&order=created_at.desc&user_id=eq.'+encodeURIComponent(session.user.id),undefined,'GET');
     d.querySelector('.company-request-list').innerHTML=rows.map(r=>'<div class="admin-record"><strong>'+escape(companyRequestLabels[r.kind])+'</strong><small>'+escape(new Date(r.created_at).toLocaleDateString('sr-Latn-RS'))+' · '+escape(requestStateLabels[r.status])+'</small><p>'+escape(r.details.reason||'')+'</p><p>'+escape(r.decision_note||'')+'</p>'+identityHistory(r)+'</div>').join('')||'<p>Nema zahteva.</p>';
   }catch(e){d.querySelector('[role=status]').textContent=e.message;}return;
 }
 const kind=({requestExpand:'expand',requestChange:'change',requestSuccessor:'successor',requestArchive:'archive'})[action];
 if(!kind||(kind!=='expand'&&!company))return;
 const extra=profile.extra_company_price_rsd;
 const fields=kind==='expand'?'<label>Broj dodatnih firmi<input name="additional" type="number" min="1" max="99" value="1" required></label><p class="muted">'+(extra==null?'Cena se potvrđuje sa administratorom.':'Doplata po firmi: '+escape(extra)+' RSD mesečno.')+' Proširenje ne aktivira naplatu automatski.</p>':kind==='archive'?'<p>Firma ostaje dostupna za pregled i PDF, bez daljeg popunjavanja dnevnika.</p>':companyFields(kind==='change'?company:{});
 const d=companyDialog(companyRequestLabels[kind],'<form>'+fields+'<label>Razlog / dokumentacija (npr. broj APR rešenja)<textarea name="reason" maxlength="2000" required></textarea></label><p class="muted">Zahtev ne menja postojeće podatke pre odobrenja.</p><button class="primary">Pošalji zahtev</button></form>');
 const form=d.querySelector('form');
 if(kind==='change'){if(company.pib)form.elements.pib.readOnly=true;if(company.regNumber)form.elements.regNumber.readOnly=true;}
 form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('.primary');b.disabled=true;try{const details=Object.fromEntries(new FormData(form));await request('/rest/v1/company_license_requests',{kind,company_id:company?.id||null,details});d.querySelector('[role=status]').textContent='Zahtev je poslat administratoru.';form.hidden=true;}catch(err){d.querySelector('[role=status]').textContent=err.message;b.disabled=false;}};
}
window.smartCompanyRequest=showCompanyRequest;
async function showCompanyAdmin(host,users){
 if(!profile?.is_admin||!host)return;
 try{
 const [licenses,requests]=await Promise.all([request('/rest/v1/rpc/company_admin_list',{}),request('/rest/v1/company_license_requests?select=*&order=created_at.desc',undefined,'GET')]);
 if(!host.isConnected)return;
 const name=id=>users.find(u=>u.user_id===id)?.full_name||users.find(u=>u.user_id===id)?.email||id;
 const record=id=>licenses.find(l=>l.user_id===id);
 const describe=r=>{
 const details=r.details||{},c=record(r.user_id)?.companies?.find(x=>x.id===r.company_id);
 return (c?'Firma: '+escape(c.name)+' · PIB '+escape(c.pib||'—')+'<br>':'')+Object.entries(details).map(([k,v])=>escape(({name:'Poslovno ime',address:'Adresa',city:'Mesto',pib:'PIB',regNumber:'Matični broj',reason:'Razlog',additional:'Dodatne firme'})[k]||k)+': '+escape(v)).join('<br>');
 };
 host.innerHTML='<h2>Licence firmi</h2><p class="muted">Limit i cenu određuje administrator. Pre odobrenja zahteva proverite uplatu ili APR dokumentaciju.</p><p role="status"></p><div class="users-table-wrap"><table class="users-table"><thead><tr><th>Nalog</th><th>Aktivne firme</th><th>Limit / cena</th></tr></thead><tbody>'+licenses.map(l=>'<tr><td>'+escape(name(l.user_id))+'<br>'+l.companies.map(c=>escape(c.name)+(c.archived?' (arhiva)':'')).join('<br>')+'</td><td>'+escape(l.active_count)+'</td><td><form data-license-user="'+escape(l.user_id)+'"><label>Limit<input name="new_limit" type="number" min="'+Math.max(1,l.active_count)+'" max="100" required value="'+escape(l.company_limit)+'"></label><label>Doplata RSD / mesec<input name="price" type="number" min="0" step="0.01" value="'+escape(l.extra_company_price_rsd??'')+'"></label><button class="primary">Sačuvaj</button></form></td></tr>').join('')+'</tbody></table></div><h2>Zahtevi</h2>'+requests.map(r=>'<div class="admin-record"><div><strong>'+escape(companyRequestLabels[r.kind])+' · '+escape(name(r.user_id))+'</strong><small>'+escape(requestStateLabels[r.status])+'</small><p>'+describe(r)+'</p><p>'+escape(r.decision_note||'')+'</p>'+identityHistory(r)+'</div>'+(r.status==='pending'?'<div class="actions"><button data-company-resolution="'+escape(r.id)+'" data-approve="true">Odobri</button><button data-company-resolution="'+escape(r.id)+'" data-approve="false">Odbij</button></div>':'')+'</div>').join('');
 host.querySelectorAll('[data-license-user]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('.primary');b.disabled=true;try{await request('/rest/v1/rpc/company_admin_set_limit',{target:f.dataset.licenseUser,new_limit:Number(f.elements.new_limit.value),price:f.elements.price.value===''?null:Number(f.elements.price.value)});await showCompanyAdmin(host,users);}catch(err){host.querySelector('[role=status]').textContent=err.message;b.disabled=false;}});
 host.querySelectorAll('[data-company-resolution]').forEach(b=>b.onclick=async()=>{const approve=b.dataset.approve==='true';if(!confirm(approve?'Potvrdite da su uplata ili identitet firme provereni. Odobriti zahtev?':'Odbiti zahtev?'))return;const note=prompt('Napomena odluke (opciono):','');if(note===null)return;b.disabled=true;try{await request('/rest/v1/rpc/company_admin_resolve',{request_id:b.dataset.companyResolution,approve,note});await showCompanyAdmin(host,users);}catch(err){host.querySelector('[role=status]').textContent=err.message;b.disabled=false;}});
 }catch(e){host.textContent=e.message;}
}
function updateExpiryNotice(){
 const host=document.getElementById('subscriptionNotice');if(!host)return;
 const expires=Date.parse(profile?.expires_at||''),remaining=expires-Date.now();
 host.hidden=!(profile?.active&&!profile.is_admin&&Number.isFinite(expires)&&remaining>0&&remaining<=7*86400000);
 if(host.hidden)return;
 const hours=Math.ceil(remaining/3600000),days=Math.ceil(remaining/86400000);
 const title=remaining<=86400000?'Pristup ističe u naredna 24 sata':remaining<=3*86400000?'Pristup ističe za najviše 3 dana':'Pristup ističe u narednih 7 dana';
 host.dataset.urgent=remaining<=86400000?'true':'false';
 const content=title+' · '+(remaining<=86400000?hours+' h':days+' dana')+'. Kontaktirajte administratora za produženje. Istek pristupa ne briše dnevnike.';
 if(host.textContent!==content)host.textContent=content;
}
async function loadAdminMessages(){try{const result=await admin({action:'user_home'});const host=document.getElementById('adminAnnouncements');if(!host)return;host.replaceChildren();for(const m of result.messages||[]){const article=document.createElement('article');article.className='admin-announcement';const title=document.createElement('strong'),body=document.createElement('p');title.textContent=m.title;body.textContent=m.body;article.append(title,body);host.append(article);}}catch{}}
function passwordDialog(user,save){
 const dialog=document.createElement('dialog');dialog.className='password-dialog';
 dialog.innerHTML='<h2>Nova privremena lozinka</h2><p>'+escape(user.email)+'</p><form><label>Lozinka<input name="password" type="password" minlength="12" autocomplete="new-password" required></label><label>Potvrda lozinke<input name="confirmation" type="password" minlength="12" autocomplete="new-password" required></label><p role="alert"></p><div class="actions"><button type="button" class="cancel">Otkaži</button><button class="primary">Postavi lozinku</button></div></form>';
 document.body.append(dialog);dialog.showModal();dialog.querySelector('.cancel').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('.primary');if(f.password.value!==f.confirmation.value){f.querySelector('[role="alert"]').textContent='Lozinke se ne poklapaju.';return;}b.disabled=true;try{await save({password:f.password.value,confirmation:f.confirmation.value});dialog.close();}catch(e){f.querySelector('[role="alert"]').textContent=e.message;b.disabled=false;}};
}
setInterval(()=>{if(started&&!document.hidden)void sync();},5000);
setInterval(()=>{if(started&&!document.hidden&&profile?.is_admin)void refreshOfferNotice();},30000);
window.addEventListener('online',()=>{if(!blocked)status('Ponovno povezivanje…');void sync();});
window.addEventListener('offline',()=>status('Nema internet veze.',false,'offline'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.smartFlush?.();else if(started)void sync();});
window.addEventListener('pagehide',()=>window.smartFlush?.());
window.addEventListener('beforeunload',e=>{window.smartFlush?.();if(cache?.dirty){e.preventDefault();e.returnValue='';}});
try{session=JSON.parse(localStorage.getItem(SESSION)||sessionStorage.getItem(SESSION)||'null');if(session)open().catch(e=>login(e.message));else login();}catch{login();}
})();
