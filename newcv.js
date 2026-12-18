'use strict';

// Nowe CV (pytanie o zapis, potem dwie pełne strony), karuzela stylów z miniaturami i okno przed pobraniem PDF.
// Wspólne dla komputera i telefonu. Korzysta z funkcji z app.js (render, newCV, clean, state…).

const NO_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');
const CHEVRON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

/* ---------- Miniatury szablonów ---------- */

// Miniatura to pierwsza strona CV narysowana tym samym silnikiem co kartka, więc nowy szablon
// pojawia się w karuzeli sam. Rysowanie jednej strony trwa kilka milisekund.
function shotOf(cv, width) {
  render(cv); // pokazuje próbne CV na kartce, ale za chwilę wracamy do prawdziwego
  const page = cloneWithCanvases($('pages').firstElementChild);
  page.style.cssText += `;position:absolute;left:0;top:0;margin:0;transform-origin:0 0;transform:scale(${width / 794});pointer-events:none`;
  const box = el('span', { className: 'tthumb' }, page);
  box.style.setProperty('--w', `${width}px`);
  return box;
}

// Zwraca miniatury podanych CV, potem przywraca kartkę i przewinięcie strony.
function shotsOf(cvs, width) {
  const x = window.scrollX;
  const y = window.scrollY;
  const shots = cvs.map((cv) => shotOf(cv, width));
  render();
  window.scrollTo(x, y);
  return shots;
}

/* ---------- Karuzela stylów ---------- */

// Karta na środku to wybrany styl, sąsiednie są mniejsze i jakby we mgle. Przewijanie zatrzymuje się na karcie
// (scroll-snap), a gdy się zatrzyma, onSelect(id) dostaje nowy wybór. Na komputerze: klik w boczną kartę i strzałki ← →.
// Metody wyniku: mark(id) ustawia wybór z zewnątrz (bez onSelect), refresh(cv) rysuje miniatury od nowa (po zmianie koloru).
function styleCarousel(cv, text, { width = 104, onSelect = () => {} } = {}) {
  let selected = cv.template;
  const track = el('div', { className: 'tracks', tabIndex: 0 });
  track.setAttribute('aria-label', text.ui.pickStyle);
  const cards = TEMPLATES.map((id) => {
    const card = el('button', { type: 'button', className: 'tcard', tabIndex: -1 });
    card.dataset.id = id;
    card.addEventListener('click', () => centre(id, true));
    return card;
  });
  track.append(...cards);
  const dots = el('div', { className: 'cdots' }, ...TEMPLATES.map(() => el('b')));
  // Strzałki po bokach wybranej karty (tylko na komputerze, na telefonie przewija się palcem; reguły w draft.css).
  const arrow = (dir, label) => {
    const b = el('button', { type: 'button', className: `cnav ${dir < 0 ? 'prev' : 'next'}`, tabIndex: -1 });
    b.innerHTML = CHEVRON; // stały rysunek, bez tekstu użytkownika
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => centre(TEMPLATES[Math.max(0, Math.min(TEMPLATES.length - 1, nearest() + dir))], true));
    return b;
  };
  const prev = arrow(-1, text.ui.prevStyle);
  const next = arrow(1, text.ui.nextStyle);
  const wrap = el('div', { className: 'carousel' }, track, dots, prev, next);
  wrap.style.setProperty('--w', `${width}px`);

  const middle = () => track.scrollLeft + track.clientWidth / 2;
  const centreOf = (card) => card.offsetLeft + card.offsetWidth / 2;
  const nearest = () => {
    let best = 0;
    cards.forEach((card, i) => { if (Math.abs(centreOf(card) - middle()) < Math.abs(centreOf(cards[best]) - middle())) best = i; });
    return best;
  };

  // Rozmiar, przezroczystość i rozmycie zależą od odległości karty od środka.
  function paint() {
    const near = nearest();
    for (const [i, card] of cards.entries()) {
      const d = Math.min(1, Math.abs(centreOf(card) - middle()) / card.offsetWidth);
      card.style.transform = `scale(${(1 - 0.3 * d).toFixed(3)})`;
      card.style.opacity = (1 - 0.4 * d).toFixed(3);
      card.style.filter = d > 0.04 ? `blur(${(1.3 * d).toFixed(2)}px)` : '';
      card.classList.toggle('picked', i === near);
      dots.children[i].classList.toggle('on', i === near);
    }
    prev.classList.toggle('off', near === 0);
    next.classList.toggle('off', near === cards.length - 1);
  }

  function centre(id, animate) {
    const card = cards[TEMPLATES.indexOf(id)];
    track.scrollTo({ left: centreOf(card) - track.clientWidth / 2, behavior: animate && !NO_MOTION.matches ? 'smooth' : 'auto' });
  }

  let frame = 0;
  let timer = 0;
  track.addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint(); });
    clearTimeout(timer);
    timer = setTimeout(() => { // przewijanie ustało
      const id = TEMPLATES[nearest()];
      if (id !== selected) { selected = id; onSelect(id); }
    }, 130);
  }, { passive: true });

  track.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    centre(TEMPLATES[Math.max(0, Math.min(TEMPLATES.length - 1, nearest() + step))], true);
  });

  wrap.mark = (id) => {
    selected = id;
    centre(id, false);
    paint();
  };
  // Zmiana koloru: miniatury nie są rysowane od nowa, tylko płynnie zmieniają barwę (--accent, draft.css).
  wrap.recolor = (color) => {
    wrap.dataset.color = color;
    for (const page of track.querySelectorAll('.tthumb .page')) page.style.setProperty('--accent', color);
  };
  wrap.refresh = (source) => {
    const shots = shotsOf(TEMPLATES.map((id) => ({ ...source, template: id, layout: undefined })), width); // miniatura pokazuje szablon, nie ustawienia otwartego CV
    cards.forEach((card, i) => card.replaceChildren(shots[i], el('span', { textContent: text.templates[TEMPLATES[i]] })));
    paint();
  };

  wrap.refresh(cv);
  // Karuzela musi być już na stronie (i widoczna), żeby dało się wyliczyć położenie kart.
  const place = (tries = 0) => {
    if (!track.clientWidth && tries < 30) { requestAnimationFrame(() => place(tries + 1)); return; }
    wrap.mark(selected);
  };
  requestAnimationFrame(() => place());
  return wrap;
}

/* ---------- Nowe CV ---------- */

// Treść bez identyfikatorów: po niej rozpoznajemy, że ktoś już ma taką samą wersję.
const contentKey = (cv) => JSON.stringify([
  cv.lang, PERSONAL.map(([k]) => cv.personal[k]), cv.links,
  cv.blocks.map((b) => [b.type, b.title, b.items.map((item) => TYPES[b.type].fields.map(([k]) => item[k]))])
]);
const fullKey = (cv) => JSON.stringify([contentKey(cv), cv.template, layoutOf(cv), cv.color, cv.rodo, cv.rodoBottom, Photo.key(cv.photo)]);

// Wersja zapisana już istnieje (inny wpis o tej samej treści i wyglądzie).
const hasTwin = (cv) => state.cvs.some((c) => c.id !== cv.id && fullKey(c) === fullKey(cv));

function saveCopy(name) {
  state.cvs.push({ ...clean(current()), name, note: '', updated: Date.now() });
  save();
  buildEditor();
}

// Pytanie o zapis to małe okno, wybór typu i stylu to pełne strony.
const newDialog = $('new-dialog');
const newForm = $('new-form');
const newScreen = $('new-screen');
let draft = null; // { type: 'template' | 'blank', template, color, canGoBack }

const plain = (label, onclick) => el('button', { type: 'button', textContent: label, onclick });
const main = (label, onclick) => el('button', { type: 'button', className: 'on', textContent: label, onclick });

function backButton(label, onclick) {
  const b = el('button', { type: 'button', className: 'ns-back', onclick });
  b.innerHTML = CHEVRON; // stały rysunek, bez tekstu użytkownika
  b.append(el('span', { textContent: label }));
  return b;
}

function closeWizard() {
  if (newDialog.open) newDialog.close();
  if (newScreen.open) newScreen.close();
}

function openNewCV() {
  const cv = current();
  const { lang } = cv;
  // Nic do zapisania: ktoś ma już taką wersję albo CV jest jeszcze nietknięte (czysty lub szablonowy start).
  const untouched = [undefined, []].some((types) => contentKey(newCV(lang, types)) === contentKey(cv));
  // Nowe CV zawsze startuje od wyglądu podstawowego (szablon i kolor z newCV), a nie od ostatniego wyboru.
  const base = newCV(lang);
  draft = { template: base.template, color: base.color, type: 'template', canGoBack: false };
  if (untouched || hasTwin(cv)) stepType(false);
  else stepSave();
}

// Krok 1: samo pytanie. Pole z nazwą pojawia się dopiero po „Tak”.
function stepSave() {
  const text = t().ui;
  newForm.replaceChildren(
    el('div', { className: 'dlg-top' }, backButton(text.cancel, closeWizard)),
    el('h2', { textContent: text.newCv }),
    el('p', { className: 'note', textContent: text.saveCurrentQ }),
    el('div', { className: 'dlg-actions split' },
      plain(text.dontSave, () => stepType(true)),
      main(text.saveYes, stepName)));
  if (newScreen.open) newScreen.close();
  if (!newDialog.open) newDialog.showModal();
}

// Krok 1b: nazwa zapisywanej wersji (po „Tak”).
function stepName() {
  const text = t().ui;
  const name = el('input', { maxLength: 60, autocomplete: 'off', placeholder: versionName(current()) });
  const save = () => { saveCopy(name.value.trim() || name.placeholder); stepType(true); };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  newForm.replaceChildren(
    el('div', { className: 'dlg-top' }, backButton(text.back, stepSave)),
    el('h2', { textContent: text.saveVersion }),
    el('label', {}, el('span', { textContent: text.versionName }), name),
    el('div', { className: 'dlg-actions split' }, main(text.confirmSave, save)));
  name.focus();
}

// Pełna strona: pasek z przyciskiem wstecz, treść na środku i (w kroku 3) przycisk na dole.
function showScreen(className, back, body, foot) {
  newScreen.className = className;
  newScreen.replaceChildren(...[
    el('div', { className: 'ns-top' }, back),
    el('div', { className: 'ns-body' }, ...body),
    foot && el('div', { className: 'ns-foot' }, foot)].filter(Boolean));
  if (newDialog.open) newDialog.close();
  if (!newScreen.open) newScreen.showModal();
}

// Krok 2: czyste CV albo szablon z typowymi blokami, każdy z miniaturą.
function stepType(canGoBack) {
  draft.canGoBack = canGoBack;
  const text = t().ui;
  const { lang } = current();
  // Miniatury to zawsze zaślepki w wyglądzie podstawowym: mają tylko pokazać różnicę między dwoma wariantami.
  const [blankShot, fullShot] = shotsOf([newCV(lang, []), newCV(lang)], 84);
  const option = (type, shot, title, note) => {
    const b = el('button', { type: 'button', className: 'opt' }, shot, el('span', { className: 'opt-text' }, el('b', { textContent: title }), el('small', { textContent: note })));
    b.addEventListener('click', () => { draft.type = type; stepStyle(); });
    return b;
  };
  showScreen('step-type',
    backButton(canGoBack ? text.back : text.cancel, canGoBack ? stepSave : closeWizard),
    [el('h2', { textContent: text.newType }),
      el('div', { className: 'opts' },
        option('blank', blankShot, text.typeBlank, text.typeBlankText),
        option('template', fullShot, text.typeTemplate, text.typeTemplateText))]);
}

// Krok 3: karuzela stylów na środku strony, kolory pod nią, przycisk na dole.
function stepStyle() {
  const text = t();
  const { lang } = current();
  const source = () => ({ ...newCV(lang, draft.type === 'blank' ? [] : undefined), template: draft.template, color: draft.color });
  const colors = el('div', { className: 'ns-colors' });
  const carousel = styleCarousel(source(), text, { width: window.innerWidth > 800 ? 200 : 150, onSelect: (id) => { draft.template = id; paintColors(); } });
  function paintColors() {
    // Czarno-białe szablony nie mają koloru. Kółka zostają na miejscu, tylko niewidoczne, a napis leży na nich:
    // dzięki temu blok ma zawsze tę samą wysokość i karuzela nie skacze przy zmianie szablonu.
    const mono = MONO.includes(draft.template);
    colors.classList.toggle('mono', mono);
    colors.replaceChildren(
      el('h3', { textContent: text.ui.color }),
      el('div', { className: 'cbody' },
        el('div', { className: 'swatches' }, ...COLORS.map((color) => {
          const b = el('button', { type: 'button', className: 'swatch' + (color === draft.color ? ' on' : ''), title: color });
          b.style.background = color;
          b.addEventListener('click', () => { draft.color = color; carousel.recolor(color); paintColors(); });
          return b;
        })),
        mono && el('p', { className: 'note', textContent: text.bwOnly })));
  }
  paintColors();
  showScreen('step-style', backButton(text.ui.back, () => stepType(draft.canGoBack)),
    [el('h2', { textContent: text.ui.pickStyle }), carousel, colors],
    main(text.ui.createCv, createCV));
}

// Zastępuje otwarte CV nowym. Język, ustawienia RODO i wpisy w „Moje CV” zostają.
function createCV() {
  const cv = current();
  const fresh = newCV(cv.lang, draft.type === 'blank' ? [] : undefined);
  Object.assign(cv, {
    name: versionName(fresh), note: '', template: draft.template, layout: undefined, photo: undefined, color: draft.color,
    personal: fresh.personal, links: fresh.links, blocks: fresh.blocks, updated: Date.now()
  });
  closeWizard();
  structural();
  window.scrollTo(0, 0);
}

$('new-cv')?.addEventListener('click', openNewCV);

/* ---------- Przed PDF ---------- */

const pdfDialog = $('pdf-dialog');

function requestPdf() {
  $('pdf-save').checked = true;
  pdfDialog.showModal();
}

$('pdf-cancel')?.addEventListener('click', () => pdfDialog.close());
$('pdf-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const keep = $('pdf-save').checked;
  pdfDialog.close();
  // Ta sama wersja pobrana drugi raz nie dubluje się w „Moje CV”.
  if (keep && !hasTwin(current())) saveCopy(versionName(current()));
  printCV();
});

// Lista stylów na komputerze: kółko myszy przewija ją w bok, gdy styli jest więcej, niż się mieści.
$('templates')?.addEventListener('wheel', (e) => {
  const row = $('templates');
  if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
  row.scrollLeft += e.deltaY;
  e.preventDefault();
}, { passive: false });
