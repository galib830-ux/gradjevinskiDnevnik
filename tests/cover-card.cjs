const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'../test/app.js'),'utf8'),slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+1));
const journal={id:'j',title:'Dnevnik sprinkler instalacija',status:'active',entries:[{id:'1',number:11,date:'2026-10-12',work:'Montaža sprinkler instalacije.'}]},project={id:'p',name:'Stambeno-poslovni objekat PO2 + PO1 +Pr + 6',companyId:'c',journals:[journal]};
const esc=x=>String(x??'').replace(/[&<"]/g,m=>({'&':'&amp;','<':'&lt;','"':'&quot;'}[m]));
const c=vm.createContext({state:{projects:[project]},esc,dashInvestor:()=> 'SEMI STAR INVEST DOO',dashIcon:()=>'<svg width="18" height="18"></svg>',journalReturnTab:'dashboard',query:'',searchQuery:'',sortMode:'newest',orderedEntries:j=>j.entries,numberingWarning:()=>'',formatDate:d=>d,weekday:()=> 'ponedeljak'});
vm.runInContext(slice('function pageIcon(','let previewEntryId=')+'\n'+slice('function renderEntries(','function smallInput('),c);
const html=c.renderEntries(project,journal);


assert.match(html, /<button type="button" class="entry-cover-card" data-go="cover">/);
const toolbar=html.split('<div class="entry-toolbar">')[1].split('</div>')[0];
assert.equal((toolbar.match(/<button /g)||[]).length,5);
assert(!toolbar.includes('entry-cover-card'));
assert(html.indexOf('entry-cover-card')<html.indexOf('entry-compact-search'));
assert.match(html, /<strong>Naslovna strana<\/strong><small>Uredi podatke, pregledaj i preuzmi PDF<\/small>/);
console.log('PASS: labelled cover card outside export toolbar');
