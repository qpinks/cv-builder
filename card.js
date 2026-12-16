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
    if (e.pointerType !== 'mouse' || calm.matches) return;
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

  /* ---------- Powiększenie ---------- */

  const zoom = el('div', { id: 'zoom', hidden: true, role: 'dialog', ariaModal: 'true', ariaLabel: 'CV' });
  const close = el('button', { type: 'button', className: 'zoom-close', textContent: '✕', ariaLabel: '✕' });
  const sheets = el('div', { className: 'zoom-pages' });
  const frame = el('div', { className: 'zoom-frame' }, sheets);
  zoom.append(close, frame);
  document.body.append(zoom);

  // Te same warunki co telefon w draft.css.
  const phone = window.matchMedia('(max-width: 800px), (max-height: 500px) and (pointer: coarse)');

  function size() {
    const whole = Math.min(1.35, (zoom.clientWidth - 48) / 794);
    const scale = phone.matches ? Math.max(1, whole) : whole; // na telefonie 1:1, przesuwa się palcem
    sheets.style.transform = `scale(${scale})`;
    frame.style.width = `${794 * scale}px`;
    frame.style.height = `${sheets.offsetHeight * scale}px`;
    return scale;
  }

  // spot: dotknięte miejsce kartki jako ułamek szerokości i wysokości.
  function open(index, spot) {
    const pages = [...document.querySelectorAll('#pages .page')];
    sheets.replaceChildren(...pages.map(copyPage));
    zoom.hidden = false;
    const scale = size();
    zoom.scrollTop = index ? sheets.children[index].getBoundingClientRect().top - sheets.getBoundingClientRect().top : 0;
    zoom.scrollLeft = 0;
    close.focus({ preventScroll: true });
    // Na telefonie widać tylko fragment kartki, więc otwieramy ten, którego dotknięto.
    if (phone.matches) {
      const sheet = sheets.children[index];
      zoom.scrollLeft = spot.x * 794 * scale - zoom.clientWidth / 2;
      zoom.scrollTop = (sheet.offsetTop + spot.y * sheet.offsetHeight) * scale - zoom.clientHeight / 2;
    }
  }

  function hide() {
    zoom.hidden = true;
    sheets.replaceChildren();
  }

  preview.addEventListener('click', (e) => {
    const page = pageAt(e);
    if (!page) return;
    const box = restingBox(page);
    restAll();
    rest(page);
    open([...page.parentNode.children].indexOf(page), { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height });
  });
  zoom.addEventListener('click', (e) => { if (!e.target.closest('.page')) hide(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !zoom.hidden) hide(); });
  window.addEventListener('resize', () => { if (!zoom.hidden) size(); });

  /* ---------- Zapisana wersja „wlatuje” do teczki ---------- */

  const bump = (node) => node.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(.9)' }, { transform: 'scale(1)' }],
    { duration: 420, easing: 'ease-out' });

  document.addEventListener('version-saved', (e) => {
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
