/* 화면 조각: 요소 만들기, 시트, 알림, 복사, 음성 입력, 캡처 글자 읽기 */
(function (g) {
  'use strict';
  const RM = (g.RM = g.RM || {});
  const PROPS = { checked: 1, disabled: 1, selected: 1, multiple: 1, readOnly: 1, open: 1 };

  function h(sel, props, ...kids) {
    const [tag, ...cls] = sel.split('.');
    const e = document.createElement(tag || 'div');
    if (cls.length) e.className = cls.join(' ');
    if (props != null && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
    let val;
    for (const k in props || {}) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') val = v;
      else if (PROPS[k]) e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat(9).forEach((k) => { if (k != null && k !== false && k !== '') e.append(k); });
    if (val != null) e.value = val;
    return e;
  }

  const PATHS = {
    queue: 'M4 6.5l1.6 1.6L8.6 5M4 13l1.6 1.6 3-3.1M4 19.5l1.6 1.6 3-3.1M12.5 6.5H20M12.5 13H20M12.5 19.5H20', add: 'M12 5v14M5 12h14',
    write: 'M4 20l1-4.2L16.6 4.2a1.9 1.9 0 012.7 0l.5.5a1.9 1.9 0 010 2.7L8.2 19 4 20zM14.5 6.5l3 3', library: 'M4 7.5h16M5.5 7.5V19a1 1 0 001 1h11a1 1 0 001-1V7.5M4 4.5h16v3H4zM10 11.5h4',
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 100 4.4 2.2 2.2 0 000-4.4zM9 14.8a2.2 2.2 0 100 4.4 2.2 2.2 0 000-4.4z',
    mic: 'M12 3.5a3 3 0 013 3v5a3 3 0 01-6 0v-5a3 3 0 013-3zM5.5 11.5a6.5 6.5 0 0013 0M12 18v3', chev: 'M6 9l6 6 6-6',
  };
  function icon(name, cls) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
    if (name === 'star') { p.setAttribute('d', 'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1-5.4-3-5.4 3 1.1-6.1L3.2 9.6l6.1-.8z'); p.setAttribute('fill', 'currentColor'); }
    else { p.setAttribute('d', PATHS[name]); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '1.8'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); }
    s.append(p); return s;
  }

  /* ---------- 알림 ---------- */
  let tt;
  function toast(msg, action) {
    const t = document.getElementById('toast');
    t.replaceChildren(h('span', msg), action ? h('button', { type: 'button', onclick: () => { t.classList.remove('on'); action.run(); } }, action.label) : '');
    // 시트가 열려 있으면 그 위에 보이도록 옮긴다
    const dlg = document.querySelector('dialog[open]'); (dlg || document.body).append(t);
    t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), action ? 6000 : 3200);
  }

  /* ---------- 시트: 뒤로 가기로 닫힌다 ---------- */
  let cur = null, after = null, dismissed = null;
  function sheet(build, onDismiss) {
    if (cur) { closeSheet(() => sheet(build, onDismiss)); return; }
    const d = h('dialog', { onclick: (e) => { if (e.target === d) closeSheet(); }, oncancel: (e) => { e.preventDefault(); closeSheet(); } });
    d.append(h('div.sheet', build(closeSheet)));
    document.body.append(d); cur = d; dismissed = onDismiss || null; history.pushState({ sheet: 1 }, ''); d.showModal();
    const f = d.querySelector('[autofocus]'); if (f) f.focus(); else { d.tabIndex = -1; d.style.outline = 'none'; d.focus(); }
    d.scrollTop = 0;
  }
  function closeSheet(then) { if (!cur) { if (typeof then === 'function') then(); return; } after = typeof then === 'function' ? then : null; history.back(); }
  // 시트를 닫았으면 true
  function onPop() {
    if (!cur) return false;
    const t = document.getElementById('toast'); if (cur.contains(t)) document.body.append(t);
    cur.close(); cur.remove(); cur = null;
    const f = after || dismissed; after = dismissed = null; if (f) f();
    return true;
  }
  function confirmSheet({ title, text, yes, no, danger }) {
    return new Promise((ok) => {
      sheet((close) => [
        h('h2', title), text && h('p.sub', text),
        h('div.acts', h('button.btn.full' + (danger ? '.warn' : '.main'), { type: 'button', onclick: () => close(() => ok(true)) }, yes), h('button.btn.full', { type: 'button', onclick: () => close() }, no || '취소')),
      ], () => ok(false));
    });
  }

  /* ---------- 복사: 버튼을 누른 순간에 바로 끝내야 새 탭으로 넘어가도 남는다 ---------- */
  function copyNow(text) {
    const ta = h('textarea', { readOnly: true, 'aria-hidden': 'true', style: 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;opacity:0' });
    ta.value = text; (cur || document.body).append(ta);
    const act = document.activeElement; ta.focus({ preventScroll: true }); ta.setSelectionRange(0, text.length);
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove(); if (act && act.focus) act.focus({ preventScroll: true });
    return ok;
  }
  async function copy(text) {
    if (copyNow(text)) return true;
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
  }

  /* ---------- 음성 입력 ---------- */
  const SR = g.SpeechRecognition || g.webkitSpeechRecognition;
  let rec = null;
  function voice(field, label) {
    const b = h('button', { type: 'button', 'aria-label': (label || '') + ' 음성으로 입력', 'aria-pressed': 'false' }, icon('mic'));
    b.addEventListener('click', () => {
      if (!SR) { toast('이 브라우저에서는 음성 입력을 쓸 수 없어요. 키보드의 마이크 버튼을 써 주세요.'); field.focus(); return; }
      if (rec) { const same = rec.btn === b; rec.r.stop(); if (same) return; }
      const r = new SR(), base = field.value.trim(); let said = '';
      r.lang = 'ko-KR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
      const put = () => { field.value = [base, said].filter(Boolean).join(field.tagName === 'TEXTAREA' ? '\n' : ' '); field.dispatchEvent(new Event('input', { bubbles: true })); };
      r.onresult = (e) => { said = Array.from(e.results).map((x) => x[0].transcript).join(' ').trim(); put(); };
      r.onerror = (e) => {
        if (e.error === 'aborted') return;
        toast(e.error === 'not-allowed' ? '마이크 사용을 허용해 주세요. 주소창의 사이트 설정에서 바꿀 수 있어요.' : e.error === 'no-speech' ? '들리는 말이 없었어요. 다시 눌러 말해 주세요.' : '음성 입력을 시작하지 못했어요. 키보드의 마이크 버튼을 써 주세요.');
      };
      r.onend = () => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); if (rec && rec.r === r) rec = null; };
      try { r.start(); rec = { r, btn: b }; b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); } catch (e) { toast('음성 입력을 시작하지 못했어요.'); }
    });
    return h('div.voice', field, b);
  }
  function grow(ta) {
    const fit = () => { if (!ta.isConnected) return; const y = g.scrollY; ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; g.scrollTo(0, y); };
    ta.style.overflow = 'hidden'; ta.addEventListener('input', fit); requestAnimationFrame(fit); return ta;
  }

  /* ---------- 캡처 ---------- */
  async function toCanvas(file, { min = 0, max = 4000, gray } = {}) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(max / Math.max(bmp.width, bmp.height), Math.max(1, min / bmp.width));
    const c = h('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); if (gray) x.filter = 'grayscale(1) contrast(1.15)'; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
    return c;
  }
  async function toAiImage(file) { const c = await toCanvas(file, { max: 1568 }); return { mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.88).split(',')[1] }; }

  const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';
  let tess;
  function loadTess() {
    return tess || (tess = new Promise((ok, no) => {
      const s = h('script', { src: TESS, crossorigin: 'anonymous', integrity: 'sha384-2BQ3U3OdKOb0Uczxqr41I9UvZkzr4V9Hv8uSzMMZAlmhsFClvdZX5wi5fDCzG+tM' });
      s.onload = ok; s.onerror = () => { tess = null; s.remove(); no(new Error('글자 인식 도구를 내려받지 못했어요. 인터넷 연결을 확인해 주세요.')); };
      document.head.append(s);
    }));
  }
  /* 사진은 이 기기 안에서만 읽는다. 인식 도구만 처음 한 번 내려받는다. */
  async function readText(files, onProgress, width = 1500) {
    await loadTess();
    let i = 0; const out = [];
    const w = await g.Tesseract.createWorker(['kor', 'eng'], 1, { logger: (m) => { if (m.status === 'recognizing text') onProgress((i + m.progress) / files.length); }, errorHandler: () => {} });
    try {
      await w.setParameters({ preserve_interword_spaces: '1' });
      for (; i < files.length; i++) { const c = await toCanvas(files[i], { min: width, max: 7000, gray: true }); out.push((await w.recognize(c)).data.text); }
    } finally { await w.terminate(); }
    return out;
  }

  // 크기를 달리해 두 번 읽는다. 서로 다르게 읽은 글자를 가려내기 위해서다
  async function readTwice(files, onProgress) {
    const at = [0, 0], go = (i, w) => readText(files, (v) => { at[i] = v; onProgress((at[0] + at[1]) / 2); }, w);
    if ((navigator.hardwareConcurrency || 2) >= 4) return Promise.all([go(0, 1500), go(1, 2000)]);
    return [await go(0, 1500), await go(1, 2000)];
  }

  RM.ui = { h, icon, toast, sheet, closeSheet, onPop, confirmSheet, copy, copyNow, voice, grow, toAiImage, readText, readTwice, sheetOpen: () => !!cur };
})(window);
