const fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'../test/app.js'),'utf8');
const slice=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i);return src.slice(i,j);};
const fixture=new Function('window','assert',[
"let state={companies:[],investors:[],projects:[],activeCompanyId:null};let seq=0;const uid=()=>String(++seq),today=()=> '2026-12-12',nextBusinessDate=()=>today(),TRADE_OPTIONS=['Vodovod'],esc=v=>String(v??'');",
slice('function normalizeEntry(','function migrateLegacy('),
slice('function activeProject()','function activeJournal()'),
slice('function entityName(','function entryRow('),
`const a={id:'A',name:'Firma A',address:'Adresa A',city:'Novi Pazar',pib:'123456789',regNumber:'12345678'};
const b={id:'B',name:'Firma B',address:'Adresa B',city:'Beograd',pib:'123456780',regNumber:'12345679'};
const input={companyName:'Firma A',investorName:'Investitor',projectName:'Objekat',title:'Dnevnik',trade:'Vodovod',start:today(),first:1};
assert(companyCanAdd());assert(companyNameValid(a));assert(!companyNameValid({...a,pib:'1'}));
state.companies.push(a);state.activeCompanyId=a.id;assert(!companyCanAdd());
const j=createUnifiedJournal(input);assert.equal(j.contractor,a.name);assert.equal(j.contractorAddress,a.address);assert.equal(j.contractorCity,a.city);
assert.throws(()=>createUnifiedJournal({...input,companyName:'Firma B'}));assert.equal(state.companies.length,1);assert.equal(state.projects.length,1);
window.SmartCloud.profile.company_limit=2;assert(companyCanAdd());state.companies.push(b);state.activeCompanyId=b.id;
const j2=createUnifiedJournal({...input,companyName:'Firma B'});assert.equal(state.projects.length,2);assert.equal(state.investors.length,2);assert.equal(j2.contractor,b.name);assert.equal(j.contractor,a.name);
b.archived=true;assert(companyCanAdd());assert(companyReadOnly());assert.throws(()=>createUnifiedJournal({...input,companyName:'Firma B'}));`
].join('\n'));
fixture({SmartCloud:{profile:{company_limit:1}}},assert);
console.log('PASS: company setup, limit, expansion, scoped creation, snapshots, archived company.');
