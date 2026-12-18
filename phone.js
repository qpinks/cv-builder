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
    exitOrdering(false);
    layer = null;
    sheet.hidden = true;
    if (was?.kind === 'viewer') { closeViewer(); return; }
    if (was?.kind !== 'screen') return;
    body.dataset.screen = 'cv';
    navUpdate();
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

  const BACK_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

  // Formularz: tytuł u góry, widać tylko dane osobowe albo jeden blok.
  function paint() {
    const cv = current();
    const text = t();
    const screen = layer?.kind === 'screen' ? layer : null;
    const block = screen?.name === 'block' && cv.blocks.find((b) => b.id === screen.block);
    if (screen?.name === 'block' && !block) { leave(); return; } // blok właśnie usunięto
    $('screen-title').textContent = !screen ? '' : block ? text.types[block.type].label : text.personalTitle;
    // Na starcie „Dalej”, potem „‹ CV”: przycisk wraca na kartkę i nic nie zatwierdza.
    if (screen?.intro) $('screen-done').textContent = text.ui.next;
    else {
      $('screen-done').innerHTML = BACK_ICON; // stały rysunek, bez tekstu użytkownika
      $('screen-done').append(el('span', { textContent: text.ui.backToCv }));
    }
    $('intro').hidden = !screen?.intro;
    $('intro-next').hidden = !screen?.intro;
    $('intro-lang').replaceChildren(...langButtons(cv));
    for (const node of $('blocks').children) node.classList.toggle('open', Boolean(block) && node.dataset.block === block.id);
    navUpdate();
  }

  $('screen-done').addEventListener('click', leave);
  // Duży przycisk na dole formularza zamiast krzyżyka w nagłówku bloku (krzyżyk wyglądał jak „zamknij”).
  $('block-delete').addEventListener('click', () => {
    $('blocks').querySelector('.block.open .block-head .remove')?.click();
  });
  $('intro-next').addEventListener('click', leave);

  function openSheet(name) {
    enter({ kind: 'sheet', name });
    sheet.className = name;
    sheet.hidden = false;
    delete panel.dataset.built; // nowy arkusz budujemy od zera
    fillSheet();
    panel.scrollTop = 0;
  }

  // Kolory albo informacja, że szablon jest czarno-biały.
  const colorArea = (cv, text) => MONO.includes(cv.template)
    ? el('p', { className: 'note', textContent: text.bwOnly })
    : el('div', { className: 'swatches' }, ...colorButtons(cv));

  // Miniatury w karuzeli rysują kartkę od nowa (newcv.js), a to znowu woła fillSheet: drugie wejście pomijamy.
  let filling = false;
  function fillSheet() {
    if (filling) return;
    filling = true;
    try { fillSheetNow(); } finally { filling = false; }
  }

  function fillSheetNow() {
    if (layer?.kind !== 'sheet') return;
    const cv = current();
    const text = t();
    // Styl zostaje na miejscu i zmienia tylko to, co się zmieniło, dzięki temu panel nie skacze.
    if (layer.name === 'style' && panel.dataset.built === 'style' && panel.dataset.lang === cv.lang) {
      patchStyle(cv, text);
      return;
    }
    const parts = {
      style: () => {
        const slot = el('div', { className: 'color-slot' }, colorArea(cv, text));
        slot.dataset.mono = MONO.includes(cv.template) ? '1' : '0';
        // Środkowa karta zmienia styl od razu, więc kartka nad arkuszem zmienia się, gdy się przewija.
        const carousel = styleCarousel(cv, text, { width: 96, onSelect: (id) => motion.restyle(() => { setTemplate(cv, id); structural(); }) });
        carousel.dataset.color = cv.color;
        const tweaks = el('div', { className: 'tweaks' }, el('h3', { textContent: text.ui.tweak }), ...tweakRows(cv, text));
        tweaks.hidden = MONO.includes(cv.template); // szablony czarno-białe nie mają ustawień koloru i kolumny
        return [heading(text.ui.style), carousel, el('h3', { textContent: text.ui.color }), slot, tweaks];
      },
      add: () => addSheet(cv, text),
      menu: () => menuSheet(cv, text),
      versions: () => versionsSheet(cv, text),
      stubs: () => stubSheet(cv, text)
    };
    panel.replaceChildren(...[el('div', { className: 'grip' }), ...parts[layer.name]()].filter(Boolean));
    panel.dataset.built = layer.name;
    panel.dataset.lang = cv.lang;
    panel.setAttribute('aria-label', panel.querySelector('h2')?.textContent || text.ui.more);
  }

  // Wybór szablonu i koloru przełącza się na miejscu (przyciski mogą płynnie zmieniać barwę),
  // a przy przejściu między kolorowym i czarno-białym szablonem panel płynnie zmienia wysokość.
  function patchStyle(cv, text) {
    const mono = MONO.includes(cv.template);
    const before = panel.offsetHeight;
    const carousel = panel.querySelector('.carousel');
    carousel.mark(cv.template);
    const tweaks = panel.querySelector('.tweaks');
    tweaks.replaceChildren(el('h3', { textContent: text.ui.tweak }), ...tweakRows(cv, text));
    tweaks.hidden = mono;
    if (carousel.dataset.color !== cv.color) carousel.recolor(cv.color); // kolor zmienia też miniatury
    const slot = panel.querySelector('.color-slot');
    if ((slot.dataset.mono === '1') === mono) {
      [...slot.querySelectorAll('.swatch')].forEach((b, i) => b.classList.toggle('on', COLORS[i] === cv.color));
      return;
    }
    slot.dataset.mono = mono ? '1' : '0';
    slot.replaceChildren(colorArea(cv, text));
    if (CALM.matches) return;
    slot.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
    const after = panel.offsetHeight;
    if (after === before) return;
    const settle = () => { panel.style.overflow = ''; };
    panel.style.overflow = 'hidden';
    panel.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' })
      .finished.then(settle, settle);
  }

  const heading = (textContent) => el('h2', { textContent });
  sheet.addEventListener('click', (e) => { if (e.target === sheet) leave(); });

  // Arkusz można ściągnąć palcem w dół. Gdy jego treść jest przewinięta, palec najpierw ją przewija.
  let pull = null;
  panel.addEventListener('touchstart', (e) => {
    pull = e.touches.length === 1 ? { y0: e.touches[0].clientY, moving: false, dy: 0, speed: 0 } : null;
  }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (!pull) return;
    const y = e.touches[0].clientY;
    if (!pull.moving) {
      if (y < pull.y0 - 2 || panel.scrollTop > 0) { pull = null; return; } // przewijanie treści, nie zamykanie
      if (y < pull.y0 + 3) return; // palec jeszcze prawie stoi
      pull.moving = true;
      pull.y0 = y;
      pull.last = { y, at: e.timeStamp };
      for (const a of panel.getAnimations()) a.finish(); // wjazd arkusza nie może walczyć z palcem
      panel.classList.add('pulling');
    }
    if (e.cancelable) e.preventDefault();
    pull.dy = Math.max(0, y - pull.y0);
    pull.speed = (y - pull.last.y) / Math.max(1, e.timeStamp - pull.last.at);
    pull.last = { y, at: e.timeStamp };
    panel.style.transform = `translateY(${pull.dy}px)`;
    sheet.style.setProperty('--pull', Math.min(1, pull.dy / panel.offsetHeight).toFixed(3));
  }, { passive: false });
  const release = () => {
    if (!pull?.moving) { pull = null; return; }
    const { dy, speed } = pull;
    pull = null;
    panel.classList.remove('pulling');
    if (dy > Math.min(120, panel.offsetHeight / 3) || speed > 0.5) {
      // Arkusz zjeżdża do końca, dopiero potem znika.
      panel.style.transform = 'translateY(100%)';
      sheet.style.setProperty('--pull', '1');
      setTimeout(() => {
        sheet.hidden = true; // od razu, zanim przeglądarka obsłuży „wstecz”
        leave();
        panel.style.transform = '';
        sheet.style.removeProperty('--pull');
      }, 200);
    } else {
      panel.style.transform = '';
      sheet.style.removeProperty('--pull');
    }
  };
  panel.addEventListener('touchend', release);
  panel.addEventListener('touchcancel', release);

  /* ---------- Kartka: każdy blok ma niewidoczną ramkę, którą można dotknąć i przytrzymać ---------- */

  const PAD = 8; // o tyle ramka wystaje poza blok, jeśli obok jest miejsce
  let layout = new Map(); // id bloku → { top, bottom } w dokumencie; według tego wybieramy miejsce przy przenoszeniu

  function mark() {
    for (const old of pages.querySelectorAll('.hit')) old.remove();
    layout = new Map();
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
    const list = [...boxes.values()];
    for (const b of list) {
      const base = b.area === 'head' ? -12 : PAD; // nagłówek ma własne marginesy, resztę lekko poszerzamy
      b.pad = { top: base, right: base, bottom: base, left: base };
    }
    // Ramki sąsiadów nigdy na siebie nie zachodzą: każda bierze najwyżej połowę odstępu między nimi.
    const near = (a1, a2, b1, b2) => a1 < b2 + 2 * PAD && b1 < a2 + 2 * PAD;
    const half = (gap) => Math.floor(gap / 2) - 1;
    for (const a of list) {
      for (const b of list) {
        if (a === b || a.page !== b.page) continue;
        if (near(a.left, a.right, b.left, b.right)) {
          if (b.top >= a.bottom) a.pad.bottom = Math.min(a.pad.bottom, half(b.top - a.bottom));
          if (b.bottom <= a.top) a.pad.top = Math.min(a.pad.top, half(a.top - b.bottom));
        }
        if (near(a.top, a.bottom, b.top, b.bottom)) {
          if (b.left >= a.right) a.pad.right = Math.min(a.pad.right, half(b.left - a.right));
          if (b.right <= a.left) a.pad.left = Math.min(a.pad.left, half(a.left - b.right));
        }
      }
    }
    for (const b of list) {
      const hit = el('div', { className: 'hit' + (b.id === flashId ? ' flash' : '') + (drag && b.id === drag.id ? ' lifted' : '') });
      hit.dataset.block = b.id;
      hit.dataset.area = b.area;
      Object.assign(hit.style, {
        left: `${b.left - b.pad.left}px`, top: `${b.top - b.pad.top}px`,
        width: `${b.right - b.left + b.pad.left + b.pad.right}px`, height: `${b.bottom - b.top + b.pad.top + b.pad.bottom}px`
      });
      b.page.append(hit);
    }
    for (const hit of pages.querySelectorAll('.hit')) {
      const r = hit.getBoundingClientRect();
      const top = r.top + window.scrollY;
      const old = layout.get(hit.dataset.block);
      layout.set(hit.dataset.block, old ? { top: Math.min(old.top, top), bottom: Math.max(old.bottom, top + r.height) } : { top, bottom: top + r.height });
    }
    flashId = null;
    const target = scrollId && pages.querySelector(`.hit[data-block="${scrollId}"]`);
    if (target) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    scrollId = null;
  }

  const hitsOf = (id) => [...pages.querySelectorAll(`.hit[data-block="${id}"]`)];
  const light = (id, on) => { for (const hit of hitsOf(id)) hit.classList.toggle('pressed', on); };

  // Płynna zmiana kartki: zapamiętaj, gdzie co było, narysuj ją od nowa i przesuń klocki z dawnych miejsc.
  function keyed() {
    const count = new Map();
    const found = new Map();
    for (const node of pages.querySelectorAll('[data-block]')) {
      const hit = node.matches('.hit');
      if (!hit && node.parentElement.closest('[data-block]')) continue;
      const base = (hit ? 'hit|' : '') + node.dataset.block;
      const n = count.get(base) || 0;
      count.set(base, n + 1);
      found.set(`${base}|${n}`, node);
    }
    return found;
  }

  const CALM = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Zmiana szablonu: stara kartka rozpływa się nad nową zamiast podmieniać się skokiem.
  // (Kolor zmienia się na miejscu, bez przerysowania: setColor w app.js. Na komputerze to samo robi card.js.)
  motion.restyle = (apply) => {
    if (CALM.matches) { apply(); return; }
    if (!PHONE.matches) { motion.crossfade(apply); return; }
    const ghost = cloneWithCanvases(pages);
    ghost.removeAttribute('id');
    ghost.className = 'ghost';
    ghost.inert = true;
    ghost.setAttribute('aria-hidden', 'true');
    for (const hit of ghost.querySelectorAll('.hit')) hit.remove();
    Object.assign(ghost.style, { top: `${pages.offsetTop}px`, left: `${pages.offsetLeft}px` });
    apply();
    pages.after(ghost);
    const gone = () => ghost.remove();
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, easing: 'ease-out', fill: 'forwards' }).finished.then(gone, gone);
  };

  function relayout() {
    const before = new Map([...keyed()].map(([key, node]) => [key, node.getBoundingClientRect()]));
    render();
    const first = pages.firstElementChild;
    if (CALM.matches || !first) return;
    const scale = first.getBoundingClientRect().width / first.offsetWidth;
    for (const [key, node] of keyed()) {
      const old = before.get(key);
      if (!old) { node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); continue; }
      const r = node.getBoundingClientRect();
      const dx = (old.left - r.left) / scale;
      const dy = (old.top - r.top) / scale;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
  }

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
     Zmienia się tylko kolejność bloków, rozmiar i miejsce na stronie nadal liczy program.
     Kartka przestawia się już w trakcie: pozostałe bloki rozjeżdżają się i robią miejsce. */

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
    if (!press) return;
    clearTimeout(press.timer);
    clearTimeout(press.glow);
    light(press.id, false);
    press = null;
  }

  pages.addEventListener('pointerdown', (e) => {
    if (drag) place(); // nowe dotknięcie: poprzednie przeniesienie na pewno się skończyło
    suppressClick = false;
    cancelPress();
    const hit = e.target.closest('.hit');
    if (!hit || !e.isPrimary || e.button !== 0 || !PHONE.matches) return;
    const { block: id, area } = hit.dataset;
    const list = column(area);
    const movable = list.length > 1 && list.some((b) => b.id === id);
    // Ramka pojawia się dopiero po chwili, żeby nie migała przy zwykłym przewijaniu.
    press = { id, area, pointer: e.pointerId, x: e.clientX, y: e.clientY,
      glow: setTimeout(() => light(id, true), 90), timer: movable && setTimeout(lift, HOLD) };
  });

  function lift() {
    const { id, area, pointer, x, y } = press;
    cancelPress();
    const block = current().blocks.find((b) => b.id === id);
    if (!block) return;
    drag = { id, area, pointer, x, y, start: current().blocks.map((b) => b.id) };
    // Kartka przerysowuje się przy każdym przestawieniu i usuwa element, którego dotknął palec.
    // Wskaźnik przypinamy więc do kartki, która zostaje na miejscu.
    try { pages.setPointerCapture(pointer); } catch (e) { /* wskaźnik już się skończył */ }
    if (navigator.vibrate) navigator.vibrate(12);
    for (const hit of hitsOf(id)) hit.classList.add('lifted');
    $('drag-chip').textContent = block.title.trim() || t().types[block.type].label;
    $('drag-chip').hidden = false;
    body.classList.add('dragging');
    follow();
    drag.frame = requestAnimationFrame(edgeScroll);
  }

  // Napis z nazwą bloku idzie za palcem, a sam blok od razu przeskakuje tam, gdzie wyląduje.
  function follow() {
    Object.assign($('drag-chip').style, { left: `${drag.x}px`, top: `${drag.y}px` });
    const y = drag.y + window.scrollY;
    const others = column(drag.area).filter((b) => b.id !== drag.id && layout.has(b.id));
    if (!others.length) return;
    const target = others.find((b) => { const r = layout.get(b.id); return y < (r.top + r.bottom) / 2; });
    const blocks = current().blocks;
    const moving = blocks.find((b) => b.id === drag.id);
    const rest = blocks.filter((b) => b !== moving);
    const at = target ? rest.findIndex((b) => b.id === target.id) : rest.findIndex((b) => b.id === others.at(-1).id) + 1;
    rest.splice(at, 0, moving);
    if (rest.every((b, i) => b === blocks[i])) return;
    blocks.splice(0, blocks.length, ...rest);
    relayout();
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
    body.classList.remove('dragging');
    const start = drag.start;
    drag = null;
    return start;
  }

  // Puszczony blok zostaje tam, gdzie już stoi na kartce; zapisujemy nową kolejność.
  function place() {
    const id = drag.id;
    const start = stop();
    suppressClick = true;
    if (start.join() === current().blocks.map((b) => b.id).join()) return;
    flashId = id;
    current().updated = Date.now();
    save();
    buildEditor();
    relayout();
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
    if (drag && e.pointerId === drag.pointer) {
      // Przerwane przeniesienie (np. przyszło połączenie): bloki wracają na swoje miejsca.
      const start = stop();
      const blocks = current().blocks;
      const before = start.map((id) => blocks.find((b) => b.id === id)).filter(Boolean);
      if (before.length === blocks.length && before.some((b, i) => b !== blocks[i])) {
        blocks.splice(0, blocks.length, ...before);
        relayout();
      }
    }
    cancelPress();
  });
  // Gdy blok jest w ręku, palec nie przewija strony (przewija ją edgeScroll).
  // Dotyk do końca „należy” do elementu, którego palec dotknął na początku, także gdy kartka go przerysuje
  // i usunie: wtedy ruchy palca nie docierają już do kartki. Dlatego blokadę wieszamy i na kartce,
  // i na tym elemencie (kartka musi ją mieć od początku, żeby przeglądarka wiedziała, że może być potrzebna).
  const guard = (e) => { if (drag && e.cancelable) e.preventDefault(); };
  pages.addEventListener('touchmove', guard, { passive: false });
  pages.addEventListener('touchstart', (e) => {
    const target = e.target;
    const release = () => {
      target.removeEventListener('touchmove', guard);
      target.removeEventListener('touchend', release);
      target.removeEventListener('touchcancel', release);
    };
    target.addEventListener('touchmove', guard, { passive: false });
    target.addEventListener('touchend', release);
    target.addEventListener('touchcancel', release);
  }, { passive: true });
  pages.addEventListener('contextmenu', (e) => { if (PHONE.matches) e.preventDefault(); });

  /* ---------- Dolne przyciski (Styl, +, PDF) i menu ⋯ ---------- */

  function bar() {
    const text = t();
    const names = { 'phone-more': text.ui.more, 'phone-versions': text.ui.myCvs, 'phone-view': text.ui.preview, 'phone-add': text.ui.addBlock, 'viewer-close': text.ui.close, 'viewer-fit': text.ui.fitView };
    for (const [id, name] of Object.entries(names)) {
      $(id).title = name;
      $(id).setAttribute('aria-label', name);
    }
    viewer.setAttribute('aria-label', text.ui.preview);
  }

  $('phone-style').addEventListener('click', () => openSheet('style'));
  $('phone-add').addEventListener('click', () => openSheet('add'));
  $('phone-more').addEventListener('click', () => openSheet('menu'));
  $('phone-versions').addEventListener('click', () => openSheet('versions'));
  $('phone-view').addEventListener('click', () => { askMotion(); openViewer(); });
  $('viewer-close').addEventListener('click', leave);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && viewerOpen) leave(); });
  $('phone-pdf').addEventListener('click', () => {
    if (stubs(current(), t()).length) openSheet('stubs');
    else requestPdf();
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

  const later = (fn) => () => { leave(); fn(); }; // najpierw zamknij arkusz, potem okno lub pytanie

  // Historia CV i zapis wersji: osobny arkusz pod przyciskiem z teczką u góry.
  function versionsSheet(cv, text) {
    return [
      heading(text.ui.myCvs),
      el('div', { className: 'versions' }, ...versionRows(cv, text, leave)),
      button(text.ui.saveVersion, later(() => $('save-open').click()), { className: 'outline' })
    ];
  }

  function menuSheet(cv, text) {
    const rodo = el('input', { type: 'checkbox', checked: cv.rodo });
    rodo.addEventListener('change', () => { cv.rodo = rodo.checked; structural(); });
    return [
      button(text.personalTitle, () => openScreen('personal'), { className: 'more' }),
      el('h3', { textContent: text.ui.language }),
      el('div', { className: 'row two' }, ...langButtons(cv)),
      el('h3', { textContent: text.ui.rodoTitle }),
      el('label', { className: 'check' }, rodo, el('span', { textContent: text.ui.rodoCheck })),
      cv.rodo && el('div', { className: 'row two' }, ...rodoButtons(cv, text)),
      button('+ ' + text.ui.newCv, later(() => openNewCV()), { className: 'outline new' })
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
        button(text.ui.stubsAnyway, () => { leave(); requestPdf(); }),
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

  /* ---------- Pozycje w bloku: przeciągnij za uchwyt „⠿” ----------
     Pozostałe pozycje rozsuwają się i robią miejsce. Dane zmieniają się dopiero po puszczeniu. */

  const GRIP = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.8"/><circle cx="15" cy="6" r="1.8"/><circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="9" cy="18" r="1.8"/><circle cx="15" cy="18" r="1.8"/></svg>'; // stały rysunek, bez tekstu użytkownika

  function decorateItems() {
    const { moveItem, removeItem } = t().ui;
    for (const side of $('blocks').querySelectorAll('.item-side')) {
      if (side.querySelector('.grip')) continue;
      const grip = el('button', { type: 'button', className: 'grip', title: moveItem });
      grip.setAttribute('aria-label', moveItem);
      grip.innerHTML = GRIP;
      side.append(grip);
      // Telefon zamiast „✕” pokazuje kosz (CSS chowa krzyżyk), żeby było jasne, że to usuwa pozycję.
      const remove = side.querySelector('.remove');
      if (remove) {
        const bin = el('span', { className: 'bin' });
        bin.innerHTML = TRASH; // stały rysunek z app.js, bez tekstu użytkownika
        remove.append(bin);
        remove.title = removeItem;
        remove.setAttribute('aria-label', removeItem);
      }
    }
  }

  let sort = null;

  $('blocks').addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('.grip');
    if (!grip || !PHONE.matches || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    startSort(grip, e);
  });
  $('blocks').addEventListener('pointermove', (e) => {
    if (!sort || e.pointerId !== sort.pointer) return;
    sort.y = e.clientY;
    sortMove();
  });
  $('blocks').addEventListener('pointerup', (e) => { if (sort && e.pointerId === sort.pointer) sortDrop(); });
  $('blocks').addEventListener('pointercancel', (e) => { if (sort && e.pointerId === sort.pointer) sortCancel(); });

  /* Tryb kolejności (przycisk „Kolejność” nad pozycjami): pozycje składają się do pasków z pierwszym polem, na każdym uchwyt „⠿”.
     Układ jest wtedy stały, więc przeciąganie zaczyna się od razu pod palcem, a pola są nietykalne i nic się nie zaznacza. */
  const FOLD_MS = 200;
  const FOLD_EASE = 'cubic-bezier(.2,.8,.3,1)';
  const foldBox = (item) => item.querySelector(':scope > .item-fields');
  const itemsOf = (blockEl) => [...blockEl.querySelectorAll(':scope > .item')];
  let ordering = null; // id bloku, który jest w trybie kolejności

  // Wysokość paska: pierwsze pole z podpisem.
  function foldSize(item) {
    const box = foldBox(item);
    const first = box.firstElementChild;
    return first ? Math.max(44, Math.ceil(first.getBoundingClientRect().bottom - box.getBoundingClientRect().top)) : 44;
  }

  // Ustawia wysokość pól pozycji; z animacją rusza od wysokości, jaką pola mają w tej chwili.
  function foldTo(item, px, animate) {
    const box = foldBox(item);
    clearTimeout(box.foldTimer);
    box.style.overflow = 'hidden';
    if (animate && !CALM.matches) {
      box.style.transition = 'none';
      box.style.maxHeight = `${box.getBoundingClientRect().height}px`;
      box.getBoundingClientRect(); // wymusza układ, żeby animacja ruszyła od tej wysokości
      box.style.transition = `max-height ${FOLD_MS}ms ${FOLD_EASE}`;
    } else {
      box.style.transition = 'none';
    }
    box.style.maxHeight = `${px}px`;
  }

  const unfoldNow = (item) => { const box = foldBox(item); clearTimeout(box.foldTimer); box.style.transition = box.style.maxHeight = box.style.overflow = ''; };

  function unfold(items) {
    for (const item of items) {
      const box = foldBox(item);
      foldTo(item, box.scrollHeight, true);
      box.foldTimer = setTimeout(() => unfoldNow(item), FOLD_MS + 40);
    }
  }

  function enterOrdering(blockEl) {
    if (ordering || sort) return;
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); // chowa klawiaturę
    ordering = blockEl.dataset.block;
    body.classList.add('ordering');
    blockEl.classList.add('ordering');
    itemsOf(blockEl).forEach((n) => foldTo(n, foldSize(n), true));
    paint();
  }

  // animate: pozycje rozwijają się; bez animacji (zmiana ekranu) tylko czyścimy styl. Wołający odświeża tytuł przez paint().
  function exitOrdering(animate) {
    if (!ordering) return;
    const blockEl = $('blocks').querySelector(`.block[data-block="${ordering}"]`);
    ordering = null;
    body.classList.remove('ordering');
    if (!blockEl) return;
    blockEl.classList.remove('ordering');
    if (animate) unfold(itemsOf(blockEl)); else itemsOf(blockEl).forEach(unfoldNow);
  }

  // Formularz zbudowano od nowa (np. po przeniesieniu pozycji): tryb kolejności zostaje, pozycje od razu stoją złożone.
  function applyOrdering() {
    if (!ordering) return;
    const blockEl = $('blocks').querySelector(`.block[data-block="${ordering}"]`);
    const nodes = blockEl ? itemsOf(blockEl) : [];
    if (nodes.length < 2) { ordering = null; body.classList.remove('ordering'); return; }
    body.classList.add('ordering');
    blockEl.classList.add('ordering');
    nodes.forEach((n) => foldTo(n, foldSize(n), false));
  }

  $('blocks').addEventListener('contextmenu', (e) => { if (ordering) e.preventDefault(); }); // długi dotyk nie otwiera menu „Kopiuj”

  function startSort(grip, e) {
    if (sort || !ordering) return;
    const item = grip.closest('.item');
    const blockEl = item.closest('.block');
    const nodes = itemsOf(blockEl);
    const block = current().blocks.find((b) => b.id === blockEl.dataset.block);
    const from = nodes.indexOf(item);
    if (!block || from < 0 || nodes.length !== block.items.length) return;
    const boxes = nodes.map((n) => {
      const r = n.getBoundingClientRect();
      return { top: r.top + window.scrollY, height: r.height, margin: parseFloat(getComputedStyle(n).marginTop) || 0 };
    });
    const grab = e.clientY + window.scrollY - boxes[from].top; // w którym miejscu paska jest palec
    sort = { item, blockEl, block, nodes, boxes, from, to: from, pointer: e.pointerId, y: e.clientY, frame: 0, grab, dir: 0, ext: boxes[from].top,
      lead: clamp(boxes.reduce((sum, b) => sum + b.height + b.margin, 0) / boxes.length * 0.25, 14, 36) }; // „ćwierć kroku”
    try { grip.setPointerCapture(e.pointerId); } catch (err) { /* wskaźnik już się skończył */ }
    blockEl.classList.add('sorting');
    item.classList.add('lifted');
    if (navigator.vibrate) navigator.vibrate(12);
    sortMove();
    sort.frame = requestAnimationFrame(sortScroll);
  }

  // Gdzie pozycja wyląduje po puszczeniu. Liczy się kierunek ruchu: pozycja zamienia się z sąsiadem już po przesunięciu o ćwierć kroku
  // w tę stronę, nie trzeba dojechać do połowy sąsiada. Kierunek zmienia się dopiero po cofnięciu o TURN px, więc drżenie palca
  // na granicy nie przestawia pozycji tam i z powrotem, a celować w przerwę między pozycjami nie trzeba.
  const TURN = 14;
  function sortOrder() {
    const { boxes, nodes, from } = sort;
    const top = sort.y + window.scrollY - sort.grab; // górna krawędź przeciąganej pozycji
    if (sort.dir === 1) {
      if (top > sort.ext) sort.ext = top;
      else if (sort.ext - top > TURN) { sort.dir = -1; sort.ext = top; }
    } else if (sort.dir === -1) {
      if (top < sort.ext) sort.ext = top;
      else if (top - sort.ext > TURN) { sort.dir = 1; sort.ext = top; }
    } else if (Math.abs(top - sort.ext) > 4) {
      sort.dir = top > sort.ext ? 1 : -1;
      sort.ext = top;
    }
    const aim = top + sort.dir * sort.lead; // w stronę ruchu patrzymy trochę do przodu
    const others = nodes.map((_, i) => i).filter((i) => i !== from);
    let to = from;
    let best = Infinity;
    for (let k = 0; k < nodes.length; k++) {
      let cursor = boxes[0].top - boxes[0].margin;
      let at = 0;
      for (const i of [...others.slice(0, k), from, ...others.slice(k)]) { // tak ułożą się pozycje, gdy przeciągana stoi na miejscu k
        const here = cursor + boxes[i].margin;
        if (i === from) at = here;
        cursor = here + boxes[i].height;
      }
      if (Math.abs(at - aim) < best) { best = Math.abs(at - aim); to = k; }
    }
    // Dopóki palec jedzie w jedną stronę, pozycja tylko posuwa się dalej w tę stronę; wraca dopiero po zawróceniu (TURN)
    if (sort.dir === 1) to = Math.max(to, sort.to);
    else if (sort.dir === -1) to = Math.min(to, sort.to);
    others.splice(to, 0, from);
    return { order: others, to, top };
  }

  function sortMove() {
    const { boxes, nodes, from } = sort;
    const { order, to, top } = sortOrder();
    sort.to = to;
    let cursor = boxes[0].top - boxes[0].margin; // tak ułożą się pozycje w nowej kolejności
    for (const i of order) {
      const at = cursor + boxes[i].margin;
      cursor = at + boxes[i].height;
      if (i !== from) nodes[i].style.transform = `translateY(${at - boxes[i].top}px)`;
    }
    sort.item.style.transform = `translateY(${top - boxes[from].top}px) scale(1.02)`;
  }

  // Przy górnej i dolnej krawędzi ekranu formularz sam się przewija.
  function sortScroll() {
    if (!sort) return;
    const top = $('screen-top').getBoundingClientRect().bottom + 40;
    const bottom = window.innerHeight - 70;
    const speed = sort.y < top ? -Math.min(16, (top - sort.y) / 3) : sort.y > bottom ? Math.min(16, (sort.y - bottom) / 3) : 0;
    if (speed) {
      window.scrollBy(0, speed);
      sortMove();
    }
    sort.frame = requestAnimationFrame(sortScroll);
  }

  // Bez zmiany kolejności (albo anulowane): pozycje wracają na miejsce, tryb kolejności trwa dalej.
  function sortClear() {
    const { nodes, blockEl, item } = sort;
    cancelAnimationFrame(sort.frame);
    item.classList.remove('lifted');
    for (const n of nodes) n.style.transform = ''; // przejście z CSS odprowadza pozycje na miejsce
    setTimeout(() => blockEl.classList.remove('sorting'), 260);
    sort = null;
  }

  function sortCancel() { sortClear(); }

  function sortDrop() {
    if (sort.to === sort.from) { sortClear(); return; }
    const { nodes, from, to, block, blockEl } = sort;
    const { order } = sortOrder();
    // gdzie każda pozycja stoi w tej chwili, żeby po przebudowie formularza dojechała na swoje miejsce
    const was = nodes.map((n) => n.getBoundingClientRect().top + window.scrollY);
    cancelAnimationFrame(sort.frame);
    sort = null;
    const [moved] = block.items.splice(from, 1);
    block.items.splice(to, 0, moved);
    structural(); // „editor-built” składa nowe pozycje z powrotem w paski (applyOrdering)
    const open = $('blocks').querySelector(`.block[data-block="${blockEl.dataset.block}"]`);
    if (!open || CALM.matches) return;
    itemsOf(open).forEach((n, j) => {
      const dy = was[order[j]] - (n.getBoundingClientRect().top + window.scrollY);
      if (Math.abs(dy) > 0.5) n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 200, easing: FOLD_EASE });
    });
  }

  /* ---------- Podgląd: CV na całym ekranie, na przyciemnionym tle ----------
     Powiększa się tylko kartka, nie strona. Dwa palce: zoom i przesuwanie, jeden palec: przesuwanie
     z rozpędem, podwójne dotknięcie: przybliża i oddala. Rozsunięcie palców na kartce otwiera Podgląd. */

  const viewer = $('viewer');
  const vScroll = $('viewer-scroll');
  const vSizer = $('viewer-sizer');
  const vPages = $('viewer-pages');
  const VX = 12; // marginesy po bokach kartki
  const VTOP = 64; // najmniejsze miejsce nad kartką na przycisk zamknięcia
  const BACK = 'rgba(12,16,24,.94)'; // przyciemnione tło Podglądu (to samo co w CSS)
  const VGAP = 36; // odstęp między kartkami (w pikselach kartki): tyle luzu, żeby przechylona kartka nie nachodziła na sąsiednią
  const VPITCH = 1122 + VGAP; // od góry jednej kartki do góry następnej
  const VBOTTOM = 28;
  const VMAX = 4; // największe powiększenie
  let viewerOpen = false;
  let vBase = 1; // skala kartki przy powiększeniu 1 (kartka na całą szerokość)
  let vZoom = 1;
  let vGesture = null;
  let vMotion = 0; // klatka animacji: rozpęd albo płynne przybliżenie
  let vLastTap = null;
  let vToken = 0;
  let vFollow = 0; // klatka pętli, która wygładza powiększenie za palcami
  let vFollowAt = 0;
  let vShown = 1; // powiększenie pokazane na ekranie; goni to, które zadają palce
  let vFitOn = false; // czy przycisk „dopasuj kartkę” jest widoczny
  const fit = $('viewer-fit');
  let vTop = VTOP; // miejsce nad kartką: tyle, ile kartka ma nad sobą na ekranie CV, żeby Podgląd otwierał się dokładnie nad nią
  let vHome = 0; // przewinięcie Podglądu tuż po otwarciu: wtedy kartka leży dokładnie nad kartką z ekranu CV
  let vZoomAnim = false; // trwa płynne przybliżenie po podwójnym dotknięciu
  const FLAT_MS = 140; // tyle trwa wygaszanie przechyłu i blasku; powiększenie rusza, gdy kartka jest już w 30% płaska
  const SMOOTH_MS = 60; // powiększenie dogania palce z takim opóźnieniem (wygładza drgania)
  const CLOSE_AT = 0.8; // zsunięcie palców poniżej tej części gestu zamyka Podgląd
  const PULL_FROM = 12; // martwa strefa, zanim kartka zacznie iść za palcem w dół
  const PULL_CLOSE = 120; // o tyle trzeba pociągnąć kartkę w dół, żeby Podgląd się zamknął
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const gap = (ts) => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
  const middle = (ts) => ({ x: (ts[0].clientX + ts[1].clientX) / 2, y: (ts[0].clientY + ts[1].clientY) / 2 });

  function vLayout() {
    vBase = (vScroll.clientWidth - 2 * VX) / 794;
    const s = vBase * vZoom;
    vPages.style.transform = `scale(${s})`;
    vSizer.style.width = `${794 * s + 2 * VX}px`;
    vSizer.style.height = `${(vPages.children.length * VPITCH - VGAP) * s + vTop + VBOTTOM}px`;
  }

  // Punkt kartki (w pikselach strony A4), który jest teraz pod współrzędnymi ekranu x, y.
  const vPoint = (x, y) => ({ px: (vScroll.scrollLeft + x - VX) / (vBase * vZoom), py: (vScroll.scrollTop + y - vTop) / (vBase * vZoom) });

  // Ustawia powiększenie tak, żeby punkt p kartki został pod współrzędnymi x, y.
  function vSet(zoom, p, x, y) {
    vZoom = clamp(zoom, 1, VMAX);
    vLayout();
    vScroll.scrollLeft = p.px * vBase * vZoom + VX - x;
    vScroll.scrollTop = p.py * vBase * vZoom + vTop - y;
    vFitUpdate();
  }

  // Przycisk „dopasuj kartkę” jest widoczny tylko przy powiększeniu.
  function vFitUpdate() {
    const on = viewerOpen && vZoom > 1.05;
    if (on === vFitOn) return;
    vFitOn = on;
    fit.classList.toggle('on', on);
  }

  function openViewer(pinch) {
    if (viewerOpen || !PHONE.matches) return;
    enter({ kind: 'viewer' });
    const top = pages.getBoundingClientRect().top;
    vTop = clamp(top, VTOP, 150); // kartka leży tam, gdzie leżała na ekranie CV
    vPages.replaceChildren(...[...pages.querySelectorAll(':scope > .page')].map((page) => {
      const copy = cloneWithCanvases(page);
      for (const hit of copy.querySelectorAll('.hit')) hit.remove();
      copy.style.transform = '';
      copy.append(el('div', { className: 'glare' })); // blask: osobna warstwa, która tylko zmienia przezroczystość i położenie
      return copy;
    }));
    Object.assign(vPages.style, { left: `${VX}px`, top: `${vTop}px` });
    vReset();
    vToken += 1;
    viewer.hidden = false;
    viewerOpen = true;
    vZoom = 1;
    vLayout();
    vScroll.scrollLeft = 0;
    vScroll.scrollTop = Math.max(0, vTop - top);
    vHome = vScroll.scrollTop;
    // Kartka stoi dokładnie nad swoją kopią z ekranu CV, więc rozjaśnia się tylko tło (bez podwojonego tekstu).
    if (!CALM.matches) {
      const ms = pinch ? 140 : 220; // przy rozsunięciu palców tło ciemnieje szybciej, żeby nie rozpraszało
      viewer.animate([{ backgroundColor: 'rgba(12,16,24,0)' }, { backgroundColor: BACK }], { duration: ms, easing: 'ease-out' });
      $('viewer-close').animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms });
    }
    startTilt();
    if (pinch) vPinch(pinch);
  }

  function closeViewer() {
    if (!viewerOpen) return;
    const flat = vZoom < 1.03;
    const shift = vScroll.scrollTop - vHome; // o tyle kartka jest przesunięta względem swojego miejsca na ekranie CV
    const pulled = vScroll.style.transform || 'translateY(0px)';
    const from = viewer.style.backgroundColor || BACK;
    viewerOpen = false;
    vGesture = null;
    stopMotion();
    stopTilt();
    const token = ++vToken;
    const done = () => { if (token === vToken) { viewer.hidden = true; vPages.replaceChildren(); vReset(); } };
    if (CALM.matches) { done(); return; }
    if (flat) {
      // Kartka wraca nad swoje miejsce na ekranie CV i znika tylko tło: tekst się nie podwaja, nic się nie przemalowuje.
      const ms = { duration: 200, fill: 'forwards' };
      Promise.all([
        vScroll.animate([{ transform: pulled }, { transform: `translateY(${shift}px)` }], { ...ms, easing: 'cubic-bezier(.2,.8,.3,1)' }),
        viewer.animate([{ backgroundColor: from }, { backgroundColor: 'rgba(12,16,24,0)' }], { ...ms, easing: 'ease-out' }),
        $('viewer-close').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }),
      ].map((a) => a.finished)).then(done, done);
      return;
    }
    viewer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-in' }).finished.then(done, done);
  }

  // Po pociągnięciu i zsunięciu palców Podgląd jest przyciemniony i przesunięty; przy kolejnym otwarciu ma być czysty.
  function vReset() {
    for (const a of viewer.getAnimations({ subtree: true })) a.cancel();
    viewer.style.backgroundColor = '';
    vScroll.style.transform = '';
    vFitOn = false;
    fit.classList.remove('on');
  }

  function stopMotion() {
    if (vMotion) cancelAnimationFrame(vMotion);
    vMotion = 0;
    if (vFollow) cancelAnimationFrame(vFollow);
    vFollow = 0;
    vZoomAnim = false;
  }

  // top: palec zaczął na samej górze kartki w powiększeniu 1, więc pociągnięcie w dół zamyka Podgląd.
  const vPan = (t, top = vZoom < 1.05 && vScroll.scrollTop <= 1) => { vGesture = { mode: 'pan', x0: t.clientX, y0: t.clientY, sl: vScroll.scrollLeft, st: vScroll.scrollTop,
    last: { x: t.clientX, y: t.clientY, at: performance.now() }, vx: 0, vy: 0, moved: false, since: performance.now(), top, pull: 0 }; };

  // closable: gest zaczął się przy powiększeniu 1, więc zsunięcie palców zamyka Podgląd. Cofanie z powiększenia nigdy nie zamyka.
  function vPinch(ts, closable = vZoom < 1.05) {
    const m = middle(ts);
    vGesture = { mode: 'pinch', d0: Math.max(1, gap(ts)), z0: vZoom, raw: vZoom, p: vPoint(m.x, m.y), m, moved: true, closable };
    vShown = vZoom;
    vFollowAt = performance.now();
    if (!vFollow) vFollow = requestAnimationFrame(vFollowStep);
  }

  // Powiększenie, jakie zadają palce. Przy powiększeniu 1 kartka najpierw zaczyna się prostować (tilt.gate rośnie od 0 do 1).
  function vTarget(g) {
    const gate = tilt ? 1 - (1 - tilt.gate) ** 3 : 1;
    return 1 + (g.raw - 1) * gate;
  }

  // Pętla wygładzająca: pokazane powiększenie dogania zadane z lekkim opóźnieniem, więc drgania palców nie szarpią kartką.
  function vFollowStep(now) {
    vFollow = 0;
    const g = vGesture;
    if (!viewerOpen || !g || g.mode !== 'pinch') return;
    const dt = clamp(now - vFollowAt, 0, 50);
    vFollowAt = now;
    vShown += (vTarget(g) - vShown) * (1 - Math.exp(-dt / SMOOTH_MS));
    vSet(vShown, g.p, g.m.x, g.m.y);
    vShown = vZoom; // poza zakresem 1…VMAX nic się nie „nawija”
    vFollow = requestAnimationFrame(vFollowStep);
  }

  // Tło Podglądu: k = 1 pełne przyciemnienie, mniej = jaśniejsze (sama kartka zostaje, więc nic się nie przemalowuje).
  function vBackdrop(k) {
    viewer.style.backgroundColor = k >= 1 ? '' : `rgba(12,16,24,${(0.94 * k).toFixed(3)})`;
  }

  // Zsuwanie palców poniżej początkowego rozmiaru lekko rozjaśnia tło (najwyżej do 85%), żeby nie przeświecał ekran CV.
  function vDim(raw) {
    vBackdrop(raw < 1 ? clamp(1 - 0.15 * (1 - raw) / (1 - CLOSE_AT), 0.85, 1) : 1);
  }

  // Tło wraca do pełnego przyciemnienia płynnie.
  function vUndim() {
    const from = viewer.style.backgroundColor;
    if (!from) return;
    vBackdrop(1);
    if (!CALM.matches) viewer.animate([{ backgroundColor: from }, { backgroundColor: BACK }], { duration: 160, easing: 'ease-out' });
  }

  // Kartka idzie za palcem w dół, tło jaśnieje.
  function vPull(px) {
    vScroll.style.transform = px ? `translateY(${px.toFixed(1)}px)` : '';
    vBackdrop(1 - clamp(px / 600, 0, 0.2));
  }

  function vPullBack(px) {
    vUndim();
    vPull(0);
    if (CALM.matches) return;
    vScroll.animate([{ transform: `translateY(${px}px)` }, { transform: 'translateY(0)' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }

  function vStart(e) {
    stopMotion();
    if (e.touches.length >= 2) vPinch(e.touches);
    else if (e.touches.length === 1) vPan(e.touches[0]);
  }

  function vMove(e) {
    const g = vGesture;
    if (!g) return;
    const ts = e.touches;
    if (g.mode === 'pinch' && ts.length >= 2) {
      g.m = middle(ts);
      g.raw = g.z0 * gap(ts) / g.d0; // powiększenie ustawia pętla wygładzająca (vFollowStep)
      if (g.closable) {
        if (g.raw < CLOSE_AT) { vGesture = null; leave(); return; } // palce zsunięte poniżej rozmiaru 1: wracamy do formularza
        vDim(g.raw);
      }
    } else if (g.mode === 'pan' && ts.length === 1) {
      const t = ts[0];
      const now = performance.now();
      if (!g.moved && Math.hypot(t.clientX - g.x0, t.clientY - g.y0) > 8) g.moved = true;
      vScroll.scrollLeft = g.sl - (t.clientX - g.x0);
      vScroll.scrollTop = g.st - (t.clientY - g.y0);
      if (g.top) {
        const pull = Math.max(0, t.clientY - g.y0 - PULL_FROM);
        if (pull !== g.pull) { g.pull = pull; vPull(pull); }
      }
      const dt = Math.max(1, now - g.last.at);
      g.vx = 0.7 * (-(t.clientX - g.last.x) / dt) + 0.3 * g.vx;
      g.vy = 0.7 * (-(t.clientY - g.last.y) / dt) + 0.3 * g.vy;
      g.last = { x: t.clientX, y: t.clientY, at: now };
    }
  }

  function vEnd(e) {
    const g = vGesture;
    if (!g) return;
    const left = e.touches.length;
    if (g.mode === 'pinch') {
      if (left >= 2) return vPinch(e.touches, g.closable);
      vGesture = null;
      vUndim();
      const want = clamp(g.raw, 1, VMAX); // tyle chciały palce; pokazane powiększenie dochodzi do tego płynnie
      if (left === 1) { vSet(want, g.p, g.m.x, g.m.y); vPan(e.touches[0], false); vGesture.moved = true; } // jeden palec został: dalej przesuwa
      else if (want < 1.03) vZoomTo(1, vScroll.clientWidth / 2, vScroll.clientHeight / 2);
      else if (Math.abs(want - vZoom) > 0.01) vZoomTo(want, g.m.x, g.m.y, 200);
      return;
    }
    if (left > 0) return;
    vGesture = null;
    const t = e.changedTouches[0];
    const now = performance.now();
    if (g.pull) {
      const flick = now - g.last.at < 90 && g.vy < -0.9; // szybkie machnięcie w dół też zamyka
      if (g.pull > PULL_CLOSE || (g.pull > 40 && flick)) leave();
      else vPullBack(g.pull);
      return;
    }
    if (!g.moved && now - g.since < 280) { vTap(t); return; }
    if (now - g.last.at < 90) vFling(g.vx, g.vy);
  }

  // Podwójne dotknięcie przełącza przybliżenie w tym miejscu.
  function vTap(t) {
    const now = performance.now();
    if (vLastTap && now - vLastTap.at < 320 && Math.hypot(t.clientX - vLastTap.x, t.clientY - vLastTap.y) < 32) {
      vLastTap = null;
      vZoomTo(vZoom > 1.05 ? 1 : 2.5, t.clientX, t.clientY);
    } else {
      vLastTap = { at: now, x: t.clientX, y: t.clientY };
    }
  }

  // Płynne przejście do powiększenia target z punktem x, y pod palcem. inOut: łagodny start i koniec (dla przycisku).
  function vZoomTo(target, x, y, ms = 240, inOut = false) {
    stopMotion();
    const from = vZoom;
    const p = vPoint(x, y);
    const wait = tilt ? FLAT_MS * Math.max(0, 0.3 - tilt.flat) : 0; // blask i przechył zaczynają gasnąć chwilę przed powiększeniem
    const start = performance.now() + wait;
    const dur = CALM.matches ? 0 : ms;
    vZoomAnim = true;
    const step = (now) => {
      const k = dur ? clamp((now - start) / dur, 0, 1) : 1;
      const e = inOut ? (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2) : 1 - (1 - k) ** 3;
      if (k > 0) vSet(from + (target - from) * e, p, x, y);
      vMotion = k < 1 ? requestAnimationFrame(step) : 0;
      if (k >= 1) vZoomAnim = false;
    };
    vMotion = requestAnimationFrame(step);
  }

  // Po puszczeniu palca kartka jedzie jeszcze chwilę i wyhamowuje.
  function vFling(vx, vy) {
    if (Math.hypot(vx, vy) < 0.12) return;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(40, now - last);
      last = now;
      const decay = Math.exp(-dt / 300);
      vx *= decay;
      vy *= decay;
      const from = [vScroll.scrollLeft, vScroll.scrollTop];
      vScroll.scrollLeft += vx * dt;
      vScroll.scrollTop += vy * dt;
      const moving = vScroll.scrollLeft !== from[0] || vScroll.scrollTop !== from[1];
      vMotion = moving && Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0;
    };
    vMotion = requestAnimationFrame(step);
  }

  const swallow = (e) => { if (e.cancelable) e.preventDefault(); };
  // Dotyk przycisku zamknięcia zostaje w spokoju, żeby przeglądarka zrobiła z niego zwykłe kliknięcie.
  const onViewer = (fn) => (e) => {
    if (e.target.closest('#viewer-close, #viewer-fit')) return;
    swallow(e);
    fn(e);
  };
  viewer.addEventListener('touchstart', onViewer(vStart), { passive: false });
  viewer.addEventListener('touchmove', onViewer(vMove), { passive: false });
  viewer.addEventListener('touchend', onViewer(vEnd), { passive: false });
  viewer.addEventListener('touchcancel', () => { vGesture = null; });
  // „Dopasuj kartkę”: płynnie wraca do powiększenia 1, w którym kartka znów reaguje na żyroskop.
  fit.addEventListener('click', () => { if (viewerOpen) vZoomTo(1, vScroll.clientWidth / 2, vScroll.clientHeight / 2, 380, true); });
  window.addEventListener('resize', () => { if (viewerOpen) vLayout(); });

  // Rozsunięcie dwóch palców na kartce na ekranie CV otwiera Podgląd i od razu powiększa.
  // Ruch palców dalej biegnie przez kartkę (dotyk „należy” do niej do końca), więc tu go przekazujemy.
  let pinching = null;
  pages.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2 && !viewerOpen && !layer && PHONE.matches && body.dataset.screen === 'cv') pinching = { d0: Math.max(1, gap(e.touches)) };
    else if (e.touches.length !== 2) pinching = null;
  }, { passive: true });
  pages.addEventListener('touchmove', (e) => {
    if (viewerOpen) { swallow(e); vMove(e); return; }
    if (!pinching || e.touches.length !== 2) return;
    swallow(e);
    if (gap(e.touches) / pinching.d0 > 1.12) {
      pinching = null;
      askMotion();
      openViewer(e.touches);
    }
  }, { passive: false });
  const pagesEnd = (e) => {
    pinching = null;
    if (viewerOpen) vEnd(e);
  };
  pages.addEventListener('touchend', pagesEnd);
  pages.addEventListener('touchcancel', () => { pinching = null; });

  /* ---------- Żyroskop: w Podglądzie kartka przechyla się i błyszczy tak jak za myszką na komputerze ---------- */

  const TILT = 9; // największy przechył kartki w stopniach
  const RANGE = 24; // o tyle stopni trzeba przechylić telefon, żeby kartka przechyliła się najmocniej
  let tilt = null;

  // iPhone pyta o zgodę na ruch i robi to tylko po dotknięciu przycisku; Android pozwala od razu.
  function askMotion() {
    const motionApi = window.DeviceOrientationEvent;
    if (motionApi && typeof motionApi.requestPermission === 'function') motionApi.requestPermission().catch(() => {});
  }

  function startTilt() {
    if (CALM.matches || !('DeviceOrientationEvent' in window)) return;
    // flat: jak bardzo kartka jest już płaska (0 = przechylona, 1 = płaska); gate: jak bardzo powiększenie dogania palce
    // pg: stan każdej kartki osobno (kąty x, y i położenie blasku gx), active: która kartka jest teraz „główna”
    const list = [...vPages.children];
    tilt = { ref: null, db: 0, dg: 0, then: performance.now(), frame: 0, flat: 1, gate: 1, active: 0,
      pages: list, glares: list.map((page) => page.querySelector(':scope > .glare')),
      pg: list.map(() => ({ x: 0, y: 0, gx: 50, glare: false, plain: true })) };
    window.addEventListener('deviceorientation', onTilt);
    tilt.frame = requestAnimationFrame(tiltStep);
  }

  function stopTilt() {
    window.removeEventListener('deviceorientation', onTilt);
    if (tilt) cancelAnimationFrame(tilt.frame);
    tilt = null;
    for (const page of vPages.children) page.style.transform = ''; // wraca przekształcenie z CSS (płaska kartka)
    for (const glare of vPages.querySelectorAll('.glare')) {
      glare.classList.remove('on');
      glare.style.transform = '';
    }
  }

  // Odchylenie liczymy od położenia, w którym telefon jest trzymany; to położenie powoli „dogania” rękę,
  // więc nie trzeba trzymać telefonu pod żadnym szczególnym kątem.
  function onTilt(e) {
    if (!tilt || e.beta == null || e.gamma == null) return;
    const now = performance.now();
    if (!tilt.ref) tilt.ref = { b: e.beta, g: e.gamma, at: now };
    const r = tilt.ref;
    const k = 1 - Math.exp(-Math.max(0, now - r.at) / 8000);
    r.b += (e.beta - r.b) * k;
    r.g += (e.gamma - r.g) * k;
    r.at = now;
    tilt.db = clamp(e.beta - r.b, -RANGE, RANGE) / RANGE;
    tilt.dg = clamp(e.gamma - r.g, -RANGE, RANGE) / RANGE;
  }

  function tiltStep(now) {
    if (!tilt) return;
    const t = tilt;
    t.frame = requestAnimationFrame(tiltStep);
    if (!t.ref) { t.then = now; return; } // brak czujnika (np. komputer): nic nie robimy
    const dt = clamp(now - t.then, 0, 100);
    t.then = now;
    // Przechył i blask są tylko wtedy, gdy kartka stoi spokojnie w powiększeniu 1. Na początku powiększania
    // najpierw gasną blask i przechył, a dopiero potem powiększenie dogania palce.
    const free = vZoom < 1.02 && vGesture?.mode !== 'pinch' && !vZoomAnim;
    if (free) {
      t.flat = 0;
      t.gate = 0;
    } else {
      t.flat = Math.min(1, t.flat + dt / FLAT_MS);
      t.gate = clamp((t.flat - 0.3) / 0.7, 0, 1); // powiększenie rusza, gdy kartka jest już w 30% płaska, i dochodzi do pełnego razem z nią
    }
    // Przechyla się i błyszczy tylko „główna” kartka (ta, której widać najwięcej); pozostałe czekają płasko.
    t.active = vActivePage(t);
    const live = [-t.db * TILT, -t.dg * TILT, 50 - t.dg * 45];
    t.pg.forEach((p, i) => {
      const on = free && i === t.active;
      const cur = [p.x, p.y, p.gx];
      const target = on ? live : [0, 0, 50];
      const k = 1 - Math.exp(-dt / (on ? 90 : 40));
      let next = cur.map((v, j) => v + (target[j] - v) * k);
      // całkiem płaska i bez blasku: przestajemy pisać style
      const plain = !on && ((!free && t.flat >= 1) || (Math.abs(next[0]) < 0.02 && Math.abs(next[1]) < 0.02));
      if (plain) next = [0, 0, 50];
      const same = next.every((v, j) => Math.abs(v - cur[j]) < 0.004) && p.glare === on && p.plain === plain;
      [p.x, p.y, p.gx] = next;
      p.glare = on;
      p.plain = plain;
      if (same) return;
      // Kartka zawsze ma przekształcenie 3D (płaskie to kąt 0), a blask tylko zmienia przezroczystość i położenie.
      // Dzięki temu nic się nie włącza ani nie wyłącza i telefon nie musi przemalowywać całej kartki.
      // Przechylony brzeg jest bliżej oka i przez perspektywę robi się większy, więc kartka nachodziłaby na sąsiednią.
      // Dlatego przy przechyle trochę się zmniejsza (najwyżej do ~95%), a przy płaskiej kartce skala to dokładnie 1.
      const near = (561 * Math.sin(Math.abs(p.x) * Math.PI / 180) + 397 * Math.sin(Math.abs(p.y) * Math.PI / 180)) / 1800;
      t.pages[i].style.transform = `scale(${(1 - 0.6 * near).toFixed(4)}) perspective(1800px) rotateX(${p.x.toFixed(3)}deg) rotateY(${p.y.toFixed(3)}deg)`;
      const glare = t.glares[i];
      glare.classList.toggle('on', on);
      glare.style.transform = `translate3d(${(-1270.4 * (0.8 - 0.006 * p.gx)).toFixed(1)}px, 0, 0)`; // blask: dawne background-position kartki 260% szerokości
    });
  }

  // Która kartka jest teraz „główna”: ta, której na ekranie widać najwięcej. Dotychczasowa zostaje, dopóki inna nie wygra wyraźnie.
  function vActivePage(t) {
    const n = t.pages.length;
    if (n < 2) return 0;
    const s = vBase * vZoom;
    const h = vScroll.clientHeight;
    const area = t.pages.map((_, i) => {
      const top = vTop - vScroll.scrollTop + i * VPITCH * s;
      return Math.max(0, Math.min(top + 1122 * s, h) - Math.max(top, 0));
    });
    const best = area.indexOf(Math.max(...area));
    return area[t.active] >= area[best] * 0.85 ? t.active : best;
  }

  /* ---------- Stęga bloków pod nagłówkiem formularza: przejście do innego bloku bez wychodzenia na CV ---------- */

  const tabs = $('screen-tabs');
  const orderButton = $('screen-order');
  let tabsKey = ''; // z czego zbudowano stęgę, żeby nie budować jej od nowa, gdy nic się nie zmieniło

  // Kolejność jak na CV: najpierw dane osobowe, potem bloki od góry do dołu.
  function screenList() {
    const text = t();
    return [{ name: 'personal', block: null, label: text.personalTitle },
      ...current().blocks.map((b) => ({ name: 'block', block: b.id, label: b.title.trim() || text.types[b.type].label }))];
  }

  const navAt = (list) => list.findIndex((s) => s.name === layer.name && s.block === (layer.block || null));

  function navUpdate() {
    const show = layer?.kind === 'screen' && !layer.intro;
    $('screen-top').classList.toggle('tabbed', show); // nazwę bloku pokazuje aktywna zakładka, więc tytuł znika
    tabs.hidden = !show || Boolean(ordering); // w trybie kolejności zamiast zakładek jest podpowiedź
    $('order-hint').hidden = !ordering;
    $('order-hint').textContent = t().ui.reorderHint;
    const block = show && layer.name === 'block' ? current().blocks.find((b) => b.id === layer.block) : null;
    orderButton.hidden = !block || block.items.length < 2; // przestawiać można dopiero od dwóch pozycji
    orderButton.setAttribute('aria-pressed', String(Boolean(ordering)));
    orderButton.querySelector('span').textContent = t().ui.reorder;
    if (!show) return;
    const list = screenList();
    const key = list.map((s) => s.label).join('|');
    if (key !== tabsKey) {
      tabsKey = key;
      tabs.replaceChildren(...list.map((s, i) => {
        const tab = el('button', { type: 'button', textContent: s.label });
        tab.setAttribute('role', 'tab');
        tab.dataset.i = String(i);
        return tab;
      }));
    }
    const at = navAt(list);
    [...tabs.children].forEach((tab, i) => tab.setAttribute('aria-selected', String(i === at)));
    const active = tabs.children[at];
    if (active) tabs.scrollTo({ left: active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2, behavior: CALM.matches ? 'auto' : 'smooth' });
  }

  function navTo(i) {
    if (!layer || layer.kind !== 'screen' || layer.intro) return;
    const target = screenList()[i];
    if (!target || (target.name === layer.name && target.block === (layer.block || null))) return;
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    exitOrdering(false);
    layer = { ...layer, name: target.name, block: target.block };
    body.dataset.screen = target.name;
    paint();
    window.scrollTo(0, 0);
  }
  tabs.addEventListener('click', (e) => {
    const tab = e.target.closest('button');
    if (tab) navTo(Number(tab.dataset.i));
  });

  orderButton.addEventListener('click', () => {
    if (ordering) { exitOrdering(true); paint(); return; }
    const open = $('blocks').querySelector('.block.open');
    if (open) enterOrdering(open);
  });

  /* ---------- Łączenie z app.js ---------- */

  document.addEventListener('editor-built', () => {
    paint(); // najpierw pokazuje otwarty blok, bo złożone pozycje mierzy się tylko na widocznym bloku
    applyOrdering();
    bar();
    paint();
    decorateItems();
  });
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
  decorateItems(); // pierwsza budowa formularza była jeszcze przed wczytaniem tego pliku, więc uchwyty i kosz dodajemy tu
  if (PHONE.matches) {
    const step = recall();
    if (step === 'hint') showHint();
    else if (step !== 'done') openScreen('personal', null, true);
  }
})();
