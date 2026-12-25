'use strict';

const STORAGE_KEY = window.SmartCloud.storageKey;
const LEGACY_KEYS = ['kst-gradjevinski-dnevnik-v3', 'kst-dnevnik-v2', 'kst-dnevnik-v1'];
const $ = id => document.getElementById(id);
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

const TRADE_OPTIONS = [
  'Vodovod i kanalizacija',
  'Grejanje i podno grejanje',
  'Sprinkler instalacije',
  'Hidrantska mreža',
  'Ventilacija i odimljavanje',
  'Više vrsta instalacija',
  'Ostalo'
];

const SAMPLE_PROJECT = {
  name: 'Stambeno-poslovni objekat – primer',
  location: 'Novi Pazar',
  investor: 'Primer investitor d.o.o.'
};

const SAMPLE_JOURNAL = {
  title: 'Dnevnik hidrotehničkih instalacija',
  trade: 'Vodovod, kanalizacija i sprinkler instalacije',
  contract: 'Ugovor 01/2026',
  offer: 'Ponuda 12/2026',
  contractor: 'KST',
  responsible: 'Odgovorni izvođač radova',
  supervision: 'Stručni nadzor',
  designer: 'Odgovorni projektant'
};

const SAMPLE_ENTRY = {
  id: 'sample', number: 12, date: '2026-12-04',
  shift1From: '08:00', shift1To: '16:00', shift1Hours: '8',
  shift2From: '', shift2To: '', shift2Hours: '', shift3From: '', shift3To: '', shift3Hours: '',
  constructionWorkers: '0', craftWorkers: '4', technicalStaff: '1', otherWorkers: '0',
  machinery: 'Aku alat, aparat za varenje PPR cevi',
  weather1Time: '08:00', weather1Temp: '5', weather1Desc: 'Oblačno',
  weather2Time: '12:00', weather2Temp: '8', weather2Desc: 'Pretežno oblačno',
  weather3Time: '16:00', weather3Temp: '6', weather3Desc: 'Slaba kiša',
  work: 'Izvršena montaža razvoda sanitarne vode i kanalizacije na etaži. Nastavljena montaža sprinkler razvoda u garaži. Trase i visine izvedene prema projektu i usaglašenim izmenama.',
  remarks: 'Izvršena vizuelna kontrola spojeva i pričvršćenja. Manje pomeranje trase usaglašeno sa stručnim nadzorom.'
};

const SETTINGS_DEFAULTS={skipSaturday:true,skipSunday:true,copyHours:true,copyStaff:true,cover:true,monochrome:false,darkMode:false,cyrillic:false,tutorialSeen:false};
let state = loadState();
let tab = 'dashboard';
let journalReturnTab = 'dashboard';
let companyDraft = null;
let investorDraft = null;
let projectDraft = null;
let journalDraft = null;
let entryDraft = null;
let editingEntryId = null;
let searchQuery = '';
let dashboardSearch = '';
const journalBrowsers = {journals: {path: [], query: ''}, backup: {path: [], query: ''}};
let sortMode = 'newest';
let printMode = 'all';
let printFrom = '';
let printTo = '';
let showSamplePdf = false;
let statusTimer = null;
let autosaveTimer = null;
let activeDictation=null;

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function parseDate(value) {
  return value ? new Date(`${value}T12:00:00`) : null;
}

function isoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function nextBusinessDate(base, addDays = 0) {
  const date = parseDate(base) || parseDate(today());
  date.setDate(date.getDate() + addDays);
  while ((date.getDay() === 0 && state.settings.skipSunday) || (date.getDay() === 6 && state.settings.skipSaturday)) date.setDate(date.getDate() + 1);
  return isoDate(date);
}

function isWeekend(value) {
  const date = parseDate(value);
  return Boolean(date && (date.getDay() === 0 || date.getDay() === 6));
}

function formatDate(value) {
  const date = parseDate(value);
  return date ? date.toLocaleDateString('sr-Latn-RS') : '—';
}

function weekday(value) {
  const date = parseDate(value);
  return date ? date.toLocaleDateString('sr-Latn-RS', {weekday: 'long'}) : '';
}

function splitHours(value) {
  const parts = String(value || '').match(/(\d{1,2}:\d{2}).*?(\d{1,2}:\d{2})/);
  return parts ? [parts[1], parts[2]] : ['08:00', '16:00'];
}

function normalizeEntry(entry, index = 0) {
  return {
    ...entry,
    id: String(entry.id || uid()),
    number: Number.parseInt(entry.number, 10) || index + 1,
    entryOrder: sheetOrder(entry,index+1),
    date: /^\d{4}-\d{2}-\d{2}$/.test(entry.date || '') ? entry.date : today(),
    work: String(entry.work || ''),
    remarks: String(entry.remarks || '')
  };
}

// Sheet number is positional; entryOrder is a permanent same-date tie-breaker.
function sheetOrder(entry, fallback=1) {
  return Number.isSafeInteger(entry.entryOrder)&&entry.entryOrder>0 ? entry.entryOrder : Math.max(1,Number.parseInt(entry.number,10)||fallback);
}
function chronologicalEntries(entries){
  return [...entries].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||sheetOrder(a)-sheetOrder(b)||String(a.id||'').localeCompare(String(b.id||'')));
}
function firstSheetNumber(journal){return Math.max(1,Number.parseInt(journal.first,10)||1);}
function numberedEntries(journal,entries=journal.entries){
  return chronologicalEntries(entries).map((e,i)=>({...e,entryOrder:sheetOrder(e,i+1),number:firstSheetNumber(journal)+i}));
}
function numberingChanges(journal,planned=numberedEntries(journal)){
  const old=new Map(journal.entries.map(e=>[e.id,Number(e.number)]));
  return planned.filter(e=>old.has(e.id)&&old.get(e.id)!==e.number);
}
function nextEntryOrder(journal){return Math.max(0,Number(journal.lastEntryOrder)||0,...journal.entries.map(e=>sheetOrder(e)))+1;}
function entryNumberForDate(journal,date,id=null){
  const existing=id&&journal.entries.find(e=>e.id===id);
  const candidate=existing?{...existing,date}:{id:'',date,entryOrder:nextEntryOrder(journal)};
  return numberedEntries(journal,[...journal.entries.filter(e=>e.id!==id),candidate]).find(e=>e.id===candidate.id).number;
}
function applyJournalNumbering(journal,entries=journal.entries){
  journal.entries=numberedEntries(journal,entries);
  journal.lastNumber=firstSheetNumber(journal)+journal.entries.length-1;
  journal.lastEntryOrder=Math.max(0,Number(journal.lastEntryOrder)||0,...journal.entries.map(e=>sheetOrder(e)));
  if(journal.draft)journal.draft={...journal.draft,number:entryNumberForDate(journal,journal.draft.date||journal.start)};
  return journal;
}

function normalizeJournal(journal, index = 0) {
  const entries = Array.isArray(journal.entries) ? journal.entries.map(normalizeEntry) : [];
  const first = Math.max(1, Number.parseInt(journal.first, 10) || 1);
  return {
    ...journal,
    id: String(journal.id || uid()),
    title: String(journal.title || journal.trade || `Građevinski dnevnik ${index + 1}`),
    trade: String(journal.trade || 'Vodovod i kanalizacija'),
    contractor: String(journal.contractor || ''),
    start: /^\d{4}-\d{2}-\d{2}$/.test(journal.start || '') ? journal.start : today(),
    status: journal.status === 'finished' ? 'finished' : 'active',
    first,
    // Keep source numbers during normalization; active journals are repaired after safe load.
    // The previous high-water mark seeds only the same-date tie-breaker.
    lastNumber: Math.max(first - 1, ...entries.map(entry => Number(entry.number) || 0)),
    lastEntryOrder: Math.max(0, Number(journal.lastEntryOrder || 0), Number(journal.lastNumber || 0), ...entries.map(e=>sheetOrder(e))),
    draft: journal.draft && typeof journal.draft === 'object' ? {...journal.draft} : null,
    updatedAt: journal.updatedAt || entries.at(-1)?.date || journal.start || today(),
    entries
  };
}

function normalizeProject(project, index = 0) {
  return {
    ...project,
    id: String(project.id || uid()),
    name: String(project.name || `Gradilište ${index + 1}`),
    location: String(project.location || ''),
    investor: String(project.investor || ''),
    companyId: String(project.companyId || ''),
    investorId: String(project.investorId || ''),
    status: project.status === 'finished' ? 'finished' : 'active',
    journals: Array.isArray(project.journals) ? project.journals.map(normalizeJournal) : []
  };
}

function normalizeCompany(company, index = 0) {
  return {
    ...company,
    id: String(company.id || uid()),
    name: String(company.name || `Firma ${index + 1}`),
    pib: String(company.pib || ''),
    address: String(company.address || ''),
    city: String(company.city || '')
  };
}

function normalizeInvestor(investor, index = 0) {
  return {
    ...investor,
    id: String(investor.id || uid()),
    companyId: String(investor.companyId || ''),
    name: String(investor.name || `Investitor ${index + 1}`),
    pib: String(investor.pib || ''),
    address: String(investor.address || ''),
    city: String(investor.city || '')
  };
}

function migrateLegacy(data) {
  const projects = [];
  for (const oldSite of Array.isArray(data?.sites) ? data.sites : []) {
    const key = `${oldSite.name || ''}|${oldSite.location || ''}|${oldSite.investor || ''}`.toLocaleLowerCase('sr-Latn');
    let project = projects.find(item => item._key === key);
    if (!project) {
      project = {
        _key: key,
        id: uid(),
        name: oldSite.name || 'Gradilište',
        location: oldSite.location || '',
        investor: oldSite.investor || '',
        journals: []
      };
      projects.push(project);
    }
    const migratedEntries = (oldSite.entries || []).map((entry, index) => {
      const [from, to] = splitHours(entry.hours);
      const remarks = [
        entry.materials ? `Materijal i oprema: ${entry.materials}` : '',
        entry.checks ? `Kontrole i ispitivanja: ${entry.checks}` : '',
        entry.issues ? `Zastoji i izmene: ${entry.issues}` : '',
        entry.orders ? `Nalozi nadzora: ${entry.orders}` : ''
      ].filter(Boolean).join('\n');
      return normalizeEntry({
        ...entry,
        shift1From: from,
        shift1To: to,
        shift1Hours: '',
        craftWorkers: entry.workers || '',
        technicalStaff: entry.leaders || '',
        otherWorkers: entry.others || '',
        constructionWorkers: '',
        machinery: '',
        weather1Time: '08:00',
        weather1Temp: entry.temperature || '',
        weather1Desc: entry.weather || '',
        weather2Time: '', weather2Temp: '', weather2Desc: '',
        weather3Time: '', weather3Temp: '', weather3Desc: '',
        remarks
      }, index);
    });
    project.journals.push(normalizeJournal({
      id: oldSite.id || uid(),
      title: oldSite.trade ? `Dnevnik – ${oldSite.trade}` : 'Građevinski dnevnik',
      trade: oldSite.trade,
      contract: oldSite.contract || '',
      offer: '',
      contractor: oldSite.subcontractor || oldSite.contractor || '',
      responsible: oldSite.responsible || '',
      supervision: oldSite.supervision || '',
      designer: oldSite.designer || '',
      start: oldSite.start,
      first: oldSite.first,
      lastNumber: oldSite.lastNumber,
      note: oldSite.note || '',
      entries: migratedEntries
    }));
  }
  projects.forEach(project => delete project._key);
  const activeOld = data?.active;
  const activeProject = projects.find(project => project.journals.some(journal => journal.id === activeOld)) || projects[0];
  return {
    version: 4,
    projects,
    activeProjectId: activeProject?.id || null,
    activeJournalId: activeProject?.journals.find(journal => journal.id === activeOld)?.id || activeProject?.journals[0]?.id || null
  };
}

function normalizeState(data) {
  const source = Array.isArray(data?.projects) ? data : migrateLegacy(data || {});
  const companies = Array.isArray(source.companies)
    ? source.companies.map(normalizeCompany)
    : (source.projects.length ? [normalizeCompany({name: source.projects.flatMap(p=>p.journals||[]).find(j=>j.contractor)?.contractor || 'Izvođač'})] : []);
  let activeCompanyId = companies.some(company => company.id === source.activeCompanyId)
    ? source.activeCompanyId
    : (companies[0]?.id || null);
  const investors = Array.isArray(source.investors) ? source.investors.map(normalizeInvestor) : [];
  const projects = (source.projects || []).map((rawProject, index) => {
    const companyId = companies.some(company => company.id === rawProject.companyId) ? rawProject.companyId : activeCompanyId;
    let investorId = investors.some(investor => investor.id === rawProject.investorId) ? rawProject.investorId : '';
    if (!investorId && rawProject.investor) {
      let investor = investors.find(item => item.companyId === companyId && item.name.toLocaleLowerCase('sr-Latn') === String(rawProject.investor).toLocaleLowerCase('sr-Latn'));
      if (!investor) {
        investor = normalizeInvestor({name: rawProject.investor, companyId});
        investors.push(investor);
      }
      investorId = investor.id;
    }
    const investorName = investors.find(investor => investor.id === investorId)?.name || rawProject.investor || '';
    return normalizeProject({...rawProject, companyId, investorId, investor: investorName}, index);
  });
  const trash=Array.isArray(source.trash)?source.trash.map(t=>t.kind==='entry'&&t.item?{...t,item:normalizeEntry(t.item)}:t):[];
  const trashOrders=new Map();
  for(const t of trash)if(t.kind==='entry'&&t.item){
    const key=JSON.stringify([t.projectId,t.journalId]);
    trashOrders.set(key,Math.max(trashOrders.get(key)||0,sheetOrder(t.item)));
  }
  for(const p of projects)for(const j of p.journals)j.lastEntryOrder=Math.max(j.lastEntryOrder,trashOrders.get(JSON.stringify([p.id,j.id]))||0);
  const companyProjects=projects.filter(p=>p.companyId===activeCompanyId);
  let activeProjectId = companyProjects.some(project => project.id === source.activeProjectId) ? source.activeProjectId : companyProjects[0]?.id || null;
  let project = projects.find(item => item.id === activeProjectId) || null;
  let activeJournalId = project?.journals.some(journal => journal.id === source.activeJournalId) ? source.activeJournalId : project?.journals[0]?.id || null;
  if (!activeJournalId) {
    const withJournal = companyProjects.find(item => item.journals.length);
    if (withJournal) {
      activeProjectId = withJournal.id;
      activeJournalId = withJournal.journals[0].id;
    }
  }
  const activeProjectCompany = projects.find(projectItem => projectItem.id === activeProjectId)?.companyId;
  if (activeProjectCompany && companies.some(company => company.id === activeProjectCompany)) activeCompanyId = activeProjectCompany;
  return {
    version: 5,
    trash,
    settings:Object.fromEntries(Object.entries(SETTINGS_DEFAULTS).map(([key,value])=>[key,typeof source.settings?.[key]==='boolean'?source.settings[key]:value])),
    companies,
    investors,
    projects,
    activeCompanyId,
    activeProjectId,
    activeJournalId,
    updatedAt: source.updatedAt || new Date().toISOString()
  };
}

function loadState() {
  return normalizeState(window.SmartCloud.initial || {projects: []});
}

function loadLegacyStateUnused() {
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    if (current) return normalizeState(JSON.parse(current));
    for (const key of LEGACY_KEYS) {
      const legacy = localStorage.getItem(key);
      if (legacy) {
        const migrated = normalizeState(JSON.parse(legacy));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch (error) {
    window.alert('Sačuvani podaci nisu mogli da se učitaju. Nemojte brisati podatke pregledača dok ne proverite rezervnu kopiju.');
  }
  return normalizeState({projects: []});
}

function persist(message = 'Sačuvano na ovom uređaju.') {
  state.updatedAt = new Date().toISOString();
  setSaveStatus('saving');
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.SmartCloud.save(state);
    if (message) setStatus(message);
    return true;
  } catch (error) {
    setSaveStatus('error');
    return false;
  }
}

function setSaveStatus(status) {
 if(status==='saving')window.smartSyncStatus?.('Čuvanje izmena…',false,'saving');
 else if(status==='error')window.smartSyncStatus?.('Greška pri lokalnom čuvanju. Pokušajte ponovo.',true,'error');
}

function setStatus(message) {
  const status = $('status');
  if (!status) return;
  window.clearTimeout(statusTimer);
  status.textContent = message;
  statusTimer = window.setTimeout(() => { status.textContent = ''; }, 3500);
}

function activeProject() {
  return state.projects.find(project => project.id === state.activeProjectId) || null;
}

function companyLimit(){return Math.max(1,Number(window.SmartCloud.profile?.company_limit)||1);}
function activeCompanyCount(){return state.companies.filter(c=>!c.archived).length;}
function companyReadOnly(company=activeCompany()){return !!company?.archived;}
const archivedReadActions=['activateCompany','addCompany','cancelForms','openSettingsPage','diaryDrill','diaryLevel','openJournal','continueDiary','diaryPrint','diaryPdf','viewEntry','downloadEntry','openCover','coverPdf','exportZip','exportData','toggleSheetFullscreen','showSamplePdf','hideSamplePdf','chooseExport','cancelExport','confirmExport','exportPdf','shareReadyPdf','downloadReadyPdf','openPdfMail','printSingleOptions','printShown','printJournal','previewRange','printRange','supportSubmit','licenseHistory','requestExpand','startTutorial','showNews','requestStorage'];
function companyCanAdd(){return activeCompanyCount()<companyLimit();}
function companyNameValid(company){return !!(company.name?.trim()&&company.address?.trim()&&company.city?.trim()&&/^[0-9]{9}$/.test(company.pib||'')&&/^[0-9]{8}$/.test(company.regNumber||''));}
function activeCompany() {
  return state.companies.find(company => company.id === state.activeCompanyId) || state.companies.find(c=>!c.archived) || state.companies[0] || null;
}

function projectCompany(project) {
  return state.companies.find(company => company.id === project?.companyId) || null;
}

function projectInvestor(project) {
  return state.investors.find(investor => investor.id === project?.investorId) || null;
}

function allJournals(companyId = '') {
  return state.projects
    .filter(project => !companyId || project.companyId === companyId)
    .flatMap(project => project.journals.map(journal => ({project, journal})));
}

function activeJournal() {
  return activeProject()?.journals.find(journal => journal.id === state.activeJournalId) || null;
}

function locateJournal(id) {
  for (const project of state.projects) {
    const journal = project.journals.find(item => item.id === id);
    if (journal) return {project, journal};
  }
  return null;
}

function orderedEntries(journal, newest = false) {
  const entries = [...(journal?.entries || [])].sort((a, b) => a.number - b.number || a.date.localeCompare(b.date));
  return newest ? entries.reverse() : entries;
}

function nextNumber(journal) {
  return firstSheetNumber(journal)+journal.entries.length;
}

const STAFF_KEYS = ['constructionWorkers','craftWorkers','technicalStaff','otherWorkers'];
function staffKey(index,key) {return index===1?key:'shift'+index+key[0].toUpperCase()+key.slice(1);}
function shiftTotal(entry,index) {const values=STAFF_KEYS.map(key=>entry[staffKey(index,key)]);return values.some(v=>v!==''&&v!=null)?values.reduce((sum,v)=>sum+(Number.parseInt(v,10)||0),0):'';}
function totalWorkers(entry) {return [1,2,3].reduce((sum,index)=>sum+Number(shiftTotal(entry,index)),0);}

function calculatedHours(from, to) {
  if (!/^\d{2}:\d{2}$/.test(from || '') || !/^\d{2}:\d{2}$/.test(to || '')) return '';
  const [fromHour, fromMinute] = from.split(':').map(Number);
  const [toHour, toMinute] = to.split(':').map(Number);
  let minutes = (toHour * 60 + toMinute) - (fromHour * 60 + fromMinute);
  if (minutes < 0) minutes += 24 * 60;
  const hours = minutes / 60;
  return Number.isInteger(hours) ? String(hours) : String(Math.round(hours * 10) / 10);
}

function suggestedEntry(journal) {
  const previous = orderedEntries(journal).at(-1);
  const source = previous || {};
  const hours=state.settings.copyHours?source:{},staff=state.settings.copyStaff?source:{};
  return {
    date: nextBusinessDate(previous?.date || journal.start || today(), previous ? 1 : 0),
    shift1From: hours.shift1From || '08:00', shift1To: hours.shift1To || '16:00', shift1Hours: hours.shift1Hours || '',
    shift2From: hours.shift2From || '', shift2To: hours.shift2To || '', shift2Hours: hours.shift2Hours || '',
    shift3From: hours.shift3From || '', shift3To: hours.shift3To || '', shift3Hours: hours.shift3Hours || '',
    constructionWorkers: staff.constructionWorkers || '', craftWorkers: staff.craftWorkers || '',
    technicalStaff: staff.technicalStaff || '', otherWorkers: staff.otherWorkers || '',
    machinery: staff.machinery || '',
    ...Object.fromEntries([2,3].flatMap(index=>[...STAFF_KEYS,'machinery'].map(key=>[staffKey(index,key),staff[staffKey(index,key)]??'']))),
    weather1Time: '08:00', weather1Temp: '', weather1Desc: '',
    weather2Time: '12:00', weather2Temp: '', weather2Desc: '',
    weather3Time: '16:00', weather3Temp: '', weather3Desc: '',
    work: '', remarks: ''
  };
}

function copyEntry(source) {
  const copy = {...source};
  delete copy.id;
  delete copy.number;
  delete copy.entryOrder;
  copy.date = nextBusinessDate(source.date, 1);
  return copy;
}

function previousEntryFor(journal, number) {
  return orderedEntries(journal).filter(entry => Number(entry.number) < Number(number)).at(-1) || null;
}

function go(nextTab) {
  if(nextTab==='new'&&companyReadOnly()){setStatus('Arhivirana firma je dostupna samo za pregled.');return;}
  if(nextTab==='settings'&&tab!=='settings')settingsPage='';
  if(nextTab==='admin'&&!window.SmartCloud.profile?.is_admin)return;
  if(nextTab==='entries'&&['dashboard','journals','backup','projects'].includes(tab))journalReturnTab=tab;
  if (tab === 'new' && nextTab !== 'new') flushEntryAutosave();
  tab = nextTab;
  companyDraft = null;
  investorDraft = null;
  projectDraft = null;
  journalDraft = null;
  entryDraft = null;
  editingEntryId = null;
  searchQuery = '';
  if (nextTab !== 'print') showSamplePdf = false;
  render();
  window.scrollTo({top: 0, behavior: 'smooth'});
}

const scriptMap={a:'а',b:'б',c:'ц',č:'ч',ć:'ћ',d:'д',đ:'ђ',e:'е',f:'ф',g:'г',h:'х',i:'и',j:'ј',k:'к',l:'л',m:'м',n:'н',o:'о',p:'п',r:'р',s:'с',š:'ш',t:'т',u:'у',v:'в',z:'з',ž:'ж',lj:'љ',nj:'њ',dž:'џ'};
function displayCyrillic(value){
 return String(value).replace(/[\p{Script=Latin}]+/gu,word=>{
 if(/^(?:PDF|JSON|DN|PN|PPR|PVC|PEHD|KST|AI|API|AM|PM|I|II|III|IV|V|VI|VII|VIII|IX|X|XL|Smart|Safari|Chrome|iPhone|Android|Supabase|Headers|footers|email)$/i.test(word)&&word.length>1)return word;
 if(/^[IVX]+$/.test(word))return word;
 return word.replace(/dž|lj|nj|[a-zčćđšž]/giu,m=>{const x=scriptMap[m.toLowerCase()];return x?(m[0]===m[0].toUpperCase()?x.toUpperCase():x):m;});
 });
}
const scriptOriginals=new WeakMap(),scriptAttrs=new WeakMap();
function applyScript(root=document.body){
 const on=!!state.settings.cyrillic;
 document.documentElement.lang=on?'sr-Cyrl':'sr-Latn';
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 let n;while(n=walker.nextNode()){
 const p=n.parentElement;if(!p||p.closest('script,style,textarea,svg,[contenteditable],#adminAnnouncements'))continue;
 if(p.tagName==='OPTION'&&!p.hasAttribute('value'))p.setAttribute('value',p.value);
 const old=scriptOriginals.get(n),original=old&&n.nodeValue===old.shown?old.original:n.nodeValue;
 const shown=on?displayCyrillic(original):original;
 scriptOriginals.set(n,{original,shown});if(n.nodeValue!==shown)n.nodeValue=shown;
 }
 for(const e of root.querySelectorAll('[placeholder],[aria-label],[title]')){
 if(e.closest('svg'))continue;
 const saved=scriptAttrs.get(e)||{};
 for(const k of ['placeholder','aria-label','title']){if(!e.hasAttribute(k))continue;const v=e.getAttribute(k),original=saved[k]&&saved[k].shown===v?saved[k].original:v,shown=on?displayCyrillic(original):original;saved[k]={original,shown};if(v!==shown)e.setAttribute(k,shown);}
 scriptAttrs.set(e,saved);
 }
}
let scriptObserver=null;
function watchScript(){if(scriptObserver)return;scriptObserver=new MutationObserver(()=>{applyScript();});scriptObserver.observe(document.body,{subtree:true,childList:true,characterData:true});}
function applyAppearance(){document.documentElement.classList.toggle('smart-dark',state.settings.darkMode);document.querySelector('meta[name="theme-color"]')?.setAttribute('content',state.settings.darkMode?'#18181b':'#ffffff');}
function render() {
  stopDictation();
  applyAppearance();
  sheetZoomCleanup?.();sheetZoomCleanup=null;
  document.getElementById('adminPanel')?.remove();
  renderNavigation();
  renderContextBar();
  const view = $('view');
  if(!state.companies.length && tab!=='admin'){
    tab='companies';companyDraft={...(window.SmartCloud.offerCompany||{})};
    view.innerHTML='<section class="panel"><h1>Dobro došli u Smart Dnevnik</h1><p>Unesite podatke firme koja će koristiti vašu licencu. Za kasniju promenu potrebna je saglasnost administratora.</p></section>'+renderCompanyForm(companyDraft);
    return;
  }
  const project = activeProject();
  const journal = activeJournal();
  if (tab === 'dashboard') view.innerHTML = renderDashboard();
  else if (tab === 'master') view.innerHTML = renderMasterData();
  else if (tab === 'companies') view.innerHTML = renderCompanies();
  else if (tab === 'investors') view.innerHTML = renderInvestors();
  else if (tab === 'projects') view.innerHTML = renderProjects();
  else if (tab === 'journals') view.innerHTML = renderJournals();
  else if (tab === 'entries') view.innerHTML = journal ? renderEntries(project, journal) : renderNoContext();
  else if (tab === 'new') view.innerHTML = journal ? renderEntryForm(project, journal) : renderNoContext();
  else if (tab === 'preview') view.innerHTML = renderSingleEntry(project,journal);
  else if (tab === 'cover') view.innerHTML = journal ? renderCoverEditor(project,journal) : renderNoContext();
  else if (tab === 'coverPreview') view.innerHTML = journal ? renderCoverPreview(project,journal) : renderNoContext();
  else if (tab === 'print') view.innerHTML = renderPrint(project, journal);
  else if (tab === 'backup') view.innerHTML = renderBackup();
  else if (tab === 'copies') view.innerHTML = renderCopies();
  else if (tab === 'settings') view.innerHTML = renderSettings();
  else if(tab==='help') view.innerHTML=renderHelp();
  else if(tab==='trash') view.innerHTML=renderTrash();
  else if(tab==='admin'){view.innerHTML=homeBackButton()+'<div id="adminPageHost"></div>';if(window.SmartCloud.profile?.is_admin)void window.smartShowAdmin?.($('adminPageHost'));else $('adminPageHost').textContent='Nemate pristup administraciji.';}
  if(['print','preview'].includes(tab)&&!showSamplePdf&&journal)view.insertAdjacentHTML('afterbegin',numberingWarning(journal));
  if(['master','companies','investors','projects','settings','help','trash','copies'].includes(tab))view.insertAdjacentHTML('afterbegin',homeBackButton());
  if(companyReadOnly() && ['dashboard','journals','backup','projects','investors','entries','preview','print','cover','coverPreview','trash'].includes(tab)){
    view.insertAdjacentHTML('afterbegin','<p class="warning no-print">Arhivirana firma — dnevnici su dostupni samo za pregled i preuzimanje.</p>');
    view.querySelectorAll('button[data-go="new"],button[data-act]').forEach(b=>{if(b.dataset.go==='new'||!archivedReadActions.includes(b.dataset.act))b.disabled=true;});
    if(['projects','investors'].includes(tab))view.querySelectorAll('form input,form select,form button').forEach(e=>e.disabled=true);
  }
  if ($('journalForm')?.elements.companyName) updateUnifiedChoices($('journalForm'), '');
  updateDateHint();
  if(tab==='new')initPdfLineLimits();
  applyScript();watchScript();
  alignJournalRules(view);
  if(tab==='preview'||tab==='coverPreview')setupSheetZoom();
  if (tab === 'new' && !editingEntryId) window.setTimeout(() => document.querySelector('#entryForm [name="work"]')?.focus(), 40);
}

function navIcon(key) {
  const icons = {
    dashboard: '<path d="M3 3h7v7H3zM14 3h7v4h-7zM14 11h7v10h-7zM3 14h7v7H3z"/>',
    companies: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h1M14 10h1M9 14h1M14 14h1M9 18h6"/>',
    investors: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    projects: '<path d="M3 21h18M6 21V9l6-4 6 4v12M9 21v-6h6v6M9 11h.01M15 11h.01"/>',
    journals: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2zM8 7h8M8 11h8"/>',
    archive: '<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v13h14V8M10 12h4"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
    logout: '<path d="M10 3H4v18h6M10 12h11m-5-5 5 5-5 5"/>',
    backup: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1v.1h-4v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1-.4h-.1v-4H3A1.7 1.7 0 0 0 4.6 8.5a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1v-.1h4V3A1.7 1.7 0 0 0 15.5 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.14.36.36.7.6 1 .3.27.65.4 1 .4h.1v4H21a1.7 1.7 0 0 0-1.6 1.1z"/>'
  };
  return `<span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${icons[key] || ''}</svg></span>`;
}

function homeBackButton(){return '<button type="button" class="workspace-back no-print" data-go="dashboard"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7M5 12h14"/></svg><span>Radna površina</span></button>';}
function renderNavigation(){
 const admin=!!window.SmartCloud.profile?.is_admin;
 const activeTab=['entries','new','print','preview','cover','coverPreview'].includes(tab)?'journals':['companies','investors','projects'].includes(tab)?'master':tab;
 const name=window.SmartCloud.displayName||'Korisnik';
 const initials=String(name).trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()||'').join('')||'K';
 const item=(key,label,icon)=>'<button type="button" data-go="'+key+'" class="'+(activeTab===key?'active':'')+'"'+(activeTab===key?' aria-current="page"':'')+'>'+navIcon(icon||key)+'<span>'+label+'</span>'+(key==='admin'&&window.smartPendingOfferCount?'<span class="offer-sidebar-count">'+esc(window.smartPendingOfferCount>99?'99+':window.smartPendingOfferCount)+'</span>':'')+'</button>';
 const company=activeCompany();
 const switcher=state.companies.length>1?'<label class="muted">Aktivna firma<select id="activeCompanySelect" aria-label="Aktivna firma">'+state.companies.map(c=>'<option value="'+esc(c.id)+'"'+(c.id===company?.id?' selected':'')+'>'+esc(c.name)+(c.archived?' (arhiva)':'')+'</option>').join('')+'</select></label>':(company?'<div class="nav-section-label">'+esc(company.name)+'</div>':'');
 $('primaryNav').innerHTML=switcher+'<button type="button" data-act="quickNewJournal" class="nav-new">'+pageIcon('plus')+'<span>Novi dnevnik</span></button><div class="nav-section-label">Radni prostor</div>'+item('dashboard','Radna površina')+item('journals','Moji dnevnici')+item('backup','Arhiva','archive')+item('copies','Rezervne kopije','database')+item('master','Matični podaci','database')+'<div class="nav-section-label nav-management">Upravljanje</div>'+item('settings','Podešavanja')+(admin?item('admin','Upravljanje korisnicima','investors'):'')+'<div class="nav-footer"><div class="nav-profile"><span class="nav-avatar" aria-hidden="true">'+esc(initials)+'</span><span class="nav-profile-name"><strong>'+esc(name)+'</strong><small>'+(admin?'Administrator':'Korisnik')+'</small></span></div><button type="button" data-account="accountLogout">'+navIcon('logout')+'<span>Odjavi se</span></button></div>';
}
function renderMasterData() {
  return '<section class="panel"><div class="page-heading"><div><h1>Matični podaci</h1><p class="muted">Investitori i objekti aktivne firme na jednom mestu.</p></div></div><div class="master-data-grid">' +
    [['investors','Investitori','Investitori povezani sa izabranom firmom.'],['projects','Objekti','Objekti i gradilišta za vaše dnevnike.']].map(([key,label,description])=>`<button type="button" class="master-card" data-go="${key}">${navIcon(key)}<strong>${label}</strong><span>${description}</span></button>`).join('')+'</div></section>';
}

function renderContextBar() {
  const bar = $('projectBar');
  if (['dashboard', 'master', 'companies', 'investors', 'projects', 'journals', 'backup', 'settings','help','trash','entries','preview','cover','coverPreview','admin','copies'].includes(tab)) {
    bar.innerHTML = '';
    return;
  }
  const journals = allJournals();
  if (!journals.length) {
    bar.innerHTML = '<div><strong>Nema otvorenog građevinskog dnevnika</strong><div class="muted">Prvo dodajte gradilište, zatim dnevnik za konkretan ugovor i radove.</div></div><button type="button" class="primary" data-act="addProject">Dodaj gradilište</button>';
    return;
  }
  bar.innerHTML = `<label><span>Aktivni građevinski dnevnik</span><select id="activeJournalSelect">${state.projects.filter(project => project.companyId===activeCompany()?.id&&project.journals.length).map(project => `<optgroup label="${esc(project.name)}">${project.journals.map(journal => `<option value="${journal.id}"${journal.id === state.activeJournalId ? ' selected' : ''}>${esc(journal.title)} · ${esc(journal.trade)}</option>`).join('')}</optgroup>`).join('')}</select></label><button type="button" data-act="editActiveJournal">Podaci dnevnika</button>`;
}

function renderNoContext() {
  return `<section class="panel"><div class="empty"><h2>Dodajte gradilište i građevinski dnevnik</h2><p>Hijerarhija je: firma → investitor → gradilište → građevinski dnevnik → listovi dnevnika.</p><div class="actions empty-actions"><button type="button" class="primary" data-act="addProject">Dodaj gradilište</button><button type="button" data-act="showSamplePdf">Pogledaj originalni obrazac</button></div></div></section>`;
}

function journalActivity(journal) {
  return [journal.lastUsedAt, journal.updatedAt, journal.start].filter(Boolean).sort().at(-1) || '';
}

function dashIcon(name){
 const shapes={layers:'<path d="m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5"/>',building:'<path d="M3 21h18M5 21V11h5M10 21V3h9v18M13 7h3M13 11h3M13 15h3M13 19h3"/>',file:'<path d="M6 2h8l5 5v15H6zM14 2v6h5M9 13h7M9 17h7"/>',archive:'<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v13h14V8M10 12h4"/>',folder:'<path d="M3 6h6l3 3h9v11H3z"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',pin:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',sprinkler:'<rect x="3" y="3" width="18" height="4" rx="1.5"/><path d="M8 7v3l4 2 4-2V7M12 15v2M12 21v1M7 15l-2 2M4 20l-1 1M17 15l2 2M20 20l1 1"/>',water:'<path d="M12 2C9 7 4 12 4 16a8 8 0 0 0 16 0c0-4-5-9-8-14Z M8 16a4 4 0 0 0 4 4"/>',heat:'<path d="M12 2c2 5-2 7 1 10 1-3 3-4 3-4 5 6 5 14-4 14S2 14 7 9c0 3 1 4 2 4-2-5 3-7 3-11Z"/>',tools:'<path d="m14 6 4 4 4-4a6 6 0 0 1-8 8l-7 7-4-4 7-7a6 6 0 0 1 4-8z"/>',vent:'<circle cx="12" cy="12" r="2"/><path d="M12 10C4 10 2 4 8 3c4-1 5 3 4 7M14 12c5-6 11-3 9 2-1 4-5 4-9-2M11 14c3 7-2 12-6 7-3-3-1-6 6-7"/>'};
 return '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(shapes[name]||shapes.file)+'</svg>';
}
function dashInvestor(project,journal){return journal.investorName||projectInvestor(project)?.name||project.investor||'Bez investitora';}
function dashTradeIcon(journal){
 const name=(journal.title+' '+journal.trade).toLocaleLowerCase('sr-Latn');
 const type=/sprinkler|hidrantsk|požar|pozara|protivpožar/.test(name)?'sprinkler':/grejan|grijan|toplot/.test(name)?'heat':/ventil|odimlj/.test(name)?'vent':/test|ostalo/.test(name)?'tools':/hidro|vodovod|kanaliz/.test(name)?'water':'tools';
 return '<span class="dash-trade-icon dash-trade-'+type+'">'+dashIcon(type)+'</span>';
}
function dashCount(journal){const n=journal.entries.length;return n+' '+(n%10===1&&n%100!==11?'list':n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?'lista':'listova');}
function dashboardRow({project,journal}){
 const archived=journal.status==='finished',id=esc(journal.id);
 return '<article class="dash-diary-row"><button type="button" class="dash-diary-open" data-act="openJournal" data-id="'+id+'">'+dashTradeIcon(journal)+'<span class="dash-diary-name"><strong>'+esc(dashInvestor(project,journal))+'</strong><small class="dash-diary-title">'+esc(journal.title)+'</small><small class="dash-object">'+dashIcon('pin')+'<span>'+esc(project.name)+(archived?' · Arhiviran':'')+'</span></small></span></button><span class="dash-list-count">'+dashIcon('file')+'<span>'+dashCount(journal)+'</span></span><span class="dash-modified">'+formatDate((journal.updatedAt||journal.start||'').slice(0,10))+'</span><div class="dash-row-actions"><details class="entry-menu dash-diary-menu"><summary aria-label="Opcije dnevnika">'+pageIcon('more')+'</summary><div class="entry-menu-items"><button type="button" data-act="favoriteDiary" data-id="'+id+'">'+(journal.favorite?'★ Ukloni iz omiljenih':'☆ Dodaj u omiljene')+'</button><button type="button" data-act="openJournal" data-id="'+id+'">'+pageIcon('eye')+' Pregledaj listove</button><button type="button" data-act="diaryPrint" data-id="'+id+'" '+(journal.entries.length?'':'disabled')+'>'+pageIcon('print')+' Štampa</button><button type="button" data-act="diaryPdf" data-id="'+id+'" '+(journal.entries.length?'':'disabled')+'>'+pageIcon('download')+' PDF</button><button type="button" data-act="editJournal" data-id="'+id+'">'+pageIcon('edit')+' Podaci dnevnika</button><button type="button" data-act="openCover" data-id="'+id+'">'+pageIcon('cover')+' Naslovna strana</button><button type="button" data-act="archiveDiary" data-id="'+id+'">'+(archived?'Vrati iz arhive':'Arhiviraj')+'</button></div></details></div></article>';
}
function renderDashboard(){
 const journals=allJournals(activeCompany()?.id),active=journals.filter(x=>x.journal.status!=='finished'),query=dashboardSearch.trim().toLocaleLowerCase('sr-Latn');
 const ranked=[...active].sort((a,b)=>journalActivity(b.journal).localeCompare(journalActivity(a.journal)));
 const found=query?[...journals].filter(({project,journal})=>[journal.title,journal.trade,journal.contract,project.name,dashInvestor(project,journal),projectCompany(project)?.name].join(' ').toLocaleLowerCase('sr-Latn').includes(query)).sort((a,b)=>journalActivity(b.journal).localeCompare(journalActivity(a.journal))):ranked.slice(0,4);
 const featured=!query?ranked[0]:null;
 const favorites=active.filter(x=>x.journal.favorite);
 const stats=[['Aktivni dnevnici',active.length,'layers'],['Objekti',state.projects.filter(p=>p.companyId===activeCompany()?.id).length,'building'],['Listovi',journals.reduce((n,x)=>n+x.journal.entries.length,0),'file'],['Arhivirani',journals.length-active.length,'archive']];
 const person=window.SmartCloud.fullName||window.SmartCloud.displayName||'';
 const feature=featured?'<section class="panel dash-feature"><div class="dash-feature-top"><h2>Nastavi gde si stao</h2>'+favoriteButton(featured.journal)+'</div><div class="dash-feature-body">'+dashTradeIcon(featured.journal)+'<div class="dash-feature-info"><h3>'+esc(dashInvestor(featured.project,featured.journal))+'</h3><p>'+esc(featured.journal.title)+'</p><small class="dash-object">'+dashIcon('pin')+'<span>'+esc(featured.project.name)+'</span></small><small class="dash-feature-count">'+dashIcon('file')+dashCount(featured.journal)+'</small></div><button type="button" class="primary" data-act="continueDiary" data-id="'+esc(featured.journal.id)+'">'+pageIcon('edit')+' Nastavi</button></div></section>':'';
 return '<div class="smart-dashboard dash-refresh dash-compact"><div class="dash-greeting"><p>Dobrodošli,</p><h1>'+esc(person||'Radna površina')+'</h1>'+(person?'<small>Radna površina</small>':'')+'</div><section class="stats-grid" aria-label="Statistika naloga">'+stats.map(([label,value,icon])=>'<article class="stat-card">'+dashIcon(icon)+'<strong>'+value+'</strong><small>'+label+'</small></article>').join('')+'</section><div class="dash-quick-actions"><button type="button" class="primary" data-act="quickNewJournal">'+pageIcon('plus')+' Novi dnevnik</button><button type="button" data-go="journals">'+dashIcon('folder')+' Moji dnevnici</button></div>'+feature+'<div class="dash-search"><label>'+dashIcon('search')+'<input id="dashboardSearch" aria-label="Pretraga dnevnika" type="search" value="'+esc(dashboardSearch)+'" placeholder="Pretraga dnevnika (investitor, objekat...)"></label></div><section class="panel dash-recent"><div class="page-heading"><h2>'+(query?'Rezultati pretrage':'Poslednje korišćeni dnevnici')+'</h2><button type="button" data-go="journals">Svi dnevnici ›</button></div>'+(found.length?'<div class="dash-table-head"><span>Investitor / Dnevnik / Objekat</span><span>Listovi</span><span>Poslednja izmena</span><span></span></div><div class="dash-diary-list">'+found.map(dashboardRow).join('')+'</div>':'<div class="empty">'+(query?'Nema rezultata pretrage.':'Kreirajte svoj prvi dnevnik.')+'</div>')+'</section>'+(!query&&favorites.length?'<section class="panel dash-favorites"><div class="page-heading"><h2>Omiljeni dnevnici</h2></div><div class="dash-diary-list">'+favorites.map(dashboardRow).join('')+'</div></section>':'')+'</div>';
}

function renderCompanies() {
  const count=activeCompanyCount(),limit=companyLimit();
  return `<section class="panel"><div class="page-heading"><div><p class="eyebrow">Moja licenca</p><h1>Moje firme</h1><p class="muted">Aktivne firme: ${count} / ${limit}. Dodatne firme se odobravaju nakon uplate.</p></div><button type="button" class="primary" data-act="${companyCanAdd()?'addCompany':'requestExpand'}">${companyCanAdd()?'Dodaj firmu':'Proširi licencu'}</button></div><p class="muted">${window.SmartCloud.profile?.extra_company_price_rsd==null?'Cena proširenja po dogovoru.':'Dodatna firma: '+esc(window.SmartCloud.profile.extra_company_price_rsd)+' RSD mesečno.'}</p><div class="table-card"><table class="data-table"><thead><tr><th>Firma</th><th>Identifikacija</th><th>Status</th><th>Radnje</th></tr></thead><tbody>${state.companies.map(c=>`<tr><td><strong>${esc(c.name)}</strong><br>${esc(c.address)} · ${esc(c.city)}</td><td>PIB: ${esc(c.pib||'—')}<br>MB: ${esc(c.regNumber||'—')}</td><td>${c.archived?'Arhivirana':'Aktivna'}</td><td><div class="list-actions"><button data-act="activateCompany" data-id="${esc(c.id)}">Izaberi</button>${c.archived?'':`<button data-act="requestChange" data-id="${esc(c.id)}">Zatraži promenu</button><button data-act="requestSuccessor" data-id="${esc(c.id)}">PR → DOO / naslednik</button><button data-act="requestArchive" data-id="${esc(c.id)}">Zatraži arhiviranje</button>`}</div></td></tr>`).join('')}</tbody></table></div><button type="button" data-act="licenseHistory">Zahtevi i istorija promena</button></section>${companyDraft?renderCompanyForm(companyDraft):''}`;
}
function renderCompanyForm(company) {
 const first=!state.companies.length;
 return `<form id="companyForm" class="panel form-panel" novalidate><h2>${first?'Početno podešavanje firme':'Dodavanje firme'}</h2><p class="muted">Podaci se vezuju za licencu i ne mogu se menjati bez odobrenja administratora.</p><div class="grid"><label><span>Poslovno ime *</span><input name="name" value="${esc(company?.name||'')}" maxlength="250" required></label><label><span>Adresa sedišta *</span><input name="address" value="${esc(company?.address||'')}" maxlength="250" required></label><label><span>Mesto *</span><input name="city" value="${esc(company?.city||'')}" maxlength="150" required></label><label><span>PIB *</span><input name="pib" value="${esc(company?.pib||'')}" inputmode="numeric" pattern="[0-9]{9}" maxlength="9" required></label><label><span>Matični broj *</span><input name="regNumber" value="${esc(company?.regNumber||'')}" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" required></label></div><div class="actions"><button type="submit" class="primary">Sačuvaj i nastavi</button>${first?'':'<button type="button" data-act="cancelForms">Otkaži</button>'}</div></form>`;
}

function renderInvestors() {
  const company = activeCompany();
  const rows = state.investors.filter(investor => !company || investor.companyId === company.id);
  return `<section class="panel"><div class="page-heading"><div><p class="eyebrow">${esc(company?.name || 'Sve firme')}</p><h1>Investitori</h1><p class="muted">Investitori su povezani sa firmom i koriste se pri kreiranju gradilišta.</p></div><button type="button" class="primary" data-act="addInvestor">Novi investitor</button></div>
    <div class="table-card"><table class="data-table"><thead><tr><th>Naziv</th><th>Mesto</th><th>Adresa</th><th>Gradilišta</th><th>Radnje</th></tr></thead><tbody>
      ${rows.map(investor => `<tr><td><strong>${esc(investor.name)}</strong></td><td>${esc(investor.city || '—')}</td><td>${esc(investor.address || '—')}</td><td>${state.projects.filter(project => project.investorId === investor.id).length}</td><td><div class="list-actions"><button type="button" data-act="editInvestor" data-id="${investor.id}">Izmeni</button><button type="button" class="danger" data-act="deleteInvestor" data-id="${investor.id}">Obriši</button></div></td></tr>`).join('') || '<tr><td colspan="5">Nema unetih investitora za ovu firmu.</td></tr>'}
    </tbody></table></div></section>${investorDraft ? renderInvestorForm(investorDraft) : ''}`;
}

function renderInvestorForm(investor) {
  return `<form id="investorForm" class="panel form-panel" novalidate><div class="page-heading"><div><p class="eyebrow">${investor.id ? 'Izmena investitora' : 'Novi investitor'}</p><h2>Podaci investitora</h2></div></div><div class="grid"><label><span>Firma <b class="required">*</b></span><select name="companyId" required>${state.companies.filter(company=>company.id===(investor.companyId||state.activeCompanyId)&&!company.archived).map(company => `<option value="${esc(company.id)}" selected>${esc(company.name)}</option>`).join('')}</select></label><label><span>Naziv investitora <b class="required">*</b></span><input name="name" required value="${esc(investor.name || '')}"></label><label><span>Adresa</span><input name="address" value="${esc(investor.address || '')}"></label><label><span>Mesto</span><input name="city" value="${esc(investor.city || '')}"></label></div><div class="actions"><button type="submit" class="primary">Sačuvaj investitora</button><button type="button" data-act="cancelForms">Otkaži</button></div></form>`;
}

function renderJournals() {
  return renderJournalBrowser(false) + (journalDraft ? renderJournalForm(journalDraft) : '');
}

function browserRowKeys(project) {
  return [project.companyId, project.investorId || 'name:' + (project.investor || ''), project.id];
}
function browserRowLabels(project) {
  return [projectCompany(project)?.name || 'Bez izvođača', projectInvestor(project)?.name || project.investor || 'Bez investitora', project.name];
}
function journalBrowserRows(archived, path = [], query = '') {
  const needle = query.trim().toLocaleLowerCase('sr-Latn');
  return allJournals(activeCompany()?.id).filter(({project, journal}) =>
    (journal.status === 'finished') === archived &&
    path.every((key, i) => browserRowKeys(project)[i] === key) &&
    (!needle || [...browserRowLabels(project), journal.title, journal.trade, journal.contract, journal.offer].join(' ').toLocaleLowerCase('sr-Latn').includes(needle)));
}

function hierarchyJournalCard(project,journal){
 const archived=journal.status==='finished',id=esc(journal.id);
 const date=journal.updatedAt?formatDate(journal.updatedAt.slice(0,10)):'—';
 return `<article class="browser-journal-row"><button type="button" class="browser-row-main" data-act="openJournal" data-id="${id}">${dashTradeIcon(journal)}<span class="browser-row-info"><strong>${esc(journal.title)}</strong><small>${esc(dashCount(journal))} · ${archived?'Arhiviran':'Aktivan'}</small><small>Poslednja izmena: ${esc(date)}</small></span><span class="browser-chevron" aria-hidden="true">›</span></button><details class="entry-menu"><summary aria-label="Opcije dnevnika">${pageIcon('more')}</summary><div class="entry-menu-items"><button type="button" data-act="favoriteDiary" data-id="${id}">${journal.favorite?'★ Ukloni iz omiljenih':'☆ Dodaj u omiljene'}</button><button type="button" data-act="openJournal" data-id="${id}">${pageIcon('eye')} Pregledaj listove</button><button type="button" data-act="diaryPrint" data-id="${id}" ${journal.entries.length?'':'disabled'}>${pageIcon('print')} Štampa</button><button type="button" data-act="diaryPdf" data-id="${id}" ${journal.entries.length?'':'disabled'}>${pageIcon('download')} PDF</button><button type="button" data-act="editJournal" data-id="${id}">${pageIcon('edit')} Podaci dnevnika</button><button type="button" data-act="openCover" data-id="${id}">${pageIcon('cover')} Naslovna strana</button><button type="button" data-act="archiveDiary" data-id="${id}">${archived?'Vrati iz arhive':'Arhiviraj'}</button><button type="button" class="entry-delete" data-act="deleteJournal" data-id="${id}">${pageIcon('trash')} Premesti u korpu</button></div></details></article>`;
}
function browserCount(n,one,few,many){return n+' '+(n%10===1&&n%100!==11?one:n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?few:many);}
function renderJournalBrowser(archived){
 const browser=journalBrowsers[archived?'backup':'journals'],title=archived?'Arhiva':'Moji dnevnici',all=journalBrowserRows(archived);
 const company=activeCompany();
 if(company && browser.path[0]!==company.id)browser.path=[company.id];
 while(browser.path.length>1&&!all.some(({project})=>browser.path.every((key,i)=>browserRowKeys(project)[i]===key)))browser.path.pop();
 const rows=journalBrowserRows(archived,browser.path,browser.query);
 const example=all.find(({project})=>browser.path.every((key,i)=>browserRowKeys(project)[i]===key));
 const labels=example?browserRowLabels(example.project):[],level=browser.path.length;
 const heading=['Izvođači','Investitori','Objekti','Građevinski dnevnici'][level];
 const crumbs=[`<button type="button" data-act="diaryLevel" data-depth="1">${title}</button>`];
 browser.path.slice(1,-1).forEach((key,i)=>crumbs.push(`<span aria-hidden="true">›</span><button type="button" data-act="diaryLevel" data-depth="${i+2}">${esc(labels[i+1])}</button>`));
 const back=level>1?`data-act="diaryLevel" data-depth="${level-1}"`:'data-go="dashboard"';
 const backLabel=level<=1?'Radna površina':level===2?title:labels[level-2];
 let cards='',count=0;
 if(level===3){cards=rows.map(({project,journal})=>hierarchyJournalCard(project,journal)).join('');count=rows.length;}
 else{
  const groups=new Map();
  rows.forEach(row=>{const key=browserRowKeys(row.project)[level];if(!groups.has(key))groups.set(key,{name:browserRowLabels(row.project)[level],rows:[]});groups.get(key).rows.push(row);});
  count=groups.size;
  cards=[...groups].sort((a,b)=>a[1].name.localeCompare(b[1].name,'sr-Latn')).map(([key,group])=>{
   const children=new Set(group.rows.map(({project,journal})=>level===2?journal.id:browserRowKeys(project)[level+1])).size;
   const desc=level===0?browserCount(children,'investitor','investitora','investitora'):level===1?browserCount(children,'objekat','objekta','objekata'):browserCount(children,'dnevnik','dnevnika','dnevnika');
   return `<button type="button" class="hierarchy-tile browser-folder-row" data-act="diaryDrill" data-key="${esc(key)}"><span class="browser-folder-icon browser-folder-${level}">${dashIcon(['building','folder','building'][level])}</span><span class="browser-row-info"><strong>${esc(group.name)}</strong><small>${desc}${level<2?' · '+browserCount(group.rows.length,'dnevnik','dnevnika','dnevnika'):''}</small></span><span class="browser-chevron" aria-hidden="true">›</span></button>`;
  }).join('');
 }
 const total=level===0?browserCount(count,'firma','firme','firmi'):level===1?browserCount(count,'investitor','investitora','investitora'):level===2?browserCount(count,'objekat','objekta','objekata'):browserCount(count,'dnevnik','dnevnika','dnevnika');
 return `<section class="panel diary-browser browser-compact"><div class="browser-top-nav"><button type="button" class="browser-back" ${back}><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7M5 12h14"/></svg><span>${esc(backLabel)}</span></button>${level?homeBackButton():''}</div>
 <div class="browser-heading"><h1>${esc(level>1?labels[level-1]:title)}</h1><p class="muted">${level<=1?(archived?'Završeni dnevnici sa sačuvanim listovima.':'Organizujte i pregledajte svoje dnevnike.'):['','Izvođač','Investitor','Objekat'][level]+' · '+total}</p></div>
 ${level>2?`<nav class="diary-breadcrumb" aria-label="Putanja dnevnika">${crumbs.join('')}</nav>`:''}
 ${archived?'':'<button type="button" class="primary browser-new" data-act="quickNewJournal">'+pageIcon('plus')+' Novi dnevnik</button>'}
 <label class="browser-search">${dashIcon('search')}<input id="diarySearch" type="search" aria-label="Pretraži dnevnike" placeholder="Pretraži dnevnike..." value="${esc(browser.query)}"></label>
 <div class="browser-list-title"><h2>${heading}</h2><small>${total}</small></div>
 <div class="browser-list">${cards||'<div class="empty">'+(browser.query?'Nema rezultata pretrage.':'Nema dnevnika za ovaj izbor.')+'</div>'}</div></section>`;
}
const HELP_TOPICS=[
 ['Kreiranje prvog dnevnika','Izaberite Novi dnevnik. Unesite izvođača, investitora, objekat i adresu. Izaberite vrstu radova, početni datum i broj lista. Postojeći nazivi nude se tokom kucanja. Sačuvajte dnevnik.'],
 ['Popunjavanje lista','Otvorite Moji dnevnici, izaberite izvođača, investitora, objekat i dnevnik. Pritisnite Novi list. Popunite datum, smene, radnike i opis rada. Brojač prikazuje zauzete PDF linije. Kada dođete do 19 linija, nastavite na novom listu.'],
 ['Pregled i štampanje','Otvorite sačuvani list. Strelicama prelazite na prethodni ili sledeći. Izaberite Štampa ili PDF. Naslovna strana se dodaje samo kada izaberete ceo dnevnik i kada je uključena u podešavanjima. U prozoru štampe isključite Headers and footers.'],
 ['Čuvanje i sinhronizacija','Ikonica oblaka prikazuje stanje čuvanja. Pre promene uređaja proverite da je baza potvrdila čuvanje. Bez interneta izmene ostaju lokalno. Ako postoji sukob izmena, prvo preuzmite lokalnu kopiju.'],
 ['Arhiviranje i korpa','Završeni dnevnik arhivirajte. Obrisani listovi i dnevnici nalaze se u korpi, gde ih možete vratiti. Ako nedostaje nadređeni objekat ili dnevnik, prvo ga vratite ili se obratite administratoru.'],
 ['Instalacija na telefonu','Na iPhone-u otvorite Smart Dnevnik u Safari-ju, pritisnite Deljenje pa Dodaj na početni ekran. Na Androidu otvorite meni Chrome-a i izaberite Dodaj na početni ekran ako je dostupno.'],
 ['Bezbednost i rezervne kopije','Koristite jedinstvenu lozinku od najmanje 12 znakova. Iz Podešavanja preuzmite JSON rezervnu kopiju. Nemojte brisati podatke pregledača pre potvrde sinhronizacije.'],
 ['Pomoć i prijava problema','Obratite se administratoru naloga. Navedite uređaj, pregledač, korake koji izazivaju problem i vreme pojave. Ne šaljite lozinku ili poverljive podatke.']
];
let helpQuery='';
function renderHelp(){const q=helpQuery.trim().toLocaleLowerCase('sr-Latn');return `<section class="panel help-panel"><div class="page-heading"><div><h1>Kako vam možemo pomoći?</h1><p class="muted">Uputstva za Smart Dnevnik</p></div><button data-go="settings" type="button">Nazad</button></div><input id="helpSearch" type="search" placeholder="Pretražite uputstva…" value="${esc(helpQuery)}"><div class="help-hero"><h2>Prvi koraci</h2><p>Naučite osnovne funkcije kroz 6 koraka.</p><button type="button" class="primary" data-act="startTutorial">Započni tutorijal</button></div><div id="helpResults">${helpArticles(q)}</div><button type="button" data-act="showNews">Šta je novo?</button> <button type="button" data-act="supportSubmit">Prijavi problem</button></section>`;}
function helpArticles(q){return HELP_TOPICS.filter(x=>x.join(' ').toLocaleLowerCase('sr-Latn').includes(q)).map(([title,body])=>`<details class="settings-group"><summary><strong>${esc(title)}</strong><span>›</span></summary><div class="settings-content"><p>${esc(body)}</p></div></details>`).join('')||'<p>Nema rezultata.</p>';}
function showTutorial(){
 if(document.getElementById('smartTutorial'))return;
 const dialog=document.createElement('dialog');dialog.id='smartTutorial';dialog.className='smart-guide no-print';let index=0;
 const steps=[
 ['Dobro došli u Smart Dnevnik','Vaš nalog je spreman. Nema potrebe da unapred unosite firme, investitore ili objekte.','dashboard','Radna površina','Novi dnevnik','Kreirajte prvi dnevnik iz jednog obrasca.'],
 ['Kreirajte prvi dnevnik','Unesite naziv svoje firme, investitora i objekta. Aplikacija ih automatski pamti za sledeći dnevnik.','journals','Novi dnevnik','Sačuvaj dnevnik','Izvođač · Investitor · Objekat'],
 ['Popunite list','U dnevniku izaberite Novi list. Unesite radno vreme, radnike i opis radova. Možete koristiti i diktiranje.','journals','List dnevnika','Novi list','Datum · Radnici · Opis rada'],
 ['Sačuvajte i sinhronizujte','Izmene se čuvaju automatski. Ikonica oblaka pokazuje da li su podaci stigli u bazu.','backup','Sinhronizacija','Sačuvano','Pre promene uređaja proverite stanje oblaka.'],
 ['Pregledajte i štampajte','Otvorite list ili ceo dnevnik. Izaberite PDF ili štampu, a završene dnevnike možete arhivirati.','journals','Pregled dnevnika','PDF / Štampa','Ceo dnevnik ili odabrani listovi'],
 ['Spremni ste za rad','Centar za pomoć i ovaj tutorijal uvek su dostupni u Podešavanjima.','settings','Podešavanja','Centar za pomoć','Uputstva i prijava problema']
 ];
 const draw=()=>{const [title,body,icon,label,button,note]=steps[index];dialog.innerHTML=`<div class="guide-top"><small>UPOZNAVANJE · ${index+1}/${steps.length}</small><button type="button" data-guide="close" aria-label="Zatvori">×</button></div><div class="guide-progress" aria-hidden="true">${steps.map((_,i)=>'<span class="'+(i<=index?'done':'')+'"></span>').join('')}</div><div class="guide-body"><h2>${esc(title)}</h2><p>${esc(body)}</p><div class="guide-demo" aria-label="Ilustracija funkcije"><div class="guide-demo-head">${navIcon(icon)}<strong>${esc(label)}</strong></div><small>${esc(note)}</small><span class="guide-demo-button">${esc(button)} →</span></div></div><div class="guide-actions"><button type="button" data-guide="back" ${index===0?'disabled':''}>Nazad</button><button type="button" data-guide="close">Preskoči</button><button class="primary" type="button" data-guide="next">${index===steps.length-1?'Završi':'Dalje'}</button></div>`;};
 dialog.addEventListener('click',e=>{const action=e.target.closest('[data-guide]')?.dataset.guide;if(action==='back'){index=Math.max(0,index-1);draw();}if(action==='next'){if(index===steps.length-1)dialog.close();else{index++;draw();}}if(action==='close')dialog.close();});
 dialog.addEventListener('close',()=>{dialog.remove();if(!state.settings.tutorialSeen){state.settings.tutorialSeen=true;persist('');}},{once:true});document.body.append(dialog);draw();dialog.showModal();
}
function showNews(){const d=document.createElement('dialog');d.className='smart-guide no-print';d.innerHTML='<h2>Šta je novo u Smart Dnevniku?</h2><p>Centar za pomoć i tutorijal, omiljeni dnevnici, korpa, lična podešavanja, naslovna strana i indikator sinhronizacije.</p><button type="button" class="primary">U redu</button>';d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();document.body.append(d);d.showModal();}
function numberingWarning(journal){
  if(!journal)return '';
  if(numberingChanges(journal).length)return '<div class="notice no-print"><strong>Numeracija listova nije usklađena sa datumima.</strong><p class="muted">Proverite stare odštampane ili potpisane listove pre ispravke.</p><button type="button" data-act="repairNumbering" data-id="'+esc(journal.id)+'">Uskladi numeraciju</button></div>';
  if(journal.autoNumberingRepair)return '<p class="notice no-print">Numeracija je automatski usklađena po datumima. Ranije izvezeni ili odštampani PDF dokumenti nisu promenjeni.</p>';
  return '';
}
// Only repair active journals of non-archived companies. Retain a record
// of changed numbers for comparison with previously printed documentation.
function autoNumberingReplacement(journal){
  const planned=numberedEntries(journal),changed=numberingChanges(journal,planned);
  if(!changed.length)return journal;
  const oldNumbers=new Map(journal.entries.map(e=>[e.id,e.number]));
  const replacement=applyJournalNumbering({...journal},planned);
  replacement.autoNumberingRepair={
    at:new Date().toISOString(),
    changes:changed.map(e=>({id:e.id,date:e.date,from:oldNumbers.get(e.id),to:e.number}))
  };
  return replacement;
}
function planActiveNumbering(data){
  const staged=new Map();
  for(const project of data.projects){
    if(data.companies.find(c=>c.id===project.companyId)?.archived)continue;
    const journals=project.journals.map(j=>j.status==='finished'?j:autoNumberingReplacement(j));
    if(journals.some((j,i)=>j!==project.journals[i]))staged.set(project,journals);
  }
  return staged;
}
function autoRepairActiveNumbering(){
  const changes=planActiveNumbering(state);
  if(!changes.size)return false;
  if(!commitNumbering(changes,state.trash,'Numeracija aktivnih dnevnika je automatski usklađena.'))return false;
  render();
  return true;
}
function confirmRenumbering(count,prefix=''){
  return !count||window.confirm((prefix?prefix+'\n\n':'')+'Promeniće se brojevi listova ('+count+'). Ako su listovi već odštampani, potpisani ili overeni, proverite ih pre nastavka. Nastaviti?');
}
// Stage the complete change (all journals and trash), persist exactly once.
function commitNumbering(changes,trash,message){
  const oldTrash=state.trash,oldUpdatedAt=state.updatedAt;
  const old=Array.from(changes,([p])=>[p,p.journals]);
  for(const [p,journals] of changes)p.journals=journals;
  state.trash=trash;
  if(!persist(message)){
    for(const [p,journals] of old)p.journals=journals;
    state.trash=oldTrash;state.updatedAt=oldUpdatedAt;
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch{}
    setStatus('Izmena nije sačuvana. Pokušajte ponovo.');return false;
  }
  printFrom=printTo='';
  return true;
}
function commitJournalNumbering(project,journal,replacement,trash,message){
  return commitNumbering(new Map([[project,project.journals.map(j=>j.id===journal.id?replacement:j)]]),trash,message);
}
function repairNumbering(id){
  const found=locateJournal(id);
  if(!found||companyReadOnly(projectCompany(found.project)))return;
  const {project,journal}=found,changed=numberingChanges(journal).length;
  if(!changed){setStatus('Numeracija je već ispravna.');return;}
  if(!confirmRenumbering(changed,'Uskladiti numeraciju po datumima?'))return;
  const replacement=applyJournalNumbering({...journal,updatedAt:new Date().toISOString()});
  if(commitJournalNumbering(project,journal,replacement,state.trash,'Numeracija listova je usklađena.'))render();
}
function renderTrash(){
  return `<section class="panel"><div class="page-heading"><div><h1>Korpa</h1><p class="muted">Obrisani dnevnici i listovi. Podaci se ne brišu automatski.</p></div><button type="button" data-go="backup">Nazad</button></div>${state.trash.length?`<div class="actions"><button type="button" data-act="restoreSelectedTrash">Vrati izabrane</button></div>${state.trash.map(t=>`<article class="trash-row"><input style="width:auto;flex:none" type="checkbox" data-trash-select value="${esc(t.id)}" aria-label="Izaberi ${esc(t.kind==='journal'?t.item.title:'list '+t.item.number)}"><div><strong>${esc(t.kind==='journal'?t.item.title:'List br. '+t.item.number)}</strong><small>${esc(t.label||'')}${t.kind==='entry'?' · Datum lista: '+esc(formatDate(t.item.date)):''} · Obrisano: ${esc(t.deletedAt?.slice(0,10)||'')}</small></div><button type="button" data-act="restoreTrash" data-id="${esc(t.id)}">Vrati</button></article>`).join('')}`:'<p class="empty">Korpa je prazna.</p>'}</section>`;
}
function restoreTrash(ids){
  const selected=new Set(Array.isArray(ids)?ids:[ids]),items=state.trash.filter(t=>selected.has(t.id));
  if(!items.length){setStatus('Izaberite listove ili dnevnike za vraćanje.');return false;}
  const staged=new Map(),affected=new Map();
  const fail=message=>{setStatus(message);return false;};
  // Parent journals first, then all sheets, with a single renumber per journal.
  for(const t of [...items].sort((a,b)=>(a.kind==='journal'?0:1)-(b.kind==='journal'?0:1))){
    const p=state.projects.find(x=>x.id===t.projectId);
    if(!p)return fail('Nedostaje objekat. Obratite se administratoru.');
    if(companyReadOnly(projectCompany(p)))return fail('Arhivirana firma je dostupna samo za pregled.');
    if(!staged.has(p))staged.set(p,[...p.journals]);
    const journals=staged.get(p);
    if(t.kind==='journal'){
      if(journals.some(j=>j.id===t.item.id))return fail('Dnevnik već postoji.');
      const j=normalizeJournal(t.item);
      j.lastEntryOrder=Math.max(j.lastEntryOrder,...state.trash.filter(x=>x.kind==='entry'&&x.projectId===p.id&&x.journalId===j.id).map(x=>sheetOrder(x.item)));
      journals.push(j);affected.set(j,[...j.entries]);
    }else{
      const index=journals.findIndex(j=>j.id===t.journalId);
      if(index<0)return fail('Prvo vratite dnevnik iz korpe ili ga izaberite zajedno sa listovima.');
      let j=journals[index];
      if(!affected.has(j)){j={...j,entries:[...j.entries]};journals[index]=j;affected.set(j,[...j.entries]);}
      if(j.entries.some(e=>e.id===t.item.id))return fail('Taj list već postoji. Nijedan podatak nije prepisan.');
      const e=normalizeEntry(t.item);j.entries.push(e);affected.get(j).push(e);
    }
  }
  let changed=0;
  for(const [j,original] of affected){
    const planned=numberedEntries(j);
    changed+=numberingChanges({entries:original},planned).length;
    applyJournalNumbering(j);
    j.updatedAt=new Date().toISOString();
  }
  if(!confirmRenumbering(changed,'Vratiti izabrane podatke u hronološki redosled?'))return false;
  if(!commitNumbering(staged,state.trash.filter(t=>!selected.has(t.id)),'Podaci su vraćeni iz korpe.'))return false;
  render();return true;
}
function favoriteButton(journal){return `<button type="button" class="favorite-button" data-act="favoriteDiary" data-id="${esc(journal.id)}" aria-pressed="${!!journal.favorite}" aria-label="${journal.favorite?'Ukloni iz omiljenih':'Dodaj u omiljene'}" title="Omiljeni dnevnik">${journal.favorite?'★':'☆'}</button>`;}

let settingsPage='';
function settingsIcon(key){
 const icons={profile:'<circle cx="12" cy="7" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',diary:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',pdf:'<path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6z"/>',sync:'<path d="M6 18a5 5 0 1 1 1-10 7 7 0 0 1 13 3 4 4 0 0 1-1 8H7"/><path d="m9 14 2 2 4-4"/>',support:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3l-1 1v1m0 3h.01"/>',appearance:'<path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9Z"/>'};
 return '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(icons[key]||icons.profile)+'</svg>';
}
function renderSettings(){
 const toggle=(key,label,description)=>`<label class="settings-toggle"><span><strong>${label}</strong><small>${description}</small></span><input type="checkbox" role="switch" data-setting="${key}" ${state.settings[key]?'checked':''}></label>`;

 const categories={
 license: ['Moja licenca','Podaci firme, broj firmi i proširenje',renderCompanies()],
 profile: ['Moj profil','Lični podaci i lozinka',`<p><strong>${esc(window.SmartCloud.displayName)}</strong></p><p class="muted">${esc(window.SmartCloud.email||'')}</p><div class="settings-account-actions"><button type="button" data-account="accountProfile">Izmeni ime i prezime</button><button type="button" data-account="accountPassword">Promeni lozinku</button></div>`],
 diary: ['Podešavanja dnevnika','Radni dani i automatski prenos podataka',toggle('skipSaturday','Preskači subotu','Automatski predloženi datumi novih listova.')+toggle('skipSunday','Preskači nedelju','Datum uvek možete ručno promeniti.')+toggle('copyHours','Prenosi radno vreme','Preuzmi smene sa prethodnog lista; inače koristi 08:00–16:00 za prvu smenu.')+toggle('copyStaff','Prenosi broj radnika','Preuzmi radnike i mehanizaciju sa prethodnog lista.')],
 pdf: ['PDF i štampanje','Naslovna strana i boja obrasca',toggle('cover','Naslovna strana celog dnevnika','Samo pri izvozu ili štampi celog dnevnika.')+toggle('monochrome','Crno-bela štampa','Ukloni žutu pozadinu iz tabele radnika.')+'<p class="muted">Za štampanje bez datuma i naziva pregledača isključite Headers and footers u prozoru za štampu.</p>'],
 sync: ['Podaci i sinhronizacija','Status čuvanja i rezervne kopije',`<p id="settingsSyncStatus">${window.SmartCloud.isSynced?'Sve izmene sačuvane u bazi.':'Proverite indikator čuvanja.'}</p><p id="settingsLastSync" class="muted">Poslednja potvrđena sinhronizacija: ${esc(window.SmartCloud.lastSync||'—')}</p><div class="actions"><button type="button" data-act="exportData">Preuzmi rezervnu kopiju</button><button type="button" data-go="copies">Rezervne kopije</button>${window.SmartCloud.profile?.is_admin?'<button type="button" data-account="legacyImport">Prenesi stare lokalne podatke</button>':''}</div>`],
 support: ['Pomoć i podrška','Tutorijal, uputstva i novosti','<div class="actions"><button type="button" data-go="help">Centar za pomoć</button><button type="button" data-act="startTutorial">Započni tutorijal</button><button type="button" data-act="showNews">Šta je novo?</button></div>'],
 appearance: ['Izgled','Prikaz aplikacije',toggle('darkMode','Tamni režim','Menja izgled aplikacije, ne PDF obrasca.')+toggle('cyrillic','Ćirilica','Prikaži aplikaciju i PDF na ćirilici. Isključeno: latinica. Uneti podaci ostaju u originalu.')],
 };
 const name=window.SmartCloud.displayName||'Korisnik';
 const initials=String(name).trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()||'').join('')||'K';
 const item=key=>'<button type="button" class="setting-nav-row" data-act="openSettingsPage" data-key="'+key+'"><span class="setting-nav-icon">'+settingsIcon(key)+'</span><span class="setting-nav-text"><strong>'+categories[key][0]+'</strong><small>'+categories[key][1]+'</small></span><span class="setting-nav-chevron" aria-hidden="true">›</span></button>';
 if(settingsPage&&categories[settingsPage]){
 const [title,desc,content]=categories[settingsPage];
 return '<section class="panel settings-panel settings-refined"><button type="button" class="workspace-back" data-act="openSettingsPage" data-key=""><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7M5 12h14"/></svg>Podešavanja</button><div class="setting-page-heading"><h1>'+title+'</h1><p class="muted">'+desc+'</p></div><div class="setting-detail-content">'+content+'</div>'+(['diary','pdf','appearance'].includes(settingsPage)?'<div class="setting-save-note">'+settingsIcon('sync')+'<small>Podešavanja se automatski čuvaju.</small></div>':'')+'</section>';
 }
 return '<section class="panel settings-panel settings-refined"><div class="setting-page-heading"><h1>Podešavanja</h1><p class="muted">Prilagodite aplikaciju svom načinu rada.</p></div><div class="setting-list"><button type="button" class="setting-nav-row setting-profile-row" data-act="openSettingsPage" data-key="profile"><span class="setting-profile-avatar">'+esc(initials)+'</span><span class="setting-nav-text"><strong>'+esc(name)+'</strong><small>Moj profil · '+(window.SmartCloud.profile?.is_admin?'Administrator':'Korisnik')+'</small></span><span class="setting-nav-chevron" aria-hidden="true">›</span></button></div><div class="setting-section-label">Aplikacija</div><div class="setting-list">'+['license','diary','pdf','appearance','sync'].map(item).join('')+'</div><div class="setting-section-label">Podrška</div><div class="setting-list">'+item('support')+'</div>'+(window.SmartCloud.profile?.is_admin?'<div class="setting-section-label">Administracija</div><div class="setting-list"><button type="button" class="setting-nav-row" data-act="adminNotifications"><span class="setting-nav-icon"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8m-11 12a2 2 0 0 0 4 0"/></svg></span><span class="setting-nav-text"><strong>Obaveštenja</strong><small>Push, broj na ikonici i automatsko osvežavanje</small></span><span class="setting-nav-chevron">›</span></button></div>':'')+'<button type="button" class="settings-logout" data-account="accountLogout">'+navIcon('logout')+' Odjavi se</button></section>';
}

function renderProjects() {
  const company = activeCompany();
  const projects = state.projects.filter(project => !company || project.companyId === company.id);
  const cards = projects.map(project => `<article class="project-block">
    <header class="project-block-head"><div><p class="eyebrow">${esc(projectCompany(project)?.name || 'Firma')}</p><h2>${esc(project.name)}</h2><p class="muted">${esc(projectInvestor(project)?.name || project.investor || 'Investitor nije unet')} · ${esc(project.location || 'Mesto nije uneto')}</p></div><div class="list-actions"><span class="status-badge ${project.status === 'finished' ? 'finished' : ''}">${project.status === 'finished' ? 'Završeno' : 'Aktivno'}</span><button type="button" data-act="addJournal" data-project="${project.id}" class="primary">Novi dnevnik</button><button type="button" data-act="editProject" data-id="${project.id}">Izmeni</button><button type="button" data-act="deleteProject" data-id="${project.id}" class="danger">Obriši</button></div></header>
    <div class="journal-list">${project.journals.length ? `<div class="muted small">${project.journals.length} dnevnik(a) · ${project.journals.reduce((sum, journal) => sum + journal.entries.length, 0)} popunjenih listova</div>${project.journals.map(journal=>renderProjectSignatories(project,journal)).join('')}` : '<div class="muted small">Za ovo gradilište još nema dnevnika.</div>'}</div>
  </article>`).join('');
  return `<section class="panel"><div class="page-heading"><div><p class="eyebrow">${esc(company?.name || 'Organizacija')}</p><h1>Gradilišta</h1><p class="muted">Svako gradilište pripada jednoj firmi i jednom investitoru, a može imati više nezavisnih dnevnika.</p></div><button type="button" class="primary" data-act="addProject">Novo gradilište</button></div>${cards || '<div class="empty">Nema unetih gradilišta za izabranu firmu.</div>'}</section>${projectDraft ? renderProjectForm(projectDraft) : ''}`;
}

function renderProjectSignatories(project,journal){
 const fields=[['responsible','Odgovorni izvođač radova'],['keeper','Vodi dnevnik'],['supervision','Stručni nadzor']];
 return `<details class="project-signatories"><summary><strong>${esc(journal.title)}</strong><span class="muted">${journal.entries.length} listova · ${journal.status==='finished'?'Arhiviran':'Aktivan'}</span><span class="signatories-edit">Izmeni odgovorna lica</span></summary><form class="project-signatories-form" data-journal="${esc(journal.id)}" data-project="${esc(project.id)}"><p class="muted">Izmena se primenjuje na sve postojeće i buduće listove ovog dnevnika, uključujući novi PDF i štampu.</p><div class="grid">${fields.map(([key,label])=>`<label><span>${label}</span><input name="${key}" value="${esc(journal[key]||'')}" autocomplete="off"></label>`).join('')}</div><div class="actions"><button type="submit" class="primary">Sačuvaj na svim listovima</button></div></form></details>`;
}
function journalCard(project, journal) {
  const active = journal.id === state.activeJournalId;
  return `<div class="journal-card ${active ? 'active-journal' : ''}"><div><div class="list-title">${esc(journal.title)} ${active ? '<span class="pill">Aktivan izbor</span>' : ''}</div><div class="list-summary">${esc(project.name)} · ${esc(projectInvestor(project)?.name || project.investor || 'Bez investitora')} · ${esc(journal.trade)}</div><div class="muted small">${journal.entries.length} listova</div></div><div class="list-actions"><span class="status-badge ${journal.status === 'finished' ? 'finished' : ''}">${journal.status === 'finished' ? 'Završen' : 'Aktivan'}</span><button type="button" data-act="openJournal" data-id="${journal.id}">Otvori</button><button type="button" data-act="editJournal" data-id="${journal.id}">Izmeni</button><button type="button" data-act="deleteJournal" data-id="${journal.id}" class="danger">Obriši</button></div></div>`;
}

function renderProjectForm(project) {
  const companyId = project.companyId || state.activeCompanyId || state.companies[0]?.id || '';
  const investors = state.investors.filter(investor => investor.companyId === companyId);
  return `<form id="projectForm" class="panel form-panel" novalidate><div class="page-heading"><div><p class="eyebrow">${project.id ? 'Izmena gradilišta' : 'Novo gradilište'}</p><h2>Podaci gradilišta</h2></div></div><div class="grid">
    <label><span>Firma <b class="required">*</b></span><select id="projectCompany" name="companyId" required>${state.companies.filter(company=>company.id===companyId&&!company.archived).map(company => `<option value="${esc(company.id)}" selected>${esc(company.name)}</option>`).join('')}</select></label>
    <label><span>Investitor <b class="required">*</b></span><select id="projectInvestor" name="investorId" required>${investors.map(investor => `<option value="${investor.id}"${investor.id === project.investorId ? ' selected' : ''}>${esc(investor.name)}</option>`).join('')}</select></label>
    <label><span>Naziv objekta <b class="required">*</b></span><input name="name" required value="${esc(project.name || '')}"></label>
    <label><span>Mesto / lokacija</span><input name="location" value="${esc(project.location || '')}"></label>
    <label><span>Status</span><select name="status"><option value="active"${project.status !== 'finished' ? ' selected' : ''}>Aktivno</option><option value="finished"${project.status === 'finished' ? ' selected' : ''}>Završeno</option></select></label>
  </div>${investors.length ? '' : '<div class="warning">Za izabranu firmu prvo dodajte investitora u meniju „Investitori“.</div>'}<div class="actions"><button type="submit" class="primary"${investors.length ? '' : ' disabled'}>Sačuvaj gradilište</button><button type="button" data-act="cancelForms">Otkaži</button></div></form>`;
}

function entityName(value) {
  return String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('sr-Latn');
}
function findNamed(rows, value) {
  return rows.find(row => entityName(row.name) === entityName(value));
}
function unifiedChoices(values) {
  const company = activeCompany() && !companyReadOnly() ? activeCompany() : null;
  const investors = company ? state.investors.filter(item => item.companyId === company.id) : [];
  const investor = findNamed(investors, values.investorName);
  const projects = company && investor ? state.projects.filter(item => item.companyId === company.id && item.investorId === investor.id) : [];
  return {company, investors, investor, projects, project: findNamed(projects, values.projectName)};
}
function renderJournalForm(draft) {
  if (draft.journal?.id) return renderJournalDetails(draft);
  const project = state.projects.find(item => item.id === draft.projectId && item.companyId===activeCompany()?.id);
  const company = activeCompany();
  const investor = project ? projectInvestor(project) : null;
  const field = (label, name, value = '', list = '', required = false) => `<label><span>${label}${required ? ' *' : ''}</span><input name="${name}" value="${esc(value)}"${list ? ` list="${list}" autocomplete="off"` : ''}${required ? ' required' : ''}></label>`;
  const options = rows => rows.map(item => `<option value="${esc(item.name)}"></option>`).join('');
  const values = {companyName:company?.name || '',investorName:investor?.name || project?.investor || '',projectName:project?.name || ''};
  const choices = unifiedChoices(values);
  const fields = '<div class="grid">' +
    '<label><span>Izvođač *</span><input name="companyName" value="'+esc(values.companyName)+'" readonly required></label>' +
    field('Investitor', 'investorName', values.investorName, 'diaryInvestors', true) +
    field('Adresa investitora', 'investorAddress', investor?.address) +
    field('Mesto investitora', 'investorCity', investor?.city) +
    field('Objekat', 'projectName', values.projectName, 'diaryProjects', true) +
    field('Adresa objekta (mesto izvođenja radova)', 'projectLocation', project?.location) +
    `</div><datalist id="diaryCompanies">${options(state.companies)}</datalist><datalist id="diaryInvestors">${options(choices.investors)}</datalist><datalist id="diaryProjects">${options(choices.projects)}</datalist><p class="muted">Kucajte naziv i izaberite postojeći podatak. Novi nazivi se dodaju tek kada sačuvate dnevnik. Podaci postojećih zapisa ostaju sačuvani.</p><h3>Podaci dnevnika</h3><div class="grid">`;
  return renderJournalDetails(draft)
    .replace('<h2>Posebni podaci dnevnika</h2>', '<h2>Novi dnevnik</h2>')
    .replace('<div class="grid">', fields)
    .replace(/<label><span>Izvođač radova<\/span><input name="contractor"[^>]*><\/label>/, '');
}
function updateUnifiedChoices(form, changed) {
  const set = (name, value) => { form.elements[name].value = value || ''; };
  if (changed === 'companyName') {
    ['investorName','investorAddress','investorCity','projectName','projectLocation'].forEach(name => set(name,''));
  } else if (changed === 'investorName') ['projectName','projectLocation'].forEach(name => set(name,''));
  const choices = unifiedChoices(formObject(form));
  if (changed === 'companyName' || changed === 'investorName') {set('investorAddress',choices.investor?.address);set('investorCity',choices.investor?.city);}
  if (['companyName','investorName','projectName'].includes(changed)) set('projectLocation',choices.project?.location);
  for (const [list, rows] of [['diaryInvestors', choices.investors], ['diaryProjects', choices.projects]]) {
    $(list).innerHTML = rows.map(item => `<option value="${esc(item.name)}"></option>`).join('');
  }
  for (const [record, fields] of [[choices.investor,['investorAddress','investorCity']],[choices.project,['projectLocation']]]) fields.forEach(name => {form.elements[name].readOnly = !!record && !!form.elements[name].value;});
}
function createUnifiedJournal(values) {
  for (const key of ['companyName','investorName','projectName','title']) {
    if (!entityName(values[key])) throw new Error('Popunite izvođača, investitora, objekat i naziv dnevnika.');
  }
  const choices = unifiedChoices(values);
  const company = choices.company;
  if(!company||entityName(values.companyName)!==entityName(company.name))throw new Error('Dnevnik mora pripadati aktivnoj registrovanoj firmi.');
  const investor = choices.investor || normalizeInvestor({id:uid(),companyId:company.id,name:values.investorName.trim(),address:values.investorAddress,city:values.investorCity});
  const project = choices.project || normalizeProject({id:uid(),companyId:company.id,investorId:investor.id,investor:investor.name,name:values.projectName.trim(),location:values.projectLocation,journals:[]});
  if(choices.project&&!project.location)project.location=values.projectLocation||'';
  if(choices.investor){if(!investor.address)investor.address=values.investorAddress||'';if(!investor.city)investor.city=values.investorCity||'';}
  const fields = {};
  for (const key of ['title','trade','keeper','responsible','supervision','designer','start','first','status','note']) fields[key] = values[key];
  const journal = normalizeJournal({...fields,id:uid(),contractor:company.name,contractorAddress:company.address,contractorCity:company.city,investorName:investor.name,investorAddress:investor.address,investorCity:investor.city,entries:[],lastNumber:Math.max(1,Number(values.first)||1)-1});

  if (!choices.investor) state.investors.push(investor);
  if (!choices.project) state.projects.push(project);
  project.journals.push(journal);
  state.activeCompanyId=company.id;state.activeProjectId=project.id;state.activeJournalId=journal.id;
  return journal;
}
function renderJournalDetails(draft) {
  const journal = draft.journal || {};
  const owner=state.projects.find(p=>p.id===draft.projectId), company=projectCompany(owner), investor=projectInvestor(owner);
  return `<form id="journalForm" class="panel form-panel" data-project="${draft.projectId}" novalidate><div class="page-heading"><div><p class="eyebrow">${journal.id ? 'Izmena dnevnika' : 'Novi građevinski dnevnik'}</p><h2>Posebni podaci dnevnika</h2><p class="muted">Ovi podaci mogu biti drugačiji za svaki dnevnik na istom gradilištu.</p></div></div><div class="grid">
    <label><span>Naziv dnevnika <b class="required">*</b></span><input name="title" required value="${esc(journal.title || '')}" placeholder="npr. Dnevnik sprinkler instalacija"></label>
    <label><span>Vrsta radova</span><select name="trade">${TRADE_OPTIONS.map(option => `<option value="${esc(option)}"${option === journal.trade ? ' selected' : ''}>${esc(option)}</option>`).join('')}</select></label>
    <label><span>Izvođač radova</span><input name="contractor" readonly value="${esc(journal.contractor || '')}"></label>${journal.id?`<label><span>Investitor</span><input name="investorName" value="${esc(journal.investorName??investor?.name??owner?.investor??'')}"></label><label><span>Adresa investitora</span><input name="investorAddress" value="${esc(journal.investorAddress??investor?.address??'')}"></label><label><span>Mesto investitora</span><input name="investorCity" value="${esc(journal.investorCity??investor?.city??'')}"></label>`:""}
    <label><span>Vodi dnevnik (ime i prezime)</span><input name="keeper" value="${esc(journal.keeper || '')}"></label>
    <label><span>Odgovorni izvođač radova</span><input name="responsible" value="${esc(journal.responsible || '')}"></label>
    <label><span>Stručni nadzor</span><input name="supervision" value="${esc(journal.supervision || '')}"></label>
    <label><span>Odgovorni projektant</span><input name="designer" value="${esc(journal.designer || '')}"></label>
    <label><span>Početak dnevnika <b class="required">*</b></span><input name="start" type="date" required value="${esc(journal.start || nextBusinessDate(today()))}"></label>
    <label><span>Početni broj strane <b class="required">*</b></span><input name="first" type="number" min="1" required value="${esc(journal.first || 1)}"></label>
    <label><span>Status dnevnika</span><select name="status"><option value="active"${journal.status !== 'finished' ? ' selected' : ''}>Aktivan</option><option value="finished"${journal.status === 'finished' ? ' selected' : ''}>Završen</option></select></label>
    <label class="full"><span>Napomena uz dnevnik</span><textarea name="note">${esc(journal.note || '')}</textarea></label>
  </div><div class="actions"><button type="submit" class="primary">Sačuvaj dnevnik</button><button type="button" data-act="cancelForms">Otkaži</button></div></form>`;
}

function pageIcon(name){
 const paths={cover:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 12h8M8 16h5"/>',chevron:'<path d="m9 18 6-6-6-6"/>',print:'<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6zM17 12h2"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-3m-6 7 6 3"/>',email:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 6 9 7 9-7"/>',plus:'<path d="M12 5v14M5 12h14"/>',more:'<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',edit:'<path d="m15 5 4 4M4 20l4-1L21 6l-4-4L4 15z"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>'};
 return '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||'')+'</svg>';
}
function entryRow(entry) {
 const id=esc(entry.id);
 const items=[['viewEntry','eye','Pregledaj list'],['editEntry','edit','Izmeni list'],['duplicateEntry','copy','Kopiraj list'],['downloadEntry','download','Preuzmi list kao PDF'],['deleteEntry','trash','Obriši list']];
 return `<article class="entry-line"><button type="button" class="entry-open" data-act="viewEntry" data-id="${id}"><span class="entry-number"><small>LIST</small><strong>${esc(entry.number)}</strong></span><span class="entry-date"><strong>${formatDate(entry.date)}</strong><small>${esc(weekday(entry.date))}</small></span><span class="entry-description">${esc(entry.work||'Opis rada nije unet.')}</span></button><details class="entry-menu"><summary aria-label="Opcije lista ${esc(entry.number)}" title="Opcije lista">${pageIcon('more')}</summary><div class="entry-menu-items">${items.map(([act,icon,label])=>`<button type="button" data-act="${act}" data-id="${id}" class="${act==='deleteEntry'?'entry-delete':''}">${pageIcon(icon)}<span>${label}</span></button>`).join('')}</div></details></article>`;
}

const exportLabels={print:'Štampaj',download:'Preuzmi PDF',share:'Podeli PDF',email:'Pošalji e-mailom'};
function entryExportButtons(enabled){
 return Object.entries(exportLabels).map(([mode,label])=>`<button type="button" data-act="chooseExport" data-mode="${mode}"${enabled?'':' disabled'} title="${label}" aria-label="${label}">${pageIcon(mode)}<span>${label}</span></button>`).join('');
}
let previewEntryId=null;
function chooseDiaryExport(journal,mode,singleEntry=null){
 if(!journal?.entries.length||!exportLabels[mode])return;
 document.getElementById('diaryExportDialog')?.remove();
 const entries=orderedEntries(journal), first=entries[0].number,last=entries.at(-1).number;
 const dialog=document.createElement('dialog');dialog.id='diaryExportDialog';dialog.className='no-print';
 dialog.style.cssText='width:min(440px,calc(100% - 32px));max-height:90vh;padding:24px;border:1px solid #ddd;border-radius:14px;background:white;color:#171717;box-shadow:0 16px 70px #0003;';
 dialog.innerHTML=`<h2>${exportLabels[mode]}</h2><p class="muted">Izaberite listove dnevnika.</p><div style="display:grid;gap:16px;margin:20px 0">${singleEntry?`<label style="display:flex;align-items:center;gap:8px"><input style="width:auto" type="radio" name="exportScope" value="single" checked> Samo ovaj list (br. ${esc(singleEntry.number)})</label>`:""}<label style="display:flex;align-items:center;gap:8px"><input style="width:auto" type="radio" name="exportScope" value="all"${singleEntry?"":" checked"}> Ceo dnevnik (${entries.length} listova)</label><label style="display:flex;align-items:center;gap:8px"><input style="width:auto" type="radio" name="exportScope" value="range"> Od strane – do strane</label><div class="range-row" id="exportRangeFields" hidden><label><span>Od strane</span><input id="exportFirst" type="number" min="${first}" max="${last}" value="${first}"></label><label><span>Do strane</span><input id="exportLast" type="number" min="${first}" max="${last}" value="${last}"></label></div></div><div class="actions"><button type="button" class="primary" data-act="confirmExport" data-mode="${mode}" data-id="${esc(journal.id)}">${exportLabels[mode]}</button><button type="button" data-act="cancelExport">Otkaži</button></div>`;
 if(singleEntry)dialog.dataset.entryId=singleEntry.id;
 document.body.append(dialog);
 dialog.addEventListener('change',()=>{const range=dialog.querySelector('[name="exportScope"]:checked').value==='range';dialog.querySelector('#exportRangeFields').hidden=!range;});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.showModal();
}
function renderEntries(project, journal) {
  const query = searchQuery.trim().toLocaleLowerCase('sr-Latn');
  let entries = orderedEntries(journal, sortMode === 'newest');
  if (query) entries = entries.filter(entry => [entry.number, entry.date, entry.work, entry.remarks, entry.machinery].join(' ').toLocaleLowerCase('sr-Latn').includes(query));
  const archived=journal.status==='finished';
  const options=state.projects.filter(p=>p.companyId===project.companyId&&p.journals.length).map(p=>'<optgroup label="'+esc(p.name)+'">'+p.journals.map(j=>'<option value="'+esc(j.id)+'"'+(j.id===journal.id?' selected':'')+'>'+esc(dashInvestor(p,j)+' · '+j.title)+'</option>').join('')+'</optgroup>').join('');
  return `<section class="panel entry-overview entry-compact">
  <div class="entry-compact-top"><button type="button" data-go="${journalReturnTab}" class="entry-back"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7M5 12h14"/></svg> ${journalReturnTab==='dashboard'?'Radna površina':journalReturnTab==='backup'?'Arhiva':journalReturnTab==='projects'?'Objekti':'Moji dnevnici'}</button><details class="entry-menu entry-journal-menu"><summary aria-label="Opcije dnevnika" title="Opcije dnevnika">${pageIcon('more')}</summary><div class="entry-menu-items"><button type="button" data-act="editActiveJournal">${pageIcon('edit')} Podaci dnevnika</button><label class="entry-switch"><span>Promeni dnevnik</span><select id="activeJournalSelect">${options}</select></label><button type="button" data-act="favoriteDiary" data-id="${esc(journal.id)}">${journal.favorite?'★ Ukloni iz omiljenih':'☆ Dodaj u omiljene'}</button><button type="button" data-act="archiveDiary" data-id="${esc(journal.id)}">${archived?'Vrati iz arhive':'Arhiviraj'}</button></div></details></div>
  <div class="entry-heading"><h1>${esc(dashInvestor(project,journal))}</h1><p class="entry-diary-title">${esc(journal.title)}</p><p class="entry-object">${dashIcon('pin')}<span>${esc(project.name)}</span></p><div class="entry-meta"><span class="status-badge ${archived?'finished':''}">${archived?'Arhiviran':'Aktivan'}</span><span class="muted">${journal.entries.length} popunjenih listova</span></div></div>
  ${numberingWarning(journal)}
  <div class="entry-toolbar"><button type="button" class="primary entry-new" data-go="new">${pageIcon("plus")} Novi list</button>${entryExportButtons(journal.entries.length)}</div>
  <button type="button" class="entry-cover-card" data-go="cover"><span class="entry-cover-icon">${pageIcon("cover")}</span><span class="entry-cover-copy"><strong>Naslovna strana</strong><small>Uredi podatke, pregledaj i preuzmi PDF</small></span><span class="entry-cover-arrow">${pageIcon("chevron")}</span></button>
  <div class="entry-compact-search"><label class="entry-search-field">${dashIcon('search')}<input id="entrySearch" aria-label="Pretraga listova" type="search" value="${esc(searchQuery)}" placeholder="Pretraži listove..."></label><label class="entry-sort-field" title="Redosled listova"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M3 12h12M3 18h6m9-3v6m-3-3 3 3 3-3"/></svg><select id="entrySort" aria-label="Redosled listova"><option value="newest"${sortMode==='newest'?' selected':''}>Najnovije prvo</option><option value="oldest"${sortMode==='oldest'?' selected':''}>Najstarije prvo</option></select></label></div>
  <div class="entry-list"><div class="entry-list-title"><h2>${query?'Rezultati pretrage':'Listovi dnevnika'}</h2><span class="muted">${entries.length} / ${journal.entries.length}</span></div>${entries.length?'<div class="entry-table-head"><span>List</span><span>Datum</span><span>Opis rada</span><span></span></div>'+entries.map(entryRow).join(''):'<div class="empty">'+(query?'Nema rezultata pretrage.':'Nema sačuvanih strana.')+'</div>'}</div></section>`;
}
function smallInput(name, value, type = 'text', extra = '') {
  if(type==='time')return `<input name="${name}" type="text" inputmode="numeric" maxlength="5" placeholder="HH:MM" aria-label="Vreme (24 h)" data-time24 data-last-valid="${esc(value||'')}" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" value="${esc(value||'')}">`;
  return `<input name="${name}" type="${type}" value="${esc(value || '')}" ${extra}>`;
}

function entryAccordion(label,content,open=false){
 return `<details class="entry-accordion"${open?' open':''}><summary><span>${label}</span><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></summary><div class="entry-accordion-content">${content}</div></details>`;
}
function entryHasValue(value){return value!=null&&String(value).trim()!=='';}
function renderEntryForm(project, journal) {
  const entry = entryDraft || journal.draft || suggestedEntry(journal);
  [1, 2, 3].forEach(index => {
    if (!entry[`shift${index}Hours`]) entry[`shift${index}Hours`] = calculatedHours(entry[`shift${index}From`], entry[`shift${index}To`]);
  });
  const existing=editingEntryId&&journal.entries.find(e=>e.id===editingEntryId);
  const number=existing&&existing.date===entry.date?existing.number:entryNumberForDate(journal,entry.date,editingEntryId);
  const prior=chronologicalEntries(journal.entries.filter(e=>e.id!==editingEntryId));
  const candidate=existing?{...existing,date:entry.date}:{id:'',date:entry.date,entryOrder:nextEntryOrder(journal)};
  const position=chronologicalEntries([...prior,candidate]).findIndex(e=>e===candidate);
  const previous=prior[position-1]||null;
  const hasExtraHours=[2,3].some(i=>['From','To','Hours'].some(k=>entryHasValue(entry['shift'+i+k])));
  const hasExtraStaff=[2,3].some(i=>[...STAFF_KEYS,'machinery'].some(k=>entryHasValue(entry[staffKey(i,k)])));
  const hasWeather=[1,2,3].some(i=>['Time','Temp','Desc'].some(k=>entryHasValue(entry['weather'+i+k])));
  const hourRows=indices=>`${indices.map(index => `<div class="compact-row"><strong>${['I','II','III'][index-1]}</strong>${smallInput(`shift${index}From`, entry[`shift${index}From`], 'time')}${smallInput(`shift${index}To`, entry[`shift${index}To`], 'time')}${smallInput(`shift${index}Hours`, entry[`shift${index}Hours`], 'number', 'min="0" step="0.5"')}</div>`).join('')}`;
  const staffRows=indices=>`${indices.map(index=>`<div class="shift-staff"><h3>${['I','II','III'][index-1]} smena</h3><div class="grid four staff-grid">${STAFF_KEYS.map((key,i)=>`<label><span>${['Građevinski radnici','Zanatlije / monteri','Tehničko osoblje','Ostali'][i]}</span>${smallInput(staffKey(index,key),entry[staffKey(index,key)],'number','min="0" data-staff="'+index+'"')}</label>`).join('')}<label><span>Ukupno</span><input id="totalWorkers${index}" value="${shiftTotal(entry,index)}" readonly></label><label class="span-three"><span>Mehanizacija / alat</span><input name="${staffKey(index,'machinery')}" value="${esc(entry[staffKey(index,'machinery')]||'')}"></label></div></div>`).join('')}`;
  return `<div class="editor-workspace${previous ? ' has-reference' : ''}"><form id="entryForm" class="panel editor-form" novalidate>
    <div class="page-heading"><div><p class="eyebrow">${esc(project.name)} · ${esc(journal.title)}</p><h1 id="entryNumberHeading">${editingEntryId ? 'Izmena' : 'Nova'} strana br. ${number}</h1><p id="dateHint" class="muted"></p></div><div class="form-heading-actions">${previous ? `<button type="button" class="secondary mobile-reference-button" data-act="togglePrevious">Pogledaj prethodnu stranu ${previous.number}</button>` : ''}${!editingEntryId && previous ? '<button type="button" data-act="fillFromLatest">Popuni iz prethodne strane</button>' : ''}</div></div>
    ${numberingChanges(journal).length?'<p class="warning no-print">Postojeći listovi imaju neusaglašenu numeraciju. Pre prenumerisanja proverite odštampane i potpisane listove.</p>':''}
    <section class="form-section"><h2>Osnovno</h2><div class="grid"><label><span>Datum <b class="required">*</b></span><input name="date" type="date" required value="${esc(entry.date)}"></label><div id="weekendWarning" class="warning" hidden>Izabrani datum je subota ili nedelja. Možete ga sačuvati ako se tog dana radilo.</div></div></section>
    <section class="form-section"><h2>Radno vreme</h2><div class="compact-table"><div class="compact-row compact-head"><span>Smena</span><span>Od</span><span>Do</span><span>Ukupno časova</span></div>${hourRows([1])}</div>${entryAccordion('II i III smena',`<div class="compact-table">${hourRows([2,3])}</div>`,hasExtraHours)}</section>
    <section class="form-section"><h2>Radnici i mehanizacija</h2>${staffRows([1])}${entryAccordion('Radnici i mehanizacija – II i III smena',staffRows([2,3]),hasExtraStaff)}</section>
    <section class="form-section">${entryAccordion('Temperatura i vreme',`<div class="weather-inputs"><div class="weather-input-row weather-head"><span>Vreme merenja</span><span>Temperatura °C</span><span>Vremenske prilike</span></div>${[1,2,3].map(index => `<div class="weather-input-row">${smallInput(`weather${index}Time`, entry[`weather${index}Time`], 'time')}${smallInput(`weather${index}Temp`, entry[`weather${index}Temp`], 'text', 'inputmode="decimal"')}${smallInput(`weather${index}Desc`, entry[`weather${index}Desc`], 'text', 'placeholder="Sunčano, oblačno, kiša…"')}</div>`).join('')}</div>`,hasWeather)}</section>
    <section class="form-section"><h2>Opis rada</h2><div class="entry-work-main"><label><span>Opis rada <b class="required">*</b></span><textarea class="tall" name="work" required placeholder="Šta je rađeno, gde, u kojoj količini i fazi…">${esc(entry.work || '')}</textarea></label></div>${entryAccordion('Primedbe',`<label><span>Primedbe</span><textarea class="tall" name="remarks" placeholder="Nalozi nadzora, zastoji, kontrole, izmene…">${esc(entry.remarks || '')}</textarea></label>`,entryHasValue(entry.remarks))}</section>
    <div class="actions entry-finish-actions"><button type="button" class="primary" data-act="saveAndNew">Nova strana</button><button type="button" data-act="saveAndExit">${editingEntryId?'Sačuvaj izmene':'Pregled dnevnika'}</button><span class="muted">Oba dugmeta automatski čuvaju trenutnu stranu.</span></div>
  </form>${previous ? renderPreviousReference(previous) : ''}</div>`;
}

function renderPreviousReference(entry) {
  return `<aside id="previousReference" class="previous-preview panel no-print"><div class="reference-heading"><div><p class="eyebrow">Podsetnik dok pišete</p><h2>Prethodna strana ${entry.number}</h2><p class="muted">${formatDate(entry.date)} · ${weekday(entry.date)}</p></div><button type="button" class="mobile-only" data-act="closePrevious">Zatvori</button></div><div class="previous-summary"><div class="previous-meta"><span>Radnika: <b>${totalWorkers(entry)}</b></span><span>Mehanizacija: <b>${esc(entry.machinery || '—')}</b></span></div><section><h3>Opis rada</h3><p>${esc(entry.work || '—')}</p></section><section><h3>Primedbe</h3><p>${esc(entry.remarks || '—')}</p></section></div></aside>`;
}

let preparedPdf = null;
let pdfBusy = false;
function pdfButtons(scope, enabled) {
 return ['Preuzmi PDF','Podeli PDF','Pošalji e-mailom'].map((label,i)=>`<button type="button" data-act="exportPdf" data-mode="${['download','share','email'][i]}" data-scope="${scope}"${enabled?'':' disabled'}>${label}</button>`).join('');
}
function savePdfFile(file) {
 const url=URL.createObjectURL(file);const a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}

const zipOptions={zipActive:true,zipArchived:true,zipCover:true};
function renderCopies(){
 const all=allJournals(),active=all.filter(x=>x.journal.status!=='finished').length;
 return '<section class="panel copies-page"><div class="setting-page-heading"><h1>Rezervne kopije</h1><p class="muted">Preuzmite i sačuvajte svoju dokumentaciju.</p></div><article class="copy-card"><div class="copy-heading"><span class="copy-icon">'+dashIcon('archive')+'</span><div><h2>Kompletna PDF arhiva</h2><p class="muted">Izvođač → Investitor → Objekat → PDF dnevnik</p></div></div><div class="copy-options"><label><input id="zipActive" type="checkbox" '+(zipOptions.zipActive?'checked':'')+'> Aktivni dnevnici ('+active+')</label><label><input id="zipArchived" type="checkbox" '+(zipOptions.zipArchived?'checked':'')+'> Arhivirani dnevnici ('+(all.length-active)+')</label><label><input id="zipCover" type="checkbox" '+(zipOptions.zipCover?'checked':'')+'> Naslovne strane</label></div><p class="muted">ZIP sadrži i kompletnu JSON kopiju naloga. Prazan dnevnik dobija naslovnu stranu. Za velike arhive preporučujemo računar.</p><button type="button" class="primary" data-act="exportZip">'+pageIcon('download')+' Preuzmi ZIP arhivu</button></article><article class="copy-card"><div class="copy-heading"><span class="copy-icon">'+navIcon('database')+'</span><div><h2>Rezervna kopija podataka</h2><p class="muted">JSON za ponovno učitavanje i uređivanje u aplikaciji.</p></div></div><button type="button" data-act="exportData">'+pageIcon('download')+' Preuzmi JSON kopiju</button><button type="button" data-act="chooseImport">Uvezi JSON kopiju</button><input id="importFile" type="file" accept=".json,application/json" hidden></article><p class="muted">Kopije čuvajte na sigurnom mestu. PDF i ZIP nisu zaštićeni lozinkom.</p></section>';
}
function archiveName(value,fallback='Bez naziva'){
 let s=String(value||fallback).normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g,'_').trim().replace(/[. ]+$/g,'').slice(0,85).replace(/[. ]+$/g,'');
 if(!s||s==='.'||s==='..')s=fallback;
 if(/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(s))s='_'+s;
 return s;
}
function archivePaths(rows){
 const parents=new Map();
 function allocate(parent,id,label,ext=''){
  if(!parents.has(parent))parents.set(parent,{ids:new Map(),used:new Set()});
  const group=parents.get(parent);
  if(group.ids.has(id))return group.ids.get(id);
  let base=archiveName(label),name=base+ext,n=2;
  while(group.used.has(name.toLocaleLowerCase('sr-Latn')))name=base+' ('+n+++')'+ext;
  group.ids.set(id,name);group.used.add(name.toLocaleLowerCase('sr-Latn'));return name;
 }
 return rows.map(r=>{
  const company=allocate('', 'c:'+r.companyId,r.companyName);
  const investor=company+'/'+allocate(company,'i:'+r.investorId,r.investorName);
  const project=investor+'/'+allocate(investor,'p:'+r.project.id,r.project.name);
  return {...r,path:project+'/'+allocate(project,'j:'+r.journal.id,r.journal.title,'.pdf')};
 });
}
function exportYield(){return new Promise(resolve=>setTimeout(resolve,0));}
function exportProgress(kind,title,subtitle,total=0){
 document.getElementById('exportProgressDialog')?.remove();
 const d=document.createElement('dialog');d.id='exportProgressDialog';d.className='export-progress no-print '+(kind==='zip'?'export-advanced':'export-small');
 let cancelled=false,running=true;
 const steps=['Prikupljanje podataka','Organizovanje fascikli','Generisanje PDF dnevnika','Pakovanje ZIP arhive','Priprema za preuzimanje'];
 d.innerHTML='<div class="export-head"><div class="export-symbol">'+dashIcon(kind==='zip'?'archive':'file')+'</div><div><h2 id="exportTitle">'+esc(title)+'</h2><p class="muted" id="exportSubtitle">'+esc(subtitle)+'</p></div></div><div class="export-meter"><span id="exportPhase">Priprema podataka…</span><strong id="exportPercent">0%</strong></div><progress max="100" value="0" aria-label="Napredak izvoza"></progress>'+(kind==='zip'?'<div class="export-counters"><div><small>Dnevnici</small><strong id="exportJournals">0 / '+total+'</strong></div><div><small>PDF stranice</small><strong id="exportPages">0 / 0</strong></div></div><div class="export-steps">'+steps.map((x,i)=>'<div data-step="'+i+'"><span class="export-step-icon">○</span><span>'+x+'</span></div>').join('')+'</div>':'<p id="exportPages" class="export-counter">Priprema listova…</p>')+'<p class="export-current muted" id="exportCurrent"></p><p class="export-error" role="alert" hidden></p><div class="export-actions"><button type="button" id="exportCancel">Otkaži postupak</button></div><small class="export-note">Ne zatvarajte aplikaciju tokom pripreme.</small>';
 document.body.append(d);d.showModal();
 const cancel=()=>{if(running){cancelled=true;d.querySelector('#exportCancel').disabled=true;d.querySelector('#exportCancel').textContent='Otkazivanje…';}else d.close();};
 d.querySelector('#exportCancel').onclick=cancel;d.addEventListener('cancel',e=>{e.preventDefault();cancel();});
 d.addEventListener('close',()=>{cancelled=true;d.remove();},{once:true});
 const check=()=>{if(cancelled)throw new DOMException('Izvoz je otkazan.','AbortError');};
 const update=({percent=0,phase='',pages='',journals='',current='',step=-1}={})=>{
  check();const pct=Math.max(0,Math.min(100,Math.floor(percent)));
  d.querySelector('progress').value=pct;d.querySelector('#exportPercent').textContent=pct+'%';d.querySelector('#exportPhase').textContent=phase;
  if(pages)d.querySelector('#exportPages').textContent=pages;
  if(journals&&kind==='zip')d.querySelector('#exportJournals').textContent=journals;
  d.querySelector('#exportCurrent').textContent=current;
  d.querySelectorAll('[data-step]').forEach(e=>{const i=Number(e.dataset.step);e.dataset.status=i<step?'done':i===step?'working':'pending';e.querySelector('.export-step-icon').textContent=i<step?'✓':i===step?'◉':'○';});
 };
 const ready=(file,description,mode='download')=>{
  check();update({percent:100,phase:'Spremno',step:5});running=false;
  d.querySelector('#exportTitle').textContent=kind==='zip'?'Rezervna kopija je spremna':'PDF je spreman';
  d.querySelector('#exportSubtitle').textContent=description;
  d.querySelector('.export-symbol').innerHTML='<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/></svg>';d.classList.add('export-ready');
  d.querySelector('#exportCurrent').textContent=file.name;
  d.querySelector('.export-note').textContent=kind==='zip'?'PDF dokumenti i JSON kopija su spremni za čuvanje.':mode==='email'?'Na telefonu izaberite e-mail aplikaciju. Na računaru preuzmite i ručno priložite PDF.':'Dokument je spreman za preuzimanje ili deljenje.';
  const actions=d.querySelector('.export-actions');actions.replaceChildren();
  const add=(label,fn,primary=false)=>{const b=document.createElement('button');b.type='button';b.textContent=label;if(primary)b.className='primary';b.onclick=fn;actions.append(b);};
  let shareable=false;try{shareable=!!navigator.canShare?.({files:[file]});}catch{}
  if(kind!=='zip'&&mode!=='download'&&shareable)add(mode==='email'?'Pošalji e-mailom':'Podeli PDF',()=>{navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError'){const msg=d.querySelector('.export-error');msg.hidden=false;msg.textContent='Deljenje nije uspelo. Preuzmite PDF.';}});},true);
  add(kind==='zip'?'Preuzmi ZIP arhivu':'Preuzmi PDF',()=>savePdfFile(file),mode==='download'||!shareable);
  if(mode==='email'&&!shareable)add('Otvori e-mail bez priloga',()=>{location.href='mailto:?subject='+encodeURIComponent(file.name);});
  add('Zatvori',()=>d.close());
 };
 const fail=e=>{running=false;if(e.name==='AbortError'){d.close();return;}const msg=d.querySelector('.export-error');msg.hidden=false;msg.textContent='Izvoz nije završen: '+e.message;d.querySelector('#exportPhase').textContent='Izvoz prekinut';d.querySelector('#exportCancel').disabled=false;d.querySelector('#exportCancel').textContent='Zatvori';d.querySelector('.export-note').textContent='Originalni dnevnici nisu promenjeni.';};
 return {check,update,ready,fail,isCancelled:()=>cancelled};
}
async function buildDiaryPdf(project,journal,entries,cover,onPage,check){
 const stage=document.createElement('div');stage.style.cssText='position:fixed;left:-12000px;top:0;width:1123px;background:white;pointer-events:none;';document.body.append(stage);
 try{
 const pdf=new window.jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});
 const pages=cover?[null,...entries]:entries;
 if(!pages.length)throw Error('Dnevnik nema listove.');
 for(let i=0;i<pages.length;i++){
  check();stage.innerHTML=pages[i]?journalSheet(project,journal,pages[i]):journalCover(project,journal);
  applyScript(stage);const sheet=stage.firstElementChild;sheet.style.margin='0';
  await document.fonts?.ready;alignJournalRules(stage);
  await Promise.all(Array.from(sheet.querySelectorAll('img')).map(img=>img.decode?.().catch(()=>{})||Promise.resolve()));
  const canvas=await window.html2canvas(sheet,{scale:2,backgroundColor:'#ffffff',logging:false,windowWidth:1400});
  try{check();const height=canvas.height*281.6/canvas.width,scale=Math.min(1,177/height);if(i)pdf.addPage('a4','landscape');pdf.addImage(canvas,'PNG',7.7+281.6*(1-scale)/2,25,281.6*scale,height*scale,undefined,'FAST');}finally{canvas.width=canvas.height=1;}
  onPage(i+1,pages.length);await exportYield();
 }
 check();return pdf.output('blob');
 }finally{stage.remove();}
}
async function exportDiaryPdf(project,journal,scope,mode,explicitRange=null){
 if(pdfBusy||!journal)return;
 const coverOnly=scope==='cover';
 if(!coverOnly&&numberingChanges(journal).length&&!window.confirm('Dnevnik ima neusaglašenu staru numeraciju. Preporučujemo da je proverite u pregledu listova. Izvesti PDF sa postojećim brojevima?'))return;
 const range=scope==='range'?(explicitRange||rangeValues()):null;if(scope==='range'&&!range)return;
 const entries=coverOnly?[]:orderedEntries(journal).filter(e=>!range||(e.number>=range.from&&e.number<=range.to));if(!coverOnly&&!entries.length)return;
 if(!window.html2canvas||!window.jspdf?.jsPDF){alert('PDF biblioteka nije učitana. Osvežite aplikaciju.');return;}
 pdfBusy=true;preparedPdf=null;
 const cover=coverOnly||(scope==='all'&&state.settings.cover),total=entries.length+(cover?1:0);
 let progress;
 try{
 progress=exportProgress('pdf','Priprema PDF dokumenta',journal.title);
 progress.update({percent:0,phase:'Generisanje stranica…',pages:'Obrađeno 0 od '+total+' stranica'});await exportYield();
 const blob=await buildDiaryPdf(project,journal,entries,cover,(n,t)=>progress.update({percent:95*n/t,phase:n===t?'Formiranje PDF-a…':'Generisanje stranica…',pages:'Obrađeno '+n+' od '+t+' stranica'}),progress.check);
 const filename=archiveName(project.name)+' - '+archiveName(journal.title)+' - '+(coverOnly?'Naslovna strana':entries[0].number+'-'+entries.at(-1).number)+'.pdf';
 const file=new File([blob],filename,{type:'application/pdf'});
 progress.ready(file,coverOnly?'Naslovna strana (1 A4 list)':entries.length+' listova'+(cover?' + naslovna strana':''),mode);
 }catch(e){if(progress)progress.fail(e);else alert(e.message);}finally{pdfBusy=false;}
}
async function exportZipArchive(){
 if(pdfBusy)return;
 if(!window.JSZip||!window.html2canvas||!window.jspdf?.jsPDF){alert('Biblioteke za izvoz nisu učitane. Osvežite aplikaciju.');return;}
 const active=$('zipActive')?.checked,archived=$('zipArchived')?.checked,includeCover=$('zipCover')?.checked;
 const rows=allJournals().filter(({journal})=>journal.status==='finished'?archived:active).map(({project,journal})=>({project,journal,companyId:project.companyId||'none',companyName:projectCompany(project)?.name||journal.contractor||'Bez izvođača',investorId:project.investorId||'name:'+dashInvestor(project,journal),investorName:projectInvestor(project)?.name||project.investor||dashInvestor(project,journal)}));
 if(!rows.length){alert('Nema dnevnika za izabrane opcije.');return;}
 if(rows.some(r=>numberingChanges(r.journal).length)&&!window.confirm('Neki dnevnici imaju neusaglašenu staru numeraciju. Izvesti ZIP sa postojećim brojevima?'))return;
 pdfBusy=true;let progress;
 try{
 const snapshot=JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2);
 progress=exportProgress('zip','Kreiranje rezervne kopije','Kompletna PDF arhiva',rows.length);
 progress.update({percent:0,phase:'Prikupljanje podataka…',step:0});await exportYield();
 const selected=archivePaths(rows).map(r=>({...r,entries:orderedEntries(r.journal),cover:includeCover||!r.journal.entries.length}));
 selected.sort((a,b)=>a.path.localeCompare(b.path,'sr-Latn'));
 const total=selected.reduce((n,r)=>n+r.entries.length+(r.cover?1:0),0),listCount=selected.reduce((n,r)=>n+r.entries.length,0);
 progress.update({percent:2,phase:'Organizovanje fascikli…',pages:'0 / '+total,step:1});await exportYield();
 const zip=new window.JSZip();zip.file('Rezervna kopija podataka.json',snapshot);
 let done=0,completed=0;
 for(const r of selected){
  progress.check();const current=r.investorName+' · '+r.journal.title;
  progress.update({percent:5+80*done/total,phase:'Generisanje PDF dnevnika…',pages:done+' / '+total,journals:completed+' / '+selected.length,current,step:2});await exportYield();
  const blob=await buildDiaryPdf(r.project,r.journal,r.entries,r.cover,()=>{done++;progress.update({percent:5+80*done/total,phase:'Generisanje PDF dnevnika…',pages:done+' / '+total,journals:completed+' / '+selected.length,current,step:2});},progress.check);
  zip.file(r.path,await blob.arrayBuffer(),{compression:'STORE'});completed++;
 }
 progress.update({percent:85,phase:'Pakovanje ZIP arhive…',pages:done+' / '+total,journals:completed+' / '+selected.length,step:3});await exportYield();
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:3},streamFiles:true},m=>{if(!progress.isCancelled())progress.update({percent:85+14*m.percent/100,phase:'Pakovanje ZIP arhive…',step:3});});
 progress.check();progress.update({percent:99,phase:'Priprema za preuzimanje…',step:4});await exportYield();
 progress.ready(new File([blob],'Smart Dnevnik - '+today()+'.zip',{type:'application/zip'}),selected.length+' dnevnika · '+listCount+' listova · '+(blob.size/1048576).toFixed(1)+' MB');
 }catch(e){if(progress)progress.fail(e);else alert(e.message);}finally{pdfBusy=false;}
}
let sheetZoomCleanup=null;
function setupSheetZoom(){
 sheetZoomCleanup?.();
 const viewport=document.querySelector('.sheet-viewport'),space=viewport?.firstElementChild,sheet=space?.firstElementChild;
 if(!sheet)return;
 let zoom=1,fit=1,pinch=null;
 const apply=()=>{const scale=fit*zoom;sheet.style.transform='scale('+scale+')';space.style.width=(sheet.offsetWidth*scale)+'px';space.style.height=(sheet.offsetHeight*scale)+'px';};
 const mobile=matchMedia('(max-width: 820px), (orientation: landscape) and (max-height: 600px) and (pointer: coarse)');
 let fitMode=mobile.matches;
 const resize=()=>{alignJournalRules(viewport);fit=(fitMode||mobile.matches||viewport.closest('.sheet-fullscreen'))?Math.min(1,viewport.clientWidth/sheet.offsetWidth):1;apply();};
 const observer=new ResizeObserver(resize);observer.observe(viewport);observer.observe(sheet);
 const toolbar=document.querySelector('.sheet-zoom-toolbar');
 toolbar.addEventListener('click',e=>{const mode=e.target.closest('[data-zoom]')?.dataset.zoom;if(!mode)return;zoom=mode==='fit'?1:Math.max(.5,Math.min(5,zoom*(mode==='in'?1.3:1/1.3)));if(mode==='fit')fitMode=true;resize();if(mode==='fit'){viewport.scrollLeft=0;viewport.scrollTop=0;}});
 const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
 const start=e=>{if(e.touches.length===2){pinch={distance:distance(e.touches),zoom};e.preventDefault();}};
 const move=e=>{if(e.touches.length===2&&pinch){e.preventDefault();zoom=Math.max(1,Math.min(5,pinch.zoom*distance(e.touches)/Math.max(1,pinch.distance)));apply();}};
 const end=()=>{pinch=null;};
 viewport.addEventListener('touchstart',start,{passive:false});viewport.addEventListener('touchmove',move,{passive:false});viewport.addEventListener('touchend',end);viewport.addEventListener('touchcancel',end);
 const escapeFullscreen=e=>{if(e.key==='Escape'&&viewport.closest('.sheet-fullscreen')){viewport.closest('.sheet-fullscreen').classList.remove('sheet-fullscreen');resize();}};
 window.addEventListener('resize',resize);document.addEventListener('keydown',escapeFullscreen);
 sheetZoomCleanup=()=>{observer.disconnect();window.removeEventListener('resize',resize);document.removeEventListener('keydown',escapeFullscreen);};
 resize();
}
function renderSingleEntry(project,journal){
 const entry=journal?.entries.find(e=>e.id===previewEntryId);
 if(!entry)return '<section class="panel"><p>List više nije dostupan.</p><button type="button" data-go="entries">Nazad na listove</button></section>';
 const pages=orderedEntries(journal),index=pages.findIndex(e=>e.id===entry.id),previous=pages[index-1],next=pages[index+1];
 const arrow=(direction,page,label)=>`<button type="button" class="sheet-nav-arrow" data-act="viewEntry" data-id="${esc(page?.id||'')}" aria-label="${label}" title="${label}" ${page?'':'disabled'}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${direction==='left'?'m15 18-6-6 6-6':'m9 18 6-6-6-6'}"/></svg></button>`;
 return `<section class="sheet-preview-compact"><div class="panel sheet-preview-controls no-print">
 <div class="entry-compact-top"><button type="button" data-go="entries" class="entry-back"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="m12 19-7-7 7-7M5 12h14"/></svg> Nazad na listove</button><details class="entry-menu"><summary aria-label="Opcije dnevnika">${pageIcon('more')}</summary><div class="entry-menu-items"><button type="button" data-act="editActiveJournal">${pageIcon('edit')} Podaci dnevnika</button><button type="button" data-act="downloadEntry" data-id="${esc(entry.id)}">${pageIcon('download')} Preuzmi PDF</button><button type="button" data-go="dashboard">${dashIcon('layers')} Radna površina</button></div></details></div>
 <div class="sheet-preview-heading"><h1>${esc(dashInvestor(project,journal))}</h1><p>${esc(journal.title)}</p></div>
 <nav class="sheet-page-navigation" aria-label="Listanje dnevnika">${arrow('left',previous,'Prethodni list')}<div><strong>List br. ${esc(entry.number)}</strong><small>${formatDate(entry.date)} · ${esc(weekday(entry.date))}</small><small>${index+1} od ${pages.length} listova</small></div>${arrow('right',next,'Sledeći list')}</nav>
 <div class="sheet-preview-actions"><button type="button" class="primary" data-act="editEntry" data-id="${esc(entry.id)}">${pageIcon('edit')} Izmeni list</button><button type="button" data-act="printSingleOptions" data-id="${esc(entry.id)}">${pageIcon('print')} Štampa</button><button type="button" data-act="toggleSheetFullscreen" aria-label="Ceo ekran" title="Ceo ekran"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg></button></div></div>
 <div class="sheet-fullscreen-top no-print"><strong>List br. ${esc(entry.number)}</strong><button type="button" data-act="toggleSheetFullscreen">✕ Zatvori</button></div>
 <div class="sheet-viewport"><div class="sheet-scale-space">${journalSheet(project,journal,entry)}</div></div>
 <div class="sheet-zoom-toolbar no-print"><button type="button" data-zoom="out" aria-label="Umanji">−</button><button type="button" data-zoom="fit">Prilagodi ekranu</button><button type="button" data-zoom="in" aria-label="Uvećaj">+</button></div></section>`;
}
function renderPrint(project, journal) {
  const sampleMode = showSamplePdf || !journal;
  const currentProject = sampleMode ? SAMPLE_PROJECT : project;
  const currentJournal = sampleMode ? SAMPLE_JOURNAL : journal;
  const allEntries = sampleMode ? [SAMPLE_ENTRY] : orderedEntries(journal);
  const firstNumber = allEntries[0]?.number || 1;
  const lastNumber = allEntries.at(-1)?.number || firstNumber;
  if (!printFrom) printFrom = firstNumber;
  if (!printTo) printTo = lastNumber;
  const selected = sampleMode || printMode === 'all' ? allEntries : allEntries.filter(entry => entry.number >= Number(printFrom) && entry.number <= Number(printTo));
  return `<section class="panel print-controls no-print"><div class="page-heading"><div><p class="eyebrow">${sampleMode ? 'Vizuelni primer prema obrascu' : `${esc(project.name)} · ${esc(journal.title)}`}</p><h1>Štampa građevinskog dnevnika</h1><p class="muted">Svaka sačuvana strana izlazi kao poseban horizontalni A4 list. Možete štampati ceo dnevnik ili samo raspon strana.</p></div></div>
    ${sampleMode ? `<div class="notice"><strong>Ovo je samo primer izgleda.</strong> Ne ulazi u vašu evidenciju.</div><div class="actions"><button type="button" class="primary" data-act="printShown">Štampaj primer</button>${journal ? '<button type="button" data-act="hideSamplePdf">Vrati moj dnevnik</button>' : '<button type="button" data-act="addProject">Dodaj gradilište</button>'}</div>` : `<div class="print-options"><div class="print-option"><h2>Ceo dnevnik</h2><p class="muted">Sve sačuvane strane ovog dnevnika, redom.</p><button type="button" class="primary" data-act="printJournal"${allEntries.length ? '' : ' disabled'}>Štampaj ceo dnevnik</button><div class="actions">${pdfButtons("all",allEntries.length)}</div></div><div class="print-option"><h2>Strane od–do</h2><div class="range-row"><label><span>Od strane</span><input id="printFrom" type="number" min="${firstNumber}" max="${lastNumber}" value="${esc(printFrom)}"></label><label><span>Do strane</span><input id="printTo" type="number" min="${firstNumber}" max="${lastNumber}" value="${esc(printTo)}"></label></div><div class="actions"><button type="button" data-act="previewRange"${allEntries.length ? '' : ' disabled'}>Prikaži raspon</button><button type="button" class="primary" data-act="printRange"${allEntries.length ? '' : ' disabled'}>Štampaj strane od–do</button>${pdfButtons("range",allEntries.length)}</div></div></div><div class="actions"><button type="button" data-act="showSamplePdf">Pogledaj primer obrasca</button><button type="button" data-go="entries">Nazad na strane</button></div>`}
  </section>${selected.length ? `<div class="print-preview-label no-print">Prikazano: ${sampleMode ? 'primer jedne strane' : printMode === 'all' ? `ceo dnevnik (${selected.length} strana)` : `strane ${printFrom}–${printTo} (${selected.length})`}</div>${!sampleMode && printMode === 'all' && state.settings.cover ? journalCover(currentProject,currentJournal) : ''}${selected.map(entry => journalSheet(currentProject, currentJournal, entry)).join('')}` : '<section class="panel no-print"><div class="empty">Nema sačuvanih strana u izabranom rasponu.</div></section>'}`;
}

function weatherRow(entry, index) {
  const time = entry[`weather${index}Time`] || '—';
  const temp = entry[`weather${index}Temp`] !== '' && entry[`weather${index}Temp`] != null ? `${entry[`weather${index}Temp`]}°` : '—';
  const desc = entry[`weather${index}Desc`] || '—';
  return `<div class="weather-line"><span>U ${esc(time)}</span><span>${esc(temp)}</span><span>${esc(desc)}</span></div>`;
}

function shiftRow(entry, index) {
  const label = ['I', 'II', 'III'][index - 1];
  return `<div class="shift-line"><b>${label} smena</b><span>od ${esc(entry[`shift${index}From`] || '—')}</span><span>do ${esc(entry[`shift${index}To`] || '—')}</span><span>${esc(entry[`shift${index}Hours`] || '—')} čas.</span></div>`;
}

function validCoverDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');
  return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
}
function coverDates(journal){
  const dates=(journal.entries||[]).map(e=>e.date).filter(validCoverDate).sort();
  const automaticStart=dates[0]||(validCoverDate(journal.start)?journal.start:'');
  const manualStart=validCoverDate(journal.coverStartDate)?journal.coverStartDate:'';
  return {automaticStart,manualStart,start:manualStart||automaticStart,end:validCoverDate(journal.coverEndDate)?journal.coverEndDate:'',first:dates[0]||'',last:dates.at(-1)||''};
}
function coverValues(project,journal){
  const investor=projectInvestor(project),company=projectCompany(project);
  return {contractor:journal.contractor||company?.name||'',investor:journal.investorName??investor?.name??project.investor??'',responsible:journal.responsible||'',supervision:journal.supervision||'',object:project.name||'',location:project.location||'',trade:journal.trade||journal.title||''};
}
function coverBackButton(target,label){return '<button type="button" class="entry-back" data-go="'+target+'">← '+label+'</button>';}
function renderCoverEditor(project,journal){
  const fields=coverValues(project,journal),dates=coverDates(journal),readOnly=companyReadOnly(projectCompany(project));
  const auto=(label,value)=>`<label class="cover-editor-field"><span>${esc(label)} <small class="muted">Automatski</small></span><input readonly value="${esc(value)}" placeholder="Nije uneto"></label>`;
  const signatory=(label,name,value)=>`<label class="cover-editor-field"><span>${esc(label)} <small class="muted">Podaci dnevnika</small></span><input name="${name}" value="${esc(value)}" placeholder="Ime i prezime" ${readOnly?'readonly':''}></label>`;
  return `<section class="panel form-panel cover-editor"><div class="entry-compact-top">${coverBackButton('entries','Nazad na listove')}</div><div class="page-heading"><div><p class="eyebrow">${esc(project.name)} · ${esc(journal.title)}</p><h1>Naslovna strana</h1><p class="muted">Podaci se preuzimaju iz ovog dnevnika. Dopunite samo ono što nedostaje.</p></div></div>
  <form id="coverForm" data-journal="${esc(journal.id)}" novalidate><div class="grid">
  ${auto('Izvođač',fields.contractor)}${auto('Investitor',fields.investor)}
  ${signatory('Odgovorni izvođač','responsible',fields.responsible)}${signatory('Nadzorni organ','supervision',fields.supervision)}
  ${auto('Objekat',fields.object)}${auto('Mesto',fields.location)}${auto('Vrsta radova',fields.trade)}</div>
  <p class="muted">Odgovorna lica se čuvaju u podacima dnevnika i koriste i na njegovim listovima.</p>
  <div class="cover-dates"><h2>Period radova</h2><div class="grid">
  <div class="cover-date-group"><label><span>Početak radova</span><input name="coverStartDate" type="date" value="${esc(dates.start)}" ${!dates.manualStart||readOnly?'disabled':''}></label>
  <label class="cover-auto-choice"><input type="checkbox" name="coverStartAuto" ${dates.manualStart?'':'checked'} ${readOnly?'disabled':''}><span>Automatski prema prvom listu</span></label><small class="muted">${dates.first?'Datum najranijeg sačuvanog lista.':'Dok nema listova, koristi se početni datum dnevnika.'}</small></div>
  <div class="cover-date-group"><label><span>Završetak radova</span><input name="coverEndDate" type="date" value="${esc(dates.end)}" ${readOnly?'disabled':''}></label>
  <small class="muted">Ostavite prazno dok radovi nisu završeni.</small>${dates.last&&!readOnly?`<button class="cover-date-suggestion" type="button" data-act="coverUseLastDate">Preuzmi datum poslednjeg lista (${esc(formatDate(dates.last))})</button>`:''}</div></div></div>
  ${dates.end&&dates.start&&dates.end<dates.start?'<p class="warning">Proverite datume: završetak je pre početka radova.</p>':''}
  <div class="actions cover-editor-actions">${readOnly?`<button type="button" class="primary" data-go="coverPreview">Pregled naslovne strane</button><button type="button" data-act="coverPdf">${pageIcon('download')} Preuzmi PDF</button>`:`<button type="submit" class="primary" data-cover-action="save">Sačuvaj naslovnu stranu</button><button type="submit" data-cover-action="preview">${pageIcon('eye')} Sačuvaj i pregledaj</button><button type="submit" data-cover-action="pdf">${pageIcon('download')} Sačuvaj i preuzmi PDF</button>`}</div>
  </form></section>`;
}
function coverEdits(journal,values){
  const automatic=!!values.coverStartAuto;
  const start=automatic?'':String(values.coverStartDate||''),end=String(values.coverEndDate||'');
  if(!automatic&&!validCoverDate(start))throw Error('Izaberite ispravan datum početka radova.');
  if(end&&!validCoverDate(end))throw Error('Izaberite ispravan datum završetka radova.');
  const effectiveStart=start||coverDates(journal).automaticStart;
  if(end&&effectiveStart&&end<effectiveStart)throw Error('Završetak radova ne može biti pre početka radova.');
  return {coverStartDate:start,coverEndDate:end,responsible:String(values.responsible||'').trim(),supervision:String(values.supervision||'').trim()};
}
function saveCoverEditor(form){
  const found=locateJournal(form.dataset.journal);
  if(!found||found.journal.id!==activeJournal()?.id||companyReadOnly(projectCompany(found.project))){setStatus('Naslovna strana nije dostupna za izmenu.');return null;}
  const {project,journal}=found;
  let fields;
  try{
    fields=coverEdits(journal,{...formObject(form),coverStartAuto:form.elements.coverStartAuto.checked});
  }catch(error){setStatus(error.message);return null;}
  const signatoriesChanged=['responsible','supervision'].some(key=>fields[key]!==String(journal[key]||''));
  if(signatoriesChanged&&journal.entries.length&&!window.confirm('Promeniti odgovorna lica na naslovnoj strani i svim postojećim i budućim listovima ovog dnevnika?'))return null;
  if(Object.keys(fields).every(key=>String(journal[key]||'')===fields[key]))return journal;
  const replacement={...journal,...fields,updatedAt:new Date().toISOString()};
  if(!commitJournalNumbering(project,journal,replacement,state.trash,'Naslovna strana je sačuvana.'))return null;
  return replacement;
}
function renderCoverPreview(project,journal){
  return `<section class="sheet-preview-compact"><div class="panel sheet-preview-controls no-print"><div class="entry-compact-top">${coverBackButton('cover','Nazad na naslovnu stranu')}</div>
  <div class="sheet-preview-heading"><h1>Naslovna strana</h1><p>${esc(project.name)} · ${esc(journal.title)}</p></div>
  <div class="sheet-preview-actions"><button type="button" class="primary" data-act="coverPdf">${pageIcon('download')} Preuzmi PDF</button><button type="button" data-act="printShown">${pageIcon('print')} Štampaj</button></div></div>
  <div class="sheet-viewport"><div class="sheet-scale-space">${journalCover(project,journal)}</div></div>
  <div class="sheet-zoom-toolbar no-print"><button type="button" data-zoom="out" aria-label="Umanji">−</button><button type="button" data-zoom="fit">Prilagodi ekranu</button><button type="button" data-zoom="in" aria-label="Uvećaj">+</button></div></section>`;
}
function journalCover(project,journal){
 const values=coverValues(project,journal),dates=coverDates(journal);
 const field=(label,value)=>`<div class="cover-field"><b>${esc(label)}</b><span>${esc(value||'')}</span></div>`;
 const sketch=`<svg class="cover-sketch" viewBox="0 0 320 132" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="#999" stroke-width=".65" aria-hidden="true"><g opacity=".8"><path d="M4 101L104 125 242 95 315 119M4 109l96 20 142-30M8 75l89 22 135-38-89-22zM8 75v28m89-6v27m135-65v36M8 49l89 22 135-38-89-22zM8 49v26m89-4v26m135-64v26M8 46l89 22 135-38M23 39v61m23-55v62m25-55v62m26-61v71m28-81v72m27-80v73m27-80v73m27-81v75m26-81v76M13 54l83 21 135-38M13 79l83 21 135-38M18 37v-9m27 14V30m26 19V37m26 18V43m28 3V34m27 5V27m27 5V20m27 5V13"/><path d="M115 116V8l-5-7-5 7v111M105 8h10m-10 9 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10M51 22L110 1 264 25 51 25zM51 25l12-6 12 6 12-6 12 6 12-6 12 6 12-6 12 6 12-6 12 6 12-6 12 6 12-6 12 6 12-6 12 6 12-6 12 6M235 25v21m-3 0q0 6 5 3v-3"/><ellipse cx="54" cy="111" rx="12" ry="15"/><ellipse cx="54" cy="111" rx="9" ry="12"/><path d="M50 96L25 89Q12 90 12 104t13 16l27 6M60 96l22 5"/><ellipse cx="82" cy="117" rx="10" ry="13"/><ellipse cx="82" cy="117" rx="7" ry="10"/><path d="M79 104l-15-5M79 130l-14-5M0 127l25-4m73 5 34-7m15 5 42-10m15 8 40-12"/></g></svg>`;
 return `<article class="journal-sheet original-sheet diary-cover"><div class="cover-frame"><div class="cover-top">${sketch}<img class="cover-brand" src="./smart-dnevnik-logo.png" alt="Smart Dnevnik"><div class="cover-top-rule"></div></div><div class="cover-heading"><h1>GRAĐEVINSKI DNEVNIK</h1><div><i>${esc(values.trade)}</i></div></div><div class="cover-grid">${field('Izvođač',values.contractor)}${field('Investitor',values.investor)}${field('Odgovorni izvođač',values.responsible)}${field('Nadzorni organ',values.supervision)}${field('Objekat',values.object)}${field('Mesto',values.location)}${field('Početak radova',dates.start?formatDate(dates.start):'')}${field('Završetak radova',dates.end?formatDate(dates.end):'')}</div><div class="cover-bottom-rule"></div></div></article>`;
}
// Keep the writing rules aligned with the actual text line boxes, including legacy long sheets.
// Wrap text using the browser's actual font/layout, then render each line with its own rule.
function journalTextRows(cell){
 const value=cell.textContent||'';
 if(!value)return [];
 const node=cell.firstChild;
 if(!node||node.nodeType!==3)return value.split('\n');
 const range=document.createRange(),rows=[];
 const scale=cell.getBoundingClientRect().width/Math.max(1,cell.offsetWidth);
 const tolerance=Math.max(.1,9*scale);
 let line='',top=null,offset=0;
 for(const char of value){
  const start=offset;offset+=char.length;
  if(char==='\n'){rows.push(line);line='';top=null;continue;}
  range.setStart(node,start);range.setEnd(node,offset);
  const rect=range.getClientRects()[0];
  if(rect&&rect.height>0){
   if(top!==null&&Math.abs(rect.top-top)>tolerance){rows.push(line);line='';top=null;}
   if(top===null)top=rect.top;
  }
  line+=char;
 }
 rows.push(line);
 return rows;
}
function alignJournalRules(root=document){
 for(const body of root.querySelectorAll('.original-sheet .original-body')){
  if(body.dataset.rowLayout==='true')continue;
  const work=body.querySelector('.original-work'),remarks=body.querySelector('.original-remarks');
  if(!work||!remarks)continue;
  const workRows=journalTextRows(work),remarkRows=journalTextRows(remarks);
  const count=Math.max(19,workRows.length,remarkRows.length);
  for(const [cell,rows] of [[work,workRows],[remarks,remarkRows]]){
   const fragment=document.createDocumentFragment();
   for(let index=0;index<count;index++){
    const row=document.createElement('div');
    row.className='journal-writing-row';
    row.textContent=rows[index]||'';
    fragment.append(row);
   }
   cell.replaceChildren(fragment);
  }
  body.querySelector('.journal-rules')?.remove();
  body.dataset.rowLayout='true';
 }
}
function journalSheet(project,journal,entry) {
 const investor=projectInvestor(project),company=projectCompany(project);
 const blank=v=>esc(v??'');
 const rules=Array.from({length:19},(_,i)=>'<div class="journal-rule" style="top:'+(i*19)+'px"></div>').join('');
 return `<article class="journal-sheet original-sheet${state.settings.monochrome?' monochrome-sheet':''}">
 <div class="original-frame">
 <div class="original-top"><div class="original-ident"><div>Izvođač: <u>${blank(journal.contractor||company?.name)}</u></div><div>Objekat: <u>${blank(project.name)}</u></div><div>Mesto: <u>${blank(project.location)}</u></div></div>
 <div class="original-investor"><div>Investitor: <u>${blank(journal.investorName??investor?.name??project.investor)}</u></div><div>Adresa: <u>${blank(journal.investorAddress??investor?.address)}</u></div><div>Mesto: <u>${blank(journal.investorCity??investor?.city)}</u></div></div>
 <div class="original-title"><strong>GRAĐEVINSKI DNEVNIK</strong><div>Dan: <u>${blank(weekday(entry.date))}</u> Datum: <u>${blank(formatDate(entry.date))}</u></div></div><div class="original-number">${String(entry.number).padStart(2,'0')}</div></div>
 <div class="original-meta"><div class="original-hours"><div>Radno vreme:</div><div class="original-shifts">${[1,2,3].map(i=>`<div><span>${['I','II','III'][i-1]} Smena od</span><span class="shift-time"><u>${blank(entry['shift'+i+'From'])}</u><span>čas.</span></span><span>do</span><span class="shift-time"><u>${blank(entry['shift'+i+'To'])}</u><span>čas.</span></span><span>ukupno</span><u>${blank(entry['shift'+i+'Hours'])}</u><span>čas.</span></div>`).join('')}</div></div>
 <table class="original-staff"><colgroup><col style="width:13%"><col style="width:8%"><col style="width:8%"><col style="width:9%"><col style="width:8%"><col style="width:16%"><col style="width:38%"></colgroup><thead><tr><th rowspan="2">Smena</th><th colspan="5">Broj radnika</th><th rowspan="2">Mehanizacija</th></tr><tr><th>građ.<br>radn.</th><th>zanat.</th><th>teh.<br>osob.</th><th>ostali</th><th>ukupno</th></tr></thead><tbody>${[1,2,3].map(i=>`<tr><td><b>${['I','II','III'][i-1]}</b></td>${STAFF_KEYS.map(k=>`<td>${blank(entry[staffKey(i,k)])}</td>`).join('')}<td>${shiftTotal(entry,i)}</td><td>${blank(entry[staffKey(i,'machinery')])}</td></tr>`).join('')}</tbody></table>
 <div class="original-weather"><div class="original-weather-label"><span>Temperatura</span><span>Vreme</span></div>${[1,2,3].map(i=>`<div class="original-weather-row"><span>U <u>${blank(entry['weather'+i+'Time'])}</u> čas. <u>${entry['weather'+i+'Temp']!==''&&entry['weather'+i+'Temp']!=null?blank(entry['weather'+i+'Temp'])+'°':''}</u></span><div><u>${blank(entry['weather'+i+'Desc'])}</u><small>${['(sunčano, oblačno, kiša)','(brzina vetra)','(nivo podz. voda)'][i-1]}</small></div></div>`).join('')}</div></div>
 <div class="original-head"><div>O P I S &nbsp; R A D A</div><div>P R I M E D B E</div></div>
 <div class="original-body"><div class="journal-rules" aria-hidden="true">${rules}</div><div class="original-work">${blank(entry.work)}</div><div class="original-remarks">${blank(entry.remarks)}</div></div>
 <div class="original-footer"><div><span>Vodi dnevnik:</span><span class="original-signatory">${blank(journal.keeper)}</span></div><div><span>Izvođač - Rukovodilac radova:</span><span class="original-signatory">${blank(journal.responsible)}</span></div><div><span>Nadzorni organ:</span><span class="original-signatory">${blank(journal.supervision)}</span></div></div></div>
 <div class="original-form-code">Obrazac: KMV-713.28/03</div></article>`;
}

function renderBackup() {
  return '<div class="actions"><button type="button" data-go="trash">Korpa ('+state.trash.length+')</button></div>'+renderJournalBrowser(true) + '<details class="panel"><summary>Rezervne kopije i lokalno čuvanje</summary>' + renderBackupTools() + '</details>';
}
function renderBackupTools() {
  return `<section class="panel"><div class="page-heading"><div><p class="eyebrow">Sigurnost podataka</p><h1>Arhiva i rezervne kopije</h1><p class="muted">Kopija čuva firme, investitore, gradilišta, dnevnike i njihove listove.</p></div></div><div class="backup-grid"><div class="notice"><h2>Rezervna kopija</h2><p class="muted">Izvezite kopiju pre promene telefona ili brisanja podataka pregledača.</p><div class="actions"><button type="button" class="primary" data-act="exportData">Izvezi JSON</button><button type="button" data-act="chooseImport">Uvezi JSON</button><input id="importFile" type="file" accept=".json,application/json" hidden></div></div><div class="notice"><h2>Dodavanje na iPhone</h2><ol class="steps"><li>Otvorite aplikaciju u Safari-ju.</li><li>Pritisnite Deljenje.</li><li>Izaberite „Dodaj na početni ekran“.</li></ol><button type="button" data-act="requestStorage">Zaštiti lokalno čuvanje</button></div><div class="local-notice full"><span class="storage-dot" aria-hidden="true"></span><div><strong>Čuvanje u bazi</strong><p>Sačuvani podaci dostupni su na drugim uređajima nakon prijave. Nesinhronizovane izmene ostaju na ovom uređaju.</p></div></div><div class="notice full"><h2>Brisanje evidencije</h2><button type="button" class="danger" data-act="clearAll">Obriši evidenciju naloga</button></div></div></section>`;
}

function formObject(form) {
 const values=Object.fromEntries(new FormData(form).entries());
 for(const field of form.querySelectorAll('[data-time24]'))if(field.value&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(field.value))values[field.name]=field.dataset.lastValid||'';
 return values;
}

function validateForm(form) {
  if (form.checkValidity()) return true;
  form.reportValidity();
  return false;
}

function updateDateHint() {
  const input = document.querySelector('#entryForm [name="date"]');
  const hint = $('dateHint');
  const warning = $('weekendWarning');
  if (!input || !hint) return;
  hint.textContent = input.value ? `${formatDate(input.value)} · ${weekday(input.value)}. Datum možete ručno promeniti.` : 'Izaberite datum.';
  if (warning) warning.hidden = !isWeekend(input.value);
  const journal=activeJournal(),heading=$('entryNumberHeading');
  if(journal&&heading&&input.value){
    const existing=editingEntryId&&journal.entries.find(e=>e.id===editingEntryId);
    const number=existing&&existing.date===input.value?existing.number:entryNumberForDate(journal,input.value,editingEntryId);
    heading.textContent=(editingEntryId?'Izmena':'Nova')+' strana br. '+number;
  }
}

function updateTotalWorkers() {
 for(const index of [1,2,3]){const inputs=[...document.querySelectorAll('[data-staff="'+index+'"]')];const total=$('totalWorkers'+index);if(total)total.value=inputs.some(x=>x.value!=='')?inputs.reduce((sum,x)=>sum+(Number.parseInt(x.value,10)||0),0):'';}
}

function updateShiftHours(inputName) {
  const match = String(inputName || '').match(/^shift([123])(From|To)$/);
  if (!match) return;
  const index = match[1];
  const from = document.querySelector(`[name="shift${index}From"]`)?.value || '';
  const to = document.querySelector(`[name="shift${index}To"]`)?.value || '';
  const hours = document.querySelector(`[name="shift${index}Hours"]`);
  if (hours) hours.value = calculatedHours(from, to);
}

function notifySavedEntry(number) {
 document.getElementById('entrySavedToast')?.remove();
 const toast=document.createElement('div');toast.id='entrySavedToast';toast.className='entry-saved-toast no-print';toast.setAttribute('role','status');
 const draw=(kind,title,detail)=>{toast.dataset.state=kind;toast.innerHTML='<span class="entry-toast-icon" aria-hidden="true"></span><div><strong></strong><small></small></div><button type="button" aria-label="Zatvori obaveštenje">×</button>';toast.querySelector('.entry-toast-icon').textContent=kind==='saved'?'✓':kind==='pending'?'…':'↻';toast.querySelector('strong').textContent=title;toast.querySelector('small').textContent=detail;toast.querySelector('button').onclick=()=>toast.remove();};
 draw('saving','List br. '+number,'Čuvanje u bazi…');document.body.append(toast);
 const started=Date.now();
 const check=()=>{
  if(!toast.isConnected)return;
  if(window.SmartCloud.isSynced){draw('saved','List br. '+number+' je sačuvan','Uspešno sinhronizovan sa bazom.');setTimeout(()=>toast.remove(),3000);return;}
  if(Date.now()-started>12000){draw('pending','List br. '+number,'Sinhronizacija još nije potvrđena.');setTimeout(()=>toast.remove(),5000);return;}
  setTimeout(check,250);
 };
 check();
}
// Measure using the actual PDF font, column widths and wrapping, not character counts.
function pdfTextLines(value,field){
 if(!value)return 0;
 const sheet=document.createElement('article');sheet.className='journal-sheet original-sheet';
 sheet.style.cssText='position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;margin:0;';
 const body=document.createElement('div');body.className='original-body';body.style.minHeight='0';body.style.alignItems='start';
 const work=document.createElement('div'),remarks=document.createElement('div');work.className='original-work';remarks.className='original-remarks';
 const cell=field==='remarks'?remarks:work;cell.textContent=(state.settings.cyrillic?displayCyrillic(value):String(value));
 const frame=document.createElement('div');frame.className='original-frame';
 body.append(work,remarks);frame.append(body);sheet.append(frame);document.body.append(sheet);
 const lines=journalTextRows(cell).length;sheet.remove();return lines;
}
const pdfAccepted=new WeakMap();
function pdfLineStatus(field, rejected=false){
 const lines=pdfTextLines(field.value,field.name);
 let hint=field.parentElement.querySelector('.pdf-line-status');
 if(!hint){hint=document.createElement('small');hint.className='pdf-line-status';hint.setAttribute('aria-live','polite');field.after(hint);}
 hint.classList.toggle('limit-warning',lines>=17||rejected);
 hint.textContent=rejected?'Tekst nije dodat: nema dovoljno prostora. Sačuvajte list i nastavite na novom.':lines>19?lines+' / 19 linija — '+(editingEntryId?'skratite tekst za pravilan A4 prikaz. Izmene se čuvaju.':'skratite tekst pre završetka lista.'):lines+' / 19 linija · '+(19-lines)+' slobodno'+(lines===19?' — nastavite na novom listu.':lines>=17?' — približavate se kraju lista.':'');
 return lines;
}
function initPdfLineLimits(){
  installDictation();
 document.querySelectorAll('#entryForm textarea[name="work"],#entryForm textarea[name="remarks"]').forEach(field=>{pdfAccepted.set(field,{value:field.value,lines:pdfLineStatus(field)});});
}
function stopDictation(){const current=activeDictation;if(current){activeDictation=null;try{current.recognition.abort();}catch{}current.reset();}}
function installDictation(){
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 for(const field of document.querySelectorAll('#entryForm textarea[name="work"],#entryForm textarea[name="remarks"]')){
 if(field.parentElement.querySelector('.dictation-tools'))continue;
 const tools=document.createElement('div');tools.className='dictation-tools';
 const button=document.createElement('button');button.type='button';button.className='dictation-button';button.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/></svg><span>Diktiraj</span>';button.setAttribute('aria-pressed','false');
 const status=document.createElement('small');status.className='dictation-status';status.setAttribute('role','status');status.textContent='Srpski · glasovni unos';
 tools.append(button,status);field.after(tools);
 button.onclick=()=>{
 if(activeDictation?.field===field){try{activeDictation.recognition.stop();}catch{stopDictation();}return;}
 stopDictation();
 if(!Speech){field.focus();status.textContent='Koristite mikrofon na tastaturi telefona i izaberite srpski jezik ako je dostupan.';return;}
 let recognition;try{recognition=new Speech();}catch{field.focus();status.textContent='Diktiranje nije dostupno. Koristite mikrofon tastature.';return;}
 recognition.lang='sr-RS';recognition.continuous=false;recognition.interimResults=false;recognition.maxAlternatives=1;
 const reset=()=>{button.setAttribute('aria-pressed','false');button.querySelector('span').textContent='Diktiraj';};
 const current={recognition,field,reset};activeDictation=current;
 let outcome='';
 recognition.onstart=()=>{if(activeDictation!==current)return;button.setAttribute('aria-pressed','true');button.querySelector('span').textContent='Zaustavi';status.textContent='Slušam… govorite na srpskom.';};
 recognition.onresult=e=>{
 if(activeDictation!==current||!field.isConnected)return;
 const spoken=Array.from(e.results).filter(x=>x.isFinal).map(x=>x[0].transcript.trim()).join(' ').trim();if(!spoken)return;
 const latin=spoken.replace(/[А-Яа-яЁёЂђЈјЉљЊњЋћЏџ]/g,ch=>({'А':'A','Б':'B','В':'V','Г':'G','Д':'D','Ђ':'Đ','Е':'E','Ж':'Ž','З':'Z','И':'I','Ј':'J','К':'K','Л':'L','Љ':'Lj','М':'M','Н':'N','Њ':'Nj','О':'O','П':'P','Р':'R','С':'S','Т':'T','Ћ':'Ć','У':'U','Ф':'F','Х':'H','Ц':'C','Ч':'Č','Џ':'Dž','Ш':'Š','а':'a','б':'b','в':'v','г':'g','д':'d','ђ':'đ','е':'e','ж':'ž','з':'z','и':'i','ј':'j','к':'k','л':'l','љ':'lj','м':'m','н':'n','њ':'nj','о':'o','п':'p','р':'r','с':'s','т':'t','ћ':'ć','у':'u','ф':'f','х':'h','ц':'c','ч':'č','џ':'dž','ш':'š'})[ch]||ch);
 const old=field.value;const next=old+(old&&!/\s$/.test(old)?' ':'')+latin;
 if(!editingEntryId&&pdfTextLines(next,field.name)>19){outcome='Dostignut je limit od 19 linija. Tekst nije dodat. Nastavite na novom listu.';status.textContent=outcome;return;}
 field.value=next;field.dispatchEvent(new Event('input',{bubbles:true}));outcome=field.value===next?'Tekst je unet. Proverite mere i stručne izraze.':'Tekst nije dodat zbog ograničenja lista.';status.textContent=outcome;
 };
 recognition.onerror=e=>{if(activeDictation!==current)return;outcome=e.error==='not-allowed'?'Mikrofon nije dozvoljen. Proverite dozvole ili koristite diktiranje tastature.':e.error==='language-not-supported'?'Srpski nije podržan u ovom pregledaču. Probajte diktiranje tastature.':'Prepoznavanje govora nije uspelo. Probajte ponovo ili koristite tastaturu.';status.textContent=outcome;};
 recognition.onend=()=>{if(activeDictation!==current)return;activeDictation=null;reset();status.textContent=outcome||'Diktiranje je završeno. Nije prepoznat tekst.';};
 try{recognition.start();status.textContent='Pokretanje mikrofona…';}catch{activeDictation=null;reset();field.focus();status.textContent='Mikrofon nije dostupan. Koristite diktiranje tastature.';}
 };
 }
}
function enforcePdfLineLimit(field,event){
 // Existing sheets must remain freely editable; never restore previous text while correcting them.
 if(editingEntryId){
   pdfAccepted.set(field,{value:field.value,lines:pdfLineStatus(field)});
   return true;
 }

 const previous=pdfAccepted.get(field)||{value:'',lines:0},lines=pdfTextLines(field.value,field.name);
 // Never prevent deletion, cutting or shorter replacements, even on legacy overfull sheets.
 const reducing=event?.inputType?.startsWith('delete')||field.value.length<previous.value.length;
 const correcting=lines<=previous.lines&&field.value.length<=previous.value.length;
 if(lines>19&&!reducing&&!correcting&&field.value!==previous.value){
   const cursor=field.selectionStart;
   field.value=previous.value;
   try{field.setSelectionRange(Math.min(cursor,field.value.length),Math.min(cursor,field.value.length));}catch{}
   pdfLineStatus(field,true);return false;
 }
 pdfAccepted.set(field,{value:field.value,lines});pdfLineStatus(field);return true;
}
function saveEditedEntry(project,journal,values,form,message){
  const existing=journal.entries.find(e=>e.id===editingEntryId);
  if(!existing)return null;
  const replacement={...journal,entries:journal.entries.map(e=>e.id===existing.id?{...e,...values}:e),updatedAt:new Date().toISOString()};
  if(values.date!==existing.date){
    const planned=numberedEntries(replacement);
    if(!confirmRenumbering(numberingChanges(journal,planned).length,'Promeniti datum lista?')){
      form.elements.date.value=existing.date;
      values={...values,date:existing.date};
      replacement.entries=journal.entries.map(e=>e.id===existing.id?{...e,...values}:e);
    }else applyJournalNumbering(replacement);
  }
  if(!commitJournalNumbering(project,journal,replacement,state.trash,message))return null;
  updateDateHint();
  return replacement.entries.find(e=>e.id===existing.id);
}
function saveCurrentEntry(){
  const form=$('entryForm'),project=activeProject(),journal=activeJournal();
  if(!form||!project||!journal)return null;
  if(!form.elements.date.value){form.elements.date.reportValidity();setStatus('Izaberite datum lista.');return null;}
  for(const field of form.querySelectorAll('[data-time24]'))if(!field.checkValidity()){field.closest('details')?.setAttribute('open','');field.reportValidity();field.focus();return null;}
  for(const field of [form.elements.work,form.elements.remarks])if(!editingEntryId&&field&&pdfLineStatus(field)>19){field.closest('details')?.setAttribute('open','');field.focus();setStatus('Tekst prelazi 19 linija. Skratite ga pre završetka lista.');return null;}
  const values=formObject(form);
  if(editingEntryId){
    const saved=saveEditedEntry(project,journal,values,form,'Izmene lista su sačuvane.');
    return saved?{number:saved.number,edited:true}:null;
  }
  const entry=normalizeEntry({...values,id:uid(),number:nextNumber(journal),entryOrder:nextEntryOrder(journal)});
  const replacement=applyJournalNumbering({...journal,draft:null,updatedAt:new Date().toISOString()},[...journal.entries,entry]);
  if(!confirmRenumbering(numberingChanges(journal,replacement.entries).length,'Sačuvati list na odgovarajuće mesto po datumu?'))return null;
  const number=replacement.entries.find(e=>e.id===entry.id).number;
  if(!commitJournalNumbering(project,journal,replacement,state.trash,`Strana ${number} je automatski sačuvana.`))return null;
  return {number,edited:false};
}
function autoSaveEntryDraft(){
  const form=$('entryForm'),project=activeProject(),journal=activeJournal();
  if(!form||!project||!journal)return false;
  const values=formObject(form);
  if(editingEntryId){
    const existing=journal.entries.find(e=>e.id===editingEntryId);
    if(!existing)return false;
    if(!values.date)values.date=existing.date;
    return !!saveEditedEntry(project,journal,values,form,'');
  }
  const replacement={...journal,draft:{...values,number:entryNumberForDate(journal,values.date||journal.start),savedAt:new Date().toISOString()},updatedAt:new Date().toISOString()};
  return commitJournalNumbering(project,journal,replacement,state.trash,'');
}

function scheduleEntryAutosave() {
  window.clearTimeout(autosaveTimer);
  setSaveStatus('saving');
  autosaveTimer = window.setTimeout(() => {
    autosaveTimer = null;
    autoSaveEntryDraft();
  }, 550);
}

function flushEntryAutosave() {
  if (!autosaveTimer) return;
  window.clearTimeout(autosaveTimer);
  autosaveTimer = null;
  autoSaveEntryDraft();
}

function exportData() {
  const payload = JSON.stringify({...state, exportedAt: new Date().toISOString()}, null, 2);
  const url = URL.createObjectURL(new Blob([payload], {type: 'application/json'}));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `Smart-Dnevnik-rezervna-kopija-${today()}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  setStatus('Rezervna kopija je pripremljena.');
}

function validBackupShape(data) {
  return Boolean(data && typeof data === 'object' && (Array.isArray(data.projects) || Array.isArray(data.sites)));
}

function rangeValues() {
  const from = Number.parseInt($('printFrom')?.value ?? printFrom, 10);
  const to = Number.parseInt($('printTo')?.value ?? printTo, 10);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from > to) {
    window.alert('Unesite ispravan raspon strana od manjeg ka većem broju.');
    return null;
  }
  const journal = activeJournal();
  const found = journal?.entries.some(entry => entry.number >= from && entry.number <= to);
  if (!found) {
    window.alert('U tom rasponu nema sačuvanih strana.');
    return null;
  }
  return {from, to};
}

document.addEventListener('click', event => {
  const currentMenu=event.target.closest('.entry-menu');
  document.querySelectorAll('.entry-menu[open]').forEach(menu=>{if(menu!==currentMenu||event.target.closest('.entry-menu-items button'))menu.open=false;});
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.account) {
    document.getElementById(button.dataset.account)?.click();
    return;
  }
  if (button.dataset.go) {
    go(button.dataset.go);
    return;
  }
  const action = button.dataset.act;
  const id = button.dataset.id;
  const project = activeProject();
  const journal = activeJournal();

  if(action==='openCover'){
    const found=locateJournal(id);
    if(!found)return;
    if(['dashboard','journals','backup','projects'].includes(tab))journalReturnTab=tab;
    state.activeCompanyId=found.project.companyId;state.activeProjectId=found.project.id;state.activeJournalId=found.journal.id;
    go('cover');return;
  }
  if(action==='coverPdf'&&project&&journal){void exportDiaryPdf(project,journal,'cover','download');return;}
  if(action==='coverUseLastDate'&&journal&&tab==='cover'&&!companyReadOnly(projectCompany(project))){
    const last=coverDates(journal).last,form=$('coverForm');
    if(last&&form)form.elements.coverEndDate.value=last;
    return;
  }
  if(action==='exportZip'){void exportZipArchive();return;}
  if(action==='adminNotifications'){window.smartOpenNotificationSettings?.();return;}
  if(action==='openSettingsPage'&&tab==='settings'){settingsPage=['license','profile','diary','pdf','sync','support','appearance'].includes(button.dataset.key)?button.dataset.key:'';render();window.scrollTo({top:0,behavior:'instant'});return;}
  if(action==='toggleSheetFullscreen'){const view=document.querySelector('.sheet-preview-compact');if(view){const on=view.classList.toggle('sheet-fullscreen');view.querySelector('.sheet-fullscreen-top button')?.focus({preventScroll:true});if(!on)view.querySelector('.sheet-preview-actions [data-act="toggleSheetFullscreen"]')?.focus({preventScroll:true});window.dispatchEvent(new Event('resize'));}return;}
  if(action==='supportSubmit'){window.smartSupport?.();return;}
  if(action==='startTutorial'){showTutorial();return;}
  if(action==='showNews'){showNews();return;}
  if(action==='restoreTrash'){restoreTrash(id);return;}
  if(action==='restoreSelectedTrash'){restoreTrash(Array.from(document.querySelectorAll('[data-trash-select]:checked'),e=>e.value));return;}
  if(action==='repairNumbering'){repairNumbering(id);return;}
  if(action==='favoriteDiary'){const found=locateJournal(id);if(found&&!companyReadOnly(projectCompany(found.project))){found.journal.favorite=!found.journal.favorite;persist('');render();}return;}
  if(['requestExpand','requestChange','requestSuccessor','requestArchive','licenseHistory'].includes(action)){
    window.smartCompanyRequest?.(action,state.companies.find(c=>c.id===id)||null);return;
  }
  if(companyReadOnly() && !archivedReadActions.includes(action)){setStatus('Arhivirana firma je dostupna samo za pregled.');return;}
  if (action === 'quickNewJournal' || action === 'addJournal') {
    if(!activeCompany()){go('companies');return;}
    go('journals');
    journalDraft = {projectId: action === 'addJournal' ? button.dataset.project : '', journal:{start:nextBusinessDate(today()),first:1,status:'active',trade:TRADE_OPTIONS[0]}};
    render();
    window.setTimeout(() => $('journalForm')?.scrollIntoView({behavior:'smooth'}),40);
    return;
  } else if (action === 'diaryDrill' || action === 'diaryLevel') {
    const browser = journalBrowsers[tab];
    if (!browser) return;
    if (action === 'diaryDrill' && browser.path.length < 3) browser.path.push(button.dataset.key);
    else if (action === 'diaryLevel') browser.path = browser.path.slice(0, Number(button.dataset.depth));
    render();
    return;
  } else if (['continueDiary','diaryPrint','diaryPdf','archiveDiary'].includes(action)) {
    const found = locateJournal(id);
    if (!found) return;
    if (action === 'archiveDiary') {
      const archived = found.journal.status === 'finished';
      const needsRepair=archived&&numberingChanges(found.journal).length>0;
      if(!window.confirm(archived?(needsRepair?'Vratiti dnevnik iz arhive i uskladiti numeraciju po datumima? Proverite ranije overene listove.':'Vratiti dnevnik iz arhive u aktivne dnevnike?'):'Arhivirati dnevnik? Svi listovi ostaju sačuvani.'))return;
      const replacement={...found.journal,status:archived?'active':'finished',updatedAt:new Date().toISOString()};
      const next=needsRepair?autoNumberingReplacement(replacement):replacement;
      if(!commitJournalNumbering(found.project,found.journal,next,state.trash,archived?'Dnevnik je vraćen iz arhive.':'Dnevnik je arhiviran.'))return;
      render();
      return;
    }
    if(!companyReadOnly(projectCompany(found.project)))found.journal.lastUsedAt = new Date().toISOString();
    state.activeProjectId = found.project.id;
    state.activeCompanyId = found.project.companyId;
    state.activeJournalId = found.journal.id;
    persist('');
    if (action === 'continueDiary') go('entries');
    else {
      printMode = 'all'; printFrom = ''; printTo = '';
      go('print');
      if (action === 'diaryPdf') setStatus('Za PDF izaberite „Sačuvaj kao PDF“ u dijalogu štampe.');
      if (action === 'diaryPrint' && found.journal.entries.length) window.setTimeout(() => window.print(), 150);
    }
    return;
  } else if (action === 'addCompany') {
    if(!companyCanAdd()){window.smartCompanyRequest?.('requestExpand',null);return;}
    companyDraft = {};
    render();
    window.setTimeout(() => $('companyForm')?.scrollIntoView({behavior: 'smooth'}), 40);
  } else if (action === 'editCompany') {
    window.smartCompanyRequest?.('requestChange',state.companies.find(c=>c.id===id));return;
  } else if (action === 'activateCompany') {
    if(tab==='new')flushEntryAutosave();
    state.activeCompanyId = id;
    const firstProject = state.projects.find(item => item.companyId === id);
    const firstWithJournal = state.projects.find(item => item.companyId === id && item.journals.length);
    state.activeProjectId = firstWithJournal?.id || firstProject?.id || null;
    state.activeJournalId = firstWithJournal?.journals[0]?.id || null;
    persist('Aktivna firma je promenjena.');
    go('dashboard');
  } else if (action === 'deleteCompany') {
    setStatus('Firmu nije moguće obrisati. Zatražite arhiviranje.');return;
  } else if (action === 'addInvestor') {
    if(!state.companies.length){go('companies');companyDraft={};render();setStatus('Prvo unesite svoju firmu ili kreirajte Novi dnevnik.');return;}
    investorDraft = {companyId: state.activeCompanyId};
    render();
    window.setTimeout(() => $('investorForm')?.scrollIntoView({behavior: 'smooth'}), 40);
  } else if (action === 'editInvestor') {
    investorDraft = {...state.investors.find(investor => investor.id === id)};
    render();
    window.setTimeout(() => $('investorForm')?.scrollIntoView({behavior: 'smooth'}), 40);
  } else if (action === 'deleteInvestor') {
    if (state.projects.some(item => item.investorId === id)) setStatus('Investitora nije moguće obrisati dok ima gradilišta.');
    else if (window.confirm('Obrisati ovog investitora?')) {
      state.investors = state.investors.filter(investor => investor.id !== id);
      persist('Investitor je obrisan.');
      render();
    }
  } else if (action === 'quickNewJournal') {
    const targetProject = (project?.companyId === state.activeCompanyId ? project : null)
      || state.projects.find(item => item.companyId === state.activeCompanyId);
    if (!targetProject) {
      tab = 'projects';
      projectDraft = {companyId: state.activeCompanyId};
      render();
      setStatus('Prvo dodajte gradilište za izabranu firmu.');
      window.setTimeout(() => $('projectForm')?.scrollIntoView({behavior: 'smooth'}), 40);
    } else {
      tab = 'journals';
      journalDraft = {projectId: targetProject.id, journal: {start: nextBusinessDate(today()), first: 1, contractor: projectCompany(targetProject)?.name || '', trade: TRADE_OPTIONS[0], status: 'active'}};
      render();
      window.setTimeout(() => $('journalForm')?.scrollIntoView({behavior: 'smooth'}), 40);
    }
  } else if (action === 'addProject') {
    if(!state.companies.length){go('companies');companyDraft={};render();setStatus('Prvo unesite svoju firmu ili kreirajte Novi dnevnik.');return;}
    showSamplePdf = false;
    tab = 'projects';
    projectDraft = {companyId: state.activeCompanyId, status: 'active'};
    journalDraft = null;
    render();
    window.setTimeout(() => $('projectForm')?.scrollIntoView({behavior: 'smooth'}), 40);
  } else if (action === 'editProject') {
    tab = 'projects';
    projectDraft = {...state.projects.find(item => item.id === id)};
    journalDraft = null;
    render();
    window.setTimeout(() => $('projectForm')?.scrollIntoView({behavior: 'smooth'}), 40);
  } else if (action === 'deleteProject') {
    const target = state.projects.find(item => item.id === id);
    const pages = target?.journals.reduce((sum, item) => sum + item.entries.length, 0) || 0;
    if (target && window.confirm(`Obrisati gradilište „${target.name}“, svih ${target.journals.length} dnevnika i ${pages} strana?`)) {
      state.projects = state.projects.filter(item => item.id !== id);
      const first = state.projects.find(item => item.journals.length);
      state.activeProjectId = first?.id || state.projects[0]?.id || null;
      state.activeJournalId = first?.journals[0]?.id || null;
      persist('Gradilište je obrisano.');
      render();
    }
  } else if (action === 'addJournal') {
    const ownerProject = state.projects.find(item => item.id === button.dataset.project);
    tab = 'journals';
    projectDraft = null;
    journalDraft = {projectId: button.dataset.project, journal: {start: nextBusinessDate(today()), first: 1, contractor: projectCompany(ownerProject)?.name || '', trade: TRADE_OPTIONS[0], status: 'active'}};
    render();
    window.setTimeout(() => $('journalForm')?.scrollIntoView({behavior: 'smooth'}), 40);
  } else if (action === 'editJournal') {
    const found = locateJournal(id);
    if (found) {
      tab = 'journals';
      projectDraft = null;
      journalDraft = {projectId: found.project.id, journal: {...found.journal}};
      render();
      window.setTimeout(() => $('journalForm')?.scrollIntoView({behavior: 'smooth'}), 40);
    }
  } else if (action === 'editActiveJournal' && journal) {
    tab = 'journals';
    journalDraft = {projectId: project.id, journal: {...journal}};
    projectDraft = null;
    render();
    window.setTimeout(() => $('journalForm')?.scrollIntoView({behavior: 'smooth'}), 40);
  } else if (action === 'deleteJournal') {
    const found = locateJournal(id);
    if (found && window.confirm(`Premestiti dnevnik „${found.journal.title}“ i sve listove u korpu?`)) {
      state.trash.push({id:uid(),kind:'journal',projectId:found.project.id,item:found.journal,label:found.project.name,deletedAt:new Date().toISOString()});
      found.project.journals = found.project.journals.filter(item => item.id !== id);
      if (state.activeJournalId === id) {
        const next = state.projects.flatMap(item => item.journals.map(journalItem => ({project: item, journal: journalItem})))[0];
        state.activeProjectId = next?.project.id || found.project.id;
        state.activeJournalId = next?.journal.id || null;
      }
      persist('Građevinski dnevnik je obrisan.');
      render();
    }
  } else if (action === 'openJournal') {
    const found = locateJournal(id);
    if (found) {
      if(!companyReadOnly(projectCompany(found.project)))found.journal.lastUsedAt = new Date().toISOString();
      state.activeProjectId = found.project.id;
      state.activeJournalId = found.journal.id;
      state.activeCompanyId = found.project.companyId;
      persist('Aktivni dnevnik je promenjen.');
      go('entries');
    }
  } else if (action === 'cancelForms') {
    companyDraft = null;
    investorDraft = null;
    projectDraft = null;
    journalDraft = null;
    render();
  } else if (action === 'downloadEntry' && journal) {
    const entry=journal.entries.find(item=>item.id===id);
    if(entry)exportDiaryPdf(project,journal,'range','download',{from:entry.number,to:entry.number});
  } else if (action === 'viewEntry' && journal) {
    const entry = journal.entries.find(item => item.id === id);
    if (entry) { previewEntryId=entry.id; go('preview'); }
  } else if (action === 'editEntry' && journal) {
    editingEntryId = id;
    entryDraft = {...journal.entries.find(item => item.id === id)};
    tab = 'new';
    render();
  } else if (action === 'duplicateEntry' && journal) {
    const source = journal.entries.find(item => item.id === id);
    if (source) {
      editingEntryId = null;
      entryDraft = copyEntry(source);
      tab = 'new';
      render();
      setStatus('Prethodna strana je kopirana. Proverite datum i podatke.');
    }
  } else if (action === 'deleteEntry' && journal) {
    const entry = journal.entries.find(item => item.id === id);
    if(entry){
      const replacement=applyJournalNumbering({...journal,updatedAt:new Date().toISOString()},journal.entries.filter(e=>e.id!==id));
      const changed=numberingChanges(journal,replacement.entries).length;
      const prompt=`Premestiti list ${entry.number} u korpu? List može biti vraćen na svoje mesto po datumu.`;
      if(changed?!confirmRenumbering(changed,prompt):!window.confirm(prompt))return;
      const trash=[...state.trash,{id:uid(),kind:'entry',projectId:project.id,journalId:journal.id,item:{...entry},label:journal.title,deletedAt:new Date().toISOString()}];
      if(commitJournalNumbering(project,journal,replacement,trash,'Strana dnevnika je obrisana.'))render();
    }
  } else if (action === 'fillFromLatest' && journal) {
    const source = orderedEntries(journal).at(-1);
    if (source) {
      entryDraft = copyEntry(source);
      render();
      setStatus('Podaci su kopirani iz prethodne strane.');
    }
  } else if (action === 'saveAndNew' && journal) {
    flushEntryAutosave();
    const saved = saveCurrentEntry();
    if (saved) {
      editingEntryId = null;
      entryDraft = null;
      tab = 'new';
      render();
      setStatus(`Otvorena je nova strana ${nextNumber(activeJournal())}.`);
      notifySavedEntry(saved.number);
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  } else if (action === 'saveAndExit' && journal) {
    flushEntryAutosave();
    const saved = saveCurrentEntry();
    if (saved) {
      go('entries');
      notifySavedEntry(saved.number);
    }
  } else if (action === 'togglePrevious') {
    document.querySelector('.editor-workspace')?.classList.add('reference-open');
    window.setTimeout(() => $('previousReference')?.scrollIntoView({behavior: 'smooth'}), 30);
  } else if (action === 'closePrevious') {
    document.querySelector('.editor-workspace')?.classList.remove('reference-open');
    window.setTimeout(() => $('entryForm')?.scrollIntoView({behavior: 'smooth'}), 30);
  } else if (action === 'showSamplePdf') {
    showSamplePdf = true;
    tab = 'print';
    render();
  } else if (action === 'hideSamplePdf') {
    showSamplePdf = false;
    printMode = 'all';
    render();
  } else if (action === 'printSingleOptions' && journal) {
    const entry=journal.entries.find(e=>e.id===id);
    if(entry)chooseDiaryExport(journal,'print',entry);
  } else if (action === 'chooseExport') {
    chooseDiaryExport(journal,button.dataset.mode);
  } else if (action === 'cancelExport') {
    document.getElementById('diaryExportDialog')?.close();
  } else if (action === 'confirmExport') {
    const dialog=document.getElementById('diaryExportDialog');
    if(!dialog||!journal||journal.id!==id){dialog?.close();return;}
    const mode=button.dataset.mode;let scope=dialog.querySelector('[name="exportScope"]:checked').value;
    let range=null;
    if(scope==='range'){
      const from=dialog.querySelector('#exportFirst').valueAsNumber,to=dialog.querySelector('#exportLast').valueAsNumber;
      const pages=orderedEntries(journal);
      if(!Number.isInteger(from)||!Number.isInteger(to)||from>to||from<pages[0].number||to>pages.at(-1).number||!pages.some(e=>e.number>=from&&e.number<=to)){window.alert('Unesite ispravan raspon sačuvanih listova.');return;}
      range={from,to};
    }
    if(scope==='single'){
      const entry=journal.entries.find(e=>e.id===dialog.dataset.entryId);
      if(!entry){dialog.close();return;}
      dialog.close();window.print();return;
    }
    dialog.close();
    if(mode==='print'){
      const restore=tab==='preview';
      printMode=scope;printFrom=range?.from||'';printTo=range?.to||'';go('print');
      if(restore)window.addEventListener('afterprint',()=>{if(tab==='print')go('preview');},{once:true});
      window.print();
    }else exportDiaryPdf(project,journal,scope,mode,range);
  } else if (action === 'exportPdf') {
    exportDiaryPdf(project,journal,button.dataset.scope,button.dataset.mode);
  } else if (action === 'shareReadyPdf' && preparedPdf) {
    if(navigator.canShare?.({files:[preparedPdf]}))navigator.share({files:[preparedPdf]}).catch(e=>{if(e.name!=='AbortError')setStatus('Deljenje nije uspelo. Preuzmite PDF.');});
  } else if (action === 'downloadReadyPdf' && preparedPdf) {
    savePdfFile(preparedPdf);
  } else if (action === 'openPdfMail' && preparedPdf) {
    window.location.href='mailto:?subject='+encodeURIComponent(preparedPdf.name)+'&body='+encodeURIComponent('Poštovani,\n\nU prilogu je građevinski dnevnik.\n\nSrdačan pozdrav');
  } else if (action === 'printShown') {
    window.print();
  } else if (action === 'printJournal') {
    printMode = 'all';
    render();
    window.setTimeout(() => window.print(), 80);
  } else if (action === 'previewRange' || action === 'printRange') {
    const range = rangeValues();
    if (range) {
      printFrom = range.from;
      printTo = range.to;
      printMode = 'range';
      render();
      if (action === 'printRange') window.setTimeout(() => window.print(), 80);
    }
  } else if (action === 'exportData') {
    exportData();
  } else if (action === 'chooseImport') {
    $('importFile')?.click();
  } else if (action === 'requestStorage') {
    if (navigator.storage?.persist) navigator.storage.persist().then(granted => setStatus(granted ? 'Odobreno je trajnije lokalno čuvanje.' : 'Redovno pravite rezervnu kopiju.'));
    else setStatus('Redovno pravite rezervnu kopiju.');
  } else if (action === 'clearAll') {
    if (window.confirm('Obrisati sva gradilišta, sve dnevnike i sve strane iz vašeg naloga i baze?') && window.confirm('Ova radnja se ne može poništiti bez rezervne kopije. Nastaviti?')) {
      if(state.companies.some(c=>c.archived)){setStatus('Arhivirana evidencija ne može se brisati.');return;}
      state = normalizeState({projects: [],companies:state.companies,activeCompanyId:state.activeCompanyId});
      persist('Podaci naloga su obrisani.');
      go('projects');
      setStatus('Evidencija naloga je obrisana; proverite status sinhronizacije.');
    }
  }
});

document.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  if (form.id === 'entryForm') return;
  if(form.id==='coverForm'){
    const saved=saveCoverEditor(form);
    if(!saved)return;
    const action=event.submitter?.dataset.coverAction||'save';
    if(action==='preview')go('coverPreview');
    else if(action==='pdf'){render();void exportDiaryPdf(activeProject(),saved,'cover','download');}
    else render();
    return;
  }
  if(companyReadOnly()&&form.id!=='companyForm'){setStatus('Arhivirana firma je dostupna samo za pregled.');return;}
  if(form.matches('.project-signatories-form')){
   const found=locateJournal(form.dataset.journal);
   if(!found||found.project.id!==form.dataset.project)return;
   const values=formObject(form),keys=['responsible','keeper','supervision'];
   if(!keys.some(k=>String(found.journal[k]||'')!==String(values[k]||'').trim())){setStatus('Nema novih izmena.');return;}
   if(!window.confirm('Promeniti odgovorna lica na svim postojećim i budućim listovima izabranog dnevnika?'))return;
   const previous=Object.fromEntries([...keys,'updatedAt'].map(k=>[k,found.journal[k]]));
   keys.forEach(k=>found.journal[k]=String(values[k]||'').trim());
   found.journal.updatedAt=new Date().toISOString();
   if(!persist('Odgovorna lica su sačuvana lokalno za sve listove dnevnika.')){Object.assign(found.journal,previous);setStatus('Izmena nije sačuvana. Pokušajte ponovo.');return;}
   render();return;
  }

  if (!validateForm(form)) return;

  if (form.id === 'journalForm' && !journalDraft?.journal?.id) {
    try {
      createUnifiedJournal(formObject(form));
      persist('Dnevnik i povezani podaci su sačuvani.');
      go('dashboard');
    } catch (error) {
      setStatus(error.message || 'Dnevnik nije sačuvan.');
    }
    return;
  }

  if (form.id === 'companyForm') {
    const values=Object.fromEntries(Object.entries(formObject(form)).map(([k,v])=>[k,String(v).trim()]));
    if(!companyCanAdd()||!companyNameValid(values)){setStatus('Proverite licencu i obavezne podatke firme.');return;}
    if(state.companies.some(c=>c.pib===values.pib||c.regNumber===values.regNumber)){setStatus('Firma sa ovim PIB-om ili matičnim brojem već postoji.');return;}
    const created=normalizeCompany({...values,id:uid()});
    state.companies.push(created);state.activeCompanyId=created.id;state.activeProjectId=null;state.activeJournalId=null;
    companyDraft=null;
    persist('Podaci firme su sačuvani lokalno. Proverite sinhronizaciju.');
    go('dashboard');return;
  }

  if (form.id === 'investorForm') {
    const values = formObject(form);
    if(!state.companies.some(c=>c.id===values.companyId)){setStatus('Izaberite postojeću firmu.');return;}
    if (investorDraft?.id) {
      delete values.companyId;
      Object.assign(state.investors.find(investor => investor.id === investorDraft.id), values);
      state.projects.filter(project => project.investorId === investorDraft.id).forEach(project => { project.investor = values.name; });
    }
    else state.investors.push(normalizeInvestor({...values, id: uid()}));
    investorDraft = null;
    persist('Podaci investitora su sačuvani.');
    render();
  }

  if (form.id === 'projectForm') {
    const values = formObject(form);
    if(!state.companies.some(c=>c.id===values.companyId)){setStatus('Izaberite postojeću firmu.');return;}
    values.investor = state.investors.find(investor => investor.id === values.investorId)?.name || '';
    if (projectDraft?.id) {
      delete values.companyId;
      Object.assign(state.projects.find(item => item.id === projectDraft.id), values);
      state.activeCompanyId = projectDraft.companyId;
      persist('Podaci gradilišta su ažurirani.');
      projectDraft = null;
      render();
    } else {
      const created = normalizeProject({...values, id: uid(), journals: []});
      state.projects.push(created);
      state.activeCompanyId = created.companyId;
      state.activeProjectId = created.id;
      state.activeJournalId = null;
      persist('Gradilište je sačuvano. Sada dodajte prvi dnevnik.');
      projectDraft = null;
      tab = 'journals';
      journalDraft = {projectId: created.id, journal: {start: nextBusinessDate(today()), first: 1, contractor: projectCompany(created)?.name || '', trade: TRADE_OPTIONS[0], status: 'active'}};
      render();
      window.setTimeout(() => $('journalForm')?.scrollIntoView({behavior: 'smooth'}), 40);
    }
  }

  if (form.id === 'journalForm') {
    const values = formObject(form);
    values.first = Math.max(1, Number.parseInt(values.first, 10) || 1);
    const owner = state.projects.find(item => item.id === form.dataset.project);
    if (!owner) return;
    if (journalDraft?.journal?.id) {
      const existing = owner.journals.find(item => item.id === journalDraft.journal.id);
      delete values.contractor;delete values.contractorAddress;delete values.contractorCity;
      const replacement={...existing,...values,updatedAt:new Date().toISOString()};
      if(Number(values.first)!==Number(existing.first)){
        applyJournalNumbering(replacement);
        if(!confirmRenumbering(numberingChanges(existing,replacement.entries).length,'Promeniti početni broj lista?'))return;
      }
      if(!commitJournalNumbering(owner,existing,replacement,state.trash,'Podaci građevinskog dnevnika su ažurirani.'))return;
      state.activeCompanyId = owner.companyId;
      state.activeProjectId = owner.id;
      state.activeJournalId = existing.id;
    } else {
      const company=projectCompany(owner);if(!company||company.archived){setStatus('Izaberite aktivnu firmu.');return;}
      const created = normalizeJournal({...values, contractor:company.name,contractorAddress:company.address,contractorCity:company.city,id: uid(), entries: [], lastNumber: values.first - 1});
      owner.journals.push(created);
      state.activeCompanyId = owner.companyId;
      state.activeProjectId = owner.id;
      state.activeJournalId = created.id;
      persist('Građevinski dnevnik je sačuvan.');
    }
    go('dashboard');
  }

});

document.addEventListener('change', async event => {
  const target = event.target;
  if(Object.hasOwn(zipOptions,target.id)){zipOptions[target.id]=target.checked;return;}
  if(target.matches('input[data-setting]')&&Object.hasOwn(SETTINGS_DEFAULTS,target.dataset.setting)){const key=target.dataset.setting,old=state.settings[key];state.settings[key]=target.checked;applyAppearance();if(key==='cyrillic')applyScript();if(!persist('Podešavanje je sačuvano lokalno.')){state.settings[key]=old;target.checked=old;applyAppearance();if(key==='cyrillic')applyScript();setStatus('Podešavanje nije sačuvano.');}return;}
  if(target.form?.id==='coverForm'&&target.name==='coverStartAuto'){
    const journal=activeJournal(),input=target.form.elements.coverStartDate;
    if(journal&&input){input.disabled=target.checked; if(target.checked||!input.value)input.value=coverDates(journal).automaticStart;}
    return;
  }
  if (target.id === 'activeCompanySelect') {
    if(tab==='new')flushEntryAutosave();
    state.activeCompanyId = target.value;
    for(const b of Object.values(journalBrowsers)){b.path=[];b.query='';}
    const firstProject = state.projects.find(project => project.companyId === target.value);
    const firstWithJournal = state.projects.find(project => project.companyId === target.value && project.journals.length);
    state.activeProjectId = firstWithJournal?.id || firstProject?.id || null;
    state.activeJournalId = firstWithJournal?.journals[0]?.id || null;
    persist('');
    go('dashboard');
  } else if (target.id === 'activeJournalSelect') {
    const found = locateJournal(target.value);
    if (found) {
      state.activeCompanyId = found.project.companyId;
      state.activeProjectId = found.project.id;
      state.activeJournalId = found.journal.id;
      printFrom = '';
      printTo = '';
      persist('Aktivni dnevnik je promenjen.');
      go('entries');
    }
  } else if (target.id === 'projectCompany') {
    projectDraft = {...formObject(target.form), id: projectDraft?.id || '', companyId: target.value, investorId: ''};
    render();
    window.setTimeout(() => $('projectForm')?.scrollIntoView({behavior: 'smooth'}), 20);
  } else if (target.id === 'entrySort') {
    sortMode = target.value;
    render();
  } else if (target.name === 'date') {
    updateDateHint();
    scheduleEntryAutosave();
  } else if (target.id === 'importFile' && target.files?.[0]) {
    try {
      const parsed = JSON.parse(await target.files[0].text());
      if (!validBackupShape(parsed)) throw new Error('Invalid backup');
      const imported = normalizeState(parsed);
      const identity=c=>JSON.stringify([c.id,c.name,c.address,c.city,c.pib,c.regNumber||'',!!c.archived]);
      if(state.companies.length!==imported.companies.length||state.companies.some(c=>!imported.companies.some(i=>identity(i)===identity(c))))throw Error('Rezervna kopija ne odgovara registrovanim firmama.');
      if (window.confirm(`Uvesti ${imported.projects.length} gradilišta i zameniti trenutne podatke?`)) {
        for(const [p,journals] of planActiveNumbering(imported))p.journals=journals;
        state = imported;
        persist('Rezervna kopija je uspešno uvezena.');
        go(activeJournal() ? 'dashboard' : 'projects');
      }
    } catch (error) {
      window.alert('Datoteka nije ispravna Smart Dnevnik rezervna kopija.');
    } finally {
      target.value = '';
    }
  }
});

document.addEventListener('input', event => {
  const target = event.target;
  if(target.matches('[data-time24]')){
   const digits=target.value.replace(/[^0-9]/g,'').slice(0,4);
   target.value=digits.length>2?digits.slice(0,2)+':'+digits.slice(2):digits;
   const valid=!target.value||/^([01]\d|2[0-3]):[0-5]\d$/.test(target.value);
   target.setCustomValidity(valid?'':'Unesite vreme od 00:00 do 23:59.');
   if(!valid)return;
   target.dataset.lastValid=target.value;
  }
  if(target.matches('#entryForm textarea[name="work"],#entryForm textarea[name="remarks"]')){
   if(editingEntryId){
    // Schedule persistence before layout measurement, so an unexpected measurement error cannot swallow edits.
    scheduleEntryAutosave();
    try{pdfLineStatus(target);}catch(error){console.warn('PDF line count unavailable',error);}
    return;
   }
   if(!enforcePdfLineLimit(target,event))return;
  }
  if (target.closest('#journalForm') && ['companyName','investorName','projectName'].includes(target.name)) {
    updateUnifiedChoices(target.form, target.name);
    return;
  }
  if(target.id==='helpSearch'){helpQuery=target.value;$('helpResults').innerHTML=helpArticles(helpQuery.trim().toLocaleLowerCase('sr-Latn'));return;}
  if (target.id === 'diarySearch') {
    const browser = journalBrowsers[tab];
    if (!browser) return;
    browser.query = target.value;
    $('view').innerHTML = tab === 'backup' ? renderBackup() : renderJournals();
    $('diarySearch')?.focus();
  } else if (target.id === 'dashboardSearch') {
    dashboardSearch = target.value;
    const position = target.selectionStart;
    $('view').innerHTML = renderDashboard();
    const next = $('dashboardSearch');
    next.focus();
    if(position!==null)try{next.setSelectionRange(position, position);}catch{}
  } else if (target.id === 'entrySearch') {
    searchQuery = target.value;
    const position = target.selectionStart;
    $('view').innerHTML = renderEntries(activeProject(), activeJournal());
    const next = $('entrySearch');
    next.focus();
    next.setSelectionRange(position, position);
  } else if (target.matches('[data-staff]')) {
    updateTotalWorkers();
    scheduleEntryAutosave();
  } else if (/^shift[123](From|To)$/.test(target.name || '')) {
    updateShiftHours(target.name);
    scheduleEntryAutosave();
  } else if (target.id === 'printFrom') {
    printFrom = target.value;
  } else if (target.id === 'printTo') {
    printTo = target.value;
  } else if (target.closest('#entryForm')) {
    scheduleEntryAutosave();
  }
});

window.addEventListener('online', () => setStatus('Veza je ponovo dostupna.'));
window.addEventListener('offline', () => setStatus('Aplikacija radi bez interneta. Podaci ostaju na uređaju.'));

const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

window.smartReceive = (data, preserve = false) => {
  const context = {company:state.activeCompanyId,project:state.activeProjectId,journal:state.activeJournalId};
  const scroll = {x:window.scrollX,y:window.scrollY};
  const viewport = document.querySelector('.sheet-viewport');
  const sheetPosition = viewport ? {x:viewport.scrollLeft,y:viewport.scrollTop} : null;
  const oldEntry=tab==='preview'?activeJournal()?.entries.find(e=>e.id===previewEntryId):null;
  const oldView=oldEntry?journalSheet(activeProject(),activeJournal(),oldEntry):null;
  state = normalizeState(data || {projects: []});
  if(!preserve){
    tab='dashboard';journalReturnTab='dashboard';settingsPage='';
    companyDraft=investorDraft=projectDraft=journalDraft=entryDraft=null;
    editingEntryId=null;
    render();return;
  }
  // Selection is local to this browser, not the other device's saved navigation.
  const found=locateJournal(context.journal);
  const project=found?.project||state.projects.find(p=>p.id===context.project);
  state.activeCompanyId=project?.companyId|| (state.companies.some(c=>c.id===context.company)?context.company:null);
  state.activeProjectId=project?.id||null;
  state.activeJournalId=found?.journal.id||null;
  if(['entries','preview','print','cover','coverPreview'].includes(tab)&&!found&&!showSamplePdf){tab='journals';}
  if(tab==='preview'&&!found?.journal.entries.some(e=>e.id===previewEntryId)){tab='entries';}
  // Leave an unchanged sheet untouched, preserving pinch zoom and scroll.
  if(tab==='preview'&&found&&oldView===journalSheet(found.project,found.journal,found.journal.entries.find(e=>e.id===previewEntryId))){renderNavigation();renderContextBar();return;}
  render();
  window.scrollTo({left:scroll.x,top:scroll.y,behavior:'instant'});
  const nextViewport=document.querySelector('.sheet-viewport');
  if(nextViewport&&sheetPosition){nextViewport.scrollLeft=sheetPosition.x;nextViewport.scrollTop=sheetPosition.y;}
};
window.smartAutoNumbering = () => autoRepairActiveNumbering();
window.smartEditing = () => tab === 'new' || !!document.querySelector('#view form, dialog[open], #adminPanel');
window.smartFlush = () => flushEntryAutosave();
window.smartOpenAdmin = () => go('admin');
window.smartRefreshProfile = () => {renderNavigation();if(tab==='dashboard'||tab==='settings')render();};
render();
if(!state.settings.tutorialSeen&&!state.projects.length)setTimeout(()=>{if(tab==='dashboard'&&!state.settings.tutorialSeen)showTutorial();},300);

if (false) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}





/* Print only the physical journal pages, independent of screen layout and zoom. */
function preparePhysicalPrint(){
 const sheets=Array.from(document.querySelectorAll('#view .original-sheet.journal-sheet'));
 if(!sheets.length)return;
 document.getElementById('physicalPrintRoot')?.remove();
 const root=document.createElement('div');root.id='physicalPrintRoot';
 root.style.cssText='display:block;position:absolute;left:-20000px;top:0;width:281.6mm;visibility:hidden;';
 document.body.append(root);
 for(const sheet of sheets){
  const page=document.createElement('div');page.className='physical-print-page';
  const clone=sheet.cloneNode(true);
  clone.style.cssText='position:absolute;top:0;left:0;width:281.6mm;max-width:none;margin:0;transform:none;transform-origin:top left;';
  page.append(clone);root.append(page);
  alignJournalRules(page);
  const pxPerMm=clone.offsetWidth/281.6;
  const height=Math.max(clone.offsetHeight,clone.scrollHeight);
  const scale=Math.min(1,177*pxPerMm/Math.max(1,height));
  clone.style.transform='scale('+scale+')';
  clone.style.left=((281.6*(1-scale))/2)+'mm';
  page.style.height=(height*scale/pxPerMm)+'mm';
 }
 root.removeAttribute('style');
 document.body.classList.add('physical-print-ready');
}
function clearPhysicalPrint(){document.body.classList.remove('physical-print-ready');document.getElementById('physicalPrintRoot')?.remove();}
window.addEventListener('beforeprint',preparePhysicalPrint);
window.addEventListener('afterprint',clearPhysicalPrint);

