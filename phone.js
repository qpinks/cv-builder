'use strict';

// Telefon: CV to kartka A4 z blokami do dotykania.
// Dotknięcie otwiera formularz bloku na osobnym ekranie, przytrzymanie pozwala przenieść blok.
// Na dole: styl (szablon i kolor), „+” i PDF; reszta jest w menu ⋯. Na komputerze ten plik nic nie robi.
// Dane i funkcje (state, current, structural, t…) pochodzą z app.js.
(() => {
  const body = document.body;
  const pages = $('pages');
  const sheet = $('sheet');
  const panel = sheet.querySelector('.sheet-panel');
  const INTRO = KEY + '-intro'; // „hint” po formularzu danych osobowych, „done” po podpowiedzi
  const HOLD = 420; // ms przytrzymania, po których blok da się przenosić

  let layer = null; // otwarty ekran lub arkusz: { kind: 'screen' | 'sheet', name, block, intro, pushed }
  let cvScroll = 0; // gdzie była przewinięta kartka, zanim otworzył się formularz
  let flashId = null; // blok do krótkiego podświetlenia (dodany, przeniesiony, przywrócony)
  let scrollId = null; // blok, do którego trzeba przewinąć kartkę
  let printing = false;

  const remember = (value) => { try { localStorage.setItem(INTRO, value); } catch (e) { /* bez pamięci też działa */ } };
  const recall = () => { try { return localStorage.getItem(INTRO); } catch (e) { return 'done'; } };

  /* ---------- Ekrany i arkusze. Przycisk „wstecz” w telefonie zamyka to, co otwarte. ---------- */

  function enter(next, history = true) {
    cancelPress();
    if (layer?.kind === 'sheet') sheet.hidden = true;
    const pushed = layer ? layer.pushed : history;
    if (!layer && history) window.history.pushState({ cvLayer: true }, '');
    layer = { ...next, pushed };
  }

  function leave() {
    if (!layer) return;
    if (layer.pushed && window.history.state?.cvLayer) window.history.back(); // dalej w popstate
    else drop();
  }

  function drop() {
    const was = layer;
    layer = null;
    sheet.hidden = true;
    if (was?.kind !== 'screen') return;
    body.dataset.screen = 'cv';
    window.scrollTo(0, cvScroll);
    if (was.intro) { remember('hint'); showHint(); }
  }
  window.addEventListener('popstate', () => { if (layer) drop(); });

  function openScreen(name, block, intro = false) {
    if (body.dataset.screen === 'cv') cvScroll = window.scrollY;
    enter({ kind: 'screen', name, block, intro }, !intro);
    body.dataset.screen = name;
    paint();
    window.scrollTo(0, 0);
  }

  // Formularz: tytuł u góry, widać tylko dane osobowe albo jeden blok.
  function paint() {
    const cv = current();
    const text = t();
    const screen = layer?.kind === 'screen' ? layer : null;
    const block = screen?.name === 'block' && cv.blocks.find((b) => b.id === screen.block);
    if (screen?.name === 'block' && !block) { leave(); return; } // blok właśnie usunięto
    $('screen-title').textContent = !screen ? '' : block ? text.types[block.type].label : text.personalTitle;
    $('screen-done').textContent = screen?.intro ? text.ui.next : text.ui.done;
    $('intro').hidden = !screen?.intro;
    $('intro-next').hidden = !screen?.intro;
    $('intro-lang').replaceChildren(...langButtons(cv));
    for (const node of $('blocks').children) node.classList.toggle('open', Boolean(block) && node.dataset.block === block.id);
  }

  $('screen-done').addEventListener('click', leave);
  $('intro-next').addEventListener('click', leave);

  function openSheet(name) {
    enter({ kind: 'sheet', name });
    sheet.className = name;
    sheet.hidden = false;
    fillSheet();
    panel.scrollTop = 0;
  }

  function fillSheet() {
    if (layer?.kind !== 'sheet') return;
    const cv = current();
    const text = t();
    const parts = {
      style: () => [heading(text.ui.style), el('div', { className: 'grid' }, ...templateButtons(cv, text)),
        el('h3', { textContent: text.ui.color }),
        MONO.includes(cv.template)
          ? el('p', { className: 'note', textContent: text.bwOnly })
          : el('div', { className: 'swatches' }, ...colorButtons(cv))],
      add: () => addSheet(cv, text),
      menu: () => menuSheet(cv, text),
      stubs: () => stubSheet(cv, text)
    };
    panel.replaceChildren(...[el('div', { className: 'grip' }), ...parts[layer.name]()].filter(Boolean));
    panel.setAttribute('aria-label', panel.querySelector('h2')?.textContent || text.ui.more);
  }

  const heading = (textContent) => el('h2', { textContent });
  sheet.addEventListener('click', (e) => { if (e.target === sheet) leave(); });

  /* ---------- Kartka: każdy blok dostaje ramkę, którą można dotknąć i przytrzymać ---------- */

  function mark() {
    for (const old of pages.querySelectorAll('.hit')) old.remove();
    if (!PHONE.matches) return;
    const boxes = new Map();
    [...pages.children].forEach((page, p) => {
      const frame = page.getBoundingClientRect();
      const scale = frame.width / page.offsetWidth;
      for (const node of page.querySelectorAll('[data-block]')) {
        if (node.parentElement.closest('[data-block]')) continue; // nagłówek liczy się w całości
        const area = node.matches('header') ? 'head' : node.closest('.col.side') ? 'side' : 'main';
        const key = `${p}|${node.dataset.block}|${area}`;
        const r = node.getBoundingClientRect();
        const box = { top: (r.top - frame.top) / scale, bottom: (r.bottom - frame.top) / scale, left: (r.left - frame.left) / scale, right: (r.right - frame.left) / scale };
        const old = boxes.get(key);
        boxes.set(key, old
          ? { ...old, top: Math.min(old.top, box.top), bottom: Math.max(old.bottom, box.bottom), left: Math.min(old.left, box.left), right: Math.max(old.right, box.right) }
          : { page, area, id: node.dataset.block, ...box });
      }
    });
    for (const b of boxes.values()) {
      const pad = b.area === 'head' ? -12 : 9; // nagłówek ma własne marginesy, resztę lekko poszerzamy
      const hit = el('div', { className: 'hit' + (b.id === flashId ? ' flash' : '') });
      hit.dataset.block = b.id;
      hit.dataset.area = b.area;
      Object.assign(hit.style, { left: `${b.left - pad}px`, top: `${b.top - pad}px`, width: `${b.right - b.left + 2 * pad}px`, height: `${b.bottom - b.top + 2 * pad}px` });
      b.page.append(hit);
    }
    flashId = null;
    const target = scrollId && pages.querySelector(`.hit[data-block="${scrollId}"]`);
    if (target) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    scrollId = null;
  }

  const hitsOf = (id) => [...pages.querySelectorAll(`.hit[data-block="${id}"]`)];

  let suppressClick = false; // po przeniesieniu bloku myszką nie otwieramy jeszcze formularza
  pages.addEventListener('click', (e) => {
    cancelPress();
    const hit = e.target.closest('.hit');
    if (!hit || suppressClick) return;
    const id = hit.dataset.block;
    if (id === 'rodo') openSheet('menu');
    else if (id === 'personal') openScreen('personal');
    else openScreen('block', id);
  });

  /* ---------- Przenoszenie bloku: przytrzymaj, przesuń, puść ----------
     Zmienia się tylko kolejność bloków, rozmiar i miejsce na stronie nadal liczy program. */

  // Bloki jednej kolumny w kolejności czytania. W szablonach z boczną kolumną umiejętności,
  // języki i kursy zostają w niej, więc przestawiają się tylko między sobą.
  function column(area) {
    const found = new Map();
    for (const hit of pages.querySelectorAll(`.hit[data-area="${area}"]`)) {
      const id = hit.dataset.block;
      if (id === 'personal' || id === 'rodo') continue;
      if (!found.has(id)) found.set(id, []);
      found.get(id).push(hit);
    }
    return [...found].map(([id, hits]) => ({ id, hits }));
  }

  let press = null;
  let drag = null;

  function cancelPress() {
    if (press) clearTimeout(press.timer);
    press = null;
  }

  pages.addEventListener('pointerdown', (e) => {
    if (drag) stop(); // nowe dotknięcie: poprzednie przeniesienie na pewno się skończyło
    suppressClick = false;
    cancelPress();
    const hit = e.target.closest('.hit');
    if (!hit || !e.isPrimary || e.button !== 0 || !PHONE.matches) return;
    const list = column(hit.dataset.area);
    if (list.length < 2 || !list.some((b) => b.id === hit.dataset.block)) return;
    press = { id: hit.dataset.block, area: hit.dataset.area, pointer: e.pointerId, x: e.clientX, y: e.clientY, timer: setTimeout(lift, HOLD) };
  });

  function lift() {
    const { id, area, pointer, x, y } = press;
    press = null;
    const block = current().blocks.find((b) => b.id === id);
    if (!block) return;
    drag = { id, area, pointer, x, y, before: null };
    if (navigator.vibrate) navigator.vibrate(12);
    for (const hit of hitsOf(id)) hit.classList.add('lifted');
    $('drag-chip').textContent = block.title.trim() || t().types[block.type].label;
    $('drag-chip').hidden = false;
    $('drop-line').hidden = false;
    body.classList.add('dragging');
    follow();
    drag.frame = requestAnimationFrame(edgeScroll);
  }

  // Napis z nazwą bloku idzie za palcem, a niebieska kreska pokazuje, gdzie blok wyląduje.
  function follow() {
    Object.assign($('drag-chip').style, { left: `${drag.x}px`, top: `${drag.y}px` });
    const others = column(drag.area).filter((b) => b.id !== drag.id);
    const edges = (b) => [b.hits[0].getBoundingClientRect(), b.hits.at(-1).getBoundingClientRect()];
    const target = others.find((b) => {
      const [first, last] = edges(b);
      return drag.y < (first.top + last.bottom) / 2;
    });
    drag.before = target ? target.id : null;
    const ref = target ? edges(target)[0] : edges(others.at(-1))[1];
    Object.assign($('drop-line').style, { left: `${ref.left}px`, width: `${ref.width}px`, top: `${target ? ref.top - 4 : ref.bottom + 4}px` });
  }

  // Przy górnej i dolnej krawędzi ekranu kartka sama się przewija.
  function edgeScroll() {
    if (!drag) return;
    const top = $('phone-top').getBoundingClientRect().bottom + 50;
    const bottom = window.innerHeight - 110;
    const speed = drag.y < top ? -Math.min(16, (top - drag.y) / 3) : drag.y > bottom ? Math.min(16, (drag.y - bottom) / 3) : 0;
    if (speed) {
      window.scrollBy(0, speed);
      follow();
    }
    drag.frame = requestAnimationFrame(edgeScroll);
  }

  function stop() {
    cancelAnimationFrame(drag.frame);
    for (const hit of pages.querySelectorAll('.hit.lifted')) hit.classList.remove('lifted');
    $('drag-chip').hidden = true;
    $('drop-line').hidden = true;
    body.classList.remove('dragging');
    drag = null;
  }

  function place() {
    const { id, area, before } = drag;
    const last = column(area).filter((b) => b.id !== id).at(-1).id;
    stop();
    suppressClick = true;
    const blocks = current().blocks;
    const order = blocks.map((b) => b.id).join();
    const moving = blocks.find((b) => b.id === id);
    blocks.splice(blocks.indexOf(moving), 1);
    const at = before ? blocks.findIndex((b) => b.id === before) : blocks.findIndex((b) => b.id === last) + 1;
    blocks.splice(at, 0, moving);
    if (blocks.map((b) => b.id).join() === order) return;
    flashId = id;
    structural();
  }

  window.addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.pointer) {
      drag.x = e.clientX;
      drag.y = e.clientY;
      follow();
    } else if (press && e.pointerId === press.pointer && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) {
      cancelPress(); // to było przewijanie, nie przytrzymanie
    }
  });
  window.addEventListener('pointerup', (e) => {
    if (drag && e.pointerId === drag.pointer) place();
    cancelPress();
  });
  window.addEventListener('pointercancel', (e) => {
    if (drag && e.pointerId === drag.pointer) stop();
    cancelPress();
  });
  // Gdy blok jest w ręku, palec nie przewija strony (przewija ją edgeScroll).
  pages.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
  pages.addEventListener('contextmenu', (e) => { if (PHONE.matches) e.preventDefault(); });

  /* ---------- Dolne przyciski (Styl, +, PDF) i menu ⋯ ---------- */

  function bar() {
    const text = t();
    $('phone-more').title = text.ui.more;
    $('phone-more').setAttribute('aria-label', text.ui.more);
    $('phone-add').title = text.ui.addBlock;
    $('phone-add').setAttribute('aria-label', text.ui.addBlock);
  }

  $('phone-style').addEventListener('click', () => openSheet('style'));
  $('phone-add').addEventListener('click', () => openSheet('add'));
  $('phone-more').addEventListener('click', () => openSheet('menu'));
  $('phone-pdf').addEventListener('click', () => {
    if (stubs(current(), t()).length) openSheet('stubs');
    else printCV();
  });

  function addSheet(cv, text) {
    const add = missingTypes(cv).map((type) => button('+ ' + text.types[type].label, () => {
      const block = newBlock(type, cv.lang);
      cv.blocks.push(block);
      flashId = block.id;
      scrollId = block.id;
      leave();
      structural();
    }));
    // Blok bez treści nie pojawia się na kartce, więc otwiera się go stąd.
    const empty = cv.blocks.filter((b) => !hitsOf(b.id).length).map((b) =>
      button(b.title.trim() || text.types[b.type].label, () => openScreen('block', b.id), { className: 'more' }));
    return [heading(text.ui.addBlock), el('div', { className: 'list' }, ...add),
      empty.length && el('h3', { textContent: text.ui.emptyBlocks }), empty.length && el('div', { className: 'list' }, ...empty)];
  }

  function menuSheet(cv, text) {
    const rodo = el('input', { type: 'checkbox', checked: cv.rodo });
    rodo.addEventListener('change', () => { cv.rodo = rodo.checked; structural(); });
    const later = (fn) => () => { leave(); fn(); }; // najpierw zamknij menu, potem okno lub pytanie
    return [
      button(text.personalTitle, () => openScreen('personal'), { className: 'more' }),
      el('h3', { textContent: text.ui.language }),
      el('div', { className: 'row two' }, ...langButtons(cv)),
      el('h3', { textContent: text.ui.myCvs }),
      el('div', { className: 'versions' }, ...versionRows(cv, text, leave)),
      button(text.ui.saveVersion, later(() => $('save-open').click()), { className: 'outline' }),
      el('h3', { textContent: text.ui.rodoTitle }),
      el('label', { className: 'check' }, rodo, el('span', { textContent: text.ui.rodoCheck })),
      cv.rodo && el('div', { className: 'row two' }, ...rodoButtons(cv, text)),
      el('div', { className: 'row two end' },
        button(text.ui.blank, later(() => $('blank').click())),
        button('↺ ' + text.ui.reset, later(() => $('reset').click())))
    ];
  }

  /* ---------- Przed PDF: czy na kartce nie zostały teksty przykładowe ---------- */

  function stubs(cv, text) {
    const short = (s) => { const line = s.split('\n')[0]; return line.length > 40 ? line.slice(0, 39) + '…' : line; };
    const words = (values) => [...new Set(values.filter(isStub).map(short))].join(', ');
    const found = [];
    const mine = words([...PERSONAL.map(([k]) => cv.personal[k]), ...cv.links]);
    if (mine) found.push({ label: text.personalTitle, words: mine, open: () => openScreen('personal') });
    for (const block of cv.blocks) {
      const w = words(block.items.flatMap((item) => Object.values(item)));
      if (w) found.push({ label: block.title.trim() || text.types[block.type].label, words: w, open: () => openScreen('block', block.id) });
    }
    return found;
  }

  function stubSheet(cv, text) {
    const found = stubs(cv, text);
    if (!found.length) { leave(); return []; }
    const rows = found.map((s) => {
      const row = button('', s.open, { className: 'stub' });
      row.append(el('b', { textContent: s.label }), el('span', { textContent: s.words }));
      return row;
    });
    return [heading(text.ui.stubsTitle), el('p', { className: 'note', textContent: text.ui.stubsText }),
      el('div', { className: 'list' }, ...rows),
      el('div', { className: 'row two end' },
        button(text.ui.stubsAnyway, () => { leave(); printCV(); }),
        button(text.ui.stubsFix, found[0].open, { className: 'on' }))];
  }

  /* ---------- Komunikat z „Cofnij” po usunięciu bloku lub pozycji ---------- */

  let toastTimer = 0;
  function say(message, undo) {
    const toast = $('toast');
    toast.replaceChildren(el('span', { textContent: message }),
      ...(undo ? [button(t().ui.undo, () => { hideToast(); undo(); })] : []));
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undo ? 5000 : 2500);
  }
  function hideToast() { $('toast').hidden = true; }

  document.addEventListener('removed', (e) => {
    if (!PHONE.matches) return;
    const { list, index, value } = e.detail;
    const block = Boolean(value.items);
    say(block ? t().ui.removedBlock : t().ui.removedItem, () => {
      list.splice(Math.min(index, list.length), 0, value);
      if (block) flashId = value.id;
      structural();
    });
  });

  /* ---------- Pierwsze wejście: dane osobowe, potem podpowiedź na kartce ---------- */

  function showHint() {
    $('hint').hidden = false;
    body.classList.add('teach');
  }
  $('hint-ok').addEventListener('click', () => {
    $('hint').hidden = true;
    body.classList.remove('teach');
    remember('done');
  });

  /* ---------- Łączenie z app.js ---------- */

  document.addEventListener('editor-built', () => { bar(); paint(); });
  document.addEventListener('rendered', () => { mark(); fillSheet(); });

  // Okno zmieniło się z telefonu na komputer albo odwrotnie (np. obrót, zmiana szerokości).
  PHONE.addEventListener('change', () => {
    if (printing) return;
    if (!PHONE.matches && layer) drop();
    mark();
  });
  window.addEventListener('beforeprint', () => { printing = true; });
  window.addEventListener('afterprint', () => { printing = false; mark(); });

  bar();
  mark();
  if (PHONE.matches) {
    const step = recall();
    if (step === 'hint') showHint();
    else if (step !== 'done') openScreen('personal', null, true);
  }
})();
