const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'../test/app.js'),'utf8');
const c={state:{companies:[{id:'a',name:'Firma A'},{id:'b',name:'Firma B'}],activeCompanyId:'a',projects:[]},dashboardSearch:'',esc:x=>String(x??''),navIcon:()=>'',formatDate:x=>x};
c.allJournals=()=>c.state.projects.flatMap(project=>project.journals.map(journal=>({project,journal})));
c.projectCompany=p=>c.state.companies.find(x=>x.id===p.companyId);
const j=(id,status,entries,updatedAt,lastUsedAt)=>({id,title:id,trade:'Vodovod',status,entries:Array(entries).fill({}),updatedAt,lastUsedAt});
c.state.projects=[{id:'p1',companyId:'a',name:'Objekat A',journals:[j('A','active',3,'2026-12-06')]},{id:'p2',companyId:'b',name:'Objekat B',journals:[j('B','finished',2,'2026-12-05'),j('C','active',4,'2026-12-04','2026-12-07')]}];
vm.createContext(c);vm.runInContext(src.slice(src.indexOf('function journalActivity('),src.indexOf('function renderCompanies(')),c);
let html=c.renderDashboard();
const values=[...html.matchAll(/<strong>(\d+)<\/strong>/g)].map(x=>Number(x[1]));
assert.deepEqual(values,[2,2,9,1]);assert(html.indexOf('<h3>C</h3>')<html.indexOf('<h3>A</h3>'));assert(html.includes('data-act="continueDiary" data-id="C"'));assert(html.includes('data-act="openJournal" data-id="B"'));
c.dashboardSearch='Objekat B';html=c.renderDashboard();assert(!html.includes('<h3>A</h3>'));assert(html.includes('<h3>C</h3>'));assert(html.includes('<strong>9</strong>'));
// Replacing the authenticated workspace removes every prior account record.
c.state={companies:[{id:'other',name:'Other'}],activeCompanyId:'other',projects:[]};c.dashboardSearch='';html=c.renderDashboard();assert(!html.includes('Objekat A'));assert(!html.includes('Objekat B'));assert(html.includes('Vaš prvi dnevnik'));
assert.deepEqual([...html.matchAll(/<strong>(\d+)<\/strong>/g)].map(x=>Number(x[1])),[0,0,0,0]);
console.log('PASS: account-wide counts, recent ordering, continue/archive actions, search, empty and switched workspace');
