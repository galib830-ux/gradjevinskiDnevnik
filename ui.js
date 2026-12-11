'use strict';
(()=>{
 const eye='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
 const eyeOff='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A11 11 0 0 1 12 5c6.5 0 10 7 10 7a15.5 15.5 0 0 1-2.5 3.4M6.2 6.2C3.5 8.2 2 12 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4-.8"/></svg>';
 function enhance(){
 document.querySelectorAll('input[type="password"]:not([data-eye])').forEach(input=>{
 input.dataset.eye='true';
 const wrap=document.createElement('span');wrap.className='password-field';input.before(wrap);wrap.append(input);
 const button=document.createElement('button');button.type='button';button.className='eye-button';button.innerHTML=eye;button.setAttribute('aria-label','Prikaži lozinku');button.setAttribute('aria-pressed','false');wrap.append(button);
 button.onclick=()=>{const visible=input.type==='password';input.type=visible?'text':'password';button.innerHTML=visible?eyeOff:eye;button.setAttribute('aria-label',visible?'Sakrij lozinku':'Prikaži lozinku');button.setAttribute('aria-pressed',String(visible));};
 if(input.autocomplete==='new-password'){
 const hint=document.createElement('small');hint.className='password-hint';wrap.after(hint);
 const update=()=>{hint.textContent=input.value.length+' / 12 karaktera · minimum 12, bez obaveznih kombinacija';hint.classList.toggle('length-ok',input.value.length>=12);};input.addEventListener('input',update);update();
 }
 });
 }
 enhance();new MutationObserver(enhance).observe(document.body,{childList:true,subtree:true});
 const sidebar=document.querySelector('.sidebar'),header=document.querySelector('.app-header');
 if(!sidebar||!header)return;
 sidebar.id='mobileSidebar';
 const toggle=document.createElement('button');toggle.type='button';toggle.className='menu-toggle';toggle.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';toggle.setAttribute('aria-label','Otvori meni');toggle.setAttribute('aria-controls',sidebar.id);toggle.setAttribute('aria-expanded','false');header.prepend(toggle);
 const overlay=document.createElement('button');overlay.type='button';overlay.className='menu-overlay no-print';overlay.setAttribute('aria-label','Zatvori meni');overlay.hidden=true;document.body.append(overlay);
 const close=document.createElement('button');close.type='button';close.className='menu-close';close.textContent='×';close.setAttribute('aria-label','Zatvori meni');if(sidebar.classList.contains('sidebar-refined'))sidebar.querySelector('.brand').append(close);else sidebar.prepend(close);
 const mobile=matchMedia('(max-width: 820px), (orientation: landscape) and (max-height: 600px) and (pointer: coarse)');
 function set(open){document.body.classList.toggle('drawer-open',open);overlay.hidden=!open;toggle.setAttribute('aria-expanded',String(open));sidebar.inert=mobile.matches&&!open;if(open)close.focus();else if(mobile.matches)toggle.focus();}
 toggle.onclick=()=>set(!document.body.classList.contains('drawer-open'));overlay.onclick=close.onclick=()=>set(false);
 sidebar.addEventListener('click',e=>{if(e.target.closest('#primaryNav button, .brand-home')&&mobile.matches)set(false);});
 document.addEventListener('keydown',e=>{if(!document.body.classList.contains('drawer-open'))return;if(e.key==='Escape')set(false);if(e.key==='Tab'){const nodes=[...sidebar.querySelectorAll('button,a,input')].filter(n=>!n.disabled&&n.getClientRects().length);const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
 mobile.addEventListener('change',()=>{set(false);sidebar.inert=mobile.matches;});sidebar.inert=mobile.matches;
})();
