'use strict';

const KEY = 'cv-builder-v1';
const TEMPLATES = ['granat', 'duet', 'klasyk', 'pasek', 'minimal', 'kula', 'bloki']; // nazwy są w L
// Ustawienia „Dostosuj”: każdy szablon ma własne warianty, dobrane do jego stylu. Pierwsza wartość to ustawienie
// z szablonu. Zmieniony wybór ląduje w cv.layout, a zmiana szablonu go czyści. Klasy v-klucz-wartość dostaje kartka (styles.css).
const VARIANTS = {
  granat: { side: ['left', 'right'], width: ['normal', 'narrow', 'wide'], name: ['inmain', 'inpanel'] },
  duet: { side: ['right', 'left'], panel: ['grey', 'outline'], accent: ['none', 'edge', 'top'] },
  klasyk: { align: ['centered', 'flush'], side: ['none', 'right', 'left'] },
  pasek: { align: ['flush', 'centered'], contacts: ['row', 'column'], side: ['none', 'left', 'right'] },
  minimal: { heads: ['bar', 'underline', 'plain'], strip: ['none', 'stripe'], side: ['none', 'left', 'right'] },
  kula: {},
  bloki: {}
};
const KEEP_HEADER = ['klasyk', 'pasek', 'minimal']; // przy kolumnie bocznej zostaje nagłówek na całą szerokość
const layoutOf = (cv) => {
  const out = {};
  for (const [key, values] of Object.entries(VARIANTS[cv.template])) {
    out[key] = values.includes(cv.layout?.[key]) ? cv.layout[key] : values[0];
  }
  return out;
};
const hasSide = (cv) => ['left', 'right'].includes(layoutOf(cv).side);
const MONO = ['kula', 'bloki']; // czarno-białe szablony ze znaków, bez wyboru koloru
const COLORS = ['#14365c', '#1f5c4a', '#6b2737', '#45336b', '#2b2f36',
  '#1d4ed8', '#0f5e6e', '#3f5a1d', '#7a4a12', '#9a3412', '#8a2f5a', '#111111'];
const LANGS = { pl: 'Polski', en: 'English' };
const MAX_LINKS = 2; // dodatkowe linki poza pierwszym (razem trzy)
const KEPT_LINKS = 5; // tyle wczytujemy, żeby nie skasować linków zapisanych przed limitem
const LINK_STUB = 'example.com/portfolio';
// Telefon (też obrócony poziomo); reszta to układ „komputer”. Te same warunki są w draft.css i phone.css.
const PHONE = window.matchMedia('(max-width: 800px), (max-height: 500px) and (pointer: coarse)');
// Jaką klawiaturę ma pokazać telefon.
const KEYBOARD = { email: 'email', phone: 'tel', link: 'url' };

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

// personal i fields to etykiety w edytorze. example to słowa-zaślepki w nowym CV i nowych blokach, tłumaczone przy zmianie języka.
const L = {
  pl: {
    locale: 'pl-PL',
    templates: { granat: 'Panel', duet: 'Duet', klasyk: 'Klasyk', pasek: 'Pasek', minimal: 'Minimal', kula: '# Kula', bloki: '# Bloki' },
    ui: {
      title: 'Kreator CV', reset: 'Zresetuj szablon', blank: 'Czysty szablon',
      addBlock: 'Dodaj blok', rodoCheck: 'Dodaj klauzulę RODO', pdf: 'Pobierz PDF',
      printHint: 'W oknie drukowania wybierz „Zapisz jako PDF”, rozmiar A4 i włącz drukowanie tła.',
      pdfBusy: 'Przygotowuję PDF…', pdfDone: 'PDF pobrany', pdfFailed: 'Nie udało się przygotować pliku. Otwieram okno drukowania.',
      saveVersion: 'Zapisz wersję', versionName: 'Nazwa', versionNote: 'Opis (nieobowiązkowy)', cancel: 'Anuluj', confirmSave: 'Zapisz',
      color: 'Kolor', myCvs: 'Moje CV', fileName: 'Nazwa na liście CV',
      cvCopy: 'Kopiuj', cvDelete: 'Usuń', look: 'Wygląd',
      // telefon (phone.js)
      style: 'Styl', add: 'Dodaj', more: 'Więcej', done: 'Gotowe', next: 'Dalej', language: 'Język', rodoTitle: 'RODO',
      preview: 'Podgląd', close: 'Zamknij', moveItem: 'Przesuń pozycję', removeItem: 'Usuń pozycję', fitView: 'Dopasuj kartkę', zoomIn: 'Powiększ', zoomOut: 'Pomniejsz', reorder: 'Kolejność', reorderHint: 'Przeciągnij ⠿, aby zmienić kolejność pozycji',
      backToCv: 'CV', newCv: 'Nowe CV', saveCurrentQ: 'Zapisać obecne CV, zanim zaczniesz nowe?', saveYes: 'Tak, zapisz', dontSave: 'Nie zapisuj',
      newType: 'Jakie CV zaczynasz?', typeBlank: 'Czysty', typeBlankText: 'Tylko imię i dane kontaktowe. Bloki dodajesz sam.',
      typeTemplate: 'Szablonowy', typeTemplateText: 'Typowe bloki z tekstami przykładowymi: doświadczenie, wykształcenie, umiejętności, języki.',
      tweak: 'Dostosuj',
      photo: { title: 'Zdjęcie', add: 'Dodaj zdjęcie', change: 'Zmień zdjęcie', remove: 'Usuń zdjęcie', shape: 'Kształt', zoom: 'Powiększenie', shapes: { circle: 'Koło', round: 'Zaokrąglony', rect: 'Prostokąt' }, hint: 'Przeciągnij zdjęcie, żeby ustawić kadr.', optional: 'Nieobowiązkowe. Zdjęcie zostaje tylko w tej przeglądarce i w pobranym PDF.', bad: 'Nie udało się wczytać tego pliku. Wybierz zdjęcie JPG, PNG lub WebP.', mono: 'Szablony # Kula i # Bloki nie pokazują zdjęcia.', confirm: 'Usunąć zdjęcie z tego CV?' },
      opt: { side: 'Kolumna boczna', width: 'Szerokość panelu', name: 'Imię i nazwisko', panel: 'Panel', accent: 'Akcent', align: 'Nagłówek', contacts: 'Kontakty', heads: 'Nagłówki sekcji', strip: 'Pasek z boku' },
      val: { none: 'Brak', left: 'Po lewej', right: 'Po prawej', narrow: 'Wąski', normal: 'Normalny', wide: 'Szeroki', inmain: 'W treści', inpanel: 'W panelu', grey: 'Szary', outline: 'Biały z linią', edge: 'Linia przy panelu', top: 'Pasek u góry', centered: 'Wyśrodkowany', flush: 'Do lewej', row: 'W rzędzie', column: 'W kolumnie', bar: 'Kreska z boku', underline: 'Podkreślenie', plain: 'Sam tekst', stripe: 'Cienki pasek' },
      pickStyle: 'Wybierz styl', prevStyle: 'Poprzedni styl', nextStyle: 'Następny styl', createCv: 'Utwórz CV', back: 'Wstecz',
      saveThis: 'Zapisz tę wersję w Moich CV', saveThisHint: 'Jeśli taka sama wersja jest już zapisana, drugiej kopii nie będzie.',
      introTitle: 'Dane do Twojego CV', introText: 'Wszystko, co tu wpiszesz, pojawi się na Twoim CV: imię, stanowisko, kontakt i kilka zdań o Tobie. Po „Dalej” zobaczysz kartkę CV i dodasz kolejne bloki, np. doświadczenie.', deleteBlock: 'Usuń blok',
      hint: 'Dotknij bloku, aby go zmienić. Przytrzymaj blok, aby przenieść go w inne miejsce.', hintOk: 'Rozumiem',
      undo: 'Cofnij', removedBlock: 'Usunięto blok', removedItem: 'Usunięto pozycję',
      emptyBlocks: 'Puste bloki (nie widać ich na CV)',
      stubsTitle: 'Na CV zostały teksty przykładowe', stubsText: 'Dotknij bloku, aby go poprawić.', stubsFix: 'Popraw', stubsAnyway: 'Pobierz mimo to'
    },
    personalTitle: 'Dane osobowe', contact: 'Kontakt', addItem: '+ Dodaj pozycję', blockName: 'Nazwa bloku', addLink: '+ Dodaj link', bwOnly: 'Ten szablon jest czarno-biały',
    confirmReset: (name) => `Zresetować „${name}”? Wpisane w tej wersji dane zastąpią teksty przykładowe.`,
    confirmBlank: (name) => `Wyczyścić „${name}”? Wszystkie bloki zostaną usunięte, a dane osobowe zastąpią teksty przykładowe.`,
    rodoAfter: 'Po treści', rodoBottom: 'Na dole strony',
    up: 'W górę', down: 'W dół', remove: 'Usuń',
    confirmItem: 'Usunąć tę pozycję?', confirmBlock: 'Usunąć cały blok?',
    confirmCV: (name) => `Usunąć „${name}”? Tego nie da się cofnąć.`,
    cvName: 'Moje CV', copySuffix: ' (kopia)',
    noSave: 'Przeglądarka nie zapisuje danych. Pobierz PDF przed zamknięciem strony.',
    damaged: 'Nie udało się odczytać zapisanych danych.',
    rodo: 'Wyrażam zgodę na przetwarzanie moich danych osobowych w celu prowadzenia rekrutacji na aplikowane przeze mnie stanowisko, zgodnie z Rozporządzeniem Parlamentu Europejskiego i Rady (UE) 2016/679 (RODO).',
    personal: { name: 'Imię i nazwisko', role: 'Stanowisko', email: 'E-mail', phone: 'Telefon', city: 'Miasto', link: 'Link (LinkedIn, portfolio)', summary: 'O mnie' },
    example: {
      personal: { name: 'Imię i nazwisko', role: 'Stanowisko', email: 'email@example.com', phone: 'Numer telefonu', city: 'Miasto', link: 'example.com/profil', summary: 'Kilka zdań o Tobie: czym się zajmujesz i czego szukasz.' },
      experience: [{ title: 'Stanowisko', org: 'Nazwa firmy', date: 'Daty', text: 'Twoje zadanie lub osiągnięcie.\nKolejne zadanie lub osiągnięcie.' }],
      projects: [{ title: 'Nazwa projektu', org: 'Technologie / rola', date: 'Daty', text: 'Co powstało w projekcie.' }],
      education: [{ title: 'Nazwa uczelni', org: 'Kierunek', date: 'Daty', text: '' }],
      skills: [{ title: 'Kategoria', text: 'Lista umiejętności' }, { title: 'Kategoria', text: 'Lista umiejętności' }],
      languages: [{ title: 'Język', org: 'Poziom' }, { title: 'Język', org: 'Poziom' }],
      courses: [{ title: 'Nazwa kursu', org: 'Organizator', date: 'Data' }],
      custom: [{ title: 'Tytuł', text: 'Treść' }]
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
    templates: { granat: 'Sidebar', duet: 'Duo', klasyk: 'Classic', pasek: 'Stripe', minimal: 'Minimal', kula: '# Sphere', bloki: '# Blocks' },
    ui: {
      title: 'CV Builder', reset: 'Reset template', blank: 'Blank template',
      addBlock: 'Add a section', rodoCheck: 'Add GDPR consent clause', pdf: 'Download PDF',
      printHint: 'In the print window choose “Save as PDF”, A4 paper size, and turn on background printing.',
      pdfBusy: 'Preparing PDF…', pdfDone: 'PDF downloaded', pdfFailed: 'Could not prepare the file. Opening the print window.',
      saveVersion: 'Save version', versionName: 'Name', versionNote: 'Description (optional)', cancel: 'Cancel', confirmSave: 'Save',
      color: 'Colour', myCvs: 'My CVs', fileName: 'Name in CV list',
      cvCopy: 'Duplicate', cvDelete: 'Delete', look: 'Design',
      style: 'Style', add: 'Add', more: 'More', done: 'Done', next: 'Next', language: 'Language', rodoTitle: 'GDPR',
      preview: 'Preview', close: 'Close', moveItem: 'Move entry', removeItem: 'Delete entry', fitView: 'Fit card', zoomIn: 'Zoom in', zoomOut: 'Zoom out', reorder: 'Order', reorderHint: 'Drag ⠿ to change the order of entries',
      backToCv: 'CV', newCv: 'New CV', saveCurrentQ: 'Save the current CV before starting a new one?', saveYes: 'Yes, save', dontSave: 'Don\'t save',
      newType: 'What are you starting?', typeBlank: 'Blank', typeBlankText: 'Just your name and contact details. You add the sections yourself.',
      typeTemplate: 'From template', typeTemplateText: 'Typical sections with sample text: experience, education, skills, languages.',
      tweak: 'Customize',
      photo: { title: 'Photo', add: 'Add a photo', change: 'Change photo', remove: 'Remove photo', shape: 'Shape', zoom: 'Zoom', shapes: { circle: 'Circle', round: 'Rounded', rect: 'Rectangle' }, hint: 'Drag the photo to set the crop.', optional: 'Optional. The photo stays in this browser and in the PDF you download.', bad: 'Could not load this file. Choose a JPG, PNG or WebP photo.', mono: 'The # Kula and # Bloki templates do not show a photo.', confirm: 'Remove the photo from this CV?' },
      opt: { side: 'Side column', width: 'Panel width', name: 'Name', panel: 'Panel', accent: 'Accent', align: 'Header', contacts: 'Contacts', heads: 'Section headings', strip: 'Side strip' },
      val: { none: 'None', left: 'Left', right: 'Right', narrow: 'Narrow', normal: 'Normal', wide: 'Wide', inmain: 'In content', inpanel: 'In panel', grey: 'Grey', outline: 'White with line', edge: 'Line by panel', top: 'Top strip', centered: 'Centred', flush: 'Left', row: 'In a row', column: 'In a column', bar: 'Side bar', underline: 'Underline', plain: 'Text only', stripe: 'Thin strip' },
      pickStyle: 'Choose a style', prevStyle: 'Previous style', nextStyle: 'Next style', createCv: 'Create CV', back: 'Back',
      saveThis: 'Save this version in My CVs', saveThisHint: 'If the same version is already saved, no second copy is made.',
      introTitle: 'Details for your CV', introText: 'Everything you enter here will appear on your CV: name, job title, contact details and a few words about you. After “Next” you will see the CV page and can add more sections, such as experience.', deleteBlock: 'Delete section',
      hint: 'Tap a section to edit it. Press and hold a section to move it.', hintOk: 'Got it',
      undo: 'Undo', removedBlock: 'Section deleted', removedItem: 'Entry deleted',
      emptyBlocks: 'Empty sections (not shown on the CV)',
      stubsTitle: 'Your CV still has example text', stubsText: 'Tap a section to fix it.', stubsFix: 'Fix', stubsAnyway: 'Download anyway'
    },
    personalTitle: 'Personal details', contact: 'Contact', addItem: '+ Add entry', blockName: 'Section name', addLink: '+ Add link', bwOnly: 'This template is black and white',
    confirmReset: (name) => `Reset “${name}”? What you typed in this version will be replaced with example text.`,
    confirmBlank: (name) => `Clear “${name}”? All sections will be removed and personal details replaced with example text.`,
    rodoAfter: 'After content', rodoBottom: 'Bottom of page',
    up: 'Move up', down: 'Move down', remove: 'Delete',
    confirmItem: 'Delete this entry?', confirmBlock: 'Delete the whole section?',
    confirmCV: (name) => `Delete “${name}”? This cannot be undone.`,
    cvName: 'My CV', copySuffix: ' (copy)',
    noSave: 'The browser is not saving your data. Download the PDF before closing the page.',
    damaged: 'Saved data could not be read.',
    rodo: 'I consent to the processing of my personal data for the purposes of the recruitment process for the position I am applying for, in accordance with Regulation (EU) 2016/679 of the European Parliament and of the Council (GDPR).',
    personal: { name: 'Full name', role: 'Job title', email: 'E-mail', phone: 'Phone', city: 'City', link: 'Link (LinkedIn, portfolio)', summary: 'About me' },
    example: {
      personal: { name: 'First and last name', role: 'Job title', email: 'email@example.com', phone: 'Phone number', city: 'City', link: 'example.com/profile', summary: 'A few words about you: what you do and what you are looking for.' },
      experience: [{ title: 'Job title', org: 'Company name', date: 'Dates', text: 'Your task or achievement.\nAnother task or achievement.' }],
      projects: [{ title: 'Project name', org: 'Tools / role', date: 'Dates', text: 'What you made in the project.' }],
      education: [{ title: 'University name', org: 'Field of study', date: 'Dates', text: '' }],
      skills: [{ title: 'Category', text: 'List of skills' }, { title: 'Category', text: 'List of skills' }],
      languages: [{ title: 'Language', org: 'Level' }, { title: 'Language', org: 'Level' }],
      courses: [{ title: 'Course name', org: 'Provider', date: 'Date' }],
      custom: [{ title: 'Title', text: 'Content' }]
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

// cloneNode nie kopiuje rysunków z canvas (szablony # Kula i # Bloki), więc przenosimy je osobno.
function cloneWithCanvases(node) {
  const copy = node.cloneNode(true);
  const drawings = node.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((canvas, i) => canvas.getContext('2d').drawImage(drawings[i], 0, 0));
  return copy;
}

/* ---------- Dane ---------- */

const emptyItem = (type) => Object.fromEntries(TYPES[type].fields.map(([k]) => [k, '']));
// Nowy blok i nowa pozycja dostają słowa-zaślepki, żeby od razu było je widać na kartce.
const stubItem = (type, lang, i = 0) => ({ ...emptyItem(type), ...L[lang].example[type][i] });
const newBlock = (type, lang) => ({ id: uid(), type, title: L[lang].types[type].label, items: L[lang].example[type].map((_, i) => stubItem(type, lang, i)) });
const newCV = (lang = 'pl', types = ['experience', 'education', 'skills', 'languages']) => ({
  id: uid(), name: L[lang].cvName, note: '', lang, template: 'granat', color: COLORS[0], rodo: true, rodoBottom: false, updated: Date.now(),
  personal: { ...L[lang].example.personal },
  links: [],
  blocks: types.map((type) => newBlock(type, lang))
});

// Czyści dane z pliku lub z pamięci, żeby uszkodzony wpis nie zepsuł aplikacji.
function clean(raw) {
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const cv = newCV(raw.lang === 'en' ? 'en' : 'pl');
  cv.name = str(raw.name, 60) || cv.name;
  cv.note = str(raw.note, 200);
  if (TEMPLATES.includes(raw.template)) cv.template = raw.template;
  if (COLORS.includes(raw.color)) cv.color = raw.color;
  // Z pliku przyjmujemy tylko ustawienia, które ten szablon zna.
  const layout = {};
  for (const [key, values] of Object.entries(VARIANTS[cv.template])) {
    if (values.includes(raw.layout?.[key])) layout[key] = raw.layout[key];
  }
  if (Object.keys(layout).length) cv.layout = layout;
  cv.rodo = raw.rodo !== false;
  cv.rodoBottom = raw.rodoBottom === true;
  cv.updated = Number(raw.updated) || Date.now();
  const photo = Photo.sanitize(raw.photo);
  if (photo) cv.photo = photo;
  for (const [k, , max] of PERSONAL) cv.personal[k] = str(raw.personal?.[k], max);
  cv.links = (Array.isArray(raw.links) ? raw.links : []).slice(0, KEPT_LINKS).map((link) => str(link, 90));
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
Photo.prime(state.cvs);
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

// Pole tekstowe rośnie razem z tekstem, bez uchwytu do rozciągania. Wysokość liczymy też wtedy,
// gdy pole dopiero się pokaże albo zmieni szerokość (tekst łamie się wtedy inaczej).
function autosize(area) {
  let width = 0;
  const grow = () => {
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + area.offsetHeight - area.clientHeight}px`;
  };
  area.addEventListener('input', grow);
  new ResizeObserver(() => {
    if (area.offsetWidth === width) return;
    width = area.offsetWidth;
    if (width) grow();
  }).observe(area);
}

function field(target, [key, kind, max], label) {
  const input = el(kind === 'area' ? 'textarea' : 'input', { value: target[key], maxLength: max });
  if (kind === 'area') autosize(input);
  input.dataset.key = key;
  const keyboard = typeof key === 'number' ? 'url' : KEYBOARD[key]; // liczba = kolejny link
  if (keyboard) {
    input.inputMode = keyboard;
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('autocorrect', 'off');
  }
  input.addEventListener('input', () => { target[key] = input.value; changed(); });
  // Kliknięta zaślepka zaznacza się cała, więc wystarczy zacząć pisać.
  input.addEventListener('click', () => { if (isStub(input.value)) input.select(); });
  return el('label', {}, label, input);
}

function isStub(value) {
  const { personal, ...blocks } = t().example;
  return value === LINK_STUB || value !== '' && [personal, ...Object.values(blocks).flat()].some((x) => Object.values(x).includes(value));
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
    button('↑', () => { move(list, i, -1); structural(); }, { disabled: i === 0, title: t().up, className: 'up' }),
    button('↓', () => { move(list, i, 1); structural(); }, { disabled: i === list.length - 1, title: t().down, className: 'down' }),
    button('✕', () => {
      // Na telefonie bez pytania: przez kilka sekund można to cofnąć (phone.js).
      const undo = PHONE.matches && Boolean($('toast'));
      if (filled() && !undo && !confirm(question)) return;
      const [value] = list.splice(i, 1);
      structural();
      document.dispatchEvent(new CustomEvent('removed', { detail: { list, index: i, value } }));
    }, { title: t().remove, className: 'remove' })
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
  for (const block of cv.blocks) {
    if (block.title === old.types[block.type].label) block.title = L[lang].types[block.type].label;
  }
  cv.lang = lang;
  structural();
}

/* ---------- Przyciski i listy wspólne dla komputera i telefonu (phone.js) ---------- */

const langButtons = (cv) => Object.entries(LANGS).map(([id, label]) =>
  button(label, () => setLang(id), { className: id === cv.lang ? 'on' : '' }));

const rodoButtons = (cv, text) => [[false, text.rodoAfter], [true, text.rodoBottom]].map(([bottom, label]) =>
  button(label, () => { cv.rodoBottom = bottom; structural(); }, { className: bottom === cv.rodoBottom ? 'on' : '' }));

// Zmiana szablonu idzie przez motion.restyle: stara kartka rozpływa się nad nową (phone.js na telefonie,
// motion.crossfade w card.js na komputerze). Zanim wszystko się załaduje, zmiana jest natychmiastowa.
const motion = { restyle: (apply) => apply() };

// Nowy szablon to nowy punkt startowy: ustawienia kolumny i paska wracają do tych z szablonu.
function setTemplate(cv, id) {
  cv.template = id;
  delete cv.layout;
}

// Ustawienia „Dostosuj” (desktop: menu pod kartką, telefon: arkusz Styl). Te same wiersze w obu miejscach,
// a ich lista zależy od szablonu (VARIANTS).
function tweakRows(cv, text) {
  const ui = text.ui;
  const now = layoutOf(cv);
  const pick = (key, value) => motion.restyle(() => { cv.layout = { ...layoutOf(cv), [key]: value }; structural(); });
  // Kontakty w pasku są tylko wtedy, gdy nie ma kolumny bocznej (z kolumną idą do niej).
  return Object.entries(VARIANTS[cv.template]).filter(([key]) => !(key === 'contacts' && hasSide(cv))).map(([key, values]) =>
    el('div', { className: 'tweak' }, el('h4', { textContent: ui.opt[key] }),
      el('div', { className: 'row' }, ...values.map((v) => button(ui.val[v], () => pick(key, v), { className: v === now[key] ? 'on' : '' })))));
}

const templateButtons = (cv, text) => TEMPLATES.map((id) =>
  button(text.templates[id], () => motion.restyle(() => { setTemplate(cv, id); structural(); }), { className: id === cv.template ? 'on' : '' }));

// Kolor zmienia się na miejscu: istniejące kartki dostają nową wartość --accent i barwa płynnie przechodzi
// (draft.css). Nic nie jest rysowane od nowa, więc nic nie mruga, ani kartka, ani miniatury w karuzeli.
function setColor(cv, color) {
  if (cv.color === color) return;
  cv.color = color;
  cv.updated = Date.now();
  save();
  for (const page of document.querySelectorAll('#pages .page')) page.style.setProperty('--accent', color);
  for (const carousel of document.querySelectorAll('#sheet .carousel')) carousel.recolor(color);
  for (const swatch of document.querySelectorAll('#colors .swatch, #sheet .swatch')) swatch.classList.toggle('on', swatch.title === color);
  const dot = $('palette')?.querySelector('summary');
  if (dot && !MONO.includes(cv.template)) dot.style.background = color;
}

function colorButtons(cv, picked = () => {}) {
  return COLORS.map((color) => {
    const b = button('', () => { picked(); setColor(cv, color); }, { className: 'swatch' + (color === cv.color ? ' on' : ''), title: color });
    b.style.background = color;
    return b;
  });
}

// Dodany blok znika z listy. Własnych bloków może być kilka.
const missingTypes = (cv) => Object.keys(TYPES).filter((type) => type === 'custom' || !cv.blocks.some((b) => b.type === type));

const newestFirst = () => [...state.cvs].sort((a, b) => b.updated - a.updated);
// Domyślna nazwa ma już datę na końcu, więc nie dopisujemy jej drugi raz.
const versionLabel = (c, text) => (/\d{2}[./]\d{2}[./]\d{4}( \(\d+\))?$/.test(c.name) ? c.name : `${c.name} · ${new Date(c.updated).toLocaleDateString(text.locale)}`);

function versionRows(cv, text, picked = () => {}) {
  return newestFirst().map((c) => {
    const trash = button('', () => deleteCV(c), { className: 'trash', ariaLabel: `${text.remove} ${c.name}` });
    trash.innerHTML = TRASH; // stały rysunek, bez tekstu użytkownika
    trash.dataset.tip = text.remove;
    const pick = button('', () => { picked(); selectCV(c.id); }, { className: 'pick' });
    pick.append(el('span', { textContent: versionLabel(c, text) }));
    if (c.note) pick.append(el('small', { textContent: c.note, title: c.note }));
    return el('div', { className: 'version' + (c.id === cv.id ? ' on' : '') }, pick, trash);
  });
}

const TRASH = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';

// Kolejne linki pod pierwszym: portfolio, GitHub, media społecznościowe.
function linkFields(cv) {
  const rows = cv.links.map((_, i) => el('div', { className: 'link-row' },
    field(cv.links, [i, 'input', 90], `Link ${i + 2}`),
    button('✕', () => { cv.links.splice(i, 1); structural(); }, { title: t().remove })));
  if (cv.links.length < MAX_LINKS) {
    rows.push(button(t().addLink, () => { cv.links.push(LINK_STUB); structural(); }, { className: 'add-link' }));
  }
  return rows;
}

function buildEditor() {
  const cv = current();
  const text = t();
  state.current = cv.id;

  document.documentElement.lang = cv.lang;
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = text.ui[node.dataset.i18n];
  if ($('lang')) $('lang').replaceChildren(...langButtons(cv));

  if ($('cv-select')) {
    $('cv-select').replaceChildren(...newestFirst().map((c) => el('option', { value: c.id, selected: c.id === cv.id, textContent: versionLabel(c, text) })));
    $('cv-name').value = cv.name;
  }
  if ($('version-list')) {
    const folder = $('versions').querySelector('summary');
    folder.title = text.ui.myCvs;
    folder.setAttribute('aria-label', text.ui.myCvs);
    folder.dataset.tip = text.ui.myCvs;
    if ($('save-open')) {
      $('save-open').title = $('save-open').dataset.tip = text.ui.saveVersion;
      $('save-open').setAttribute('aria-label', text.ui.saveVersion);
    }
    $('version-list').replaceChildren(...versionRows(cv, text, () => { $('versions').open = false; }));
  }
  $('rodo').checked = cv.rodo;
  if ($('rodo-pos')) {
    $('rodo-pos').hidden = !cv.rodo;
    $('rodo-pos').replaceChildren(...rodoButtons(cv, text));
  }

  const slid = $('templates').scrollLeft; // lista stylów przewija się w bok, więc po przebudowie zostaje w tym samym miejscu
  $('templates').replaceChildren(...templateButtons(cv, text));
  $('templates').scrollLeft = slid;
  const mono = MONO.includes(cv.template);
  $('colors').hidden = mono;
  if ($('palette')) {
    // draft.html: widać tylko aktualny kolor, reszta otwiera się w menu.
    // W czarno-białych szablonach kółko zostaje, tylko nieaktywne, żeby panel nie skakał.
    const dot = $('palette').querySelector('summary');
    $('palette').classList.toggle('off', mono);
    if (mono) $('palette').open = false;
    dot.style.background = mono ? 'linear-gradient(135deg, #111 50%, #fff 50%)' : cv.color;
    dot.title = mono ? text.bwOnly : text.ui.color;
    dot.setAttribute('aria-label', dot.title);
    dot.setAttribute('aria-disabled', String(mono));
  }
  $('colors').replaceChildren(...colorButtons(cv, () => { if ($('palette')) $('palette').open = false; }));
  if ($('tweaks')) {
    // Tak jak kółko z kolorem: w szablonach czarno-białych przycisk zostaje, tylko nieaktywny.
    $('tweaks').classList.toggle('off', mono);
    if (mono) $('tweaks').open = false;
    const tweakSummary = $('tweaks').querySelector('summary');
    tweakSummary.title = mono ? text.bwOnly : text.ui.tweak;
    tweakSummary.setAttribute('aria-disabled', String(mono));
    $('tweak-panel').replaceChildren(...tweakRows(cv, text));
  }

  $('personal').replaceChildren(el('h2', { textContent: text.personalTitle }), Photo.editor(cv, text),
    ...PERSONAL.flatMap((f) => {
      const node = field(cv.personal, f, text.personal[f[0]]);
      return f[0] === 'link' ? [node, ...linkFields(cv)] : [node];
    }));

  $('blocks').replaceChildren(...cv.blocks.map((block, bi) => {
    // Nagłówek zwykłego bloku wynika z jego rodzaju (i języka), więc nie da się go zmienić.
    // Własną nazwę wpisuje się tylko we „Własnym bloku”. Zapisane wcześniej nazwy zostają, jakie były.
    const custom = block.type === 'custom';
    let title;
    if (custom) {
      title = el('input', { value: block.title, maxLength: 40, ariaLabel: text.blockName, placeholder: text.blockName });
      title.addEventListener('input', () => { block.title = title.value; changed(); });
    } else {
      title = el('strong', { className: 'block-name', textContent: block.title.trim() || text.types[block.type].label });
    }
    const items = block.items.map((item, ii) => {
      const fields = TYPES[block.type].fields.map((f) => field(item, f, fieldLabel(cv.lang, block.type, f[0])));
      const [up, down, remove] = controls(block.items, ii, text.confirmItem);
      // Z boku: krzyżyk na górze, pod nim tylko te strzałki, którymi jest dokąd przesunąć.
      const side = block.items.length > 1 && el('div', { className: 'item-side' }, ...[remove, up, down].filter((b) => !b.disabled));
      return el('div', { className: 'item' }, el('div', { className: 'item-fields' }, ...fields), side);
    });
    const head = el('div', { className: custom ? 'block-head' : 'block-head fixed' }, title, ...controls(cv.blocks, bi, text.confirmBlock));
    head.dataset.label = text.blockName; // telefon pokazuje to nad polem nazwy własnego bloku
    const node = el('div', { className: 'block' },
      head,
      ...items,
      button(text.addItem, () => { block.items.push(stubItem(block.type, cv.lang)); structural(); }));
    node.dataset.block = block.id; // telefon pokazuje formularz jednego bloku
    return node;
  }));

  $('add-block').replaceChildren(...missingTypes(cv).map((type) =>
    button('+ ' + text.types[type].label, () => {
      if ($('adder')) $('adder').open = false;
      cv.blocks.push(newBlock(type, cv.lang));
      structural();
    })));
  document.dispatchEvent(new Event('editor-built')); // phone.js odświeża swoje przyciski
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
  for (const node of out) node.dataset.block = block.id; // na telefonie blok na kartce da się dotknąć
  return out;
}

function contactUnits(cv, className) {
  const p = cv.personal;
  return [p.city, p.phone, p.email, p.link, ...cv.links].map((s) => s.trim()).filter(Boolean).map((s) => unit('div', className, s));
}

function content(cv) {
  const p = cv.personal;
  const text = L[cv.lang];
  const sidebar = hasSide(cv);
  const main = [];
  const side = [];
  const head = [];
  const name = p.name.trim() && (cv.template === 'bloki'
    ? el('div', { className: 'name' }, ASCII.name(p.name.trim().toLocaleUpperCase(cv.lang)))
    : unit('div', 'name', p.name));
  const identity = [name, p.role.trim() && unit('div', 'role', p.role)].filter(Boolean);
  const summary = lines(p.summary).map((s) => unit('p', 'summary', s));

  // Dane osobowe i klauzula też są oznaczone, żeby na telefonie otwierać je dotknięciem.
  for (const node of [...identity, ...summary]) node.dataset.block = 'personal';
  // Zdjęcie: w szablonach z nagłówkiem stoi w nagłówku, w pozostałych na górze kolumny bocznej.
  const photo = Photo.unit(cv);
  const inHeader = KEEP_HEADER.includes(cv.template);
  const stacked = cv.template === 'pasek' && layoutOf(cv).contacts === 'column'; // kontakty w kolumnie po prawej w pasku
  let stack = null;
  if (sidebar) {
    // Szablony z nagłówkiem trzymają imię w nim, a kontakty idą do kolumny. Panel może mieć imię na górze kolumny.
    if (inHeader) head.push(...identity);
    else {
      if (photo) side.push(photo);
      if (layoutOf(cv).name === 'inpanel') side.push(...identity);
      else main.push(...identity);
    }
    main.push(...summary);
    const contacts = contactUnits(cv, 'contact');
    if (contacts.length) side.push(unit('h2', 'sec', text.contact, true), ...contacts);
    for (const node of side) node.dataset.block = 'personal';
  } else {
    if (cv.template === 'kula') head.push(ASCII.sphere());
    head.push(...identity);
    const contacts = contactUnits(cv, 'contact-inline');
    if (contacts.length) {
      const box = el('div', { className: stacked ? 'contacts stack' : 'contacts' }, ...contacts);
      if (stacked) stack = box;
      else head.push(box);
    }
    main.push(...summary);
  }
  if (inHeader && (photo || stack)) {
    // Tekst nagłówka, zdjęcie i ewentualna kolumna kontaktów w jednym wierszu (Pasek: zdjęcie z lewej, reszta jak w pozostałych szablonach z prawej).
    const words = el('div', { className: 'head-text' }, ...head);
    head.length = 0;
    head.push(el('div', { className: stack ? 'head-grid stacked' : 'head-grid' }, ...(cv.template === 'pasek' ? [photo, words, stack] : [words, photo])));
  }
  for (const block of cv.blocks) {
    (sidebar && TYPES[block.type].side ? side : main).push(...blockUnits(block));
  }
  if (cv.rodo) {
    const note = unit('div', 'rodo', text.rodo);
    note.dataset.block = 'rodo';
    main.push(note);
  }
  // Szablony ASCII mają nad każdym nagłówkiem przegródkę ze znaków.
  const divider = { kula: ASCII.band, bloki: ASCII.slab }[cv.template];
  if (divider) for (const node of main) if (node.matches('h2.sec')) node.prepend(divider());
  return { head, main, side };
}

function addPage(cv, head) {
  const sidebar = hasSide(cv);
  // Każde ustawienie to klasa v-klucz-wartość; sam styl wynika z szablonu i tych klas (styles.css).
  const variants = Object.entries(layoutOf(cv)).map(([key, value]) => ` v-${key}-${value}`).join('');
  const page = el('div', { className: `page tpl-${cv.template}${variants}${sidebar ? ' has-side' : ''}` });
  page.style.setProperty('--accent', cv.color);
  // Tło kolumny: w szablonach z nagłówkiem leży pod nagłówkiem (w .cols), w pozostałych na całą wysokość kartki.
  const bg = sidebar && el('div', { className: 'bg' });
  if (bg && !KEEP_HEADER.includes(cv.template)) page.append(bg);
  if (head.length) {
    const header = el('header', {}, ...head);
    header.dataset.block = 'personal';
    page.append(header);
  }
  const cols = el('div', { className: 'cols' }, bg && KEEP_HEADER.includes(cv.template) && bg, el('div', { className: 'col main' }), sidebar && el('div', { className: 'col side' }));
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

// Klauzula RODO „na dole strony”: dosuwamy ją marginesem do dolnej krawędzi kolumny.
function dropRodo() {
  const note = document.querySelector('#pages .col.main .rodo');
  if (!note) return;
  const col = note.parentNode;
  const style = getComputedStyle(col);
  const used = note.offsetTop + note.offsetHeight - col.offsetTop;
  const free = col.clientHeight - parseFloat(style.paddingBottom) - used;
  if (free > 1) note.style.marginTop = `${parseFloat(getComputedStyle(note).marginTop) + free - 1}px`;
}

// Tytuł strony to nazwa, którą przeglądarka proponuje dla PDF: „CV Imię Nazwisko - Stanowisko”.
// Ustawiany przy każdej zmianie, bo Safari potrafi przywrócić stary tytuł, zanim zapisze plik.
function fileName(cv) {
  const tidy = (s) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const who = [cv.personal.name, cv.personal.role].map(tidy).filter(Boolean).join(' - ');
  return who ? `CV ${who}` : tidy(cv.name) || 'CV';
}

// Bez argumentu rysuje otwarte CV. Z argumentem (miniatury w newcv.js) rysuje podane CV i niczego nie ogłasza.
function render(cv = current()) {
  const real = cv === current();
  if (real) document.title = fileName(cv);
  ASCII.begin();
  const { head, main, side } = content(cv);
  $('pages').replaceChildren();
  addPage(cv, head);
  flow(cv, main, 'main');
  if (hasSide(cv)) flow(cv, side, 'side');
  if (cv.rodo && cv.rodoBottom) dropRodo();
  fit();
  if (real) document.dispatchEvent(new Event('rendered')); // phone.js zaznacza bloki do dotykania
}

function fit() {
  const pages = $('pages');
  const count = pages.children.length;
  // draft.html: wszystkie strony obok siebie, dopasowane do okna, bez przewijania.
  if ($('stage') && !PHONE.matches) {
    const width = count * 794 + (count - 1) * 20;
    const { clientWidth, clientHeight } = $('stage');
    const scale = Math.min(1, clientWidth / width, clientHeight / 1122);
    pages.style.transform = `scale(${scale})`;
    pages.style.height = '';
    pages.style.marginLeft = `${Math.max(0, (clientWidth - width * scale) / 2)}px`;
    return;
  }
  const style = getComputedStyle($('preview'));
  const room = $('preview').clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const scale = Math.min(1, room / 794);
  pages.style.marginLeft = '';
  pages.style.transform = `scale(${scale})`;
  pages.style.height = `${count * 1142 * scale}px`;
}

/* ---------- Przyciski ---------- */

// Domyślna nazwa wersji: „CV”, stanowisko (jeśli wpisane, a nie zaślepka) i data.
function versionName(cv) {
  const role = cv.personal.role.trim();
  const stub = Object.values(L).some((l) => l.example.personal.role === role);
  const date = new Date().toLocaleDateString(L[cv.lang].locale);
  const head = stub || !role ? 'CV' : `CV ${role}`;
  const base = `${head.slice(0, 54 - date.length).trim()} ${date}`; // zostaje miejsce na numer
  // Jeśli taka nazwa już jest, dostaje numer: (2), (3)…
  const taken = new Set(state.cvs.map((c) => c.name));
  let name = base;
  for (let n = 2; taken.has(name); n += 1) name = `${base} (${n})`;
  return name;
}

function addCV(cv) {
  state.cvs.push(cv);
  state.current = cv.id;
  structural();
}

function selectCV(id) {
  state.current = id;
  save();
  buildEditor();
  render();
}

function deleteCV(cv) {
  if (!confirm(L[current().lang].confirmCV(cv.name))) return;
  const { lang } = current();
  state.cvs = state.cvs.filter((c) => c.id !== cv.id);
  if (!state.cvs.length) state.cvs.push(newCV(lang));
  if (!state.cvs.some((c) => c.id === state.current)) state.current = state.cvs[0].id;
  structural();
}

$('cv-select')?.addEventListener('change', (e) => selectCV(e.target.value));
$('cv-name')?.addEventListener('input', (e) => { current().name = e.target.value; changed(); });
$('cv-name')?.addEventListener('change', buildEditor);
// „Zapisz wersję”: kopia otwartego CV trafia do teczki, a edytujesz dalej to samo CV.
$('save-open')?.addEventListener('click', () => {
  $('version-name').value = '';
  $('version-note').value = '';
  $('version-name').placeholder = versionName(current());
  $('save-dialog').showModal();
});
if ($('version-note')) autosize($('version-note'));
$('save-cancel')?.addEventListener('click', () => $('save-dialog').close());
$('version-add')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const from = $('save-dialog').getBoundingClientRect();
  const name = $('version-name').value.trim() || $('version-name').placeholder;
  const note = $('version-note').value.trim();
  $('save-dialog').close();
  state.cvs.push({ ...clean(current()), name, note, updated: Date.now() });
  save();
  buildEditor();
  document.dispatchEvent(new CustomEvent('version-saved', { detail: from })); // animacja w card.js
});
for (const menu of [$('palette'), $('tweaks')]) {
  menu?.querySelector('summary').addEventListener('click', (e) => {
    if (MONO.includes(current().template)) e.preventDefault();
  });
}
$('adder')?.addEventListener('toggle', () => {
  if ($('adder').open) $('add-block').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});
// Został tylko własny blok: „Dodaj blok” dodaje go od razu, bez menu z jedną pozycją.
$('adder')?.querySelector('summary').addEventListener('click', (e) => {
  const options = $('add-block').children;
  if (options.length === 1) { e.preventDefault(); options[0].click(); }
});
document.addEventListener('click', (e) => {
  for (const menu of [$('versions'), $('palette'), $('tweaks'), $('adder')]) {
    if (menu && e.target.isConnected && !menu.contains(e.target)) menu.open = false;
  }
});
$('rodo').addEventListener('change', (e) => { current().rodo = e.target.checked; structural(); });
if ($('cv-copy')) $('cv-copy').onclick = () => addCV({ ...clean(current()), name: (current().name + t().copySuffix).slice(0, 60), updated: Date.now() });
if ($('cv-delete')) $('cv-delete').onclick = () => deleteCV(current());

// PDF trafia prosto do pobranych (pdf.js). Okno drukowania zostaje tylko jako plan awaryjny, gdyby plik się nie udał.
async function printCV() {
  clearTimeout(timer);
  save();
  render();
  if (typeof PDF === 'object' && await PDF.download(current())) return;
  window.print();
}
$('pdf').onclick = () => requestPdf(); // okno z pytaniem o zapis wersji: newcv.js
window.addEventListener('resize', fit);
window.addEventListener('pagehide', save);

buildEditor();
render();
