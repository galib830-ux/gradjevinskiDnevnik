const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require('node:path').join(__dirname,'../test/app.js'),'utf8');
const slice=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i+1);assert(i>=0&&j>i,[a,b]);return source.slice(i,j);};
const clone=x=>JSON.parse(JSON.stringify(x));
let seq=100,saves=0,accept=true,saveOK=true,values={},pdfResult,selected=[],messages=[];
let c;
const form={elements:{date:{value:'',reportValidity(){}},work:{},remarks:{}},querySelectorAll:()=>[]};
const ctx={state:{},editingEntryId:null,entryDraft:null,printFrom:'',printTo:'',pdfBusy:false,preparedPdf:null,tab:'entries',uid:()=>String(++seq),
 today:()=> '2026-12-20',formatDate:x=>x,weekday:()=> 'dan',esc:v=>String(v??''),pdfLineStatus:()=>0,formObject:()=>({...values,date:form.elements.date.value}),
 $:id=>id==='entryForm'?form:null,updateDateHint(){},setStatus:m=>messages.push(m),render(){},persist:()=>{saves++;return saveOK;},
 localStorage:{setItem(){}},STORAGE_KEY:'fixture',SETTINGS_DEFAULTS:{skipSaturday:true,skipSunday:true,cover:true},
 companyReadOnly:company=>!!company?.archived,companyLimit:()=>2,projectCompany:p=>c.state.companies.find(x=>x.id===p?.companyId),
 projectInvestor:()=>null,activeCompany:()=>c.state.companies[0],
 activeProject:()=>c.state.projects.find(p=>p.id===c.state.activeProjectId),
 activeJournal:()=>c.activeProject().journals.find(j=>j.id===c.state.activeJournalId),
 locateJournal:id=>c.state.projects.flatMap(p=>p.journals.map(j=>({project:p,journal:j}))).find(x=>x.journal.id===id),
 window:{confirm:()=>accept,html2canvas:{},jspdf:{jsPDF:{}},setTimeout(){},scrollTo(){}},document:{addEventListener:(event,fn)=>{if(event==='click')c.click=fn;},querySelectorAll:()=>selected.map(value=>({value}))},
 archivedReadActions:[],exportYield:async()=>{},archiveName:x=>x,
 buildDiaryPdf:async(p,j,entries,cover)=>{pdfResult={entries:clone(entries),cover,html:entries.map(e=>c.journalSheet(p,j,e))};return new Blob(['fixture']);},
 exportProgress:()=>({update(){},check(){},ready(){},fail:e=>{throw e;}}),File,Blob,alert:e=>{throw Error(e)}
};
c=vm.createContext(ctx);
vm.runInContext([
slice('function normalizeEntry(','function migrateLegacy('),
slice('function normalizeState(','function loadState('),
slice('function orderedEntries(','function go('),
slice('function numberingWarning(','function favoriteButton('),
slice('function journalSheet(','function renderBackup('),
slice('function saveEditedEntry(','function scheduleEntryAutosave('),
slice('async function exportDiaryPdf(','async function exportZipArchive('),
slice("document.addEventListener('click'","document.addEventListener('submit'")
].join('\n'),c);
const click=(act,id)=>c.click({target:{closest:()=>({dataset:{act,id}})}});
const sheet=(n,date,id='e'+n)=>({id,number:n,date,work:'Sadržaj '+id,remarks:'Primedba '+id});
const fixture=(entries,trash=[],first=1,lastNumber=entries.at(-1)?.number||first-1)=>{
 c.state=c.normalizeState({companies:[{id:'c',name:'Firma'}],investors:[],projects:[{id:'p',companyId:'c',name:'Objekat',journals:[{id:'j',first,lastNumber,title:'Dnevnik',start:'2026-12-09',entries}]}],activeCompanyId:'c',activeProjectId:'p',activeJournalId:'j',trash});c.editingEntryId=null;saves=0;accept=true;saveOK=true;
};
const trashEntry=(e,id='t'+e.id)=>({id,kind:'entry',projectId:'p',journalId:'j',item:e,deletedAt:'2026-12-20'});
const list=()=>clone(c.activeJournal().entries);
const nums=()=>clone(c.orderedEntries(c.activeJournal()).map(e=>e.number));
const ids=()=>list().map(e=>e.id);
const save=(date,work='Radovi')=>{form.elements.date.value=date;values={work,remarks:'primedba'};return c.saveCurrentEntry();};
const days=['09','10','11','12','14','15','16','17','18','21'].map(d=>'2026-12-'+d);

async function testCloudAutoRepair(){
 const cloud=fs.readFileSync(require('node:path').join(__dirname,'../test/cloud.js'),'utf8');
 const part=(a,b)=>cloud.slice(cloud.indexOf(a),cloud.indexOf(b,cloud.indexOf(a)+1));
 let repaired=0,conflicts=0,sent=[],editing=false,remote={revision:5,data:{legacy:true}},local=null,ctx;
 const disk={getItem:()=>local&&JSON.stringify(local),setItem(){}};
 const win={smartEditing:()=>editing,smartReceive(data){ctx.received=data},smartAutoNumbering(){repaired++;if(!ctx.cache.data?.legacy)return false;ctx.cache={...ctx.cache,dirty:true,data:{legacy:false}};return true;}};
 const db=async(path,body)=>{
  if(path.includes('account_profiles'))return [{active:true}];
  if(path.includes('current_access'))return true;
  if(path.includes('auth/v1/user'))return {id:'u'};
  if(path.includes('smart_offer_company'))return {};
  if(path.includes('save_workspace')){sent.push(body);return [{revision:body.expected_revision+1}];}
  throw Error(path);
 };
 ctx=vm.createContext({window:win,request:db,session:{user:{id:'u'}},storage:()=>disk,localStorage:disk,remember(){},getRemote:async()=>remote,
  key:()=> 'fixture',saveCache(){},gate:{},layout:{},updateExpiryNotice(){},toolbar(){},loadAdminMessages(){},startAdminNotifications(){},
  status(){},conflict(){conflicts++;ctx.blocked=true},started:false,busy:false,blocked:false,cache:null,profile:{active:true},document:{createElement:()=>({}),body:{append:s=>s.onload()}},console});
 vm.runInContext(part('async function sync(){','window.SmartCloud={')+'\n'+part('async function open(){','function toolbar(){'),ctx);
 // Clean login applies repair once and sends the accepted revision.
 await ctx.open();while(ctx.busy)await new Promise(r=>setImmediate(r));
 assert.equal(repaired,1);assert.equal(sent[0].expected_revision,5);assert.deepEqual(clone(sent[0].payload),{legacy:false});
 // A newer legacy revision must wait for an editor to close.
 remote={revision:7,data:{legacy:true}};editing=true;await ctx.sync();assert.equal(repaired,1);assert.equal(ctx.cache.revision,6);
 editing=false;await ctx.sync();assert.equal(repaired,2);assert.equal(ctx.cache.revision,7);assert(ctx.cache.dirty);
 await ctx.sync();assert.equal(sent.at(-1).expected_revision,7);assert.deepEqual(clone(sent.at(-1).payload),{legacy:false});
 // An existing offline conflicted copy must not be touched.
 local={revision:1,data:{legacy:true},dirty:true};remote={revision:9,data:{legacy:true}};
 await ctx.open();assert.equal(conflicts,1);assert.equal(repaired,2);assert.equal(ctx.cache.revision,1);assert(ctx.cache.data.legacy);
}

(async()=>{
 // Edo's exact legacy state: automatic repair after accepted load preserves content.
 const old=days.map((d,i)=>sheet(i+1,d));
 fixture(old.filter(e=>![8,9].includes(e.number)),[trashEntry(old[7]),trashEntry(old[8])]);
 assert.deepEqual(nums(),[1,2,3,4,5,6,7,10]);assert(c.numberingWarning(c.activeJournal()).includes('Uskladi numeraciju'));
 const initial=clone(c.state);saveOK=false;assert.equal(c.autoRepairActiveNumbering(),false);assert.deepEqual(clone(c.state),initial);
 saveOK=true;saves=0;accept=false;assert.equal(c.autoRepairActiveNumbering(),true);assert.equal(saves,1);assert.deepEqual(nums(),[1,2,3,4,5,6,7,8]);assert.equal(list().at(-1).id,'e10');assert.equal(c.state.trash.length,2);
 assert.deepEqual(clone(c.activeJournal().autoNumberingRepair.changes),[{id:'e10',date:days[9],from:10,to:8}]);
 assert(!c.numberingWarning(c.activeJournal()).includes('data-act="repairNumbering"'));assert.equal(c.autoRepairActiveNumbering(),false);assert.equal(saves,1);
 c.state=c.normalizeState(clone(c.state));assert.equal(c.autoRepairActiveNumbering(),false);assert.equal(saves,1);
 // Archived journals and companies retain source numbering.
 const archived=c.normalizeJournal({id:'archived',status:'finished',first:1,entries:[sheet(3,days[0])]});
 const readonly=c.normalizeProject({id:'readonly',companyId:'old-company',journals:[{id:'locked',first:1,entries:[sheet(5,days[0])]}]});
 c.state.companies.push({id:'old-company',archived:true});
 c.state.projects.push(readonly);c.activeProject().journals.push(archived);
 assert.equal(c.autoRepairActiveNumbering(),false);assert.equal(archived.entries[0].number,3);assert.equal(readonly.journals[0].entries[0].number,5);
 // Restoring an archived journal to active uses the existing confirmation.
 accept=true;click('archiveDiary','archived');assert.equal(c.activeProject().journals.find(j=>j.id==='archived').entries[0].number,1);
 // Both old sheets are restored in one write, despite numbers being reused.
 const before=saves;selected=['te9','te8'];click('restoreSelectedTrash');
 assert.equal(saves,before+1);assert.deepEqual(nums(),[1,2,3,4,5,6,7,8,9,10]);assert.deepEqual(list().map(e=>e.date),days);assert.equal(c.state.trash.length,0);assert.equal(list()[7].work,'Sadržaj e8');
 // Trailing deletion: number reuse even with a stale autosaved draft.
 c.activeJournal().draft={number:99,date:'2026-12-22',work:'Nacrt'};
 click('deleteEntry','e10');click('deleteEntry','e9');assert.equal(c.activeJournal().draft.number,9);assert.equal(c.nextNumber(c.activeJournal()),9);
 assert.equal(save('2026-12-21').number,9);assert.equal(nums().at(-1),9);
 // Deleting from middle and restoring separates IDs from numbers. Restore in reverse order.
 fixture(old.slice(0,6));click('deleteEntry','e3');click('deleteEntry','e4');
 assert.deepEqual(nums(),[1,2,3,4]);assert.deepEqual(ids(),['e1','e2','e5','e6']);
 const t3=c.state.trash.find(t=>t.item.id==='e3').id,t4=c.state.trash.find(t=>t.item.id==='e4').id;
 click('restoreTrash',t4);click('restoreTrash',t3);assert.deepEqual(ids(),['e1','e2','e3','e4','e5','e6']);
 // Same date stable across delete/restore and adding another sheet.
 fixture([sheet(5,days[0],'a'),sheet(6,days[0],'b'),sheet(7,days[0],'c')],[],5,7);
 click('deleteEntry','b');const tb=c.state.trash[0].id;assert.equal(save(days[0]).number,7);
 const newest=list().at(-1).id;click('restoreTrash',tb);assert.deepEqual(ids(),['a','b','c',newest]);assert.deepEqual(nums(),[5,6,7,8]);
 // Date moves in both directions; actual saved number and PDF match.
 c.editingEntryId='c';assert.equal(save('2026-12-08','edited').number,5);assert.deepEqual(ids(),['c','a','b',newest]);
 assert.equal(save('2026-12-23','edited again').number,8);assert.deepEqual(ids(),['a','b',newest,'c']);
 accept=false;assert.equal(save('2026-12-01','other edit').number,8);assert.equal(list().at(-1).date,'2026-12-23');assert.equal(list().at(-1).work,'other edit');
 c.editingEntryId=null;accept=true;assert.equal(save('2026-12-08').number,5);
 // Cancellation and persistence failure are all-or-nothing.
 const beforeDelete=clone(c.state);accept=false;click('deleteEntry','a');assert.deepEqual(clone(c.state),beforeDelete);
 accept=true;click('deleteEntry','a');const beforeRestore=clone(c.state);saveOK=false;click('restoreTrash',c.state.trash[0].id);assert.deepEqual(clone(c.state),beforeRestore);
 saveOK=true;click('restoreTrash',c.state.trash[0].id);assert.deepEqual(nums(),[5,6,7,8,9]);
 // Loading after sync/import retains order, IDs, content and trash.
 const saved=clone(c.state);c.state=c.normalizeState(saved);assert.deepEqual(ids(),saved.projects[0].journals[0].entries.map(e=>e.id));assert.equal(c.numberingChanges(c.activeJournal()).length,0);
 // PDF uses the same list ordering and actual printed numbers, including custom first.
 await c.exportDiaryPdf(c.activeProject(),c.activeJournal(),'all','download');
 assert.deepEqual(pdfResult.entries.map(e=>e.number),[5,6,7,8,9]);assert(pdfResult.cover);
 for(let i=0;i<pdfResult.entries.length;i++){assert(pdfResult.html[i].includes('original-number">'+String(i+5).padStart(2,'0')));assert(pdfResult.html[i].includes(pdfResult.entries[i].date));}
 await c.exportDiaryPdf(c.activeProject(),c.activeJournal(),'range','download',{from:6,to:7});
 assert.deepEqual(pdfResult.entries.map(e=>e.number),[6,7]);assert.equal(pdfResult.cover,false);
 // Multiple journals: missing parent or duplicate ID cannot partially restore.
 fixture([sheet(1,days[0])],[trashEntry(sheet(2,days[1])),{...trashEntry(sheet(3,days[2])),journalId:'missing'}]);
 const snapshot=clone(c.state);assert.equal(c.restoreTrash(c.state.trash.map(t=>t.id)),false);assert.deepEqual(clone(c.state),snapshot);
 assert.equal(saves,0);
 // A previously deleted journal can be restored together with its sheets.
 const parent={id:'tj',projectId:'p',kind:'journal',item:{id:'other',title:'Drugi',first:10,entries:[sheet(10,days[2],'x')]}};
 const child={...trashEntry(sheet(11,days[1],'y'),'ty'),journalId:'other'};
 c.state.trash=[child,parent];assert.equal(c.restoreTrash(['ty','tj']),true);
 const other=c.activeProject().journals.find(j=>j.id==='other');assert.deepEqual(clone(other.entries.map(e=>[e.id,e.number])),[['y',10],['x',11]]);
 assert.equal(c.state.trash.length,0);
 await testCloudAutoRepair();
 console.log('PASS: automatic repair on login and sync, archived protection, conflict protection, Edo legacy repair, number reuse, deletion/restoration in arbitrary order, bulk restore, same-date stability, custom first, date edits, draft numbering, cancellation, atomic rollback, saved state, PDF full/range and printed numbers, parent/child restoration.');
})().catch(e=>{console.error(e);process.exitCode=1;});
