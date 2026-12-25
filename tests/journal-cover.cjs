const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require('node:path').join(__dirname,'../test/app.js'),'utf8');
const slice=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i+1);assert(i>=0&&j>i,[a,b]);return source.slice(i,j);};
const plain=x=>JSON.parse(JSON.stringify(x));
let c,values={},accept=true,saveOK=true,saves=0,confirmations=0,status=[],ready,images=[],pdfPages=0;
const project={id:'p',name:'Objekat A',location:'Novi Pazar',companyId:'c',journals:[]};
const company={name:'KST'},investor={name:'Investitor'};
const sample={id:'j',title:'Izvođenje šipova',trade:'Šipovi',start:'2026-12-01',responsible:'Osoba A',supervision:'Osoba B',entries:[{id:'e1',number:7,date:'2026-12-10'},{id:'e2',number:8,date:'2026-12-04'},{id:'e3',number:9,date:'2026-12-20'}]};
const form={dataset:{journal:'j'},elements:{coverStartAuto:{checked:true}}};
const stage={style:{},firstElementChild:{style:{},querySelectorAll:()=>[]},remove(){}};
const config={state:{settings:{cover:false},trash:[]},printFrom:'',printTo:'',pdfBusy:false,preparedPdf:null,
  projectCompany:()=>company,projectInvestor:()=>investor,companyReadOnly:x=>!!x.archived,
  activeJournal:()=>project.journals[0],locateJournal:id=>{const journal=project.journals.find(j=>j.id===id);return journal&&{project,journal};},
  formObject:()=>values,esc:x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),pageIcon:()=>'',formatDate:x=>x.split('-').reverse().join('.'),
  persist:()=>{saves++;return saveOK;},setStatus:m=>status.push(m),localStorage:{setItem(){}},STORAGE_KEY:'fixture',
  window:{confirm:()=>{confirmations++;return accept;},html2canvas:async()=>{images.push(stage.innerHTML);return {width:1123,height:670};},jspdf:{jsPDF:class{constructor(opts){assert.equal(opts.format,'a4');assert.equal(opts.orientation,'landscape');pdfPages=1;}addPage(){pdfPages++;}addImage(){}output(){return new Blob(['pdf fixture']);}}}},
  document:{createElement:()=>stage,body:{append(){}},fonts:{ready:Promise.resolve()}},applyScript(){},alignJournalRules(){},journalSheet:(p,j,e)=>'sheet '+e.number,
  numberingChanges:()=>[{from:8,to:7}],orderedEntries:j=>[...j.entries].sort((a,b)=>a.number-b.number),rangeValues:()=>({from:8,to:9}),
  archiveName:x=>x,exportYield:async()=>{},exportProgress:()=>({check(){},update(){},ready:(file,description,mode)=>{ready={file,description,mode};},fail:e=>{throw e;}}),File,Blob,alert:m=>{throw Error(m)}
};
c=vm.createContext(config);
vm.runInContext([
slice('function commitNumbering(','function repairNumbering('),
slice('function validCoverDate(','// Keep the writing rules'),
slice('async function buildDiaryPdf(','async function exportZipArchive(')
].join('\n'),c);
(async()=>{
 project.journals=[plain(sample),{id:'other',title:'Drugi',entries:[]}];
 let journal=c.activeJournal();
 assert.deepEqual(plain(c.coverDates(journal)),{automaticStart:'2026-12-04',manualStart:'',start:'2026-12-04',end:'',first:'2026-12-04',last:'2026-12-20'});
 assert.equal(c.coverDates({...journal,entries:[]}).start,'2026-12-01');
 assert.equal(c.coverDates({...journal,status:'finished'}).end,'');
 assert.equal(c.validCoverDate('2026-02-29'),false);assert.equal(c.validCoverDate('2024-02-29'),true);
 const html=c.renderCoverEditor(project,journal);assert.match(html,/Naslovna strana/);assert.match(html,/value="KST"/);assert.match(html,/value="Investitor"/);assert.match(html,/name="coverStartAuto" checked/);assert.match(html,/name="coverEndDate" type="date" value=""/);
 const cover=c.journalCover(project,journal);
 assert.equal((cover.match(/class="cover-field"/g)||[]).length,8);assert.match(cover,/cover-sketch/);assert.match(cover,/smart-dnevnik-logo\.png/);assert.match(cover,/<b>Početak radova<\/b><span>04\.12\.2026<\/span>/);assert.match(cover,/<b>Završetak radova<\/b><span><\/span>/);
 assert.throws(()=>c.coverEdits(journal,{coverStartAuto:true,coverEndDate:'2026-12-03'}),/pre početka/);
 assert.throws(()=>c.coverEdits(journal,{coverStartAuto:false,coverStartDate:'2026-02-30'}),/ispravan datum/);
 values={responsible:'Osoba A',supervision:'Osoba B',coverEndDate:'2026-12-20',coverStartDate:'2026-12-02'};form.elements.coverStartAuto.checked=false;
 const other=plain(project.journals[1]),entries=plain(journal.entries);
 assert(c.saveCoverEditor(form));journal=c.activeJournal();assert.equal(journal.coverStartDate,'2026-12-02');assert.equal(journal.coverEndDate,'2026-12-20');assert.deepEqual(plain(journal.entries),entries);assert.deepEqual(plain(project.journals[1]),other);
 assert.equal(c.coverDates({...journal,entries:[...entries,{date:'2026-12-01'}]}).start,'2026-12-02');
 assert.match(c.journalCover(project,journal),/<b>Završetak radova<\/b><span>20\.12\.2026<\/span>/);
 assert.equal(saves,1);assert(c.saveCoverEditor(form));assert.equal(saves,1);
 values.responsible='Nova osoba';accept=false;assert.equal(c.saveCoverEditor(form),null);assert.equal(c.activeJournal().responsible,'Osoba A');assert.equal(saves,1);
 accept=true;saveOK=false;assert.equal(c.saveCoverEditor(form),null);assert.equal(c.activeJournal().responsible,'Osoba A');assert.equal(saves,2);
 saveOK=true;assert(c.saveCoverEditor(form));assert.equal(c.activeJournal().responsible,'Nova osoba');assert(confirmations>=3);
 company.archived=true;assert.equal(c.saveCoverEditor(form),null);assert.match(c.renderCoverEditor(project,c.activeJournal()),/Pregled naslovne strane/);company.archived=false;
 form.elements.coverStartAuto.checked=true;values.coverEndDate='';assert(c.saveCoverEditor(form));journal=c.activeJournal();assert.equal(journal.coverStartDate,'');assert.equal(journal.coverEndDate,'');assert.equal(c.coverDates(journal).start,'2026-12-04');
 assert.equal(c.coverDates({...journal,entries:[...entries,{date:'2026-12-02'}]}).start,'2026-12-02');
 // Standalone export ignores the global cover toggle, needs no entries, and doesn't ask about old numbering.
 accept=false;const before=confirmations;images=[];await c.exportDiaryPdf(project,{...journal,entries:[]},'cover','download');assert.equal(confirmations,before);assert.equal(pdfPages,1);assert.equal(images.length,1);assert.match(images[0],/diary-cover/);assert.match(ready.file.name,/Naslovna strana\.pdf$/);
 accept=true;c.state.settings.cover=true;images=[];await c.exportDiaryPdf(project,journal,'all','download');assert.equal(pdfPages,4);assert.equal(images.length,4);assert.match(images[0],/diary-cover/);
 images=[];await c.exportDiaryPdf(project,journal,'range','download',{from:8,to:9});assert.equal(pdfPages,2);assert.deepEqual(images,['sheet 8','sheet 9']);
 console.log('journal cover: dates, persistence, scope, unchanged fields, PDF and read-only tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
