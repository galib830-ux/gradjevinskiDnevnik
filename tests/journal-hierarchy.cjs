const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../test/app.js'), 'utf8');
const makeJournal = (id, status='active') => ({id,title:'Isti dnevnik',trade:'Vodovod',contract:id,entries:[{number:1,work:'Sačuvani radovi'}],status,updatedAt:'2026-12-07T10:00:00Z'});
const state={companies:[{id:'a',name:'Isti izvođač'},{id:'b',name:'Isti izvođač'}],investors:[{id:'ia',name:'Isti investitor'},{id:'ib',name:'Isti investitor'}],projects:[
 {id:'pa',name:'Isti objekat',companyId:'a',investorId:'ia',journals:[makeJournal('A'),makeJournal('Z','finished')]},
 {id:'pb',name:'Isti objekat',companyId:'b',investorId:'ib',journals:[makeJournal('B')]}
]};
const handlers={};let confirmations=true,printed=0,saved=0;
const c={state,tab:'journals',journalBrowsers:{journals:{path:[],query:''},backup:{path:[],query:''}},
 esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),navIcon:()=>'<svg></svg>',
 projectCompany:p=>state.companies.find(x=>x.id===p.companyId),projectInvestor:p=>state.investors.find(x=>x.id===p.investorId),
 allJournals:()=>state.projects.flatMap(project=>project.journals.map(journal=>({project,journal}))),
 activeProject:()=>null,activeJournal:()=>null,render:()=>{},persist:()=>saved++,go:t=>{c.tab=t},setStatus:()=>{},
 window:{confirm:()=>confirmations,setTimeout:fn=>fn(),print:()=>printed++},
 document:{addEventListener:(event,fn)=>handlers[event]=fn}};
c.locateJournal=id=>c.allJournals().find(x=>x.journal.id===id);
vm.createContext(c);
vm.runInContext(source.slice(source.indexOf('function browserRowKeys('),source.indexOf('function renderSettings(')),c);
vm.runInContext(source.slice(source.indexOf("document.addEventListener('click'"),source.indexOf("document.addEventListener('submit'")),c);
const click=dataset=>handlers.click({target:{closest:()=>({dataset})}});
assert.equal(c.journalBrowserRows(false).length,2);
assert.equal(c.journalBrowserRows(true).length,1);
assert.equal(c.journalBrowserRows(false,['a','ia','pa'])[0].journal.id,'A');
assert.equal(c.journalBrowserRows(false,['a','ib']).length,0);
assert.equal(c.journalBrowserRows(false,[],'Vodovod').length,2);
assert.equal(c.journalBrowserRows(false,[],'missing').length,0);
assert.equal((c.renderJournalBrowser(false).match(/class="hierarchy-tile"/g)||[]).length,2);
click({act:'diaryDrill',key:'a'});click({act:'diaryDrill',key:'ia'});click({act:'diaryDrill',key:'pa'});
assert.deepEqual(Array.from(c.journalBrowsers.journals.path),['a','ia','pa']);
const html=c.renderJournalBrowser(false);
for(const label of ['Vodovod','Broj listova','Poslednja izmena','Nastavi popunjavanje','PDF','Arhiviraj'])assert(html.includes(label));
assert(!html.includes('data-id="B"'));
click({act:'diaryLevel',depth:'1'});assert.equal(c.journalBrowsers.journals.path.length,1);
const before=JSON.stringify(state.projects[0].journals[0].entries);
confirmations=false;click({act:'archiveDiary',id:'A'});assert.equal(c.locateJournal('A').journal.status,'active');
confirmations=true;click({act:'archiveDiary',id:'A'});assert.equal(c.journalBrowserRows(true).length,2);assert.equal(JSON.stringify(c.locateJournal('A').journal.entries),before);
click({act:'archiveDiary',id:'A'});assert.equal(c.locateJournal('A').journal.status,'active');
click({act:'continueDiary',id:'B'});assert.equal(c.tab,'new');assert.equal(state.activeProjectId,'pb');assert.equal(state.activeJournalId,'B');
click({act:'diaryPdf',id:'A'});assert.equal(c.tab,'print');assert.equal(printed,1);assert.equal(state.activeJournalId,'A');
click({act:'diaryPrint',id:'B'});assert.equal(printed,2);assert.equal(state.activeJournalId,'B');
c.journalBrowsers.backup.path=['a','ia','pa'];assert(c.renderJournalBrowser(true).includes('Vrati iz arhive'));
assert(saved>=4);
console.log('PASS: hierarchy by IDs, duplicate names, counts, search, breadcrumbs/back, archive/restore preservation, continue, print/PDF routing');
