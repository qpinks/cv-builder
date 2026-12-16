'use strict';

// „Żywa” kartka: CV przechyla się za myszką z połyskiem, po kliknięciu otwiera się w powiększeniu,
// a zapisana wersja wlatuje do teczki.
// Tylko na ekranie: wydruk i PDF się nie zmieniają.
(() => {
  const preview = document.getElementById('preview');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const MAX_TILT = 7; // stopnie

  function rest(page) {
    page.classList.remove('tilt');
    page.style.transform = '';
  }

  preview.addEventListener('pointermove', (e) => {
    const page = e.target.closest('.page');
    if (!page || e.pointerType !== 'mouse' || calm.matches) return;
    const box = page.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
    page.classList.add('tilt');
    page.style.transform = `perspective(1800px) rotateX(${(0.5 - y) * MAX_TILT * 2}deg) rotateY(${(x - 0.5) * MAX_TILT * 2}deg)`;
    page.style.setProperty('--gx', `${x * 100}%`);
    page.style.setProperty('--gy', `${y * 100}%`);
  });
  preview.addEventListener('pointerout', (e) => {
    const page = e.target.closest('.page');
    if (page && !page.contains(e.relatedTarget)) rest(page);
  });

  // Kopia strony CV; cloneNode nie kopiuje rysunków z canvas, więc przenosimy je osobno.
  function copyPage(page) {
    const copy = page.cloneNode(true);
    rest(copy);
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

  function size() {
    const scale = Math.min(1.35, (zoom.clientWidth - 48) / 794);
    sheets.style.transform = `scale(${scale})`;
    frame.style.width = `${794 * scale}px`;
    frame.style.height = `${sheets.offsetHeight * scale}px`;
  }

  function open(index) {
    const pages = [...document.querySelectorAll('#pages .page')];
    sheets.replaceChildren(...pages.map(copyPage));
    zoom.hidden = false;
    size();
    zoom.scrollTop = index ? sheets.children[index].getBoundingClientRect().top - sheets.getBoundingClientRect().top : 0;
    close.focus();
  }

  function hide() {
    zoom.hidden = true;
    sheets.replaceChildren();
  }

  preview.addEventListener('click', (e) => {
    const page = e.target.closest('.page');
    if (!page) return;
    rest(page);
    open([...page.parentNode.children].indexOf(page));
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
