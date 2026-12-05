'use strict';

const STORAGE_KEY = 'kst-gradjevinski-dnevnik-v4';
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

let state = loadState();
let tab = activeJournal() ? 'dashboard' : 'projects';
let projectDraft = null;
let journalDraft = null;
let entryDraft = null;
let editingEntryId = null;
let searchQuery = '';
let sortMode = 'newest';
let printMode = 'all';
let printFrom = '';
let printTo = '';
let showSamplePdf = false;
let statusTimer = null;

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
  while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() + 1);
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
    date: /^\d{4}-\d{2}-\d{2}$/.test(entry.date || '') ? entry.date : today(),
    work: String(entry.work || ''),
    remarks: String(entry.remarks || '')
  };
}

function normalizeJournal(journal, index = 0) {
  const entries = Array.isArray(journal.entries) ? journal.entries.map(normalizeEntry) : [];
  const first = Math.max(1, Number.parseInt(journal.first, 10) || 1);
  return {
    ...journal,
    id: String(journal.id || uid()),
    title: String(journal.title || journal.trade || `Građevinski dnevnik ${index + 1}`),
    trade: String(journal.trade || 'Vodovod i kanalizacija'),
    contractor: String(journal.contractor || 'KST'),
    start: /^\d{4}-\d{2}-\d{2}$/.test(journal.start || '') ? journal.start : today(),
    first,
    lastNumber: Math.max(first - 1, Number(journal.lastNumber || 0), ...entries.map(entry => Number(entry.number) || 0)),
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
    journals: Array.isArray(project.journals) ? project.journals.map(normalizeJournal) : []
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
      contractor: oldSite.subcontractor || oldSite.contractor || 'KST',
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
  const projects = (source.projects || []).map(normalizeProject);
  let activeProjectId = projects.some(project => project.id === source.activeProjectId) ? source.activeProjectId : projects[0]?.id || null;
  let project = projects.find(item => item.id === activeProjectId) || null;
  let activeJournalId = project?.journals.some(journal => journal.id === source.activeJournalId) ? source.activeJournalId : project?.journals[0]?.id || null;
  if (!activeJournalId) {
    const withJournal = projects.find(item => item.journals.length);
    if (withJournal) {
      activeProjectId = withJournal.id;
      activeJournalId = withJournal.journals[0].id;
    }
  }
  return {version: 4, projects, activeProjectId, activeJournalId, updatedAt: source.updatedAt || new Date().toISOString()};
}

function loadState() {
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
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    setStatus(message);
    return true;
  } catch (error) {
    window.alert('Čuvanje nije uspelo. Izvezite rezervnu kopiju pre nastavka.');
    return false;
  }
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
  return Math.max(Number(journal.first || 1) - 1, Number(journal.lastNumber || 0), ...journal.entries.map(entry => Number(entry.number) || 0)) + 1;
}

function totalWorkers(entry) {
  return ['constructionWorkers', 'craftWorkers', 'technicalStaff', 'otherWorkers']
    .reduce((sum, key) => sum + (Number.parseInt(entry?.[key], 10) || 0), 0);
}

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
  return {
    date: nextBusinessDate(previous?.date || journal.start || today(), previous ? 1 : 0),
    shift1From: source.shift1From || '08:00', shift1To: source.shift1To || '16:00', shift1Hours: source.shift1Hours || '',
    shift2From: source.shift2From || '', shift2To: source.shift2To || '', shift2Hours: source.shift2Hours || '',
    shift3From: source.shift3From || '', shift3To: source.shift3To || '', shift3Hours: source.shift3Hours || '',
    constructionWorkers: source.constructionWorkers || '', craftWorkers: source.craftWorkers || '',
    technicalStaff: source.technicalStaff || '', otherWorkers: source.otherWorkers || '',
    machinery: source.machinery || '',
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
  copy.date = nextBusinessDate(source.date, 1);
  return copy;
}

function previousEntryFor(journal, number) {
  return orderedEntries(journal).filter(entry => Number(entry.number) < Number(number)).at(-1) || null;
}

function go(nextTab) {
  tab = nextTab;
  projectDraft = null;
  journalDraft = null;
  entryDraft = null;
  editingEntryId = null;
  searchQuery = '';
  if (nextTab !== 'print') showSamplePdf = false;
  render();
  window.scrollTo({top: 0, behavior: 'smooth'});
}

function render() {
  renderNavigation();
  renderContextBar();
  const view = $('view');
  const project = activeProject();
  const journal = activeJournal();
  if (tab === 'dashboard') view.innerHTML = journal ? renderDashboard(project, journal) : renderNoContext();
  else if (tab === 'projects') view.innerHTML = renderProjects();
  else if (tab === 'entries') view.innerHTML = journal ? renderEntries(project, journal) : renderNoContext();
  else if (tab === 'new') view.innerHTML = journal ? renderEntryForm(project, journal) : renderNoContext();
  else if (tab === 'print') view.innerHTML = renderPrint(project, journal);
  else if (tab === 'backup') view.innerHTML = renderBackup();
  updateDateHint();
}

function renderNavigation() {
  const items = [
    ['dashboard', 'Početna'], ['projects', 'Gradilišta i dnevnici'], ['entries', 'Strane dnevnika'],
    ['new', 'Nova strana'], ['print', 'Štampa'], ['backup', 'Arhiva']
  ];
  $('primaryNav').innerHTML = items.map(([key, label]) => `<button type="button" data-go="${key}" class="${tab === key ? 'active' : ''}">${label}</button>`).join('');
}

function renderContextBar() {
  const bar = $('projectBar');
  const journals = state.projects.flatMap(project => project.journals.map(journal => ({project, journal})));
  if (!journals.length) {
    bar.innerHTML = '<div><strong>Nema otvorenog građevinskog dnevnika</strong><div class="muted">Prvo dodajte gradilište, zatim dnevnik za konkretan ugovor i radove.</div></div><button type="button" class="primary" data-act="addProject">Dodaj gradilište</button>';
    return;
  }
  bar.innerHTML = `<label><span>Aktivni građevinski dnevnik</span><select id="activeJournalSelect">${state.projects.filter(project => project.journals.length).map(project => `<optgroup label="${esc(project.name)}">${project.journals.map(journal => `<option value="${journal.id}"${journal.id === state.activeJournalId ? ' selected' : ''}>${esc(journal.title)} · ${esc(journal.trade)}</option>`).join('')}</optgroup>`).join('')}</select></label><button type="button" data-act="editActiveJournal">Podaci dnevnika</button>`;
}

function renderNoContext() {
  return `<section class="panel"><div class="empty"><h2>Dodajte gradilište i građevinski dnevnik</h2><p>Jedno gradilište može imati više dnevnika sa posebnim ugovorom, ponudom, odgovornim izvođačem i nadzorom.</p><div class="actions empty-actions"><button type="button" class="primary" data-act="addProject">Dodaj gradilište</button><button type="button" data-act="showSamplePdf">Pogledaj primer lista</button></div></div></section>`;
}

function renderDashboard(project, journal) {
  const recent = orderedEntries(journal, true).slice(0, 4);
  const journalCount = state.projects.reduce((sum, item) => sum + item.journals.length, 0);
  return `<div class="page-heading">
    <div><p class="eyebrow">${esc(project.name)}</p><h1>${esc(journal.title)}</h1><p class="muted">${esc(project.investor || 'Investitor nije unet')} · ${esc(journal.trade)} · ${esc(journal.contract || 'Ugovor nije unet')}</p></div>
    <button type="button" class="primary" data-go="new">Nova strana dnevnika</button>
  </div>
  <section class="stats-grid">
    <div class="stat-card"><small>Gradilišta</small><strong>${state.projects.length}</strong></div>
    <div class="stat-card"><small>Građevinski dnevnici</small><strong>${journalCount}</strong></div>
    <div class="stat-card"><small>Strane ovog dnevnika</small><strong>${journal.entries.length}</strong></div>
    <div class="stat-card"><small>Sledeća strana</small><strong>${nextNumber(journal)}</strong></div>
  </section>
  <section class="dashboard-grid">
    <div class="panel"><div class="page-heading"><div><h2>Poslednje strane</h2><p class="muted">Evidencija samo iz aktivnog dnevnika.</p></div><button type="button" data-go="entries">Sve strane</button></div>${recent.length ? `<div class="list">${recent.map(entryRow).join('')}</div>` : '<div class="empty">Još nema unetih strana.</div>'}</div>
    <aside class="panel"><h2>Aktivni dnevnik</h2><dl class="summary-list"><div><dt>Radovi</dt><dd>${esc(journal.trade)}</dd></div><div><dt>Ugovor</dt><dd>${esc(journal.contract || '—')}</dd></div><div><dt>Ponuda</dt><dd>${esc(journal.offer || '—')}</dd></div><div><dt>Odgovorni izvođač</dt><dd>${esc(journal.responsible || '—')}</dd></div><div><dt>Nadzor</dt><dd>${esc(journal.supervision || '—')}</dd></div></dl><div class="quick-actions"><button type="button" class="primary" data-go="print">Štampaj dnevnik</button><button type="button" data-act="editActiveJournal">Izmeni podatke dnevnika</button></div></aside>
  </section>`;
}

function renderProjects() {
  const cards = state.projects.map(project => `<article class="project-block">
    <header class="project-block-head"><div><p class="eyebrow">Gradilište</p><h2>${esc(project.name)}</h2><p class="muted">${esc(project.investor || 'Investitor nije unet')} · ${esc(project.location || 'Mesto nije uneto')}</p></div><div class="list-actions"><button type="button" data-act="addJournal" data-project="${project.id}" class="primary">Novi dnevnik</button><button type="button" data-act="editProject" data-id="${project.id}">Izmeni gradilište</button><button type="button" data-act="deleteProject" data-id="${project.id}" class="danger">Obriši</button></div></header>
    <div class="journal-list">${project.journals.length ? project.journals.map(journal => journalCard(project, journal)).join('') : '<div class="empty small-empty">Za ovo gradilište još nema dnevnika.</div>'}</div>
  </article>`).join('');
  return `<section class="panel"><div class="page-heading"><div><p class="eyebrow">Organizacija</p><h1>Gradilišta i građevinski dnevnici</h1><p class="muted">Gradilište čuva objekat i investitora. Svaki dnevnik ispod njega ima svoj ugovor, ponudu, radove, odgovornog izvođača i nadzor.</p></div><button type="button" class="primary" data-act="addProject">Novo gradilište</button></div>${cards || '<div class="empty">Nema unetih gradilišta.</div>'}</section>${projectDraft ? renderProjectForm(projectDraft) : ''}${journalDraft ? renderJournalForm(journalDraft) : ''}`;
}

function journalCard(project, journal) {
  const active = journal.id === state.activeJournalId;
  return `<div class="journal-card ${active ? 'active-journal' : ''}"><div><div class="list-title">${esc(journal.title)} ${active ? '<span class="pill">Aktivan</span>' : ''}</div><div class="list-summary">${esc(journal.trade)} · Ugovor: ${esc(journal.contract || '—')} · Ponuda: ${esc(journal.offer || '—')}</div><div class="muted small">${journal.entries.length} strana · Odgovorni izvođač: ${esc(journal.responsible || '—')} · Nadzor: ${esc(journal.supervision || '—')}</div></div><div class="list-actions"><button type="button" data-act="openJournal" data-id="${journal.id}">${active ? 'Otvori strane' : 'Postavi kao aktivan'}</button><button type="button" data-act="editJournal" data-id="${journal.id}">Izmeni</button><button type="button" data-act="deleteJournal" data-id="${journal.id}" class="danger">Obriši</button></div></div>`;
}

function renderProjectForm(project) {
  return `<form id="projectForm" class="panel form-panel" novalidate><div class="page-heading"><div><p class="eyebrow">${project.id ? 'Izmena gradilišta' : 'Novo gradilište'}</p><h2>Objekat i investitor</h2></div></div><div class="grid"><label><span>Naziv objekta <b class="required">*</b></span><input name="name" required value="${esc(project.name || '')}"></label><label><span>Mesto / lokacija</span><input name="location" value="${esc(project.location || '')}"></label><label class="full"><span>Investitor</span><input name="investor" value="${esc(project.investor || '')}"></label></div><div class="actions"><button type="submit" class="primary">Sačuvaj gradilište</button><button type="button" data-act="cancelForms">Otkaži</button></div></form>`;
}

function renderJournalForm(draft) {
  const journal = draft.journal || {};
  return `<form id="journalForm" class="panel form-panel" data-project="${draft.projectId}" novalidate><div class="page-heading"><div><p class="eyebrow">${journal.id ? 'Izmena dnevnika' : 'Novi građevinski dnevnik'}</p><h2>Posebni podaci dnevnika</h2><p class="muted">Ovi podaci mogu biti drugačiji za svaki dnevnik na istom gradilištu.</p></div></div><div class="grid">
    <label><span>Naziv dnevnika <b class="required">*</b></span><input name="title" required value="${esc(journal.title || '')}" placeholder="npr. Dnevnik sprinkler instalacija"></label>
    <label><span>Vrsta radova</span><select name="trade">${TRADE_OPTIONS.map(option => `<option value="${esc(option)}"${option === journal.trade ? ' selected' : ''}>${esc(option)}</option>`).join('')}</select></label>
    <label><span>Broj ugovora</span><input name="contract" value="${esc(journal.contract || '')}"></label>
    <label><span>Broj ponude</span><input name="offer" value="${esc(journal.offer || '')}"></label>
    <label><span>Izvođač radova</span><input name="contractor" value="${esc(journal.contractor || 'KST')}"></label>
    <label><span>Odgovorni izvođač radova</span><input name="responsible" value="${esc(journal.responsible || '')}"></label>
    <label><span>Stručni nadzor</span><input name="supervision" value="${esc(journal.supervision || '')}"></label>
    <label><span>Odgovorni projektant</span><input name="designer" value="${esc(journal.designer || '')}"></label>
    <label><span>Početak dnevnika <b class="required">*</b></span><input name="start" type="date" required value="${esc(journal.start || nextBusinessDate(today()))}"></label>
    <label><span>Početni broj strane <b class="required">*</b></span><input name="first" type="number" min="1" required value="${esc(journal.first || 1)}"></label>
    <label class="full"><span>Napomena uz dnevnik</span><textarea name="note">${esc(journal.note || '')}</textarea></label>
  </div><div class="actions"><button type="submit" class="primary">Sačuvaj dnevnik</button><button type="button" data-act="cancelForms">Otkaži</button></div></form>`;
}

function entryRow(entry) {
  return `<article class="list-item"><div><div class="list-title">Strana ${entry.number} · ${formatDate(entry.date)} ${isWeekend(entry.date) ? '<span class="pill">Vikend</span>' : ''}</div><div class="list-summary">${esc(entry.work || 'Opis rada nije unet.')}</div></div><div class="list-actions"><button type="button" data-act="editEntry" data-id="${entry.id}">Izmeni</button><button type="button" data-act="duplicateEntry" data-id="${entry.id}">Kopiraj</button><button type="button" data-act="deleteEntry" data-id="${entry.id}" class="danger">Obriši</button></div></article>`;
}

function renderEntries(project, journal) {
  const query = searchQuery.trim().toLocaleLowerCase('sr-Latn');
  let entries = orderedEntries(journal, sortMode === 'newest');
  if (query) entries = entries.filter(entry => [entry.number, entry.date, entry.work, entry.remarks, entry.machinery].join(' ').toLocaleLowerCase('sr-Latn').includes(query));
  return `<section class="panel"><div class="page-heading"><div><p class="eyebrow">${esc(project.name)} · ${esc(journal.title)}</p><h1>Strane građevinskog dnevnika</h1><p class="muted">${journal.entries.length} sačuvanih strana. Štampa se ceo dnevnik ili izabrani raspon strana.</p></div><div class="actions tight"><button type="button" data-go="print">Štampa dnevnika</button><button type="button" class="primary" data-go="new">Nova strana</button></div></div><div class="search-row"><label><span>Pretraga</span><input id="entrySearch" type="search" value="${esc(searchQuery)}" placeholder="Broj, datum ili opis rada"></label><label><span>Redosled</span><select id="entrySort"><option value="newest"${sortMode === 'newest' ? ' selected' : ''}>Najnovije prvo</option><option value="oldest"${sortMode === 'oldest' ? ' selected' : ''}>Najstarije prvo</option></select></label></div>${entries.length ? `<div class="list">${entries.map(entryRow).join('')}</div>` : '<div class="empty">Nema sačuvanih strana.</div>'}</section>`;
}

function smallInput(name, value, type = 'text', extra = '') {
  return `<input name="${name}" type="${type}" value="${esc(value || '')}" ${extra}>`;
}

function renderEntryForm(project, journal) {
  const entry = entryDraft || suggestedEntry(journal);
  [1, 2, 3].forEach(index => {
    if (!entry[`shift${index}Hours`]) entry[`shift${index}Hours`] = calculatedHours(entry[`shift${index}From`], entry[`shift${index}To`]);
  });
  const number = editingEntryId ? journal.entries.find(item => item.id === editingEntryId)?.number : nextNumber(journal);
  const previous = previousEntryFor(journal, number);
  return `<div class="editor-workspace${previous ? ' has-reference' : ''}"><form id="entryForm" class="panel editor-form" novalidate>
    <div class="page-heading"><div><p class="eyebrow">${esc(project.name)} · ${esc(journal.title)}</p><h1>${editingEntryId ? 'Izmena' : 'Nova'} strana br. ${number}</h1><p id="dateHint" class="muted"></p></div><div class="form-heading-actions">${previous ? `<button type="button" class="secondary mobile-reference-button" data-act="togglePrevious">Pogledaj prethodnu stranu ${previous.number}</button>` : ''}${!editingEntryId && previous ? '<button type="button" data-act="fillFromLatest">Popuni iz prethodne strane</button>' : ''}</div></div>
    <section class="form-section"><h2>Osnovno</h2><div class="grid"><label><span>Datum <b class="required">*</b></span><input name="date" type="date" required value="${esc(entry.date)}"></label><div id="weekendWarning" class="warning" hidden>Izabrani datum je subota ili nedelja. Možete ga sačuvati ako se tog dana radilo.</div></div></section>
    <section class="form-section"><h2>Radno vreme</h2><div class="compact-table"><div class="compact-row compact-head"><span>Smena</span><span>Od</span><span>Do</span><span>Ukupno časova</span></div>${[1,2,3].map(index => `<div class="compact-row"><strong>${['I','II','III'][index-1]}</strong>${smallInput(`shift${index}From`, entry[`shift${index}From`], 'time')}${smallInput(`shift${index}To`, entry[`shift${index}To`], 'time')}${smallInput(`shift${index}Hours`, entry[`shift${index}Hours`], 'number', 'min="0" step="0.5"')}</div>`).join('')}</div></section>
    <section class="form-section"><h2>Radnici i mehanizacija</h2><div class="grid four staff-grid"><label><span>Građevinski radnici</span>${smallInput('constructionWorkers', entry.constructionWorkers, 'number', 'min="0" data-staff')}</label><label><span>Zanatlije / monteri</span>${smallInput('craftWorkers', entry.craftWorkers, 'number', 'min="0" data-staff')}</label><label><span>Tehničko osoblje</span>${smallInput('technicalStaff', entry.technicalStaff, 'number', 'min="0" data-staff')}</label><label><span>Ostali</span>${smallInput('otherWorkers', entry.otherWorkers, 'number', 'min="0" data-staff')}</label><label><span>Ukupno</span><input id="totalWorkers" value="${totalWorkers(entry)}" readonly></label><label class="span-three"><span>Mehanizacija / alat</span><input name="machinery" value="${esc(entry.machinery || '')}" placeholder="Po potrebi; može ostati prazno"></label></div></section>
    <section class="form-section"><h2>Temperatura i vreme</h2><div class="weather-inputs"><div class="weather-input-row weather-head"><span>Vreme merenja</span><span>Temperatura °C</span><span>Vremenske prilike</span></div>${[1,2,3].map(index => `<div class="weather-input-row">${smallInput(`weather${index}Time`, entry[`weather${index}Time`], 'time')}${smallInput(`weather${index}Temp`, entry[`weather${index}Temp`], 'text', 'inputmode="decimal"')}${smallInput(`weather${index}Desc`, entry[`weather${index}Desc`], 'text', 'placeholder="Sunčano, oblačno, kiša…"')}</div>`).join('')}</div></section>
    <section class="form-section"><h2>Opis rada i primedbe</h2><div class="work-grid"><label><span>Opis rada <b class="required">*</b></span><textarea class="tall" name="work" required placeholder="Šta je rađeno, gde, u kojoj količini i fazi…">${esc(entry.work || '')}</textarea></label><label><span>Primedbe</span><textarea class="tall" name="remarks" placeholder="Nalozi nadzora, zastoji, kontrole, izmene…">${esc(entry.remarks || '')}</textarea></label></div></section>
    <div class="actions entry-finish-actions"><button type="button" class="primary" data-act="saveAndNew">Nova strana</button><button type="button" data-act="saveAndExit">Izađi</button><span class="muted">Oba dugmeta automatski čuvaju trenutnu stranu.</span></div>
  </form>${previous ? renderPreviousReference(previous) : ''}</div>`;
}

function renderPreviousReference(entry) {
  return `<aside id="previousReference" class="previous-preview panel no-print"><div class="reference-heading"><div><p class="eyebrow">Podsetnik dok pišete</p><h2>Prethodna strana ${entry.number}</h2><p class="muted">${formatDate(entry.date)} · ${weekday(entry.date)}</p></div><button type="button" class="mobile-only" data-act="closePrevious">Zatvori</button></div><div class="previous-summary"><div class="previous-meta"><span>Radnika: <b>${totalWorkers(entry)}</b></span><span>Mehanizacija: <b>${esc(entry.machinery || '—')}</b></span></div><section><h3>Opis rada</h3><p>${esc(entry.work || '—')}</p></section><section><h3>Primedbe</h3><p>${esc(entry.remarks || '—')}</p></section></div></aside>`;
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
    ${sampleMode ? `<div class="notice"><strong>Ovo je samo primer izgleda.</strong> Ne ulazi u vašu evidenciju.</div><div class="actions"><button type="button" class="primary" data-act="printShown">Štampaj primer</button>${journal ? '<button type="button" data-act="hideSamplePdf">Vrati moj dnevnik</button>' : '<button type="button" data-act="addProject">Dodaj gradilište</button>'}</div>` : `<div class="print-options"><div class="print-option"><h2>Ceo dnevnik</h2><p class="muted">Sve sačuvane strane ovog dnevnika, redom.</p><button type="button" class="primary" data-act="printJournal"${allEntries.length ? '' : ' disabled'}>Štampaj ceo dnevnik</button></div><div class="print-option"><h2>Strane od–do</h2><div class="range-row"><label><span>Od strane</span><input id="printFrom" type="number" min="${firstNumber}" max="${lastNumber}" value="${esc(printFrom)}"></label><label><span>Do strane</span><input id="printTo" type="number" min="${firstNumber}" max="${lastNumber}" value="${esc(printTo)}"></label></div><div class="actions"><button type="button" data-act="previewRange"${allEntries.length ? '' : ' disabled'}>Prikaži raspon</button><button type="button" class="primary" data-act="printRange"${allEntries.length ? '' : ' disabled'}>Štampaj strane od–do</button></div></div></div><div class="actions"><button type="button" data-act="showSamplePdf">Pogledaj primer obrasca</button><button type="button" data-go="entries">Nazad na strane</button></div>`}
  </section>${selected.length ? `<div class="print-preview-label no-print">Prikazano: ${sampleMode ? 'primer jedne strane' : printMode === 'all' ? `ceo dnevnik (${selected.length} strana)` : `strane ${printFrom}–${printTo} (${selected.length})`}</div>${selected.map(entry => journalSheet(currentProject, currentJournal, entry)).join('')}` : '<section class="panel no-print"><div class="empty">Nema sačuvanih strana u izabranom rasponu.</div></section>'}`;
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

function journalSheet(project, journal, entry) {
  return `<article class="journal-sheet">
    <div class="sheet-top">
      <div class="sheet-ident"><div><b>IZVOĐAČ RADOVA</b><span>${esc(journal.contractor || '—')}</span></div><div><b>OBJEKAT</b><span>${esc(project.name || '—')}</span></div><div><b>MESTO</b><span>${esc(project.location || '—')}</span></div></div>
      <div class="sheet-contract"><div><b>INVESTITOR</b><span>${esc(project.investor || '—')}</span></div><div><b>UGOVOR</b><span>${esc(journal.contract || '—')}</span></div><div><b>PONUDA</b><span>${esc(journal.offer || '—')}</span></div></div>
      <div class="sheet-title"><h1>GRAĐEVINSKI DNEVNIK</h1><div><b>DAN</b><span>${esc(weekday(entry.date))}</span><b>DATUM</b><span>${esc(formatDate(entry.date))}</span></div><div class="sheet-number">STRANA <strong>${entry.number}</strong></div></div>
    </div>
    <div class="sheet-meta">
      <div class="shift-box"><h3>RADNO VREME</h3>${[1,2,3].map(index => shiftRow(entry, index)).join('')}</div>
      <div class="staff-box"><table><thead><tr><th>Smena</th><th>Građ. radnici</th><th>Zanatlije</th><th>Tehn. osoblje</th><th>Ostali</th><th>Ukupno</th></tr></thead><tbody><tr><td>I</td><td>${esc(entry.constructionWorkers || '0')}</td><td>${esc(entry.craftWorkers || '0')}</td><td>${esc(entry.technicalStaff || '0')}</td><td>${esc(entry.otherWorkers || '0')}</td><td>${totalWorkers(entry)}</td></tr></tbody></table></div>
      <div class="machinery-box"><h3>MEHANIZACIJA / ALAT</h3><p>${esc(entry.machinery || '—')}</p></div>
      <div class="weather-box"><div class="weather-title"><span>Temperatura</span><span>Vreme</span></div>${[1,2,3].map(index => weatherRow(entry, index)).join('')}</div>
    </div>
    <div class="sheet-section-head"><div>O P I S &nbsp; R A D A</div><div>P R I M E D B E</div></div>
    <div class="sheet-body"><div class="lined-text">${esc(entry.work || '—')}</div><div class="lined-text">${esc(entry.remarks || '—')}</div></div>
    <div class="sheet-footer"><div><b>VRSTA RADOVA</b><span>${esc(journal.trade || '—')}</span></div><div><b>IZVOĐAČ / RUKOVODILAC RADOVA</b><span>${esc(journal.responsible || '—')}</span></div><div><b>NADZORNI ORGAN</b><span>${esc(journal.supervision || '—')}</span></div></div>
  </article>`;
}

function renderBackup() {
  return `<section class="panel"><div class="page-heading"><div><p class="eyebrow">Sigurnost podataka</p><h1>Arhiva i rezervne kopije</h1><p class="muted">Kopija čuva sva gradilišta, sve dnevnike i sve njihove strane.</p></div></div><div class="backup-grid"><div class="notice"><h2>Rezervna kopija</h2><div class="actions"><button type="button" class="primary" data-act="exportData">Izvezi JSON</button><button type="button" data-act="chooseImport">Uvezi JSON</button><input id="importFile" type="file" accept=".json,application/json" hidden></div></div><div class="notice"><h2>Dodavanje na iPhone</h2><ol class="steps"><li>Otvorite aplikaciju u Safari-ju.</li><li>Pritisnite Deljenje.</li><li>Izaberite „Dodaj na početni ekran“.</li></ol><button type="button" data-act="requestStorage">Zaštiti lokalno čuvanje</button></div><div class="notice full"><h2>Važno</h2><p>Brisanje podataka Safari-ja može obrisati lokalnu evidenciju. Redovno izvozite rezervnu kopiju.</p></div><div class="notice full"><h2>Brisanje evidencije</h2><button type="button" class="danger" data-act="clearAll">Obriši sve lokalne podatke</button></div></div></section>`;
}

function formObject(form) {
  return Object.fromEntries(new FormData(form).entries());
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
}

function updateTotalWorkers() {
  const total = [...document.querySelectorAll('[data-staff]')].reduce((sum, input) => sum + (Number.parseInt(input.value, 10) || 0), 0);
  if ($('totalWorkers')) $('totalWorkers').value = total;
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

function saveCurrentEntry() {
  const form = $('entryForm');
  const journal = activeJournal();
  if (!form || !journal) return null;
  const values = formObject(form);
  if (!values.date) values.date = today();
  if (editingEntryId) {
    const existing = journal.entries.find(item => item.id === editingEntryId);
    if (!existing) return null;
    Object.assign(existing, values);
    persist(`Strana ${existing.number} je automatski sačuvana.`);
    return {number: existing.number, edited: true};
  }
  const number = nextNumber(journal);
  journal.entries.push(normalizeEntry({...values, id: uid(), number}));
  journal.lastNumber = number;
  persist(`Strana ${number} je automatski sačuvana.`);
  return {number, edited: false};
}

function exportData() {
  const payload = JSON.stringify({...state, exportedAt: new Date().toISOString()}, null, 2);
  const url = URL.createObjectURL(new Blob([payload], {type: 'application/json'}));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `KST-gradjevinski-dnevnici-${today()}.json`;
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
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.go) {
    go(button.dataset.go);
    return;
  }
  const action = button.dataset.act;
  const id = button.dataset.id;
  const project = activeProject();
  const journal = activeJournal();

  if (action === 'addProject') {
    showSamplePdf = false;
    tab = 'projects';
    projectDraft = {};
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
    tab = 'projects';
    projectDraft = null;
    journalDraft = {projectId: button.dataset.project, journal: {start: nextBusinessDate(today()), first: 1, contractor: 'KST', trade: TRADE_OPTIONS[0]}};
    render();
    window.setTimeout(() => $('journalForm')?.scrollIntoView({behavior: 'smooth'}), 40);
  } else if (action === 'editJournal') {
    const found = locateJournal(id);
    if (found) {
      tab = 'projects';
      projectDraft = null;
      journalDraft = {projectId: found.project.id, journal: {...found.journal}};
      render();
      window.setTimeout(() => $('journalForm')?.scrollIntoView({behavior: 'smooth'}), 40);
    }
  } else if (action === 'editActiveJournal' && journal) {
    tab = 'projects';
    journalDraft = {projectId: project.id, journal: {...journal}};
    projectDraft = null;
    render();
    window.setTimeout(() => $('journalForm')?.scrollIntoView({behavior: 'smooth'}), 40);
  } else if (action === 'deleteJournal') {
    const found = locateJournal(id);
    if (found && window.confirm(`Obrisati dnevnik „${found.journal.title}“ i svih ${found.journal.entries.length} strana?`)) {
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
      state.activeProjectId = found.project.id;
      state.activeJournalId = found.journal.id;
      persist('Aktivni dnevnik je promenjen.');
      go('entries');
    }
  } else if (action === 'cancelForms') {
    projectDraft = null;
    journalDraft = null;
    render();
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
    if (entry && window.confirm(`Obrisati stranu ${entry.number}? Broj se neće ponovo koristiti.`)) {
      journal.entries = journal.entries.filter(item => item.id !== id);
      persist('Strana dnevnika je obrisana.');
      render();
    }
  } else if (action === 'fillFromLatest' && journal) {
    const source = orderedEntries(journal).at(-1);
    if (source) {
      entryDraft = copyEntry(source);
      render();
      setStatus('Podaci su kopirani iz prethodne strane.');
    }
  } else if (action === 'saveAndNew' && journal) {
    const saved = saveCurrentEntry();
    if (saved) {
      editingEntryId = null;
      entryDraft = null;
      tab = 'new';
      render();
      setStatus(`Strana ${saved.number} je sačuvana. Otvorena je nova strana ${nextNumber(journal)}.`);
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  } else if (action === 'saveAndExit' && journal) {
    const saved = saveCurrentEntry();
    if (saved) {
      go('entries');
      setStatus(`Strana ${saved.number} je sačuvana.`);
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
    if (window.confirm('Obrisati sva gradilišta, sve dnevnike i sve strane sa ovog uređaja?') && window.confirm('Ova radnja se ne može poništiti bez rezervne kopije. Nastaviti?')) {
      state = normalizeState({projects: []});
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      go('projects');
      setStatus('Svi lokalni podaci su obrisani.');
    }
  }
});

document.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  if (form.id === 'entryForm') return;
  if (!validateForm(form)) return;

  if (form.id === 'projectForm') {
    const values = formObject(form);
    if (projectDraft?.id) {
      Object.assign(state.projects.find(item => item.id === projectDraft.id), values);
      persist('Podaci gradilišta su ažurirani.');
      projectDraft = null;
      render();
    } else {
      const created = normalizeProject({...values, id: uid(), journals: []});
      state.projects.push(created);
      state.activeProjectId = created.id;
      state.activeJournalId = null;
      persist('Gradilište je sačuvano. Sada dodajte prvi dnevnik.');
      projectDraft = null;
      journalDraft = {projectId: created.id, journal: {start: nextBusinessDate(today()), first: 1, contractor: 'KST', trade: TRADE_OPTIONS[0]}};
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
      Object.assign(existing, values);
      state.activeProjectId = owner.id;
      state.activeJournalId = existing.id;
      persist('Podaci građevinskog dnevnika su ažurirani.');
    } else {
      const created = normalizeJournal({...values, id: uid(), entries: [], lastNumber: values.first - 1});
      owner.journals.push(created);
      state.activeProjectId = owner.id;
      state.activeJournalId = created.id;
      persist('Građevinski dnevnik je sačuvan.');
    }
    go('dashboard');
  }

});

document.addEventListener('change', async event => {
  const target = event.target;
  if (target.id === 'activeJournalSelect') {
    const found = locateJournal(target.value);
    if (found) {
      state.activeProjectId = found.project.id;
      state.activeJournalId = found.journal.id;
      printFrom = '';
      printTo = '';
      persist('Aktivni dnevnik je promenjen.');
      tab = 'dashboard';
      render();
    }
  } else if (target.id === 'entrySort') {
    sortMode = target.value;
    render();
  } else if (target.name === 'date') {
    updateDateHint();
  } else if (target.id === 'importFile' && target.files?.[0]) {
    try {
      const parsed = JSON.parse(await target.files[0].text());
      if (!validBackupShape(parsed)) throw new Error('Invalid backup');
      const imported = normalizeState(parsed);
      if (window.confirm(`Uvesti ${imported.projects.length} gradilišta i zameniti trenutne podatke?`)) {
        state = imported;
        persist('Rezervna kopija je uspešno uvezena.');
        go(activeJournal() ? 'dashboard' : 'projects');
      }
    } catch (error) {
      window.alert('Datoteka nije ispravna KST rezervna kopija.');
    } finally {
      target.value = '';
    }
  }
});

document.addEventListener('input', event => {
  const target = event.target;
  if (target.id === 'entrySearch') {
    searchQuery = target.value;
    const position = target.selectionStart;
    $('view').innerHTML = renderEntries(activeProject(), activeJournal());
    const next = $('entrySearch');
    next.focus();
    next.setSelectionRange(position, position);
  } else if (target.matches('[data-staff]')) {
    updateTotalWorkers();
  } else if (/^shift[123](From|To)$/.test(target.name || '')) {
    updateShiftHours(target.name);
  } else if (target.id === 'printFrom') {
    printFrom = target.value;
  } else if (target.id === 'printTo') {
    printTo = target.value;
  }
});

window.addEventListener('online', () => setStatus('Veza je ponovo dostupna.'));
window.addEventListener('offline', () => setStatus('Aplikacija radi bez interneta. Podaci ostaju na uređaju.'));

const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
$('appMode').textContent = standalone ? 'Instalirana aplikacija' : 'Web aplikacija';
render();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
