'use strict';
(async()=>{
const base='https://kzkbzkxzhnxuxrjzzcur.supabase.co/auth/v1';
const key='sb_publishable_wHIFlEkqBb0uFTOAxw5XLA_Eol4Epp8';
const redirect='https://galib830-ux.github.io/gradjevinskiDnevnik/reset.html';
const message=document.getElementById('message'),request=document.getElementById('request'),change=document.getElementById('change');
let token=null;
const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search);
history.replaceState(null,'',location.pathname);
async function api(path,body,method='POST',access){
const r=await fetch(base+path,{method,headers:{apikey:key,'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},...(body?{body:JSON.stringify(body)}:{})});
const data=await r.json().catch(()=>({}));
if(!r.ok)throw Error(data.msg||data.message||data.error_description||'Zahtev nije uspeo. Pokušajte ponovo.');
return data;
}
request.onsubmit=async e=>{e.preventDefault();const button=request.querySelector('button');button.disabled=true;try{await api('/recover?redirect_to='+encodeURIComponent(redirect),{email:request.email.value.trim()});message.textContent='Ako nalog postoji, link je poslat na e-mail. Otvorite najnoviju poruku. Ako link vodi na localhost, administrator mora podesiti Auth URL Configuration.';}catch(err){message.textContent=err.message;}finally{button.disabled=false;}};
change.onsubmit=async e=>{e.preventDefault();if(change.password.value!==change.confirmation.value){message.textContent='Lozinke se ne poklapaju.';return;}const button=change.querySelector('button');button.disabled=true;try{
await api('/user',{password:change.password.value},'PUT',token);
await api('/logout',{},'POST',token).catch(()=>{});
token=null;for(const k of ['smart-dnevnik-session-v2','smart-dnevnik-test-session-v2']){localStorage.removeItem(k);sessionStorage.removeItem(k);}
change.reset();change.hidden=true;message.textContent='Lozinka je promenjena. Vratite se na prijavu i koristite korisničko ime admin i novu lozinku.';
}catch(err){message.textContent=err.message;}finally{button.disabled=false;}};
try{
if(hash.get('error')||query.get('error'))throw Error('Link je istekao ili je već iskorišćen. Zatražite novi link.');
if(hash.get('type')==='recovery'&&hash.get('access_token'))token=hash.get('access_token');
else if(query.get('type')==='recovery'&&query.get('token_hash')){const s=await api('/verify',{type:'recovery',token_hash:query.get('token_hash')});token=s.access_token;}
if(token){await api('/user',null,'GET',token);change.hidden=false;message.textContent='Unesite novu lozinku od najmanje 12 znakova.';}
else{request.hidden=false;message.textContent='Unesite e-mail povezan sa nalogom. Za administratora koristite svoj stvarni e-mail, a ne korisničko ime admin.';}
}catch(err){token=null;request.hidden=false;message.textContent=err.message;}
})();
