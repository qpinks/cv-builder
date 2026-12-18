'use strict';

// Pobieranie PDF prosto do folderu „Pobrane”, bez okna drukowania, bez serwera i bez bibliotek.
//  1. Kartki kopiujemy poza ekran i rysujemy na canvas (tekst, tła, ramki, ozdoby ASCII): wygląda tak samo jak podgląd.
//  2. Każda kartka trafia do PDF jako obraz A4, a nad nim leży niewidoczna warstwa tekstu. Dzięki niej CV da się
//     zaznaczać i przeszukiwać, a systemy rekrutacyjne (ATS) odczytają treść.
//  3. Plik składamy ręcznie (nagłówek, obiekty, tablica xref) i zapisujemy jak zwykłe pobranie.
// Gdyby coś zawiodło, app.js otwiera zwykłe okno drukowania.
//
// Rysownik zna tylko to, czego używają kartki w styles.css: kolorowe tła, ramki jednolite, tekst, kropki list
// (::before), canvas z ozdobami. Nowy szablon z cieniem, gradientem lub zaokrągleniem trzeba tu dopisać.
const PDF = (() => {
  const W = 794;
  const H = 1122; // kartka A4 w pikselach CSS (96 dpi)
  const SCALE = 2.5; // ostrość obrazu: ok. 240 dpi
  const PT = 72 / 96; // piksele CSS na punkty PDF

  const invisible = (color) => !color || color === 'transparent' || /^rgba\([^)]*,\s*0\)$/.test(color);

  /* ---------- 1. Kartki poza ekranem ---------- */

  // Kopie kartek bez przechyłu, nakładek dotykowych i przejść, w stałym rozmiarze, nietknięte przez to, co widać na ekranie.
  function stage() {
    const root = el('div', { className: 'pdf-stage', inert: true });
    root.setAttribute('aria-hidden', 'true');
    for (const live of document.querySelectorAll('#pages .page')) {
      const copy = cloneWithCanvases(live);
      copy.classList.remove('tilt');
      copy.style.cssText = '';
      copy.style.setProperty('--accent', live.style.getPropertyValue('--accent'));
      for (const hit of copy.querySelectorAll('.hit')) hit.remove();
      root.append(copy);
    }
    document.body.append(root);
    return root;
  }

  /* ---------- 2. Rysowanie kartki ---------- */

  // Rysuje jedną kartkę na ctx (skala SCALE). Zwraca linie tekstu do niewidocznej warstwy: { text, x, y, w, h } w px kartki.
  function paint(page, ctx) {
    const origin = page.getBoundingClientRect();
    const lines = [];
    const metricsOf = new Map();
    const canSpace = 'letterSpacing' in ctx;
    const rel = (r) => ({ x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height });
    const fontOf = (cs) => `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;

    // Wysokość nad i pod linią pisma dla danej czcionki; ta sama miara, której używa przeglądarka do ramki tekstu.
    function metrics(font) {
      let m = metricsOf.get(font);
      if (!m) {
        ctx.font = font;
        const probe = ctx.measureText('Hg');
        const size = parseFloat(font.split(/\s+/)[2]) || 12;
        m = {
          ascent: probe.fontBoundingBoxAscent ?? size * 0.9,
          descent: probe.fontBoundingBoxDescent ?? size * 0.25
        };
        metricsOf.set(font, m);
      }
      return m;
    }

    function transform(text, cs) {
      switch (cs.textTransform) {
        case 'uppercase': return text.toUpperCase();
        case 'lowercase': return text.toLowerCase();
        default: return text;
      }
    }

    // Tekst z odstępem między literami; przeglądarki bez ctx.letterSpacing dostają litery pojedynczo.
    function put(text, x, y, spacing) {
      if (!spacing || canSpace) { ctx.fillText(text, x, y); return; }
      for (const ch of text) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + spacing; }
    }

    function background(cs, r) {
      if (invisible(cs.backgroundColor)) return;
      ctx.fillStyle = cs.backgroundColor;
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }

    function borders(cs, r) {
      const side = (name, x, y, w, h) => {
        const width = parseFloat(cs[`border${name}Width`]);
        if (!(width > 0) || cs[`border${name}Style`] === 'none' || invisible(cs[`border${name}Color`])) return;
        ctx.fillStyle = cs[`border${name}Color`];
        ctx.fillRect(x, y, w === null ? width : w, h === null ? width : h);
      };
      const top = parseFloat(cs.borderTopWidth) || 0;
      const bottom = parseFloat(cs.borderBottomWidth) || 0;
      const left = parseFloat(cs.borderLeftWidth) || 0;
      const right = parseFloat(cs.borderRightWidth) || 0;
      side('Top', r.x, r.y, r.w, null);
      side('Bottom', r.x, r.y + r.h - bottom, r.w, null);
      side('Left', r.x, r.y + top, null, r.h - top - bottom);
      side('Right', r.x + r.w - right, r.y + top, null, r.h - top - bottom);
    }

    // ::before z samym tekstem: kropki list („•”, „>”) i separatory kontaktów („· ”).
    function pseudo(node, cs, r) {
      const style = getComputedStyle(node, '::before');
      const match = /^["'](.*)["']$/.exec(style.content);
      if (!match || !match[1] || invisible(style.color)) return;
      const text = match[1];
      const font = fontOf(style);
      const { ascent, descent } = metrics(font);
      ctx.font = font;
      ctx.fillStyle = style.color;
      if (style.position === 'absolute') {
        // Pozycja w obrębie elementu; pionowo w pierwszym wierszu, wyśrodkowane jak w przeglądarce.
        const x = r.x + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(style.left) || 0);
        const lineTop = r.y + (parseFloat(cs.borderTopWidth) || 0) + (style.top === 'auto' ? parseFloat(cs.paddingTop) || 0 : parseFloat(style.top));
        const lineHeight = parseFloat(style.lineHeight) || (ascent + descent);
        put(text, x, lineTop + (lineHeight - ascent - descent) / 2 + ascent, 0);
        return;
      }
      // W wierszu: stoi tuż przed pierwszym tekstem elementu.
      const first = [...node.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim());
      if (!first) return;
      const range = document.createRange();
      range.selectNodeContents(first);
      const box = range.getClientRects()[0];
      if (!box) return;
      put(text, box.left - origin.left - ctx.measureText(text).width, box.top - origin.top + ascent, 0);
    }

    // Słowo po słowie w miejscu, które podaje przeglądarka, więc łamanie wierszy zgadza się co do piksela.
    function writing(node, cs) {
      const source = node.nodeValue;
      if (!source.trim()) return;
      const font = fontOf(cs);
      const { ascent } = metrics(font);
      const spacing = parseFloat(cs.letterSpacing) || 0;
      ctx.font = font;
      ctx.fillStyle = cs.color;
      if (canSpace) ctx.letterSpacing = `${spacing}px`;
      const range = document.createRange();
      let line = null;
      const flush = () => { if (line) lines.push(line); line = null; };
      const note = (word, box) => {
        const r = rel(box);
        if (line && Math.abs(r.y - line.y) > 2) flush();
        if (!line) line = { text: word, x: r.x, y: r.y, w: r.w, h: r.h };
        else { line.text += ` ${word}`; line.w = r.x + r.w - line.x; }
      };
      for (const match of source.matchAll(/\S+/g)) {
        const word = match[0];
        range.setStart(node, match.index);
        range.setEnd(node, match.index + word.length);
        const boxes = [...range.getClientRects()].filter((b) => b.width > 0 || b.height > 0);
        if (boxes.length === 1) {
          const r = rel(boxes[0]);
          put(transform(word, cs), r.x, r.y + ascent, spacing);
          note(word, boxes[0]);
        } else if (boxes.length > 1) {
          // Długie słowo złamane w środku: litery pojedynczo, a do warstwy tekstu idzie jako całość.
          flush();
          let at = match.index;
          for (const ch of word) {
            range.setStart(node, at);
            range.setEnd(node, at + ch.length);
            const box = range.getClientRects()[0];
            if (box) put(transform(ch, cs), box.left - origin.left, box.top - origin.top + ascent, 0);
            at += ch.length;
          }
          lines.push({ text: word, ...rel(boxes[0]), w: Math.max(...boxes.map((b) => b.width)) });
        }
      }
      flush();
      if (canSpace) ctx.letterSpacing = '0px';
    }

    function walk(node) {
      const cs = getComputedStyle(node);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return;
      const r = rel(node.getBoundingClientRect());
      ctx.save();
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        ctx.beginPath();
        ctx.rect(r.x, r.y, r.w, r.h);
        ctx.clip();
      }
      background(cs, r);
      borders(cs, r);
      if (node.tagName === 'CANVAS') {
        ctx.drawImage(node, r.x, r.y, r.w, r.h);
        // Imię z liter ASCII (szablon # Bloki) jest obrazkiem; jego tekst bierzemy z opisu.
        const label = node.getAttribute('aria-label');
        if (label) lines.push({ text: label, ...r });
      } else {
        pseudo(node, cs, r);
        for (const child of node.childNodes) {
          if (child.nodeType === 1) walk(child);
          else if (child.nodeType === 3) writing(child, cs);
        }
      }
      ctx.restore();
    }

    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    walk(page);
    return lines;
  }

  /* ---------- 3. Obraz kartki ---------- */

  // Piksele bez kanału alfa, spakowane tak jak chce PDF (FlateDecode). Bez CompressionStream wychodzi JPEG.
  async function encode(canvas, ctx) {
    const { width, height } = canvas;
    if (typeof CompressionStream === 'function') {
      const rgba = ctx.getImageData(0, 0, width, height).data;
      const rgb = new Uint8Array(width * height * 3);
      for (let i = 0, j = 0; i < rgba.length; i += 4) { rgb[j++] = rgba[i]; rgb[j++] = rgba[i + 1]; rgb[j++] = rgba[i + 2]; }
      const packed = new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate')));
      return { filter: 'FlateDecode', width, height, data: new Uint8Array(await packed.arrayBuffer()) };
    }
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
    return { filter: 'DCTDecode', width, height, data: new Uint8Array(await blob.arrayBuffer()) };
  }

  /* ---------- 4. Składanie pliku PDF ---------- */

  const bytes = (text) => Uint8Array.from(text, (ch) => ch.charCodeAt(0) & 255); // same znaki ASCII
  const hex4 = (n) => n.toString(16).padStart(4, '0');
  const units = (text) => Array.from({ length: text.length }, (_, i) => hex4(text.charCodeAt(i))).join('');
  const num = (n) => (Math.round(n * 100) / 100).toString();

  function assemble(pages, title) {
    const cids = new Map(); // znak → numer w czcionce (czcionka niewidocznej warstwy nie ma kształtów)
    const cidOf = (ch) => {
      let id = cids.get(ch);
      if (!id) { id = cids.size + 1; cids.set(ch, id); }
      return id;
    };

    // Niewidoczny tekst (Tr 3): każda linia ma swoją pozycję i rozciągnięcie do szerokości z podglądu.
    const textLayer = (lines) => {
      const ops = ['BT', '3 Tr'];
      for (const { text, x, y, w, h } of lines) {
        const chars = [...text];
        if (!chars.length || w <= 0) continue;
        const size = Math.max(1, h * 0.8 * PT);
        const stretch = Math.min(1000, Math.max(10, (w * PT) / (chars.length * 0.5 * size) * 100));
        ops.push(`/F1 ${num(size)} Tf ${num(stretch)} Tz 1 0 0 1 ${num(x * PT)} ${num((H - y - h * 0.8) * PT)} Tm <${chars.map((ch) => hex4(cidOf(ch))).join('')}> Tj`);
      }
      ops.push('ET');
      return ops.join('\n');
    };

    const parts = [];
    const offsets = [];
    let size = 0;
    const add = (piece) => {
      const chunk = typeof piece === 'string' ? bytes(piece) : piece;
      parts.push(chunk);
      size += chunk.length;
    };
    const object = (id, dict, stream) => {
      offsets[id] = size;
      add(`${id} 0 obj\n<< ${dict}${stream ? ` /Length ${stream.length}` : ''} >>\n`);
      if (stream) { add('stream\n'); add(stream); add('\nendstream\n'); }
      add('endobj\n');
    };

    const sheets = pages.map((page, i) => ({ ...page, id: 8 + i * 3, content: bytes(`q ${num(W * PT)} 0 0 ${num(H * PT)} 0 0 cm /Im0 Do Q\n${textLayer(page.lines)}\n`) }));

    // Mapa znaków do Unicode, żeby zaznaczanie, kopiowanie i ATS widziały zwykły tekst.
    const map = [...cids].map(([ch, id]) => `<${hex4(id)}> <${units(ch)}>`);
    const blocks = [];
    for (let i = 0; i < map.length; i += 100) blocks.push(`${Math.min(100, map.length - i)} beginbfchar\n${map.slice(i, i + 100).join('\n')}\nendbfchar`);
    const toUnicode = bytes(['/CIDInit /ProcSet findresource begin', '12 dict begin', 'begincmap',
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def', '/CMapName /Adobe-Identity-UCS def', '/CMapType 2 def',
      '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange', ...blocks, 'endcmap', 'CMapName currentdict /CMap defineresource pop', 'end', 'end'].join('\n'));

    add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    object(1, '/Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >>');
    object(2, `/Type /Pages /Count ${sheets.length} /Kids [${sheets.map((s) => `${s.id} 0 R`).join(' ')}]`);
    object(3, '/Type /Font /Subtype /Type0 /BaseFont /Arial /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 6 0 R');
    object(4, '/Type /Font /Subtype /CIDFontType2 /BaseFont /Arial /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 5 0 R /DW 500 /CIDToGIDMap /Identity');
    object(5, '/Type /FontDescriptor /FontName /Arial /Flags 32 /FontBBox [-665 -325 2000 1006] /ItalicAngle 0 /Ascent 905 /Descent -212 /CapHeight 716 /StemV 80');
    object(6, '', toUnicode);
    object(7, `/Title <FEFF${units(title)}> /Producer <FEFF${units('Kreator CV')}> /Creator <FEFF${units('Kreator CV')}>`);
    for (const s of sheets) {
      object(s.id, `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(W * PT)} ${num(H * PT)}] /Resources << /XObject << /Im0 ${s.id + 2} 0 R >> /Font << /F1 3 0 R >> >> /Contents ${s.id + 1} 0 R`);
      object(s.id + 1, '', s.content);
      object(s.id + 2, `/Type /XObject /Subtype /Image /Width ${s.image.width} /Height ${s.image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${s.image.filter}`, s.image.data);
    }
    const count = offsets.length;
    const xref = size;
    add(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
    add(`trailer\n<< /Size ${count} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function build(title) {
    await document.fonts?.ready;
    await Photo.ready(); // zdjęcia muszą być narysowane, zanim skopiujemy kartki
    const root = stage();
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(W * SCALE);
      canvas.height = Math.round(H * SCALE);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const pages = [];
      for (const page of root.children) {
        const lines = paint(page, ctx);
        pages.push({ lines, image: await encode(canvas, ctx) });
      }
      return assemble(pages, title);
    } finally {
      root.remove();
    }
  }

  /* ---------- 5. Pobranie i komunikat ---------- */

  let busy = false;
  let pill = null;
  let pillTimer = 0;

  function announce(message, ms = 0) {
    if (!pill) {
      pill = el('div', { id: 'pdf-status', hidden: true });
      pill.setAttribute('role', 'status');
      document.body.append(pill);
    }
    clearTimeout(pillTimer);
    pill.textContent = message;
    pill.hidden = false;
    if (ms) pillTimer = setTimeout(() => { pill.hidden = true; }, ms);
  }

  function saveFile(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = el('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // Zwraca true, gdy plik poszedł do pobrania; false, gdy trzeba użyć okna drukowania.
  async function download(cv) {
    if (busy) return true;
    busy = true;
    const ui = L[cv.lang].ui;
    announce(ui.pdfBusy);
    try {
      await new Promise((done) => setTimeout(done, 40)); // komunikat zdąży się narysować
      const name = fileName(cv);
      saveFile(await build(name), `${name}.pdf`);
      announce(ui.pdfDone, 2600);
      return true;
    } catch (error) {
      console.warn('PDF: nie udało się złożyć pliku, otwieram okno drukowania.', error);
      announce(ui.pdfFailed, 3600);
      return false;
    } finally {
      busy = false;
    }
  }

  return { download, build, paint, stage, SCALE, W, H };
})();
