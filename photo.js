// Zdjęcie na kartce: wczytanie z pliku, kadr w ramce i rysunek na canvas.
// Zdjęcie ląduje na kartce jako obrazek (canvas) już przycięty do kształtu, więc pdf.js rysuje je tak samo jak każdy
// inny canvas i nie musi nic wiedzieć o zaokrągleniach. Zostaje tylko w przeglądarce, tak jak reszta danych CV.
// Ładuje się przed app.js (clean() używa Photo.sanitize); el, button, t, current, structural, changed itd. biorą się
// z app.js i są potrzebne dopiero w chwili użycia.

const Photo = (() => {
  const SHAPES = ['circle', 'round', 'rect']; // pierwszy jest domyślny
  const ASPECT = { circle: 1, round: 0.8, rect: 0.8 }; // szerokość do wysokości ramki
  const MAX_SIDE = 720; // dłuższy bok po zmniejszeniu: wystarczy na PDF i na zbliżenie, a pamięć przeglądarki jest ograniczona
  const MAX_DATA = 600000; // tyle znaków może mieć zapisane zdjęcie
  const DENSITY = 3; // ile pikseli canvas na piksel kartki
  const ZOOM = { min: 1, max: 4 };
  // Szerokość zdjęcia na kartce, osobno dla szablonu. Obwódka rysuje się w canvas, bo pdf.js nie zna zaokrąglonych ramek.
  const SIZE = { granat: 140, duet: 140, klasyk: 128, pasek: 130, minimal: 128 };
  // Obwódka zdjęcia na kartce jest wyłączona (na życzenie). Żeby ją włączyć: granat: { color: 'rgba(255,255,255,.9)', width: 3 }, pasek: { color: '#ffffff', width: 3 }.
  const RING = {};

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // Z pliku lub pamięci bierzemy tylko to, co umiemy narysować: mały obrazek jako data URL i trzy liczby kadru.
  function sanitize(raw) {
    if (!raw || typeof raw.src !== 'string' || raw.src.length > MAX_DATA) return undefined;
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(raw.src)) return undefined;
    const num = (v, lo, hi, fallback) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? clamp(Number(v), lo, hi) : fallback);
    return {
      src: raw.src,
      shape: SHAPES.includes(raw.shape) ? raw.shape : SHAPES[0],
      zoom: num(raw.zoom, ZOOM.min, ZOOM.max, 1),
      x: num(raw.x, 0, 1, 0.5),
      y: num(raw.y, 0, 1, 0.5)
    };
  }

  // Skrót do porównań („czy ta wersja już jest zapisana”), bez wlewania całego zdjęcia do klucza.
  const key = (photo) => photo ? [photo.shape, photo.zoom, photo.x, photo.y, photo.src.length, photo.src.slice(-48)] : null;

  /* ---------- Wczytanie z pliku ---------- */

  // Obrazek przez onload, nie decode(): decode() nie kończy się w karcie, która jest w tle, a onload tak.
  const loadImage = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });

  async function fromFile(file) {
    if (!/^image\//.test(file.type)) throw new Error('type');
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; // przezroczystość z PNG nie może wyjść czarna w JPEG
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let src = canvas.toDataURL('image/jpeg', 0.86);
      if (src.length > MAX_DATA) src = canvas.toDataURL('image/jpeg', 0.68);
      if (src.length > MAX_DATA || !src.startsWith('data:image/jpeg')) throw new Error('size');
      return src;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* ---------- Rysowanie ---------- */

  const decoded = new Map(); // src -> obietnica z obrazkiem
  const sized = new Map(); // src -> gotowy obrazek, żeby rysować od razu, bez czekania
  const pending = new Set();

  function image(src) {
    if (!decoded.has(src)) {
      if (decoded.size > 5) { const old = decoded.keys().next().value; decoded.delete(old); sized.delete(old); }
      decoded.set(src, loadImage(src).then((img) => { sized.set(src, img); return img; }).catch(() => { decoded.delete(src); return null; }));
    }
    return decoded.get(src);
  }

  // Kształt jako ścieżka; z append dopisuje się do ścieżki, która już jest (ramka z „dziurą” w kształcie zdjęcia).
  function outline(ctx, shape, w, h, append = false) {
    if (!append) ctx.beginPath();
    if (shape === 'circle') {
      const r = Math.min(w, h) / 2;
      ctx.moveTo(w / 2 + r, h / 2);
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
    } else if (shape === 'round') {
      const r = Math.min(w, h) * 0.14;
      ctx.moveTo(r, 0);
      ctx.arcTo(w, 0, w, h, r);
      ctx.arcTo(w, h, 0, h, r);
      ctx.arcTo(0, h, 0, 0, r);
      ctx.arcTo(0, 0, w, 0, r);
      ctx.closePath();
    } else {
      ctx.rect(0, 0, w, h);
    }
  }

  // Obrazek „na całą ramkę” (cover) razy powiększenie; x i y (0 do 1) mówią, którą część widać.
  function placement(img, photo, w, h) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * photo.zoom;
    const sw = img.naturalWidth * scale;
    const sh = img.naturalHeight * scale;
    return { sw, sh, dx: (w - sw) * photo.x, dy: (h - sh) * photo.y };
  }

  function paint(canvas, meta, img) {
    const ctx = canvas.getContext('2d');
    const { width: w, height: h } = canvas;
    const { photo, ring, ghost } = meta;
    const at = placement(img, photo, w, h);
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    if (ghost) {
      // W edytorze poza kształtem zdjęcie jest wyblakłe, żeby było widać, co się „obcina”.
      ctx.drawImage(img, at.dx, at.dy, at.sw, at.sh);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      outline(ctx, photo.shape, w, h, true);
      ctx.fillStyle = 'rgba(238, 241, 245, .8)';
      ctx.fill('evenodd');
      ctx.restore();
      outline(ctx, photo.shape, w, h);
      ctx.lineWidth = 2 * DENSITY * 0.5;
      ctx.strokeStyle = 'rgba(96, 160, 228, .9)';
      ctx.stroke();
      return;
    }
    ctx.save();
    outline(ctx, photo.shape, w, h);
    ctx.clip();
    ctx.drawImage(img, at.dx, at.dy, at.sw, at.sh);
    if (ring) {
      outline(ctx, photo.shape, w, h);
      ctx.lineWidth = ring.width * DENSITY * 2; // połowa linii jest poza kształtem i ginie w przycięciu
      ctx.strokeStyle = ring.color;
      ctx.stroke();
    }
    ctx.restore();
  }

  const metaOf = new WeakMap(); // canvas -> { photo, ring, ghost }

  function draw(canvas) {
    const meta = metaOf.get(canvas);
    if (!meta) return;
    const ready = sized.get(meta.photo.src);
    if (ready) { paint(canvas, meta, ready); return; }
    const job = image(meta.photo.src).then((img) => { if (img) paint(canvas, meta, img); }).finally(() => pending.delete(job));
    pending.add(job);
  }

  function canvasFor(photo, width, extra = {}) {
    const height = Math.round(width / ASPECT[photo.shape]);
    const canvas = document.createElement('canvas');
    canvas.className = 'photo';
    canvas.width = width * DENSITY;
    canvas.height = height * DENSITY;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    metaOf.set(canvas, { photo, ...extra });
    draw(canvas);
    return canvas;
  }

  // Klocek na kartce: zdjęcie w szerokości dobranej do szablonu albo nic (brak zdjęcia, szablony ASCII).
  function unit(cv) {
    if (!cv.photo || MONO.includes(cv.template)) return null;
    const centred = cv.template === 'klasyk' && layoutOf(cv).align === 'centered'; // zdjęcie nad imieniem jest mniejsze
    const wrap = el('div', { className: 'photo-wrap' }, canvasFor(cv.photo, centred ? 112 : SIZE[cv.template] || 128, { ring: RING[cv.template] }));
    wrap.dataset.block = 'personal';
    return wrap;
  }

  // Odświeża wszystkie narysowane zdjęcia (kartka i edytor) po zmianie kadru, bez przebudowy strony.
  const redraw = () => document.querySelectorAll('canvas.photo').forEach(draw);

  // Czeka, aż zdjęcia zdążą się narysować (PDF nie może zrobić kartki z pustą ramką), ale najwyżej kilka sekund.
  const ready = () => Promise.race([Promise.all([...pending]), new Promise((done) => setTimeout(done, 4000))]);

  // Zdekoduj zdjęcia z góry, żeby kartka i miniatury rysowały się od razu.
  const prime = (cvs) => { for (const cv of cvs) if (cv.photo) image(cv.photo.src); };

  /* ---------- Edytor ---------- */

  const FRAME = 150; // szerokość ramki w edytorze

  function geometry(frame, photo) {
    const img = sized.get(photo.src);
    if (!img) return null;
    const w = frame.clientWidth;
    const h = frame.clientHeight;
    const { sw, sh } = placement(img, photo, w, h);
    return { w, h, sw, sh };
  }

  // Przeciąganie palcem lub myszą przesuwa kadr, dwa palce powiększają; strzałki i +/- działają z klawiatury.
  function enableCrop(frame, photo, apply) {
    const pointers = new Map();
    const pan = (dx, dy) => {
      const g = geometry(frame, photo);
      if (!g) return;
      if (g.sw > g.w + 0.5) photo.x = clamp(photo.x - dx / (g.sw - g.w), 0, 1);
      if (g.sh > g.h + 0.5) photo.y = clamp(photo.y - dy / (g.sh - g.h), 0, 1);
    };
    const zoom = (factor) => { photo.zoom = clamp(photo.zoom * factor, ZOOM.min, ZOOM.max); };
    const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };

    frame.addEventListener('pointerdown', (e) => {
      frame.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      frame.classList.add('drag');
    });
    frame.addEventListener('pointermove', (e) => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      if (pointers.size === 2) {
        const before = spread();
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (before > 0) zoom(spread() / before);
      } else {
        pan(e.clientX - last.x, e.clientY - last.y);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      apply();
    });
    const release = (e) => {
      pointers.delete(e.pointerId);
      if (!pointers.size) frame.classList.remove('drag');
    };
    frame.addEventListener('pointerup', release);
    frame.addEventListener('pointercancel', release);
    // Zwykłe kółko przewija stronę; powiększa dopiero uszczypnięcie na gładziku (ctrl) albo cmd.
    frame.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.01));
      apply();
    }, { passive: false });
    frame.addEventListener('keydown', (e) => {
      const step = 14;
      const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (moves[e.key]) pan(...moves[e.key]);
      else if (e.key === '+' || e.key === '=') zoom(1.08);
      else if (e.key === '-') zoom(1 / 1.08);
      else return;
      e.preventDefault();
      apply();
    });
  }

  // Wiersz „Zdjęcie” w danych osobowych: dodanie, kadr, kształt, usunięcie.
  function editor(cv, text) {
    const ui = text.ui.photo;
    const photo = cv.photo;
    const note = el('p', { className: 'photo-note', textContent: MONO.includes(cv.template) ? ui.mono : photo ? ui.hint : ui.optional });
    const input = el('input', { type: 'file', accept: 'image/*', hidden: true, ariaHidden: 'true', tabIndex: -1 });
    input.addEventListener('change', async () => {
      const file = input.files[0];
      input.value = '';
      if (!file) return;
      try {
        const src = await fromFile(file);
        cv.photo = { src, shape: cv.photo?.shape || SHAPES[0], zoom: 1, x: 0.5, y: 0.5 };
        image(src);
        structural();
      } catch (e) {
        note.textContent = ui.bad;
        note.classList.add('bad');
      }
    });
    const pick = (label, className = '') => button(label, () => input.click(), { className: `add-link ${className}`.trim() });

    const body = [];
    if (!photo) {
      body.push(el('div', { className: 'photo-empty' }, pick('+ ' + ui.add, 'add-photo'), note));
    } else {
      const frame = el('div', { className: 'photo-frame', tabIndex: 0 });
      frame.setAttribute('role', 'group');
      frame.setAttribute('aria-label', ui.hint);
      frame.style.setProperty('--w', `${FRAME}px`);
      frame.append(canvasFor(photo, FRAME, { ghost: true }));
      const slider = el('input', { type: 'range', min: ZOOM.min, max: ZOOM.max, step: 0.01, value: photo.zoom, ariaLabel: ui.zoom });
      const apply = () => { slider.value = photo.zoom; redraw(); changed(); };
      slider.addEventListener('input', () => { photo.zoom = Number(slider.value); redraw(); changed(); });
      enableCrop(frame, photo, apply);
      const shapes = SHAPES.map((shape) => button(ui.shapes[shape], () => { photo.shape = shape; structural(); },
        { className: shape === photo.shape ? 'on' : '' }));
      const remove = button(ui.remove, () => { if (confirm(ui.confirm)) { delete cv.photo; structural(); } }, { className: 'add-link remove-photo' });
      body.push(el('div', { className: 'photo-edit' }, frame,
        el('div', { className: 'photo-ctl' },
          el('div', { className: 'tweak' }, el('h4', { textContent: ui.shape }), el('div', { className: 'row' }, ...shapes)),
          el('div', { className: 'tweak' }, el('h4', { textContent: ui.zoom }), slider),
          el('div', { className: 'row' }, pick(ui.change), remove))), note);
    }
    return el('div', { className: 'photo-box' }, el('div', { className: 'photo-title', textContent: ui.title }), ...body, input);
  }

  return { sanitize, key, unit, editor, redraw, ready, prime, SHAPES };
})();
