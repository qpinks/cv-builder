'use strict';

// Ozdoby dla szablonów ASCII („Kula” i „Bloki”): duże elementy złożone ze znaków.
// Są rysowane na canvas, więc w PDF to obrazki, a programy czytające CV nie znajdą w nich przypadkowych znaków.
const ASCII = (() => {
  const INK = '#1a1a1a';
  const FONT = 'Menlo, Consolas, monospace';
  const RAMP = ' .,·:;¿=+*¤ctoJS#%@';
  const SCALE = 3; // ostrość w druku: ok. 290 dpi
  const WIDTH = 698; // szerokość kolumny na stronie A4

  // Ten sam rysunek jest używany wiele razy, więc trzymamy wzór i gotowe kopie.
  const cache = new Map();

  // Stałe „losowanie”, żeby wzór nie migał przy każdej wpisanej literze.
  function random(seed) {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  }

  function draw(width, height, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = width * SCALE;
    canvas.height = height * SCALE;
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);
    ctx.textBaseline = 'top';
    const put = (char, x, y, size, color = INK, weight = 'normal') => {
      ctx.font = `${weight} ${size}px ${FONT}`;
      ctx.fillStyle = color;
      ctx.fillText(char, x, y);
    };
    paint(put, random(7));
    return canvas;
  }

  function place(key, make) {
    let entry = cache.get(key);
    if (!entry) {
      entry = { master: make(), copies: [], used: 0 };
      cache.set(key, entry);
      if (cache.size > 12) cache.delete(cache.keys().next().value);
    }
    let copy = entry.copies[entry.used];
    if (!copy) {
      const { master } = entry;
      copy = document.createElement('canvas');
      copy.width = master.width;
      copy.height = master.height;
      copy.style.width = `${master.width / SCALE}px`;
      copy.style.height = `${master.height / SCALE}px`;
      copy.getContext('2d').drawImage(master, 0, 0);
      entry.copies.push(copy);
    }
    entry.used += 1;
    return copy;
  }

  const tone = (value) => RAMP.charAt(Math.floor(Math.min(0.99, value) * RAMP.length));

  // „Kula”: cieniowana kula ze światłem z lewej góry.
  const sphere = () => place('sphere', () => draw(200, 200, (put, rnd) => {
    const r = 98;
    for (let y = 0; y < 200; y += 9) {
      for (let x = 0; x < 200; x += 6) {
        const dx = (x + 3 - 100) / r;
        const dy = (y + 5 - 100) / r;
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        const light = Math.max(0, -0.5 * dx - 0.6 * dy + 0.62 * Math.sqrt(1 - d));
        put(tone(Math.max(0.08, 1 - light + (rnd() - 0.5) * 0.18)), x, y, 9.5);
      }
    }
  }));

  // „Kula”: pas znaków, który rozpływa się w prawo.
  const band = () => place('band', () => draw(WIDTH, 30, (put, rnd) => {
    for (let row = 0; row < 3; row += 1) {
      for (let x = 0; x < WIDTH - 5; x += 6) {
        const value = 1 - x / WIDTH + Math.sin(x / 34 + row * 1.7) * 0.16 - Math.abs(row - 1) * 0.18 + (rnd() - 0.5) * 0.2;
        if (value >= 0.06) put(tone(value), x, row * 9, 9.5);
      }
    }
  }));

  // „Bloki”: gruba przegródka z ukośników i cieniowanych kwadratów.
  const slab = () => place('slab', () => draw(WIDTH, 32, (put, rnd) => {
    for (let x = 0; x < WIDTH - 6; x += 7) {
      const q = Math.floor(x / 48) % 4;
      put(['_', '/', '_', '\\'][q], x, 0, 11);
      put(['▓', '▒', '░', ' '][(q + Math.floor(rnd() * 2)) % 4], x, 11, 10);
    }
    for (let x = 0; x < WIDTH - 6; x += 6) put("¯¯¯'`".charAt(Math.floor(rnd() * 5)), x, 23, 9);
  }));

  // „Bloki”: imię i nazwisko dużymi literami złożonymi ze znaków.
  function drawName(text) {
    const max = WIDTH - 12;
    const words = text.split(/\s+/);
    // Imię i nazwisko w dwóch wierszach, żeby litery były na tyle duże, by dało się je przeczytać.
    const rows = words.length > 1 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : [text];
    const face = (size) => `bold ${size}px Arial, Helvetica, sans-serif`;
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = face(84);
    const gap = 7; // odstęp między literami, żeby się nie zlewały
    const measure = (ctx, row) => [...row].reduce((sum, letter) => sum + ctx.measureText(letter).width + gap, 0);
    const widest = Math.max(...rows.map((row) => measure(probe, row)));
    const size = Math.max(52, Math.min(84, Math.floor((84 * max) / widest)));

    const line = Math.round(size * 1.14);
    const height = rows.length * line + 8;
    const stencil = document.createElement('canvas');
    stencil.width = WIDTH;
    stencil.height = height;
    const ctx = stencil.getContext('2d', { willReadFrequently: true });
    ctx.font = face(size);
    rows.forEach((row, i) => {
      // Bardzo długie nazwisko ściskamy, żeby nie wyszło poza kartkę.
      ctx.setTransform(Math.min(1, max / measure(ctx, row)), 0, 0, 1, 0, 0);
      let x = 0;
      for (const letter of row) {
        ctx.fillText(letter, x, i * line + Math.round(size * 0.93));
        x += ctx.measureText(letter).width + gap;
      }
    });
    const pixels = ctx.getImageData(0, 0, WIDTH, height).data;
    const inside = (x, y) => x >= 0 && y >= 0 && x < WIDTH && y < height && pixels[(y * WIDTH + x) * 4 + 3] > 110;

    return draw(WIDTH, height, (put, rnd) => {
      const chars = 'ØØ0#8¶Æ';
      for (let y = 0; y < height; y += 6) {
        for (let x = 0; x < WIDTH - 4; x += 4.5) {
          const cx = Math.round(x + 2);
          const cy = y + 3;
          if (inside(cx, cy)) put(chars.charAt(Math.floor(rnd() * chars.length)), x, y, 7.5, INK, 'bold');
          else if (inside(cx - 6, cy - 5)) put('·', x, y, 7.5, '#b4b4b4'); // cień
        }
      }
    });
  }

  function name(text) {
    const canvas = place(`name:${text}`, () => drawName(text));
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', text);
    return canvas;
  }

  // Na początku każdego rysowania stron kopie są znów wolne.
  function begin() {
    for (const entry of cache.values()) entry.used = 0;
  }

  return { begin, sphere: () => Object.assign(sphere(), { className: 'sphere' }), band, slab, name };
})();
