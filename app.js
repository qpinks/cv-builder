'use strict';

const KEY = 'cv-builder-v1';
const RODO = 'Wyrażam zgodę na przetwarzanie moich danych osobowych w celu prowadzenia rekrutacji na aplikowane przeze mnie stanowisko, zgodnie z Rozporządzeniem Parlamentu Europejskiego i Rady (UE) 2016/679 (RODO).';
const TEMPLATES = { granat: 'Granat', duet: 'Duet', klasyk: 'Klasyk', pasek: 'Pasek', minimal: 'Minimal' };
const SIDEBAR = ['granat', 'duet'];
const COLORS = ['#14365c', '#1f5c4a', '#6b2737', '#45336b', '#2b2f36'];

// Pola: [klucz, etykieta, typ, limit znaków]. Limity pilnują, żeby układ się nie rozsypał.
const PERSONAL = [['name', 'Imię i nazwisko', 'input', 50], ['role', 'Stanowisko', 'input', 80], ['email', 'E-mail', 'input', 60],
  ['phone', 'Telefon', 'input', 30], ['city', 'Miasto', 'input', 60], ['link', 'Link (LinkedIn, portfolio)', 'input', 90],
  ['summary', 'O mnie', 'area', 600]];
const TEXT = ['text', 'Opis (każda linia to osobny punkt)', 'area', 900];
const TYPES = {
  experience: { label: 'Doświadczenie', bullets: true, fields: [['title', 'Stanowisko', 'input', 80], ['org', 'Firma', 'input', 80], ['date', 'Daty', 'input', 40], TEXT] },
  projects: { label: 'Projekty', bullets: true, fields: [['title', 'Nazwa projektu', 'input', 80], ['org', 'Technologie / rola', 'input', 80], ['date', 'Daty lub link', 'input', 60], TEXT] },
  education: { label: 'Wykształcenie', fields: [['title', 'Uczelnia / szkoła', 'input', 90], ['org', 'Kierunek', 'input', 120], ['date', 'Daty', 'input', 40], ['text', 'Opis', 'area', 500]] },
  skills: { label: 'Umiejętności', side: true, fields: [['title', 'Kategoria', 'input', 50], ['text', 'Lista', 'area', 300]] },
  languages: { label: 'Języki', side: true, fields: [['title', 'Język', 'input', 30], ['org', 'Poziom', 'input', 50]] },
  courses: { label: 'Kursy i certyfikaty', side: true, fields: [['title', 'Nazwa', 'input', 90], ['org', 'Organizator', 'input', 60], ['date', 'Data', 'input', 30]] },
  custom: { label: 'Własny blok', fields: [['title', 'Tytuł', 'input', 80], ['text', 'Treść', 'area', 900]] }
};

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
const newBlock = (type) => ({ id: uid(), type, title: TYPES[type].label, items: [emptyItem(type)] });
const newCV = () => ({
  id: uid(), name: 'Moje CV', template: 'granat', color: COLORS[0], rodo: true, updated: Date.now(),
  personal: Object.fromEntries(PERSONAL.map(([k]) => [k, ''])),
  blocks: ['experience', 'education', 'skills', 'languages'].map(newBlock)
});

// Czyści dane z pliku lub z pamięci, żeby uszkodzony wpis nie zepsuł aplikacji.
function clean(raw) {
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const cv = newCV();
  cv.name = str(raw.name, 60) || cv.name;
  if (Object.hasOwn(TEMPLATES, raw.template)) cv.template = raw.template;
  if (COLORS.includes(raw.color)) cv.color = raw.color;
  cv.rodo = raw.rodo !== false;
  cv.updated = Number(raw.updated) || Date.now();
  for (const [k, , , max] of PERSONAL) cv.personal[k] = str(raw.personal?.[k], max);
  cv.blocks = (Array.isArray(raw.blocks) ? raw.blocks : [])
    .filter((b) => b && Object.hasOwn(TYPES, b.type))
    .map((b) => ({
      id: uid(), type: b.type, title: str(b.title, 40),
      items: (Array.isArray(b.items) ? b.items : []).map((it) =>
        Object.fromEntries(TYPES[b.type].fields.map(([k, , , max]) => [k, str(it?.[k], max)])))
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
    warn('Nie udało się odczytać zapisanych danych. Wczytaj kopię zapasową.');
  }
  const cv = newCV();
  return { cvs: [cv], current: cv.id };
}

let state = load();
const current = () => state.cvs.find((c) => c.id === state.current) || state.cvs[0];

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    warn('Przeglądarka nie zapisuje danych. Zrób kopię zapasową przed zamknięciem strony.');
  }
}

let timer = 0;
function changed() {
  current().updated = Date.now();
  clearTimeout(timer);
  timer = setTimeout(() => { save(); render(); }, 150);
}

/* ---------- Edytor ---------- */

function field(target, [key, label, kind, max]) {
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

function controls(list, i, what) {
  const filled = () => Object.values(list[i].items ? Object.assign({}, ...list[i].items) : list[i]).some(Boolean);
  return [
    button('↑', () => { move(list, i, -1); structural(); }, { disabled: i === 0, title: 'W górę' }),
    button('↓', () => { move(list, i, 1); structural(); }, { disabled: i === list.length - 1, title: 'W dół' }),
    button('✕', () => {
      if (filled() && !confirm(`Usunąć ${what}?`)) return;
      list.splice(i, 1);
      structural();
    }, { title: 'Usuń' })
  ];
}

function buildEditor() {
  const cv = current();
  state.current = cv.id;

  $('cv-select').replaceChildren(...[...state.cvs].sort((a, b) => b.updated - a.updated).map((c) =>
    el('option', { value: c.id, selected: c.id === cv.id, textContent: `${c.name} · ${new Date(c.updated).toLocaleDateString('pl-PL')}` })));
  $('cv-name').value = cv.name;
  $('rodo').checked = cv.rodo;

  $('templates').replaceChildren(...Object.entries(TEMPLATES).map(([id, label]) =>
    button(label, () => { cv.template = id; structural(); }, { className: id === cv.template ? 'on' : '' })));
  $('colors').replaceChildren(...COLORS.map((color) => {
    const b = button('', () => { cv.color = color; structural(); }, { className: 'swatch' + (color === cv.color ? ' on' : ''), title: color });
    b.style.background = color;
    return b;
  }));

  $('personal').replaceChildren(el('h2', { textContent: 'Dane osobowe' }), ...PERSONAL.map((f) => field(cv.personal, f)));

  $('blocks').replaceChildren(...cv.blocks.map((block, bi) => {
    const title = el('input', { value: block.title, maxLength: 40, ariaLabel: 'Nazwa bloku' });
    title.addEventListener('input', () => { block.title = title.value; changed(); });
    const items = block.items.map((item, ii) => el('div', { className: 'item' },
      el('div', { className: 'row' }, ...controls(block.items, ii, 'tę pozycję')),
      ...TYPES[block.type].fields.map((f) => field(item, f))));
    return el('div', { className: 'block' },
      el('div', { className: 'block-head' }, title, ...controls(cv.blocks, bi, 'cały blok')),
      ...items,
      button('+ Dodaj pozycję', () => { block.items.push(emptyItem(block.type)); structural(); }));
  }));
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
  const sidebar = SIDEBAR.includes(cv.template);
  const main = [];
  const side = [];
  const head = [];
  const identity = [p.name.trim() && unit('div', 'name', p.name), p.role.trim() && unit('div', 'role', p.role)].filter(Boolean);
  const summary = lines(p.summary).map((s) => unit('p', 'summary', s));

  if (sidebar) {
    main.push(...identity, ...summary);
    const contacts = contactUnits(p, 'contact');
    if (contacts.length) side.push(unit('h2', 'sec', 'Kontakt', true), ...contacts);
  } else {
    head.push(...identity);
    const contacts = contactUnits(p, 'contact-inline');
    if (contacts.length) head.push(el('div', { className: 'contacts' }, ...contacts));
    main.push(...summary);
  }
  for (const block of cv.blocks) {
    (sidebar && TYPES[block.type].side ? side : main).push(...blockUnits(block));
  }
  if (cv.rodo) main.push(unit('div', 'rodo', RODO));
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

function render() {
  const cv = current();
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

const EXAMPLE = {
  name: 'Przykład', template: 'granat',
  personal: { name: 'Anna Przykładowa', role: 'Junior Marketing Specialist', email: 'anna@example.com', phone: '000 000 000', city: 'Poznań', link: 'example.com/anna', summary: 'To przykładowe CV. Pokazuje, jak wygląda wypełniony szablon.' },
  blocks: [
    { type: 'experience', title: 'Doświadczenie', items: [{ title: 'Stażystka ds. marketingu', org: 'Firma Przykładowa', date: '2025', text: 'Przygotowywałam posty i grafiki.\nProwadziłam kalendarz publikacji.' }] },
    { type: 'projects', title: 'Projekty', items: [{ title: 'Strona koła naukowego', org: 'Figma', date: '2025', text: 'Zaprojektowałam układ i treści.' }] },
    { type: 'education', title: 'Wykształcenie', items: [{ title: 'Uczelnia Przykładowa', org: 'Zarządzanie', date: '2023–2026', text: '' }] },
    { type: 'skills', title: 'Umiejętności', items: [{ title: 'Grafika', text: 'Figma, Canva' }, { title: 'Analiza', text: 'Arkusze Google' }] },
    { type: 'languages', title: 'Języki', items: [{ title: 'Polski', org: 'ojczysty' }, { title: 'Angielski', org: 'B1' }] }
  ]
};

$('add-block').replaceChildren(...Object.entries(TYPES).map(([type, t]) =>
  button('+ ' + t.label, () => { current().blocks.push(newBlock(type)); structural(); })));
$('cv-select').addEventListener('change', (e) => { state.current = e.target.value; save(); buildEditor(); render(); });
$('cv-name').addEventListener('input', (e) => { current().name = e.target.value; changed(); });
$('cv-name').addEventListener('change', buildEditor);
$('rodo').addEventListener('change', (e) => { current().rodo = e.target.checked; changed(); });
$('cv-new').onclick = () => addCV(newCV());
$('cv-copy').onclick = () => addCV({ ...clean(current()), name: (current().name + ' (kopia)').slice(0, 60), updated: Date.now() });
$('cv-example').onclick = () => addCV(clean(EXAMPLE));
$('cv-delete').onclick = () => {
  if (!confirm(`Usunąć „${current().name}”? Tego nie da się cofnąć.`)) return;
  state.cvs = state.cvs.filter((c) => c.id !== current().id);
  if (!state.cvs.length) state.cvs.push(newCV());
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
    alert('To nie jest kopia z kreatora CV.');
  }
  e.target.value = '';
});

$('pdf').onclick = () => {
  clearTimeout(timer);
  save();
  render();
  window.print();
};
window.addEventListener('beforeprint', () => { document.title = current().name || 'CV'; });
window.addEventListener('afterprint', () => { document.title = 'Kreator CV'; });
window.addEventListener('resize', fit);
window.addEventListener('pagehide', save);

buildEditor();
render();
