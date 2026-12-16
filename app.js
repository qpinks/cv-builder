'use strict';

const KEY = 'cv-builder-v1';
const TEMPLATES = { granat: 'Granat', duet: 'Duet', klasyk: 'Klasyk', pasek: 'Pasek', minimal: 'Minimal', kula: 'ASCII Kula', bloki: 'ASCII Bloki' };
const SIDEBAR = ['granat', 'duet'];
const MONO = ['kula', 'bloki']; // czarno-białe szablony ASCII, bez wyboru koloru
const COLORS = ['#14365c', '#1f5c4a', '#6b2737', '#45336b', '#2b2f36'];
const LANGS = { pl: 'Polski', en: 'English' };

// Pola: [klucz, typ, limit znaków]. Limity pilnują, żeby układ się nie rozsypał. Nazwy pól są w L.
const PERSONAL = [['name', 'input', 50], ['role', 'input', 80], ['email', 'input', 60], ['phone', 'input', 30],
  ['city', 'input', 60], ['link', 'input', 90], ['summary', 'area', 600]];
const TEXT = ['text', 'area', 900];
const TYPES = {
  experience: { bullets: true, fields: [['title', 'input', 80], ['org', 'input', 80], ['date', 'input', 40], TEXT] },
  projects: { bullets: true, fields: [['title', 'input', 80], ['org', 'input', 80], ['date', 'input', 60], TEXT] },
  education: { fields: [['title', 'input', 90], ['org', 'input', 120], ['date', 'input', 40], ['text', 'area', 500]] },
  skills: { side: true, fields: [['title', 'input', 50], ['text', 'area', 300]] },
  languages: { side: true, fields: [['title', 'input', 30], ['org', 'input', 50]] },
  courses: { side: true, fields: [['title', 'input', 90], ['org', 'input', 60], ['date', 'input', 30]] },
  custom: { fields: [['title', 'input', 80], TEXT] }
};

/* ---------- Teksty w obu językach ---------- */

// personal i fields to etykiety w edytorze, example to treść przycisku „Przykład”.
const L = {
  pl: {
    locale: 'pl-PL',
    ui: {
      title: 'Kreator CV', draft: 'szkic',
      addBlock: 'Dodaj blok', rodoCheck: 'Dodaj klauzulę RODO', pdf: 'Pobierz PDF',
      printHint: 'W oknie drukowania wybierz „Zapisz jako PDF”, rozmiar A4 i włącz drukowanie tła.',
      more: 'Więcej: moje CV, wygląd, kopia zapasowa', myCvs: 'Moje CV', fileName: 'Nazwa na liście CV',
      cvNew: 'Nowe', cvCopy: 'Kopiuj', cvDelete: 'Usuń', cvExample: 'Przykład',
      backupSave: 'Zapisz kopię zapasową', backupLoad: 'Wczytaj kopię', look: 'Wygląd'
    },
    personalTitle: 'Dane osobowe', contact: 'Kontakt', addItem: '+ Dodaj pozycję', blockName: 'Nazwa bloku',
    up: 'W górę', down: 'W dół', remove: 'Usuń',
    confirmItem: 'Usunąć tę pozycję?', confirmBlock: 'Usunąć cały blok?',
    confirmCV: (name) => `Usunąć „${name}”? Tego nie da się cofnąć.`,
    cvName: 'Moje CV', copySuffix: ' (kopia)',
    noSave: 'Przeglądarka nie zapisuje danych. Zrób kopię zapasową przed zamknięciem strony.',
    damaged: 'Nie udało się odczytać zapisanych danych. Wczytaj kopię zapasową.',
    badBackup: 'To nie jest kopia z kreatora CV.',
    rodo: 'Wyrażam zgodę na przetwarzanie moich danych osobowych w celu prowadzenia rekrutacji na aplikowane przeze mnie stanowisko, zgodnie z Rozporządzeniem Parlamentu Europejskiego i Rady (UE) 2016/679 (RODO).',
    personal: { name: 'Imię i nazwisko', role: 'Stanowisko', email: 'E-mail', phone: 'Telefon', city: 'Miasto', link: 'Link (LinkedIn, portfolio)', summary: 'O mnie' },
    example: {
      personal: { name: 'Imię i nazwisko', role: 'Stanowisko', email: 'email@example.com', phone: 'Numer telefonu', city: 'Miasto', link: 'example.com/profil', summary: 'Kilka zdań o Tobie: czym się zajmujesz i czego szukasz.' },
      experience: [{ title: 'Stanowisko', org: 'Nazwa firmy', date: 'Daty', text: 'Twoje zadanie lub osiągnięcie.\nKolejne zadanie lub osiągnięcie.' }],
      projects: [{ title: 'Nazwa projektu', org: 'Technologie / rola', date: 'Daty', text: 'Co powstało w projekcie.' }],
      education: [{ title: 'Nazwa uczelni', org: 'Kierunek', date: 'Daty', text: '' }],
      skills: [{ title: 'Kategoria', text: 'Lista umiejętności' }, { title: 'Kategoria', text: 'Lista umiejętności' }],
      languages: [{ title: 'Język', org: 'Poziom' }, { title: 'Język', org: 'Poziom' }]
    },
    text: 'Opis (każda linia to osobny punkt)',
    types: {
      experience: { label: 'Doświadczenie', fields: { title: 'Stanowisko', org: 'Firma', date: 'Daty' } },
      projects: { label: 'Projekty', fields: { title: 'Nazwa projektu', org: 'Technologie / rola', date: 'Daty lub link' } },
      education: { label: 'Wykształcenie', fields: { title: 'Uczelnia / szkoła', org: 'Kierunek', date: 'Daty', text: 'Opis' } },
      skills: { label: 'Umiejętności', fields: { title: 'Kategoria', text: 'Lista' } },
      languages: { label: 'Języki', fields: { title: 'Język', org: 'Poziom' } },
      courses: { label: 'Kursy i certyfikaty', fields: { title: 'Nazwa', org: 'Organizator', date: 'Data' } },
      custom: { label: 'Własny blok', fields: { title: 'Tytuł', text: 'Treść' } }
    }
  },
  en: {
    locale: 'en-GB',
    ui: {
      title: 'CV Builder', draft: 'draft',
      addBlock: 'Add a section', rodoCheck: 'Add GDPR consent clause', pdf: 'Download PDF',
      printHint: 'In the print window choose “Save as PDF”, A4 paper size, and turn on background printing.',
      more: 'More: my CVs, design, backup', myCvs: 'My CVs', fileName: 'Name in CV list',
      cvNew: 'New', cvCopy: 'Duplicate', cvDelete: 'Delete', cvExample: 'Example',
      backupSave: 'Save a backup', backupLoad: 'Load a backup', look: 'Design'
    },
    personalTitle: 'Personal details', contact: 'Contact', addItem: '+ Add entry', blockName: 'Section name',
    up: 'Move up', down: 'Move down', remove: 'Delete',
    confirmItem: 'Delete this entry?', confirmBlock: 'Delete the whole section?',
    confirmCV: (name) => `Delete “${name}”? This cannot be undone.`,
    cvName: 'My CV', copySuffix: ' (copy)',
    noSave: 'The browser is not saving your data. Save a backup before closing the page.',
    damaged: 'Saved data could not be read. Load a backup.',
    badBackup: 'This is not a CV Builder backup.',
    rodo: 'I consent to the processing of my personal data for the purposes of the recruitment process for the position I am applying for, in accordance with Regulation (EU) 2016/679 of the European Parliament and of the Council (GDPR).',
    personal: { name: 'Full name', role: 'Job title', email: 'E-mail', phone: 'Phone', city: 'City', link: 'Link (LinkedIn, portfolio)', summary: 'About me' },
    example: {
      personal: { name: 'First and last name', role: 'Job title', email: 'email@example.com', phone: 'Phone number', city: 'City', link: 'example.com/profile', summary: 'A few words about you: what you do and what you are looking for.' },
      experience: [{ title: 'Job title', org: 'Company name', date: 'Dates', text: 'Your task or achievement.\nAnother task or achievement.' }],
      projects: [{ title: 'Project name', org: 'Tools / role', date: 'Dates', text: 'What you made in the project.' }],
      education: [{ title: 'University name', org: 'Field of study', date: 'Dates', text: '' }],
      skills: [{ title: 'Category', text: 'List of skills' }, { title: 'Category', text: 'List of skills' }],
      languages: [{ title: 'Language', org: 'Level' }, { title: 'Language', org: 'Level' }]
    },
    text: 'Description (each line is a bullet point)',
    types: {
      experience: { label: 'Experience', fields: { title: 'Job title', org: 'Company', date: 'Dates' } },
      projects: { label: 'Projects', fields: { title: 'Project name', org: 'Tools / role', date: 'Dates or link' } },
      education: { label: 'Education', fields: { title: 'University / school', org: 'Field of study', date: 'Dates', text: 'Description' } },
      skills: { label: 'Skills', fields: { title: 'Category', text: 'List' } },
      languages: { label: 'Languages', fields: { title: 'Language', org: 'Level' } },
      courses: { label: 'Courses and certificates', fields: { title: 'Name', org: 'Provider', date: 'Date' } },
      custom: { label: 'Custom section', fields: { title: 'Title', text: 'Content' } }
    }
  }
};

// Etykieta pola w edytorze. Długi „text” ma wspólny opis, o ile blok nie podaje własnego.
const fieldLabel = (lang, type, key) => L[lang].types[type].fields[key] || L[lang].text;

const $ = (id) => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children.filter(Boolean));
  return node;
}

/* ---------- Dane ---------- */

const emptyItem = (type) => Object.fromEntries(TYPES[type].fields.map(([k]) => [k, '']));
const newBlock = (type, lang) => ({ id: uid(), type, title: L[lang].types[type].label, items: [emptyItem(type)] });
const newCV = (lang = 'pl', types = ['experience', 'education', 'skills', 'languages']) => ({
  id: uid(), name: L[lang].cvName, lang, template: 'granat', color: COLORS[0], rodo: true, updated: Date.now(),
  personal: Object.fromEntries(PERSONAL.map(([k]) => [k, ''])),
  blocks: types.map((type) => newBlock(type, lang))
});

// Czyści dane z pliku lub z pamięci, żeby uszkodzony wpis nie zepsuł aplikacji.
function clean(raw) {
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const cv = newCV(raw.lang === 'en' ? 'en' : 'pl');
  cv.name = str(raw.name, 60) || cv.name;
  if (Object.hasOwn(TEMPLATES, raw.template)) cv.template = raw.template;
  if (COLORS.includes(raw.color)) cv.color = raw.color;
  cv.rodo = raw.rodo !== false;
  cv.updated = Number(raw.updated) || Date.now();
  for (const [k, , max] of PERSONAL) cv.personal[k] = str(raw.personal?.[k], max);
  cv.blocks = (Array.isArray(raw.blocks) ? raw.blocks : [])
    .filter((b) => b && Object.hasOwn(TYPES, b.type))
    .map((b) => ({
      id: uid(), type: b.type, title: str(b.title, 40),
      items: (Array.isArray(b.items) ? b.items : []).map((it) =>
        Object.fromEntries(TYPES[b.type].fields.map(([k, , max]) => [k, str(it?.[k], max)])))
    }));
  return cv;
}

function warn(message) {
  $('warning').textContent = message;
  $('warning').hidden = false;
}

function load() {
  let text = null;
  try {
    text = localStorage.getItem(KEY);
    if (text) {
      const data = JSON.parse(text);
      const cvs = data.cvs.map((c) => ({ ...clean(c), id: c.id }));
      if (cvs.length) return { cvs, current: data.current };
    }
  } catch (e) {
    // Nie nadpisujemy po cichu danych, których nie udało się odczytać.
    try { if (text) localStorage.setItem(KEY + '-damaged-' + Date.now(), text); } catch (_) { /* brak miejsca */ }
    warn(`${L.pl.damaged} / ${L.en.damaged}`);
  }
  const cv = newCV();
  return { cvs: [cv], current: cv.id };
}

let state = load();
const current = () => state.cvs.find((c) => c.id === state.current) || state.cvs[0];
const t = () => L[current().lang];

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    warn(t().noSave);
  }
}

let timer = 0;
function changed() {
  current().updated = Date.now();
  clearTimeout(timer);
  timer = setTimeout(() => { save(); render(); }, 150);
}

/* ---------- Edytor ---------- */

function field(target, [key, kind, max], label) {
  const input = el(kind === 'area' ? 'textarea' : 'input', { value: target[key], maxLength: max });
  input.dataset.key = key;
  input.addEventListener('input', () => { target[key] = input.value; changed(); });
  return el('label', {}, label, input);
}

function button(text, onclick, props = {}) {
  return el('button', { type: 'button', textContent: text, onclick, ...props });
}

function move(list, i, step) {
  [list[i], list[i + step]] = [list[i + step], list[i]];
}

function structural() {
  current().updated = Date.now();
  save();
  buildEditor();
  render();
}

function controls(list, i, question) {
  const filled = () => Object.values(list[i].items ? Object.assign({}, ...list[i].items) : list[i]).some(Boolean);
  return [
    button('↑', () => { move(list, i, -1); structural(); }, { disabled: i === 0, title: t().up }),
    button('↓', () => { move(list, i, 1); structural(); }, { disabled: i === list.length - 1, title: t().down }),
    button('✕', () => {
      if (filled() && !confirm(question)) return;
      list.splice(i, 1);
      structural();
    }, { title: t().remove })
  ];
}

// Zmiana języka tłumaczy nazwy bloków, CV i słowa z przykładu tylko wtedy, gdy są jeszcze niezmienione.
function setLang(lang) {
  const cv = current();
  const old = L[cv.lang];
  const { example } = L[lang];
  for (const [k] of PERSONAL) {
    if (cv.personal[k] === old.example.personal[k]) cv.personal[k] = example.personal[k];
  }
  for (const block of cv.blocks) {
    for (const item of block.items) {
      for (const [k] of TYPES[block.type].fields) {
        const i = (old.example[block.type] || []).findIndex((x) => x[k] && x[k] === item[k]);
        if (i >= 0) item[k] = example[block.type][i][k];
      }
    }
  }
  if (cv.name === old.cvName) cv.name = L[lang].cvName;
  else if (cv.name === old.ui.cvExample) cv.name = L[lang].ui.cvExample;
  for (const block of cv.blocks) {
    if (block.title === old.types[block.type].label) block.title = L[lang].types[block.type].label;
  }
  cv.lang = lang;
  structural();
}

function buildEditor() {
  const cv = current();
  const text = t();
  state.current = cv.id;

  document.documentElement.lang = cv.lang;
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = text.ui[node.dataset.i18n];
  if ($('lang')) {
    $('lang').replaceChildren(...Object.entries(LANGS).map(([id, label]) =>
      button(label, () => setLang(id), { className: id === cv.lang ? 'on' : '' })));
  }

  $('cv-select').replaceChildren(...[...state.cvs].sort((a, b) => b.updated - a.updated).map((c) =>
    el('option', { value: c.id, selected: c.id === cv.id, textContent: `${c.name} · ${new Date(c.updated).toLocaleDateString(text.locale)}` })));
  $('cv-name').value = cv.name;
  $('rodo').checked = cv.rodo;

  $('templates').replaceChildren(...Object.entries(TEMPLATES).map(([id, label]) =>
    button(label, () => { cv.template = id; structural(); }, { className: id === cv.template ? 'on' : '' })));
  $('colors').hidden = MONO.includes(cv.template);
  $('colors').replaceChildren(...COLORS.map((color) => {
    const b = button('', () => { cv.color = color; structural(); }, { className: 'swatch' + (color === cv.color ? ' on' : ''), title: color });
    b.style.background = color;
    return b;
  }));

  $('personal').replaceChildren(el('h2', { textContent: text.personalTitle }),
    ...PERSONAL.map((f) => field(cv.personal, f, text.personal[f[0]])));

  $('blocks').replaceChildren(...cv.blocks.map((block, bi) => {
    const title = el('input', { value: block.title, maxLength: 40, ariaLabel: text.blockName });
    title.addEventListener('input', () => { block.title = title.value; changed(); });
    const items = block.items.map((item, ii) => el('div', { className: 'item' },
      el('div', { className: 'row' }, ...controls(block.items, ii, text.confirmItem)),
      ...TYPES[block.type].fields.map((f) => field(item, f, fieldLabel(cv.lang, block.type, f[0])))));
    return el('div', { className: 'block' },
      el('div', { className: 'block-head' }, title, ...controls(cv.blocks, bi, text.confirmBlock)),
      ...items,
      button(text.addItem, () => { block.items.push(emptyItem(block.type)); structural(); }));
  }));

  $('add-block').replaceChildren(...Object.keys(TYPES).map((type) =>
    button('+ ' + text.types[type].label, () => { cv.blocks.push(newBlock(type, cv.lang)); structural(); })));
}

/* ---------- Podgląd ---------- */

// Treść to lista małych „klocków”. keep = nie zostawiaj tego klocka samego na dole strony.
function unit(tag, className, text, keep = false) {
  const node = el(tag, { className, textContent: text });
  if (keep) node.dataset.keep = '1';
  return node;
}

const lines = (text) => text.split('\n').map((s) => s.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean);

function blockUnits(block) {
  const type = TYPES[block.type];
  const out = [];
  for (const item of block.items) {
    const meta = [item.org, item.date].map((s) => (s || '').trim()).filter(Boolean).join(' · ');
    const body = lines(item.text || '');
    if (item.title.trim()) out.push(unit('h3', '', item.title, Boolean(meta || body.length)));
    if (meta) out.push(unit('div', 'meta', meta, body.length > 0));
    out.push(...body.map((line) => unit('div', type.bullets ? 'bullet' : 'para', line)));
  }
  if (out.length && block.title.trim()) out.unshift(unit('h2', 'sec', block.title, true));
  return out;
}

function contactUnits(p, className) {
  return [p.city, p.phone, p.email, p.link].map((s) => s.trim()).filter(Boolean).map((s) => unit('div', className, s));
}

function content(cv) {
  const p = cv.personal;
  const text = L[cv.lang];
  const sidebar = SIDEBAR.includes(cv.template);
  const main = [];
  const side = [];
  const head = [];
  const name = p.name.trim() && (cv.template === 'bloki'
    ? el('div', { className: 'name' }, ASCII.name(p.name.trim().toLocaleUpperCase(cv.lang)))
    : unit('div', 'name', p.name));
  const identity = [name, p.role.trim() && unit('div', 'role', p.role)].filter(Boolean);
  const summary = lines(p.summary).map((s) => unit('p', 'summary', s));

  if (sidebar) {
    main.push(...identity, ...summary);
    const contacts = contactUnits(p, 'contact');
    if (contacts.length) side.push(unit('h2', 'sec', text.contact, true), ...contacts);
  } else {
    if (cv.template === 'kula') head.push(ASCII.sphere());
    head.push(...identity);
    const contacts = contactUnits(p, 'contact-inline');
    if (contacts.length) head.push(el('div', { className: 'contacts' }, ...contacts));
    main.push(...summary);
  }
  for (const block of cv.blocks) {
    (sidebar && TYPES[block.type].side ? side : main).push(...blockUnits(block));
  }
  if (cv.rodo) main.push(unit('div', 'rodo', text.rodo));
  // Szablony ASCII mają nad każdym nagłówkiem przegródkę ze znaków.
  const divider = { kula: ASCII.band, bloki: ASCII.slab }[cv.template];
  if (divider) for (const node of main) if (node.matches('h2.sec')) node.prepend(divider());
  return { head, main, side };
}

function addPage(cv, head) {
  const sidebar = SIDEBAR.includes(cv.template);
  const page = el('div', { className: `page tpl-${cv.template}` });
  page.style.setProperty('--accent', cv.color);
  if (sidebar) page.append(el('div', { className: 'bg' }));
  if (head.length) page.append(el('header', {}, ...head));
  const cols = el('div', { className: 'cols' }, el('div', { className: 'col main' }), sidebar && el('div', { className: 'col side' }));
  page.append(cols);
  $('pages').append(page);
  return page;
}

// Układa klocki w kolumnie; to, co się nie mieści, przenosi na kolejną stronę A4.
function flow(cv, units, column) {
  const pages = $('pages');
  let index = 0;
  const col = () => pages.children[index].querySelector('.col.' + column);
  for (const node of units) {
    col().append(node);
    if (col().scrollHeight <= col().clientHeight + 1) continue;
    const moving = [node];
    let prev = node.previousElementSibling;
    while (prev && prev.dataset.keep) { moving.unshift(prev); prev = prev.previousElementSibling; }
    if (!prev) continue; // nie ma czego zostawić na tej stronie
    index += 1;
    if (!pages.children[index]) addPage(cv, []);
    col().append(...moving);
  }
}

// Tytuł strony to nazwa, którą przeglądarka proponuje dla PDF: „CV Imię Nazwisko - Stanowisko”.
// Ustawiany przy każdej zmianie, bo Safari potrafi przywrócić stary tytuł, zanim zapisze plik.
function fileName(cv) {
  const tidy = (s) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const who = [cv.personal.name, cv.personal.role].map(tidy).filter(Boolean).join(' - ');
  return who ? `CV ${who}` : tidy(cv.name) || 'CV';
}

function render() {
  const cv = current();
  document.title = fileName(cv);
  ASCII.begin();
  const { head, main, side } = content(cv);
  $('pages').replaceChildren();
  addPage(cv, head);
  flow(cv, main, 'main');
  if (SIDEBAR.includes(cv.template)) flow(cv, side, 'side');
  fit();
}

function fit() {
  const pages = $('pages');
  const style = getComputedStyle($('preview'));
  const room = $('preview').clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const scale = Math.min(1, room / 794);
  pages.style.transform = `scale(${scale})`;
  pages.style.height = `${pages.children.length * 1142 * scale}px`;
}

/* ---------- Przyciski ---------- */

function addCV(cv) {
  state.cvs.push(cv);
  state.current = cv.id;
  structural();
}

$('cv-select').addEventListener('change', (e) => { state.current = e.target.value; save(); buildEditor(); render(); });
$('cv-name').addEventListener('input', (e) => { current().name = e.target.value; changed(); });
$('cv-name').addEventListener('change', buildEditor);
$('rodo').addEventListener('change', (e) => { current().rodo = e.target.checked; changed(); });
$('cv-new').onclick = () => addCV(newCV(current().lang));
$('cv-copy').onclick = () => addCV({ ...clean(current()), name: (current().name + t().copySuffix).slice(0, 60), updated: Date.now() });
// Przykład: wypełnione CV z ogólnymi słowami zamiast danych, żeby było widać, co gdzie wpisać.
$('cv-example').onclick = () => {
  const { lang } = current();
  const { personal, ...items } = L[lang].example;
  addCV(clean({
    name: t().ui.cvExample, lang, personal,
    blocks: Object.entries(items).map(([type, list]) => ({ type, title: L[lang].types[type].label, items: list }))
  }));
};
$('cv-delete').onclick = () => {
  if (!confirm(t().confirmCV(current().name))) return;
  const { lang } = current();
  state.cvs = state.cvs.filter((c) => c.id !== current().id);
  if (!state.cvs.length) state.cvs.push(newCV(lang));
  state.current = state.cvs[0].id;
  structural();
};

$('backup-save').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ cvs: state.cvs }, null, 2)], { type: 'application/json' }));
  el('a', { href: url, download: 'cv-kopia.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('backup-load').onclick = () => $('backup-file').click();

// Wczytana kopia jest dodawana obok istniejących CV, niczego nie zastępuje.
function importBackup(text) {
  const data = JSON.parse(text);
  if (!Array.isArray(data.cvs) || !data.cvs.length) throw new Error('empty');
  const added = data.cvs.map((c) => clean(c || {}));
  state.cvs.push(...added);
  state.current = added[0].id;
  structural();
}
$('backup-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    importBackup(await file.text());
  } catch (err) {
    alert(t().badBackup);
  }
  e.target.value = '';
});

$('pdf').onclick = () => {
  clearTimeout(timer);
  save();
  render();
  window.print();
};
window.addEventListener('resize', fit);
window.addEventListener('pagehide', save);

buildEditor();
render();
