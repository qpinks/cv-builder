'use strict';

// „Żywa” kartka: CV przechyla się za myszką z połyskiem, po kliknięciu otwiera się w powiększeniu,
// a zapisana wersja wlatuje do teczki.
// Tylko na ekranie: wydruk i PDF się nie zmieniają.
(() => {
  const preview = document.getElementById('preview');
  const stage = document.getElementById('stage');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const MAX_TILT = 9; // stopnie
  const EDGE = 0.16; // pas przy krawędzi (część szerokości/wysokości), w którym przechył gaśnie do zera
  const SLACK = 12; // px: tyle za krawędzią kartka jeszcze „trzyma” cień i połysk

  // 0 na krawędzi, 1 poza pasem przy niej; dzięki temu przy wchodzeniu i schodzeniu nic nie przeskakuje.
  const fade = (v) => {
    const t = Math.min(1, Math.min(v, 1 - v) / EDGE);
    return t * t * (3 - 2 * t);
  };

  // Kąt przechyłu liczymy sami, raz na klatkę. Z CSS-owym „transition” na transform Safari
  // potrafiło po zatrzymaniu myszy pokazywać na zmianę dwa ostatnie położenia, czyli kartka drżała.
  const tilts = new WeakMap(); // strona -> kąt obecny (x, y), docelowy (tx, ty), tempo i klatka

  function aim(page, tx, ty, tau) {
    const s = tilts.get(page) || { x: 0, y: 0, frame: 0 };
    Object.assign(s, { tx, ty, tau });
    tilts.set(page, s);
    if (!s.frame) { s.then = performance.now(); s.frame = requestAnimationFrame((now) => step(page, s, now)); }
  }

  function step(page, s, now) {
    const k = 1 - Math.exp(-Math.max(0, now - s.then) / s.tau);
    s.then = now;
    s.x += (s.tx - s.x) * k;
    s.y += (s.ty - s.y) * k;
    const there = Math.abs(s.tx - s.x) < 0.02 && Math.abs(s.ty - s.y) < 0.02;
    if (there) { s.x = s.tx; s.y = s.ty; }
    page.style.transform = there && !s.x && !s.y && !page.classList.contains('tilt')
      ? '' : `perspective(1800px) rotateX(${s.x.toFixed(3)}deg) rotateY(${s.y.toFixed(3)}deg)`;
    s.frame = there ? 0 : requestAnimationFrame((next) => step(page, s, next));
  }

  // Płynny powrót do płaskiej kartki.
  function rest(page) {
    page.classList.remove('tilt');
    aim(page, 0, 0, 110);
  }

  // Miejsce, w którym kartka leży bez przechyłu. Gdyby mysz „łapała” samą przechyloną kartkę,
  // jej krawędź uciekałaby spod kursora i kartka trzęsłaby się w kółko (widać to w Safari).
  function restingBox(page) {
    const pages = page.parentNode;
    const base = pages.getBoundingClientRect(); // #pages nigdy się nie przechyla
    const scale = base.width / pages.offsetWidth;
    const inside = page.offsetParent === pages;
    const left = base.left + (page.offsetLeft - (inside ? 0 : pages.offsetLeft)) * scale;
    const top = base.top + (page.offsetTop - (inside ? 0 : pages.offsetTop)) * scale;
    return { left, top, width: page.offsetWidth * scale, height: page.offsetHeight * scale };
  }

  function pageAt(e) {
    // Tylko to, co naprawdę zaczęło się na scenie z kartką. Menu z panelu leżą nad kartką, a wybrana
    // w nim pozycja zdąży zniknąć ze strony, zanim kliknięcie tu dotrze, więc pytamy o scenę, nie o panel.
    if (!stage.contains(e.target)) return null;
    return [...document.querySelectorAll('#pages .page')].find((page) => {
      const box = restingBox(page);
      const slack = page.classList.contains('tilt') ? SLACK : 0;
      return e.clientX >= box.left - slack && e.clientX <= box.left + box.width + slack
        && e.clientY >= box.top - slack && e.clientY <= box.top + box.height + slack;
    }) || null;
  }

  function restAll(except) {
    for (const page of document.querySelectorAll('#pages .page.tilt')) if (page !== except) rest(page);
    if (!except) preview.classList.remove('over');
  }

  preview.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || calm.matches || PHONE.matches) return; // na telefonie kartka służy do edycji (phone.js)
    const page = pageAt(e);
    restAll(page);
    if (!page) return;
    const box = restingBox(page);
    const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
    const tilt = MAX_TILT * 2 * fade(x) * fade(y);
    preview.classList.add('over');
    page.classList.add('tilt');
    aim(page, (0.5 - y) * tilt, (x - 0.5) * tilt, 40);
    page.style.setProperty('--gx', `${x * 100}%`);
    page.style.setProperty('--gy', `${y * 100}%`);
  });
  preview.addEventListener('pointerleave', () => restAll());

  // Kopia strony CV; cloneNode nie kopiuje rysunków z canvas, więc przenosimy je osobno.
  function copyPage(page) {
    const copy = page.cloneNode(true);
    copy.classList.remove('tilt');
    copy.style.transform = '';
    const drawings = page.querySelectorAll('canvas');
    copy.querySelectorAll('canvas').forEach((canvas, i) => canvas.getContext('2d').drawImage(drawings[i], 0, 0));
    return copy;
  }

  /* ---------- Zmiana szablonu: stara kartka rozpływa się nad nową ---------- */

  // Kolor zmienia się osobno i płynnie na samej kartce (setColor w app.js). Tu tylko szablon, bo ma inny układ.
  motion.crossfade = (apply) => {
    const pages = document.getElementById('pages');
    const ghost = cloneWithCanvases(pages);
    ghost.removeAttribute('id');
    ghost.className = 'ghost';
    ghost.inert = true;
    ghost.setAttribute('aria-hidden', 'true');
    for (const page of ghost.querySelectorAll('.page')) {
      page.classList.remove('tilt');
      page.style.transform = '';
    }
    apply();
    pages.after(ghost);
    const gone = () => ghost.remove();
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, easing: 'ease-out', fill: 'forwards' }).finished.then(gone, gone);
  };

  /* ---------- Powiększenie ----------
     CV otwiera się na całą wysokość okna na ciemnym tle. Lupa, szczypanie na gładziku (Ctrl + kółko w Chrome,
     gesty w Safari), podwójne kliknięcie i klawisze + − 0 przybliżają; w przybliżeniu kartkę przesuwa się
     przeciąganiem. Wejście i wyjście: kartka odrywa się od swojego miejsca na stronie, leci ku nam (z lekkim
     „dobiciem”) na pustym tle, a przy wyjściu wraca na to samo miejsce. Oryginał na stronie znika na czas Podglądu,
     żeby nie było dwóch CV. */

  const BACK = 'rgb(12,16,24)'; // tło Podglądu: pełne, bez przeświecania strony (to samo co w draft.css)
  const TOP = 64; // miejsce nad kartką na przyciski
  const SIDE = 24;
  const BOTTOM = 28;
  const MAX_SCALE = 3; // największe powiększenie kartki (1 = rozmiar papieru)
  const EASE = 'cubic-bezier(.2, .8, .3, 1)';
  const ICONS = {
    close: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/></svg>',
    minus: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/></svg>'
  };

  const zoom = el('div', { id: 'zoom', hidden: true, role: 'dialog', ariaModal: 'true', ariaLabel: 'CV' });
  const close = el('button', { type: 'button', className: 'zoom-btn zoom-close' });
  const lens = el('button', { type: 'button', className: 'zoom-btn zoom-lens' });
  const sheets = el('div', { className: 'zoom-pages' });
  const frame = el('div', { className: 'zoom-frame' }, sheets);
  close.innerHTML = ICONS.close; // stałe rysunki, bez tekstu użytkownika
  zoom.append(close, lens, frame);
  document.body.append(zoom);

  let level = 1; // powiększenie względem kartki dopasowanej do wysokości okna
  let lensOn = null; // czy lupa pokazuje „oddal” (true) czy „przybliż” (false)
  let openIndex = 0; // którą kartkę kliknięto: do niej wraca wyjście
  let shutting = false;
  let token = 0;
  let glideFrame = 0;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // Skala, przy której cała kartka mieści się w oknie. Liczymy z całego okna (offset), a nie z pola bez pasków przewijania,
  // bo paski pojawiają się dopiero w przybliżeniu i skala skakałaby.
  const fitScale = () => Math.min((zoom.offsetHeight - TOP - BOTTOM - 1) / 1122, (zoom.offsetWidth - 2 * SIDE) / 794);
  const maxLevel = () => Math.max(1, MAX_SCALE / fitScale());
  const scale = () => fitScale() * level;
  const zoomed = () => level > 1.04;
  // Do tego poziomu przybliża lupa i podwójne kliknięcie: kartka mniej więcej w skali 1,5 (nie mniej niż 1,8 razy).
  const target = () => Math.min(maxLevel(), Math.max(1.8, 1.5 / fitScale()));

  function layout() {
    const s = scale();
    const n = sheets.children.length;
    sheets.style.transform = `scale(${s})`;
    frame.style.width = `${794 * s}px`;
    frame.style.height = `${(n * 1122 + (n - 1) * 20) * s}px`;
    zoom.classList.toggle('zoomed', zoomed());
    if (lensOn !== zoomed()) {
      lensOn = zoomed();
      lens.innerHTML = lensOn ? ICONS.minus : ICONS.plus;
      lens.title = lensOn ? t().ui.zoomOut : t().ui.zoomIn;
      lens.setAttribute('aria-label', lens.title);
    }
  }

  // Ustawia powiększenie tak, żeby punkt kartki pod kursorem (cx, cy) został pod kursorem.
  function zoomAt(next, cx, cy) {
    const before = frame.getBoundingClientRect();
    const old = before.width / 794; // skala, którą kartki mają naprawdę teraz
    const px = (cx - before.left) / old;
    const py = (cy - before.top) / old;
    level = clamp(next, 1, maxLevel());
    layout();
    const after = frame.getBoundingClientRect();
    zoom.scrollLeft += after.left + px * scale() - cx;
    zoom.scrollTop += after.top + py * scale() - cy;
  }

  const stopGlide = () => { cancelAnimationFrame(glideFrame); glideFrame = 0; };

  // Płynne przybliżenie albo oddalenie wokół punktu (cx, cy).
  function glide(to, cx, cy) {
    stopGlide();
    to = clamp(to, 1, maxLevel());
    const from = level;
    if (calm.matches || from === to) { zoomAt(to, cx, cy); return; }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 260);
      zoomAt(from * (to / from) ** (1 - (1 - k) ** 3), cx, cy);
      glideFrame = k < 1 ? requestAnimationFrame(step) : 0;
    };
    glideFrame = requestAnimationFrame(step);
  }

  const middleOf = () => [zoom.offsetWidth / 2, zoom.offsetHeight / 2];

  // Przesunięcie i skala, które ustawiają całą kolumnę kartek tak, żeby kartka „now” leżała w miejscu „from”.
  function flight(from, now) {
    const o = frame.getBoundingClientRect();
    const k = from.width / now.width;
    return `translate(${from.left - o.left - (now.left - o.left) * k}px, ${from.top - o.top - (now.top - o.top) * k}px) scale(${k})`;
  }

  function open(index) {
    const pages = [...document.querySelectorAll('#pages .page')];
    const from = restingBox(pages[index]);
    token += 1;
    shutting = false;
    openIndex = index;
    sheets.replaceChildren(...pages.map(copyPage));
    document.getElementById('pages').style.visibility = 'hidden'; // kartka „odleciała”: na stronie zostaje puste miejsce
    zoom.hidden = false;
    level = 1;
    lensOn = null;
    stopGlide();
    layout();
    const mine = sheets.children[index];
    zoom.scrollLeft = 0;
    zoom.scrollTop = mine.getBoundingClientRect().top - sheets.getBoundingClientRect().top;
    close.title = t().ui.close;
    close.setAttribute('aria-label', close.title);
    close.focus({ preventScroll: true });
    if (calm.matches) return;
    const squeeze = flight(from, mine.getBoundingClientRect());
    const settle = () => { zoom.style.overflow = ''; };
    zoom.style.overflow = 'hidden'; // w trakcie lotu nie pokazujemy pasków przewijania
    Promise.all([
      // Kartka leci ku nam, na chwilę wyrasta o ułamek ponad swój rozmiar i „siada” na miejscu.
      frame.animate([
        { transform: squeeze, easing: EASE },
        { transform: 'translate(-1.2%, -1.2%) scale(1.024)', offset: .72, easing: 'ease-in-out' },
        { transform: 'none' }
      ], { duration: 420 }),
      zoom.animate([{ backgroundColor: 'rgba(12,16,24,0)' }, { backgroundColor: BACK }], { duration: 260, easing: 'ease-out' }),
      ...[close, lens].map((b) => b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 })),
      ...[...sheets.children].filter((p) => p !== mine).map((p) => p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }))
    ].map((a) => a.finished)).then(settle, settle);
  }

  function hide() {
    if (zoom.hidden || shutting) return;
    shutting = true;
    stopGlide();
    const mine = ++token;
    const done = () => {
      if (mine !== token) return;
      for (const a of zoom.getAnimations({ subtree: true })) a.cancel();
      document.getElementById('pages').style.visibility = ''; // kartka wróciła na swoje miejsce
      zoom.hidden = true;
      zoom.style.overflow = '';
      sheets.replaceChildren();
      level = 1;
      shutting = false;
    };
    const source = document.querySelectorAll('#pages .page')[openIndex];
    const here = sheets.children[openIndex]?.getBoundingClientRect();
    // Kartka, z której wyszliśmy, jest poza ekranem (albo ruch jest ograniczony): samo przygaszenie.
    if (calm.matches || !source || !here || here.bottom < 0 || here.top > window.innerHeight) {
      zoom.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(done, done);
      return;
    }
    const back = flight(restingBox(source), here);
    const keep = { fill: 'forwards' };
    zoom.style.overflow = 'hidden';
    Promise.all([
      frame.animate([{ transform: 'none' }, { transform: back }], { duration: 260, easing: 'cubic-bezier(.4, 0, .2, 1)', ...keep }),
      zoom.animate([{ backgroundColor: BACK }, { backgroundColor: 'rgba(12,16,24,0)' }], { duration: 240, easing: 'ease-in', ...keep }),
      ...[close, lens].map((b) => b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, ...keep })),
      ...[...sheets.children].filter((_, i) => i !== openIndex).map((p) => p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, ...keep }))
    ].map((a) => a.finished)).then(done, done);
  }

  preview.addEventListener('click', (e) => {
    if (PHONE.matches) return; // na telefonie dotknięcie otwiera formularz bloku (phone.js)
    const page = pageAt(e);
    if (!page) return;
    restAll();
    rest(page);
    open([...page.parentNode.children].indexOf(page));
  });

  close.addEventListener('click', hide);
  lens.addEventListener('click', () => glide(zoomed() ? 1 : target(), ...middleOf()));
  zoom.addEventListener('dblclick', (e) => {
    if (!e.target.closest('.page') || shutting) return;
    glide(zoomed() ? 1 : target(), e.clientX, e.clientY);
  });

  // Przeciąganie kartki myszą w przybliżeniu. Po przeciągnięciu kliknięcie nie zamyka okna.
  let drag = null;
  let dragged = false;
  zoom.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.pointerType !== 'mouse' || e.button !== 0 || !zoomed() || e.target.closest('.zoom-btn')) return;
    drag = { x: e.clientX, y: e.clientY, left: zoom.scrollLeft, top: zoom.scrollTop };
    try { zoom.setPointerCapture(e.pointerId); } catch (_) { /* wskaźnik już zniknął */ }
  });
  zoom.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) < 4) return;
    dragged = true;
    zoom.classList.add('panning');
    zoom.scrollLeft = drag.left - dx;
    zoom.scrollTop = drag.top - dy;
  });
  const drop = () => { drag = null; zoom.classList.remove('panning'); };
  zoom.addEventListener('pointerup', drop);
  zoom.addEventListener('pointercancel', drop);
  zoom.addEventListener('click', (e) => {
    if (dragged) { dragged = false; return; }
    if (!e.target.closest('.page, .zoom-btn')) hide();
  });

  // Szczypanie na gładziku: Chrome i Firefox wysyłają kółko z Ctrl, Safari własne gesty.
  zoom.addEventListener('wheel', (e) => {
    if (!e.ctrlKey || shutting) return;
    e.preventDefault();
    stopGlide();
    zoomAt(level * Math.exp(-clamp(e.deltaY, -30, 30) * 0.012), e.clientX, e.clientY);
  }, { passive: false });
  let gestureFrom = 1;
  zoom.addEventListener('gesturestart', (e) => { e.preventDefault(); stopGlide(); gestureFrom = level; });
  zoom.addEventListener('gesturechange', (e) => { e.preventDefault(); if (!shutting) zoomAt(gestureFrom * e.scale, e.clientX, e.clientY); });
  zoom.addEventListener('gestureend', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (zoom.hidden || shutting) return;
    if (e.key === 'Escape') hide();
    else if (e.key === '+' || e.key === '=') glide(level * 1.4, ...middleOf());
    else if (e.key === '-') glide(level / 1.4, ...middleOf());
    else if (e.key === '0') glide(1, ...middleOf());
  });
  window.addEventListener('resize', () => { if (!zoom.hidden && !shutting) layout(); });

  /* ---------- Zapisana wersja „wlatuje” do teczki ---------- */

  const bump = (node) => node.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(.9)' }, { transform: 'scale(1)' }],
    { duration: 420, easing: 'ease-out' });

  document.addEventListener('version-saved', (e) => {
    if (PHONE.matches) { bump(document.getElementById('phone-versions')); return; } // na telefonie wersje są pod przyciskiem z teczką u góry
    const folder = document.querySelector('#versions summary');
    if (calm.matches) { bump(folder); return; }
    // Miniatura z dwóch połówek: górna składa się na dolną, potem całość leci do teczki.
    const page = document.querySelector('#pages .page');
    const face = (className, child) => el('div', { className: 'fly-face ' + className }, child);
    const flap = el('div', { className: 'fly-flap' }, face('', copyPage(page)), face('fly-back'));
    const ghost = el('div', { className: 'fly' }, el('div', { className: 'fly-bottom' }, face('', copyPage(page))), flap);
    document.body.append(ghost);
    const from = e.detail; // okno zapisu: tu pojawia się cała kartka
    const to = folder.getBoundingClientRect();
    const move = (x, y, scale) => `translate(${x}px, ${y}px) scale(${scale})`;
    // 120 × 170 to środek całej kartki, 120 × 254 to środek złożonej (dolnej) połówki
    const start = [from.left + from.width / 2 - 120, from.top + from.height / 2 - 170];
    const end = [to.left + to.width / 2 - 120, to.top + to.height / 2 - 254];
    const timing = { duration: 820, fill: 'forwards' };
    flap.animate([
      { transform: 'rotateX(0deg)' },
      { transform: 'rotateX(0deg)', offset: .12, easing: 'cubic-bezier(.45, 0, .35, 1)' },
      { transform: 'rotateX(-180deg)', offset: .52 },
      { transform: 'rotateX(-180deg)' }
    ], timing);
    ghost.animate([
      { transform: move(...start, .92), opacity: 0, easing: 'ease-out' },
      { transform: move(...start, 1), opacity: 1, offset: .14 },
      { transform: move(...start, 1), opacity: 1, offset: .52, easing: 'cubic-bezier(.55, 0, .25, 1)' },
      { transform: move(...end, .08), opacity: .3 }
    ], timing).onfinish = () => {
      ghost.remove();
      bump(folder);
    };
  });
})();
