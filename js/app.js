/* 리뷰메이트 화면과 저장 */
(function () {
  'use strict';
  const { engine: E, request: Q, kb, ko, importer: I, ai: AI, extractor: X, ui: U } = RM;
  const { h, icon, toast, sheet, closeSheet, confirmSheet } = U;
  const VERSION = '1.5.0';
  const KEY = 'reviewmate.v1', AI_KEY = 'reviewmate.ai';
  const ORDER_URL = 'https://mc.coupang.com/ssr/desktop/order/list', REVIEW_URL = 'https://my.coupang.com/productreview/reviewable';
  const $ = (id) => document.getElementById(id);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const n2 = (n) => Number(n || 0).toLocaleString('en-US');
  const day = (t) => { const d = new Date(t); return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.'; };

  /* ================= 저장 ================= */
  const EMPTY_EXP = { text: '', reason: '', period: '', place: '', rating: 0, mode: 'buy', repurchase: '' };
  const DEFAULTS = () => ({ v: 1, products: [], history: [], templates: [], settings: { length: 'detail', tone: 'friendly', checkpoints: true, points: 0, customMin: 700, customMax: 900 }, profile: { home: '', care: [] }, wiz: '', seeded: false, lastIn: 0, mark: false, alarm: { day: 0, time: '20:00' } });
  let S = load();
  let aiCfg = loadAi();

  function tidy(d) {
    const o = Object.assign(DEFAULTS(), d && typeof d === 'object' ? d : {});
    ['products', 'history', 'templates'].forEach((k) => { if (!Array.isArray(o[k])) o[k] = []; });
    o.settings = Object.assign(DEFAULTS().settings, o.settings);
    o.alarm = Object.assign(DEFAULTS().alarm, o.alarm);
    const me = Object.assign({}, o.profile); o.profile = { home: kb.HOMES[me.home] ? me.home : '', care: (Array.isArray(me.care) ? me.care : []).filter((k) => kb.CARES[k]) };
    o.products = o.products.filter((p) => p && p.name).map((p) => Object.assign({ status: 'wait', addedAt: Date.now(), features: [] }, p, { id: String(p.id || uid()), exp: Object.assign({}, EMPTY_EXP, p.exp) }));
    return o;
  }
  function load() { try { return tidy(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return DEFAULTS(); } }
  let saveWarned = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); saveWarned = false; }
    catch (e) { if (!saveWarned) { saveWarned = true; toast('저장 공간이 부족해요. 보관함에서 오래된 기록을 지워 주세요.'); } }
  }
  // auto: 상품을 넣을 때마다 AI가 바로 움직일지. 예전부터 키를 쓰던 기기에서는 요금이 갑자기 늘지 않게 꺼 둔 채로 시작한다
  function loadAi() { const d = { on: false, auto: true, provider: 'openai', keys: {}, models: {} }; try { const o = JSON.parse(localStorage.getItem(AI_KEY)); return Object.assign(d, o && Object.values(o.keys || {}).some(Boolean) ? { auto: false } : null, o); } catch (e) { return d; } }
  function saveAi() { try { localStorage.setItem(AI_KEY, JSON.stringify(aiCfg)); } catch (e) { toast('저장하지 못했어요.'); } }
  const aiReady = () => { const p = aiCfg.provider, key = (aiCfg.keys[p] || '').trim(); return key ? { provider: p, key, model: (aiCfg.models[p] || '').trim() || AI.PROVIDERS[p].model } : null; };
  const aiOn = () => (aiCfg.on ? aiReady() : null);
  const AUTO_MAX = 20, handsFree = () => !aiOn() || aiCfg.auto; // AI를 켰으면 자동 실행을 허락한 경우에만 스스로 쓴다

  const find = (id) => S.products.find((p) => p.id === id);
  const waiting = () => S.products.filter((p) => p.status === 'wait');
  const settingsOf = (p) => Object.assign({}, S.settings, p.settings);

  // 주문목록과 상품 페이지는 옵션을 다르게 적는다("1개, 600g"와 "600g × 1개"). 그래서 쿠팡 번호로 먼저 맞춘다.
  function findSame(p, skip) {
    const num = (u, re) => ((String(u || '').match(re) || [])[1] || ''), pid = (x) => num(x.url, /products\/(\d+)/), vid = (x) => num(x.url, /vendorItemId=(\d+)/);
    const core = (t) => String(t || '').replace(/,?\s*\d+개 주문$/, '');
    const clash = (x) => !!(vid(x) && vid(p) && vid(x) !== vid(p)); // 색상처럼 정말 다른 옵션
    const mine = S.products.filter((x) => !x.sample), same = pid(p) ? mine.filter((x) => pid(x) === pid(p)) : [];
    return mine.find((x) => vid(x) && vid(x) === vid(p))
      || same.find((x) => (x.option && core(x.option) === core(p.option)) || (!clash(x) && (!x.option || !p.option)))
      || (same.length === 1 && !clash(same[0]) && !(same[0].orderDate && p.orderDate) ? same[0] : null)
      || mine.find((x) => !(pid(x) && pid(p)) && !clash(x) && x.name === p.name && core(x.option) === core(p.option))
      || (p.shot ? mine.find((x) => !(skip || []).includes(x.id) && I.same(p, x)) : null);
  }
  function addProducts(list) {
    let added = 0, merged = 0; const ids = [];
    list.forEach((raw) => {
      const p = Object.assign(I.normalize(raw), raw.shot && { shot: true }, raw.odd && { odd: true }), old = findSame(p, ids);
      if (old) {
        ['brand', 'type', 'option', 'color', 'volume', 'price', 'origin', 'usage', 'orderDate', 'url', 'path'].forEach((k) => { if (!old[k] && p[k]) old[k] = p[k]; });
        if (/\/products\/\d/.test(p.url) && !/\/products\/\d/.test(old.url)) old.url = p.url;
        if (p.features.length > (old.features || []).length) old.features = p.features;
        if (p.orders.length) old.orders = [...new Set((old.orders || []).concat(p.orders))].sort().slice(-30);
        merged++; ids.push(old.id); return;
      }
      const it = Object.assign(p, { id: uid(), status: 'wait', addedAt: Date.now(), exp: Object.assign({}, EMPTY_EXP, raw.exp), sample: !!raw.sample });
      if (raw.category) it.category = raw.category;
      S.products.push(it); added++; ids.push(it.id);
    });
    if (list.some((x) => !x.sample)) S.lastIn = Date.now();
    save(); if (added && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return { added, merged, ids };
  }
  function addSamples() {
    const list = RM.samples.filter((s) => !S.products.some((p) => p.sample && p.sampleName === s.name));
    list.forEach((s) => { const p = I.normalize(s); S.products.push(Object.assign(p, { id: uid(), status: 'wait', addedAt: Date.now(), sample: true, sampleName: s.name, exp: Object.assign({}, EMPTY_EXP, s.exp) })); });
    save(); return list.length;
  }

  /* ================= 초안 만들기 ================= */
  const busy = new Set(); const undo = new Map();
  const snap = (p, all) => JSON.stringify(Object.assign({ draft: p.draft, mods: p.mods, seed: p.seed }, all && { exp: p.exp, settings: p.settings }));
  function remember(p, s) { const u = undo.get(p.id) || []; u.push(s); undo.set(p.id, u.slice(-10)); }
  // keep: 쓰던 문장을 되도록 그대로 두고 고친다(이미 읽은 글이 덜 바뀐다)
  function localDraft(p, keep) {
    const o = E.generate({ product: p, exp: p.exp, settings: settingsOf(p), mods: p.mods || {}, seed: p.seed || 0, avoid: E.usedIn(S.products, p, !keep), keep: new Set((keep && p.draft && p.draft.keys) || []), profile: S.profile });
    return { draft: { titles: o.titles, pick: 0, body: o.body, mode: o.mode, min: o.min, max: o.max, notes: o.notes, keys: o.keys, by: 'app', v: kb.VER, at: Date.now() }, keys: o.keys };
  }
  // 예전 문장으로 쓴 초안을 새 문장으로 바꾼다. 직접 고친 글, AI가 쓴 글, 이미 복사한 글은 그대로 둔다
  function renewOld() {
    const old = waiting().filter((p) => p.draft && p.draft.by === 'app' && !p.draft.edited && !p.approvedAt && (p.draft.v || 1) < kb.VER); old.forEach((p) => { delete p.draft.keys; });
    old.forEach((p) => { const mine = p.draft.myTitle, o = localDraft(p); remember(p, snap(p)); p.draft = o.draft; if (mine) p.draft.titles[0] = p.draft.myTitle = mine; });
    if (old.length) save(); return old.length;
  }
  async function writeDraft(p, { rewrite, quiet, keep, request, before } = {}) {
    if (p.draft) remember(p, before || snap(p));
    const mine = p.draft && p.draft.myTitle, local = localDraft(p, keep), cfg = aiOn();
    let failed = '';
    if (cfg) {
      busy.add(p.id); refresh(p.id);
      try {
        const st = settingsOf(p), m = p.mods || {}, eff = Object.assign({}, st, m.length ? { length: m.length } : null, m.tone ? { tone: m.tone } : null), mode = E.modeOf(eff);
        const points = Math.min(6, (+st.points || mode.points) + (m.cp || 0));
        const r = await AI.writeReview(cfg, { product: p, exp: p.exp, settings: eff, mode, points, rewrite, request, profile: S.profile, omit: (m.omit || []).map((x) => (x.startsWith('w:') ? x.slice(2) : OMIT_NAME[x] || x)), current: p.draft && p.draft.body });
        const titles = r.titles.map((t, i) => (t && ko.len(t) <= 30 && !kb.HYPE.test(t) ? t : local.draft.titles[i]));
        p.draft = { titles, pick: 0, body: r.body, mode: mode.id, min: mode.min, max: mode.max, by: 'ai', at: Date.now(), notes: r.ok ? [] : ['AI가 목표 분량을 맞추지 못했어요. 직접 고치거나 다시 써 주세요.'] };
      } catch (e) { failed = e.message; p.draft = local.draft; }
      busy.delete(p.id);
    } else p.draft = local.draft;
    if (mine) { p.draft.titles[p.draft.pick] = mine; p.draft.myTitle = mine; }
    delete p.approvedAt; save();
    if (failed && !quiet) toast(failed + ' 이번에는 앱 엔진으로 썼어요.');
    return { failed };
  }
  function undoDraft(p) { const u = undo.get(p.id) || [], o = u.pop(); if (!o) return false; const v = JSON.parse(o); p.draft = v.draft; p.mods = v.mods; p.seed = v.seed; if (v.exp) { p.exp = v.exp; p.settings = v.settings; } save(); return true; }
  const OMIT_NAME = { price: '가격', date: '주문 날짜', again: '다시 주문한 사실', option: '옵션과 용량', label: '원산지와 주의사항', feat: '상품 설명에 적힌 특징', home: '함께 사는 사람', care: '물건을 고르는 기준' };
  const titleOf = (p) => (p.draft ? p.draft.titles[p.draft.pick] || '' : '');
  // 문장이 겹치는지 견줄 다른 글: 다른 초안과 보관함. 한 번 나눈 글은 기억해 둔다
  const cutUp = new Map(), keysOf = (body) => { if (!cutUp.has(body)) { if (cutUp.size > 900) cutUp.clear(); cutUp.set(body, E.sentKeys(body)); } return cutUp.get(body); };
  const othersOf = (p) => { const l = S.products.filter((x) => x.id !== p.id && x.draft), has = new Set(l.map((x) => x.id)); return l.map((x) => ({ name: x.name, keys: keysOf(x.draft.body) })).concat(S.history.filter((x) => x.pid !== p.id && !has.has(x.pid)).map((x) => ({ name: x.name, keys: keysOf(x.body) }))); };
  const evalOf = (p) => E.evaluate({ product: p, exp: p.exp, settings: settingsOf(p), title: titleOf(p), body: p.draft.body, mode: p.draft.mode, others: othersOf(p) });
  const oneLine = (d) => d.mode === 'one';
  function lengthOk(d) { const n = ko.len(oneLine(d) ? d.body.split('\n')[0] : d.body); return n >= d.min && n <= d.max; }

  /* 상품 상세정보 찾기(AI를 켰을 때만). 빈칸만 채우고, 어디서 찾았는지 함께 남겨 검토할 때 볼 수 있게 한다 */
  const needDetails = (p) => !p.sample && !p.looked && (p.features || []).length < 2;
  async function findDetails(p, force) {
    const cfg = aiOn(); if (!cfg || (!force && !needDetails(p))) return false;
    busy.add(p.id); refresh(p.id);
    try {
      const r = await AI.lookup(cfg, p); p.looked = Date.now(); p.facts = [];
      r.facts.forEach((f) => {
        if (f.kind === 'feature') { if ((p.features || []).includes(f.text) || (p.features || []).length >= 8) return; p.features = (p.features || []).concat(f.text); }
        else { if (p[f.kind]) return; p[f.kind] = f.text; }
        p.facts.push(f);
      });
      if (!p.facts.length) delete p.facts; save(); return !!p.facts;
    } catch (e) { if (force) toast(e.message); return false; } finally { busy.delete(p.id); refresh(p.id); }
  }
  async function dropFact(p, f) {
    if (f.kind === 'feature') p.features = p.features.filter((x) => x !== f.text); else if (p[f.kind] === f.text) p[f.kind] = '';
    p.facts = p.facts.filter((x) => x !== f); if (!p.facts.length) delete p.facts; save(); const ok = await freshen(p); refresh(p.id);
    toast(ok || !p.draft ? '뺐어요.' : '상품 정보에서 뺐어요. 이미 쓴 글에 있으면 "새로 써 줘"라고 해 주세요.');
  }
  // 상품 정보가 바뀌면 앱이 쓴 초안은 바로 맞춰 고친다. 직접 고쳤거나 AI가 쓴 글, 복사한 글은 그대로 둔다
  async function freshen(p) {
    const d = p.draft; if (!d || p.status !== 'wait' || d.by !== 'app' || d.edited || p.approvedAt) return false;
    await writeDraft(p, { keep: true, quiet: true }); return true;
  }
  function factBox(p) {
    if (!p.facts) return aiOn() && p.status === 'wait' && !p.sample && h('button.link', { type: 'button', onclick: async () => { const ok = await findDetails(p, true); if (ok) { await freshen(p); refresh(p.id); } toast(ok ? '상세정보를 찾아 넣었어요.' + (p.draft && p.draft.by !== 'app' ? ' 글에는 "새로 써 줘"라고 하면 반영돼요.' : '') : '확인되는 상세정보를 찾지 못했어요.'); } }, '상세정보 찾아 넣기');
    return h('details.facts', h('summary', '찾아 넣은 상세정보 ' + p.facts.length + '개'), h('ul', p.facts.map((f) => h('li', h('span.grow', f.text), h('a.link', { href: f.url, target: '_blank', rel: 'noopener noreferrer' }, '출처'), h('button.link', { type: 'button', 'aria-label': f.text + ' 빼기', onclick: () => dropFact(p, f) }, '빼기')))));
  }

  /* ================= 쿠팡 북마크에서 온 상품: 넣고 초안까지 ================= */
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), PHONE = IOS || /Android/.test(navigator.userAgent);
  const WIDE = matchMedia('(min-width: 1000px)'); WIDE.addEventListener('change', () => { if (!U.sheetOpen()) render(); });
  const MARK = '주문담기'; // 휴대폰 북마크 이름
  let taking = false;
  // 북마크가 앱을 열면 먼저 여기로 온다. 상품은 메시지로 오고, 설치한 앱이 대신 열려 끊기면 복사해 둔 것을 붙여 넣는다
  function startTake() { history.replaceState(history.state, '', '#queue'); taking = true; ui.tab = 'wait'; ui.open = null; render(); window.scrollTo(0, 0); hello(); }
  function takeCard() {
    return h('div.card.stack', { id: 'taking' }, h('h2', window.opener ? '쿠팡에서 보낸 상품을 받고 있어요' : '쿠팡에서 담은 상품을 넣어 주세요'),
      h('p', window.opener ? '잠시 기다려도 그대로면 아래 버튼을 눌러 주세요.' : '아래 버튼을 누르면 상품을 넣고 초안까지 써 둘게요. 붙여넣기를 허용할지 물으면 허용해 주세요.'),
      h('div.row.wrap', h('button.btn.main', { type: 'button', onclick: pasteTake }, '담은 상품 넣기'), h('button.btn', { type: 'button', onclick: () => { taking = false; render(); } }, '닫기')));
  }
  async function pasteTake() {
    let t = ''; try { t = await navigator.clipboard.readText(); } catch (e) { taking = false; ui.incoming = []; ui.add = 'paste'; nav('add'); toast('여기를 길게 눌러 붙여 넣어 주세요.'); return; }
    let j = null; try { j = JSON.parse(t); } catch (e) { /* 다른 글자 */ }
    if (!j || j.app !== 'reviewmate' || !Array.isArray(j.items)) { toast('담은 상품이 없어요. 쿠팡 주문목록에서 북마크를 다시 눌러 주세요.'); return; }
    takeItems(j.items);
  }
  async function takeItems(items) {
    const all = items.filter((x) => x && typeof x === 'object').slice(0, 200), coming = all.filter((x) => x.coming).length, list = all.filter((x) => !x.coming).map((x) => I.normalize(x)).filter((p) => p.name.length > 1);
    if (!all.length) return false;
    taking = false; ui.incoming = []; ui.tab = 'wait'; ui.open = null; nav('queue'); render();
    for (let i = 0; bulk && i < 600; i++) await new Promise((ok) => setTimeout(ok, 200)); // 앞서 쓰던 초안이 끝난 뒤에 넣는다
    const later = coming ? ' 아직 오는 중인 ' + coming + '개는 뺐어요.' : '', look = (p) => JSON.stringify([p.features, p.option, p.color, p.volume, p.price, p.origin, p.usage, p.brand]);
    const was = new Map(S.products.map((p) => [p.id, look(p)])), a = addProducts(list); if (PHONE) S.mark = true; S.lastIn = Date.now(); save();
    for (const id of a.ids) { const p = find(id); if (p && was.has(id) && was.get(id) !== look(p)) await freshen(p); } // 상세정보가 더해진 상품은 초안도 맞춘다
    await afterTake(a, (a.added ? '새 상품 ' + a.added + '개를 넣었어요.' : list.length ? '새로 넣을 상품이 없어요. 모두 이미 목록에 있어요.' : '새로 넣을 상품이 없어요.') + later);
    return true;
  }
  async function afterTake(a, msg) {
    const fresh = [...new Set(a.ids)].map(find).filter((p) => p && p.status === 'wait' && !p.draft);
    render(); if (fresh.length && handsFree()) await runBulk(msg, true); else toast(msg);
    if (fresh.length && route().name === 'queue' && !ui.open) { ui.open = fresh[0].id; render(); }
  }

  /* ================= 캡처만 주면 목록과 초안까지 ================= */
  let intake = null;
  async function takeShots(files) {
    const imgs = files.filter((f) => /^image\//.test(f.type)).slice(0, 20); if (!imgs.length || intake || bulk) return;
    clearCaps(); ui.tab = 'wait'; ui.open = null; intake = { n: imgs.length }; nav('queue'); render();
    const setP = (v) => { const b = document.querySelector('#intake i'); if (b) b.style.width = Math.round(v * 100) + '%'; };
    let r = null, why = '';
    const cfg = aiReady();
    if (cfg) { try { r = { items: [], singles: [], coming: 0, dead: 0 }; for (let i = 0; i < imgs.length; i += 5) { const x = await AI.readShots(cfg, await Promise.all(imgs.slice(i, i + 5).map(U.toAiImage))); r.items.push(...x.items); r.coming += x.coming; r.dead += x.dead; setP(Math.min(1, (i + 5) / imgs.length)); } } catch (e) { r = null; why = e.message + ' 기기 안에서 대신 읽었어요. '; } }
    if (!r) { try { r = I.parseShots(...(await U.readTwice(imgs, setP))); } catch (e) { r = null; why = e.message || '캡처를 읽지 못했어요.'; } }
    intake = null;
    if (!r || !r.items.length) { // 목록이 아니면 예전처럼 읽은 내용을 확인하고 넣는다
      const only = r && !r.items.length && (r.coming || r.dead);
      if (only) { S.lastIn = Date.now(); save(); render(); toast('새로 넣을 상품이 없어요. 아직 오는 중이거나 취소한 상품만 있었어요.'); return; }
      addCaps(imgs); ui.add = 'capture'; if (r && r.singles.length) { ui.caps.one = imgs.length === 1; ui.caps.forms = r.singles.map((x) => x.item); } nav('add');
      toast(r ? '주문목록이 아닌 것 같아요. 읽은 내용을 확인하고 넣어 주세요.' : why); return;
    }
    const a = addProducts(r.items);
    await afterTake(a, why + (a.added ? '새 상품 ' + a.added + '개를 넣었어요.' : '새로 넣을 상품이 없어요. 모두 이미 목록에 있어요.') + (r.singles.length ? ' 목록이 아닌 캡처 ' + r.singles.length + '장은 뺐어요.' : ''));
  }
  // 휴대폰의 공유 메뉴로 받은 캡처
  async function takeShared() {
    history.replaceState(history.state, '', '#queue'); if (!window.caches) return;
    try {
      const c = await caches.open('reviewmate-share'), keys = (await c.keys()).sort((a, b) => (a.url < b.url ? -1 : 1)), files = []; let text = '';
      for (const k of keys) { const x = await c.match(k); if (/shared\/text$/.test(k.url)) text = await x.text(); else files.push(new File([await x.blob()], 'shot', { type: x.headers.get('Content-Type') })); }
      await caches.delete('reviewmate-share');
      if (files.length) { await takeShots(files); return; }
      const items = I.parseText(text.replace(/https?:\/\/\S+/g, ' ')).items; if (items.length) { receive(items); return; }
    } catch (e) { /* 아래 안내로 이어진다 */ }
    ui.add = 'capture'; nav('add'); toast('공유한 내용을 받지 못했어요. 캡처를 여기에서 골라 주세요.');
  }
  const shotInput = () => h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => { const f = Array.from(e.target.files); e.target.value = ''; takeShots(f); } });
  function intakeCard() {
    if (taking) return takeCard();
    if (intake) return h('div.card.stack', h('span', '캡처 ' + intake.n + '장에서 상품을 찾고 있어요'), h('div.bar', { id: 'intake' }, h('i')));
    const days = S.lastIn ? Math.floor((Date.now() - S.lastIn) / 86400000) : -1; if (bulk || ui.tab !== 'wait' || (days >= 0 && days < 7)) return false;
    const inp = shotInput();
    const how = () => { ui.add = 'coupang'; nav('add'); }, set = PHONE && S.mark;
    return h('div.card.stack', inp, h('h2', days < 0 ? '쿠팡 주문을 가져와 주세요' : '주문을 가져온 지 ' + days + '일 됐어요'),
      h('p', set ? (IOS ? 'Safari' : 'Chrome') + '로 쿠팡 주문목록을 열고 "' + MARK + '"를 누르면 초안까지 써 둘게요.' : '쿠팡 주문목록에서 북마크를 누르면 상품을 가져와 초안까지 써 둘게요. 북마크는 처음 한 번만 넣으면 돼요.'),
      h('div.row.wrap', h('button.btn.main', { type: 'button', onclick: how }, set ? '가져오는 방법 보기' : '북마크 넣기'), h('button.btn', { type: 'button', onclick: () => inp.click() }, '캡처로 올리기')));
  }

  let bulk = null;
  // auto: 상품을 넣자마자 스스로 쓰는 경우. AI 요금이 한꺼번에 나가지 않게 한 번에 쓰는 수를 정해 둔다
  async function runBulk(intro, auto) {
    const ai = !!aiOn(), all = waiting().filter((p) => !p.draft), targets = auto === true && ai ? all.slice(0, AUTO_MAX) : all; if (!targets.length || bulk) return;
    let failed = 0, found = 0, next = 0; bulk = { i: 0, n: targets.length, stop: false }; render();
    let lock = null; if (ai && navigator.wakeLock) try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* 화면이 꺼져도 다음에 이어서 쓴다 */ }
    const one = async () => {
      while (next < targets.length && !bulk.stop) {
        const p = targets[next++];
        if (await findDetails(p)) found++;
        const r = await writeDraft(p, { quiet: true }); if (r.failed) failed++;
        bulk.i++; const b = document.querySelector('#bulkbar i'), t = $('bulktext'); if (b) b.style.width = (bulk.i / bulk.n) * 100 + '%'; if (t) t.textContent = bulk.i + ' / ' + bulk.n + ' 작성 중';
        await new Promise((ok) => setTimeout(ok, 40));
      }
    };
    await Promise.all(Array.from({ length: ai ? 3 : 1 }, one)); if (lock) lock.release().catch(() => {});
    const made = targets.filter((p) => p.draft), good = made.filter((p) => lengthOk(p.draft) && p.draft.body.endsWith(kb.CLOSING) && p.draft.titles.every((t) => ko.len(t) <= 30)).length;
    bulk = null; render();
    toast((typeof intro === 'string' ? intro + ' ' : '') + '초안 ' + made.length + '건을 만들었어요.' + (found ? ' ' + found + '건은 상세정보도 찾아 넣었어요.' : '') + (good < made.length ? ' ' + (made.length - good) + '건은 분량을 확인해 주세요.' : '') + (failed ? ' AI 연결이 안 된 ' + failed + '건은 앱 엔진으로 썼어요.' : ''));
  }

  /* ================= 승인, 등록, 보관 ================= */
  function toHistory(p, posted) {
    const d = p.draft, rec = { id: uid(), pid: p.id, name: p.name, option: p.option || '', title: titleOf(p), body: d.body, count: ko.len(d.body), trial: p.exp.mode === 'trial', sample: !!p.sample, at: Date.now(), posted: !!posted };
    const i = S.history.findIndex((x) => x.pid === p.id);
    if (i >= 0) { rec.id = S.history[i].id; rec.posted = rec.posted || S.history[i].posted; S.history.splice(i, 1); }
    S.history.unshift(rec); S.history = S.history.slice(0, 500); save();
  }
  function fixFixed(p) {
    const d = p.draft, trial = p.exp.mode === 'trial', b = d.body;
    const ok = b.trimEnd().endsWith(kb.CLOSING) && (trial ? b.includes(kb.TRIAL_CLOSE) : !b.includes(kb.TRIAL_OPEN) && !b.includes(kb.TRIAL_CLOSE));
    if (ok) return false; const one = oneLine(d); d.body = E.enforce(b, p.exp); if (one) d.body = d.body.replace(kb.TRIAL_OPEN + ' ', ''); save(); return true;
  }
  let returning = null;
  function approve(p) {
    if (!p.draft || busy.has(p.id)) return;
    const fixed = fixFixed(p);
    const ok = U.copyNow(p.draft.body);
    const finish = (copied) => {
      if (!copied) { showManualCopy(p.draft.body); return; }
      p.approvedAt = Date.now(); toHistory(p); 
      if (p.sample) { refresh(p.id); toast('본문을 복사했어요. 샘플은 연습용이라 쿠팡으로 이동하지 않아요.'); return; }
      const w = window.open(REVIEW_URL, '_blank'); if (w) { try { w.opener = null; } catch (e) { /* 다른 사이트라 바꿀 수 없음 */ } }
      returning = p.id; refresh(p.id);
      if (!w) afterApprove(p, true); else toast(fixed ? '빠진 고정 문구를 채워 복사했어요.' : '본문을 복사했어요. 쿠팡에서 붙여 넣어 주세요.');
    };
    if (ok) finish(true); else U.copy(p.draft.body).then(finish);
  }
  function showManualCopy(text) {
    sheet((close) => [h('h2', '직접 복사해 주세요'), h('p.sub', '브라우저가 자동 복사를 막았어요. 아래 글을 길게 눌러 모두 선택한 뒤 복사해 주세요.'), h('textarea', { readOnly: true, rows: 10, onfocus: (e) => e.target.select() }, text), h('div.acts', h('button.btn.full', { type: 'button', onclick: () => close() }, '닫기'))]);
  }
  function afterApprove(p, blocked) {
    returning = null;
    sheet((close) => [
      h('h2', blocked ? '본문을 복사했어요' : '쿠팡에 등록했나요?'), h('p.sub', p.name),
      blocked && h('p', '새 창이 막혀서 쿠팡으로 이동하지 못했어요. 아래 버튼으로 열어 주세요.'),
      h('div.acts',
        blocked ? h('a.btn.main.full', { href: REVIEW_URL, target: '_blank', rel: 'noopener noreferrer', onclick: () => { returning = p.id; close(); } }, '쿠팡 리뷰 작성 화면 열기') : h('button.btn.main.full', { type: 'button', onclick: () => close(() => markDone(p)) }, '등록 완료 표시'),
        h('div.two', copyBtn('제목만 복사', () => titleOf(p), '제목을 복사했어요.'), copyBtn('본문 다시 복사', () => p.draft.body, '본문을 복사했어요.')),
        h('button.btn.full', { type: 'button', onclick: () => close() }, '나중에 하기')),
    ]);
  }
  function setStatus(p, st, msg) {
    const on = ui.open === p.id && route().name === 'queue' && p.status === 'wait', line = queueList('wait'), next = on && line.slice(line.indexOf(p) + 1).concat(line).find((x) => x !== p && x.draft);
    const before = { status: p.status, doneAt: p.doneAt }; p.status = st; if (st === 'done') p.doneAt = Date.now(); if (ui.open === p.id) ui.open = next ? next.id : null; save(); render();
    const el = next && document.querySelector('.item[data-id="' + next.id + '"]'); if (el) el.scrollIntoView(); // 다음 초안을 이어서 검토한다
    toast(msg, { label: '되돌리기', run: () => { Object.assign(p, before); if (on) ui.open = p.id; save(); render(); } });
  }
  function markDone(p) { if (p.draft) toHistory(p, true); setStatus(p, 'done', '등록 완료로 옮겼어요.'); }
  function copyBtn(label, get, msg, cls) { return h('button.btn' + (cls || '.small'), { type: 'button', onclick: async () => { const t = get(); (await U.copy(t)) ? toast(msg) : showManualCopy(t); } }, label); }

  /* ================= 이동 ================= */
  const ui = { open: null, tab: 'wait', add: 'coupang', lib: 'history', q: '', fold: new Set(), titles: new Set(), kind: null, edit: new Set(), incoming: [], caps: null, back: '' };
  const PAGES = { queue: '승인 대기', add: '상품 추가', write: '리뷰 작성', library: '보관함', settings: '설정' };
  function route() { const [name, sub] = location.hash.slice(1).split('/'); return { name: PAGES[name] ? name : 'queue', sub: sub || '' }; }
  function nav(to) { if (location.hash === '#' + to) render(); else location.hash = to; }
  let lastRoute = '';
  function render() {
    const r = route(), key = r.name + '/' + r.sub, y = scrollY, v = $('view');
    v.replaceChildren(...[SCREENS[r.name](r.sub)].flat().filter(Boolean)); drawNav(r.name);
    document.title = PAGES[r.name] + ' - 리뷰메이트';
    if (key !== lastRoute) { window.scrollTo(0, 0); if (lastRoute) v.focus({ preventScroll: true }); } else window.scrollTo(0, y);
    lastRoute = key;
    if (r.name === 'add' || taking) hello();
  }
  function drawNav(name) {
    const n = waiting().length;
    $('nav').replaceChildren(h('div.brand', '리뷰메이트'), ...Object.keys(PAGES).map((k) => h('a', { href: '#' + k, 'aria-current': k === name ? 'page' : null }, icon(k), PAGES[k], k === 'queue' && n ? h('span.count', { 'aria-label': n + '건' }, String(n)) : '')));
  }
  function refresh(id) {
    const old = document.querySelector('.item[data-id="' + id + '"]'), p = find(id);
    if (old && p && route().name === 'queue') { old.replaceWith(queueItem(p)); drawNav('queue'); } else render();
  }
  const head = (title, right) => h('header.head', h('h1', title), right || '');
  const tabs = (list, cur, pick) => h('div.tabs', { role: 'tablist' }, Object.entries(list).map(([k, t]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === cur), onclick: () => pick(k) }, t)));
  const seg = (list, cur, pick, label) => { const box = h('div.seg', { role: 'group', 'aria-label': label }); Object.entries(list).forEach(([k, t]) => box.append(h('button', { type: 'button', 'aria-pressed': String(k === cur), onclick: (e) => { box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); pick(k); } }, t))); return box; };

  /* ================= 초안 편집(대기함과 4단계에서 함께 씀) ================= */
  function draftEditor(p, mid) {
    const d = p.draft, name = 't' + uid(), meta = h('div.meta.row.between'); let timer;
    const drawMeta = () => {
      const n = ko.len(d.body), ok = lengthOk(d), ev = evalOf(p);
      meta.replaceChildren(h('div', h('div.num', '공백 포함 ', h('span' + (ok ? '' : '.bad'), n2(n) + '자')), h('div.sub.num', oneLine(d) ? '첫 줄 ' + ko.len(d.body.split('\n')[0]) + ' / 30자' : '목표 ' + n2(d.min) + '~' + n2(d.max) + '자')),
        h('button.link.strong', { type: 'button', onclick: () => scoreSheet(p) }, '자체 점검 ' + ev.score + '점'));
    };
    const small = !!mid && !ui.titles.has(p.id);
    const titles = small ? h('p.title1', titleOf(p)) : h('div', { role: 'radiogroup', 'aria-label': '추천 제목' }, d.titles.map((t, i) => h('label.pick', h('input', { type: 'radio', name, checked: d.pick === i, onchange: () => { d.pick = i; save(); drawMeta(); } }), h('span.grow', t))));
    const editing = ui.edit.has(p.id), bodyBox = h('div.stack');
    if (editing) {
      bodyBox.append(U.grow(h('textarea.edit', { 'aria-label': '리뷰 본문', spellcheck: 'false', value: d.body, oninput: (e) => { d.body = e.target.value; d.edited = true; delete p.approvedAt; clearTimeout(timer); timer = setTimeout(() => { save(); drawMeta(); }, 150); }, onblur: () => { save(); drawMeta(); } })));
    } else {
      const box = h('div.draft' + (ui.fold.has(p.id) ? '.clip' : ''), d.body);
      bodyBox.append(box);
    }
    drawMeta();
    return h('div.stack', 
      h('div', h('div.row.between', h('h3', '제목'), h('div.row', mid && h('button.link', { type: 'button', onclick: () => { small ? ui.titles.add(p.id) : ui.titles.delete(p.id); refresh(p.id); } }, small ? '다른 제목' : '접기'), h('button.link', { type: 'button', onclick: () => editTitle(p) }, '고치기'), h('button.link', { type: 'button', onclick: async () => { (await U.copy(titleOf(p))) ? toast('제목을 복사했어요.') : showManualCopy(titleOf(p)); } }, '제목만 복사'))), titles), mid || false,
      h('div.row.between', h('h3', '본문'), h('div.row',
        !editing && d.body.length >= 420 && h('button.link', { type: 'button', onclick: () => { ui.fold.has(p.id) ? ui.fold.delete(p.id) : ui.fold.add(p.id); refresh(p.id); } }, ui.fold.has(p.id) ? '전체 보기' : '접기'),
        h('button.link' + (editing ? '.strong' : ''), { type: 'button', onclick: () => { editing ? ui.edit.delete(p.id) : ui.edit.add(p.id); refresh(p.id); } }, editing ? '수정 끝내기' : '직접 수정'))),
      bodyBox, meta,
      (d.notes || []).filter((x) => !/직접 써 본/.test(x)).map((x) => h('p.sub', x)));
  }
  function editTitle(p) {
    const d = p.draft, cnt = h('span.sub.num'), inp = h('input', { type: 'text', autofocus: true, value: titleOf(p), 'aria-label': '제목', oninput: () => draw() });
    const ok = h('button.btn.main.full', { type: 'button', onclick: () => { d.titles[d.pick] = d.myTitle = E.clean(inp.value); save(); closeSheet(() => refresh(p.id)); } }, '저장');
    const draw = () => { const n = ko.len(inp.value.trim()); cnt.textContent = n + ' / 30자'; ok.disabled = !n || n > 30; }; draw();
    sheet(() => [h('h2', '제목 고치기'), inp, cnt, h('div.acts', ok)]);
  }
  const checklist = (ev) => h('div', ev.items.map((x) => h('div.check' + (x.ok ? '' : '.no'), h('span.mark', x.ok ? '통과' : '확인'), h('div.grow', h('div', x.label), !x.ok && h('p.sub', x.note)), h('span.sub.num', (x.got % 1 ? x.got.toFixed(1) : x.got) + '/' + x.max))));
  const SCORE_NOTE = '쿠팡 공식 점수가 아닌 앱 자체 점검 점수';
  function scoreSheet(p) { const ev = evalOf(p); sheet((close) => [h('div', h('div.score.num', ev.score + '점'), h('p.sub', SCORE_NOTE)), checklist(ev), h('div.acts', h('button.btn.full', { type: 'button', onclick: () => close() }, '닫기'))]); }
  const PHOTO = ['제품 전체', '실제 사용 모습', '크기 비교', '핵심 장점', '단점·주의사항'];
  const photoList = (p) => h('dl.kv', PHOTO.map((t, i) => [h('dt', t), h('dd', kb.CATS[E.classify(p)].photos[i])]));

  function expField(p, rows, after) {
    const ta = h('textarea', { rows, 'aria-label': '직접 써 본 경험', placeholder: '예: 향이 은은하고 한 장으로도 잘 닦였어요', value: p.exp.text, oninput: (e) => { p.exp.text = e.target.value; save(); if (after) after(); } });
    U.grow(ta);
    const chips = h('div.chips', E.chips(p).slice(0, 8).map((c) => h('button.chip', { type: 'button', onclick: () => { if (ta.value.includes(c)) return; ta.value = [ta.value.trim(), c].filter(Boolean).join('\n'); ta.dispatchEvent(new Event('input', { bubbles: true })); } }, c)));
    return h('div.stack', U.voice(ta, '사용 경험'), chips);
  }

  /* ================= 검토하면서 고치기 ================= */
  // 맞는 말만 눌러 넣는다. 앱이 먼저 넣어 두는 경험은 없다.
  function feelBox(p) {
    const lines = Q.splitExp(p.exp.text), has = (c) => lines.some((x) => Q.same(x, c)), ready = E.chips(p).slice(0, 8);
    const own = lines.filter((x) => !kb.OVERALL.concat(ready).some((c) => Q.same(c, x)));
    const chip = (c, short) => h('button.chip', { type: 'button', 'data-c': c, 'aria-label': short === true ? c : null, 'aria-pressed': String(has(c)), onclick: () => toggleFeel(p, c) }, short === true ? c.replace('전체적으로 ', '').replace('만족스러웠', '만족했') : c);
    return h('div.stack.feel', h('div', h('h3', '써 보니 어땠나요?'), h('p.sub', '맞는 말만 누르면 본문에 바로 들어가요. "만족했어요"를 누르면 추천하는 말도 함께 넣어요.')),
      h('div.chips.three', kb.OVERALL.map((c) => chip(c, true))), h('div.chips', own.concat(ready).map((c) => chip(c))));
  }
  /* 상품 종류를 알아보지 못했으면 한 번만 묻는다. 알아본 상품도 틀렸으면 여기에서 바꾼다 */
  const KINDS = [['식품', 'food'], ['세제·청소용품', 'living', '-'], ['육아용품', 'kids'], ['가전', 'electronics'], ['패션', 'fashion'], ['화장품', 'beauty'], ['영양제', 'supplement'], ['도서·교육', 'books'], ['반려동물 용품', 'living', 'petgoods'], ['생활용품·기타', 'living', 'any']];
  const unsure = (p) => p.status === 'wait' && !p.approvedAt && !E.look(p).sure;
  function kindName(p) { const l = E.look(p); const mine = p.category && KINDS.find((x) => x[1] === p.category && x[2] === p.kind); return l.type || (mine && mine[0]) || (l.kind && l.kind !== RM.kinds.any ? l.kind.name : (l.kind ? KINDS[KINDS.length - 1] : KINDS.find((x) => x[1] === l.cat))[0]); }
  function kindBox(p) {
    const ask = unsure(p);
    if (!ask && ui.kind !== p.id) return h('div.row.between.kind', h('p.sub', '상품 종류: ' + kindName(p)), h('button.link', { type: 'button', 'aria-label': '상품 종류 바꾸기', onclick: () => { ui.kind = p.id; refresh(p.id); const b = document.querySelector('.item[data-id="' + p.id + '"] .kind .chip'); if (b) b.focus({ preventScroll: true }); } }, '바꾸기'));
    return h('div.stack.kind.ask-kind', h('div', h('h3', '어떤 상품인가요?'), h('p.sub', ask ? '상품명만으로는 알기 어려워요. 하나만 눌러 주시면 상품에 맞는 내용으로 다시 써요.' : '맞는 것을 누르면 그에 맞는 내용으로 다시 써요.')),
      h('div.chips', KINDS.map((x) => h('button.chip', { type: 'button', onclick: () => pickKind(p, x[1], x[2]) }, x[0]))), !ask && h('button.link', { type: 'button', style: 'justify-self:start', onclick: () => { ui.kind = null; refresh(p.id); } }, '그대로 두기'));
  }
  async function pickKind(p, cat, kind) {
    const was = { category: p.category, kind: p.kind }, l = E.look(p), had = !!p.draft;
    p.category = cat; p.kind = kind || (l.sure && l.cat === cat ? '-' : undefined); ui.kind = null; save();
    const ok = await freshen(p); refresh(p.id);
    toast(ok ? '상품에 맞는 내용으로 다시 썼어요.' : had ? '종류를 바꿨어요. 직접 고친 글은 그대로 뒀어요. "새로 써 줘"라고 하면 바꿔 써요.' : '종류를 정했어요.', { label: '되돌리기', run: () => { if (ok) undoDraft(p); Object.assign(p, was); save(); refresh(p.id); } });
  }
  async function toggleFeel(p, c) {
    const lines = Q.splitExp(p.exp.text), on = lines.some((x) => Q.same(x, c)), before = snap(p, true), gone = on ? [c] : kb.OVERALL.includes(c) ? lines.filter((x) => kb.OVERALL.includes(x)) : [];
    p.exp.text = lines.filter((x) => !gone.some((y) => Q.same(x, y))).concat(on ? [] : [c]).join('\n'); save();
    // 눌렀다가 다시 뺐을 때는 그 전에 읽은 초안을 그대로 되살린다
    const old = on && !byHand(p) && (undo.get(p.id) || []).map((x) => JSON.parse(x)).reverse().find((v) => v.exp && v.draft && !v.draft.edited && ['text', 'rating', 'mode'].every((k) => v.exp[k] === p.exp[k]) && JSON.stringify([v.mods || {}, v.seed || 0, v.settings || {}]) === JSON.stringify([p.mods || {}, p.seed || 0, p.settings || {}]));
    if (old) { remember(p, before); const mine = p.draft.myTitle; p.draft = old.draft; if (mine) p.draft.titles[p.draft.pick] = p.draft.myTitle = mine; delete p.approvedAt; save(); }
    else if (p.draft) { if (byHand(p)) { remember(p, before); patchDraft(p, on ? [] : [c], gone); } else await writeDraft(p, { keep: true, before }); }
    refresh(p.id);
    const b = [...document.querySelectorAll('.item[data-id="' + p.id + '"] .feel .chip')].find((x) => x.dataset.c === c); if (b) b.focus({ preventScroll: true });
    if (p.draft) toast(on ? '본문에서 뺐어요.' : '본문에 넣었어요.', { label: '되돌리기', run: () => { undoDraft(p); refresh(p.id); } });
  }
  // 직접 고쳤거나 AI가 쓴 글은 새로 쓰지 않고 그 문장만 넣고 뺀다
  const byHand = (p) => !!p.draft && p.draft.mode !== 'one' && (p.draft.edited || p.draft.by === 'ai');
  function patchDraft(p, add, gone) {
    const calm = (p.mods && (p.mods.pro || p.mods.tone === 'calm')) || (!(p.mods && p.mods.tone) && settingsOf(p).tone === 'calm');
    (gone || []).forEach((x) => { p.draft.body = E.takeOut(p.draft.body, ko.polite(x).text); });
    add.forEach((x) => { p.draft.body = E.putIn(p.draft.body, ko.polite(x).text, calm); });
    delete p.approvedAt; save();
  }
  /* 만족한 상품을 한 번에 고른다. 고른 상품에만 만족했다는 말이 들어간다 */
  const unrated = () => waiting().filter((p) => p.draft && !p.approvedAt && !busy.has(p.id) && !Q.splitExp(p.exp.text).some((x) => kb.OVERALL.some((c) => Q.same(c, x))));
  function happyPick() {
    const on = new Set(), c = kb.OVERALL[0];
    sheet((close) => [h('h2', '만족한 상품을 골라 주세요'), h('p.sub', '고른 상품에만 만족했다는 말과 추천하는 말을 넣어요. 아직 써 보지 않은 상품은 빼 주세요.'),
      h('div', unrated().map((p) => h('label.pick', h('input', { type: 'checkbox', onchange: (e) => (e.target.checked ? on.add(p.id) : on.delete(p.id)) }), h('span.grow', p.name)))),
      h('div.acts', h('button.btn.main.full', { type: 'button', onclick: () => {
        if (!on.size) { toast('만족한 상품을 하나 이상 골라 주세요.'); return; }
        const list = unrated().filter((p) => on.has(p.id)); close();
        for (const p of list) {
          const before = snap(p, true); p.exp.text = Q.splitExp(p.exp.text).concat(c).join('\n');
          remember(p, before);
          if (byHand(p)) { patchDraft(p, [c]); continue; }
          // AI를 켜 두었어도 여러 건을 한꺼번에 바꿀 때는 요금이 들지 않게 앱 엔진으로 쓴다
          const mine = p.draft.myTitle; p.draft = localDraft(p, true).draft; if (mine) p.draft.titles[0] = p.draft.myTitle = mine;
        }
        save(); render(); toast(list.length + '개 후기에 만족했다는 말을 넣었어요.', { label: '되돌리기', run: () => { list.forEach(undoDraft); render(); } });
      } }, '고른 상품에 넣기'))]);
  }
  const asked = new Map(); // 아직 보내지 않은 요청 글
  function requestBox(p) {
    const ta = h('textarea', { rows: 2, 'aria-label': '내 경험이나 고칠 점', placeholder: '예: 향이 은은했고 조금 짧게 써 줘', value: asked.get(p.id) || '', oninput: (e) => asked.set(p.id, e.target.value) }); U.grow(ta);
    return h('div.stack.ask', h('div', h('h3', '내 경험이나 고칠 점 말하기'), h('p.sub', '말하듯이 적어 주세요. "가격은 빼 줘", "800자로 줄여 줘"도 돼요.')), U.voice(ta, '내 경험이나 고칠 점'), h('button.btn.soft.full', { type: 'button', onclick: () => sendRequest(p, ta.value) }, '이대로 고치기'));
  }
  async function sendRequest(p, text) {
    if (!text.trim()) { toast('겪은 일이나 고칠 점을 적어 주세요.'); return; }
    if (busy.has(p.id)) return;
    const before = snap(p, true), r = Q.apply(p, text, S.settings), ai = !!aiOn(), miss = r.failed.concat(ai ? [] : r.unknown.map((x) => '"' + x + '"' + josaEnd(x) + ' 앱이 알아듣지 못했어요'));
    const invent = r.invent ? '써 보지 않은 느낌은 지어 넣지 않아요. 맞는 말을 눌러 주세요.' : '';
    const full = r.rewrite || r.reseed || (ai && r.unknown.length > 0);
    if (!full && !r.added.length && !r.title) { toast(invent || (miss[0] ? miss[0] + '. 직접 수정에서 고쳐 주세요.' : '이미 들어 있는 내용이에요.')); return; }
    if (full && p.draft.edited && !ai && !(await confirmSheet({ title: '직접 고친 글을 새로 쓸까요?', text: '요청대로 새로 쓰면 직접 고친 부분은 사라져요. 바로 되돌릴 수 있어요.', yes: '새로 쓰기' }))) return;
    asked.delete(p.id); ui.edit.delete(p.id);
    p.exp = r.exp; p.settings = r.settings; p.mods = r.mods; if (r.reseed) p.seed = (p.seed || 0) + 1;
    let failed = '';
    if (full || (r.added.length && !byHand(p))) failed = (await writeDraft(p, { keep: !r.reseed, before, request: ai ? text.trim() : '' })).failed;
    else { remember(p, before); if (r.added.length) patchDraft(p, r.added); }
    if (r.title && !full) { delete p.draft.myTitle; p.draft.pick = (p.draft.pick + 1) % p.draft.titles.length; }
    save(); refresh(p.id);
    if (failed) return;
    toast([ai && full ? '요청대로 고쳤어요.' : r.said.join(', ') + '.', miss[0] && miss[0] + '.', invent].filter((x) => x && x !== '.').join(' '), { label: '되돌리기', run: () => { undoDraft(p); refresh(p.id); } });
  }
  const josaEnd = (x) => ko.josa(x, '은').slice(x.length);

  /* ================= 승인 대기함 ================= */
  const queueList = (tab) => S.products.filter((p) => p.status === tab).sort((a, b) => (a.sample ? 1 : 0) - (b.sample ? 1 : 0) || (tab === 'done' ? (b.doneAt || 0) - (a.doneAt || 0) : 0));
  function screenQueue() {
    const wait = waiting(), none = wait.filter((p) => !p.draft), by = { done: S.products.filter((p) => p.status === 'done'), skip: S.products.filter((p) => p.status === 'skip') };
    const list = queueList(ui.tab);
    const hasSample = S.products.some((p) => p.sample);
    return [
      head('승인 대기함', h('span.badge.num', '승인 대기 ' + wait.length + '건')), intakeCard(),
      bulk ? h('div.card.stack', h('div.row.between', h('span', { id: 'bulktext' }, bulk.i + ' / ' + bulk.n + ' 작성 중'), h('button.link', { type: 'button', onclick: () => { bulk.stop = true; } }, '멈추기')), h('div.bar', { id: 'bulkbar' }, h('i', { style: 'width:' + (bulk.i / bulk.n) * 100 + '%' })))
        : none.length > 0 && h('button.btn.main.full', { type: 'button', onclick: () => runBulk() }, '미작성 상품 전체 일괄 초안 생성(' + E.rangeText(E.modeOf(S.settings)) + ')'),
      h('div', { style: 'height:12px' }),
      tabs({ wait: '대기 ' + wait.length, done: '등록 완료 ' + by.done.length, skip: '건너뜀 ' + by.skip.length }, ui.tab, (k) => { ui.tab = k; ui.open = null; render(); }),
      ui.tab === 'wait' && !bulk && unrated().length > 1 && h('button.btn.soft.full', { type: 'button', style: 'margin-bottom:12px', onclick: happyPick }, '만족한 상품 한 번에 고르기'),
      list.length ? h('div.list', list.map(queueItem)) : !intake && emptyQueue(),
      hasSample && h('div.row.between', { style: 'margin-top:8px' }, h('span.sub', '샘플은 연습용 가상 상품이에요.'), h('button.link', { type: 'button', onclick: async () => { if (await confirmSheet({ title: '샘플 상품을 지울까요?', text: '직접 추가한 상품은 그대로 남아요.', yes: '샘플 지우기' })) { S.products = S.products.filter((p) => !p.sample); S.history = S.history.filter((x) => !x.sample); save(); render(); } } }, '샘플 지우기')),
    ];
  }
  function emptyQueue() {
    if (ui.tab !== 'wait') return h('div.card.empty', h('p.sub', ui.tab === 'done' ? '등록을 마친 상품이 여기에 모여요.' : '건너뛴 상품이 없어요.'));
    return h('div.card.empty', h('h2', S.products.length ? '대기 중인 상품이 없어요' : '아직 상품이 없어요'), h('div.row.wrap', { style: 'justify-content:center' }, h('a.btn.main', { href: '#add' }, '상품 추가'), !S.products.some((p) => p.sample) && h('button.btn', { type: 'button', onclick: () => { toast('샘플 ' + addSamples() + '건을 넣었어요.'); render(); } }, '샘플 6건으로 해 보기')));
  }
  function stateText(p) {
    if (busy.has(p.id)) return h('span.state', '작성 중');
    if (p.status === 'done') return h('span.state.none', '등록 완료 ' + (p.doneAt ? day(p.doneAt) : ''));
    if (p.status === 'skip') return h('span.state.none', '건너뜀');
    if (!p.draft) return h('span.state.none', '초안 없음');
    if (p.approvedAt) return h('span.state', '복사함, 등록 확인 전');
    if (unsure(p)) return h('span.state.warn', '상품 종류를 골라 주세요');
    return h('span.state', '초안 완성' + (E.hasExp(p.exp) ? ', 경험 반영' : '') + ', ' + n2(ko.len(p.draft.body)) + '자');
  }
  function queueItem(p) {
    const open = ui.open === p.id, sub = [p.sample && '샘플', p.option && !p.name.includes(p.option) && p.option, p.orderDate && p.orderDate.replace(/-/g, '. ') + '.'].filter(Boolean).join(' · ');
    const it = h('section.item' + (open ? '.open' : ''), { 'data-id': p.id },
      h('button.item-head', { type: 'button', 'aria-expanded': String(open), onclick: () => {
        const prev = ui.open; ui.open = open ? null : p.id; ui.edit.delete(p.id);
        if (prev && prev !== p.id && find(prev)) refresh(prev); refresh(p.id);
        const el = document.querySelector('.item[data-id="' + p.id + '"]'); if (el) { el.querySelector('.item-head').focus({ preventScroll: true }); if (!open && el.getBoundingClientRect().top < 0) el.scrollIntoView(); }
      } }, h('div.grow', h('div.name', p.name), sub && h('div.sub', sub), h('div', { style: 'font-size:14px' }, stateText(p))), icon('chev', 'chev')));
    if (open) it.append(h('div.item-body', queueBody(p)));
    return it;
  }
  function queueBody(p) {
    if (p.status !== 'wait') {
      return h('div.stack', p.draft && h('div.draft.clip', p.draft.body), h('div.row.wrap',
        p.draft && copyBtn('본문 복사', () => p.draft.body, '본문을 복사했어요.'),
        h('button.btn.small', { type: 'button', onclick: () => { p.status = 'wait'; delete p.approvedAt; save(); render(); toast('대기함으로 옮겼어요.'); } }, '대기함으로 되돌리기'),
        h('button.btn.small.warn', { type: 'button', onclick: () => removeProduct(p) }, '삭제')));
    }
    if (busy.has(p.id)) return h('p.sub', 'AI가 초안을 쓰고 있어요. 보통 1분 안에 끝나요.');
    const more = h('div.row.wrap', { style: 'gap:4px 16px' },
      h('button.link', { type: 'button', onclick: () => { S.wiz = p.id; save(); nav(p.draft ? 'write/4' : 'write/2'); } }, '단계별로 자세히 쓰기'),
      h('button.link', { type: 'button', onclick: () => editProduct(p) }, '상품 정보 수정'),
      h('button.link', { type: 'button', onclick: () => sheet((close) => [h('h2', '이런 사진을 함께 올려 보세요'), photoList(p), h('div.acts', h('button.btn.full', { type: 'button', onclick: () => close() }, '닫기'))]) }, '사진 추천'));
    const skip = h('button.btn', { type: 'button', onclick: () => setStatus(p, 'skip', '건너뛴 상품으로 옮겼어요.') }, '건너뛰기');
    if (!p.draft) return h('div.gap', kindBox(p), feelBox(p), h('div.acts', h('button.btn.main.full', { type: 'button', onclick: async () => { await writeDraft(p); refresh(p.id); } }, '초안 만들기'), skip), more);
    const note = p.shot && !p.seen && h('div.row.between', h('p.sub', p.odd ? '읽기 어려운 글자가 있었어요. 상품명과 옵션을 확인해 주세요.' : '캡처에서 읽은 상품이에요. 상품명이 맞는지 봐 주세요.'), h('button.link', { type: 'button', style: 'flex:none', onclick: () => editProduct(p) }, '고치기'));
    const done = h('button', { type: 'button', onclick: () => markDone(p) }, '등록 완료 표시'), again = h('button.btn', { type: 'button', onclick: () => approve(p) }, '다시 복사');
    if (p.approvedAt) { done.className = 'btn main'; skip.className = 'link'; more.append(skip); } else { done.className = 'link'; more.append(done); }
    const bar = h('div.actbar', p.approvedAt ? [again, done] : [skip, approveBtn(p)]);
    if (WIDE.matches) return h('div.cols.wide2', h('div.stack', kindBox(p), note, draftEditor(p), factBox(p)), h('div.gap', feelBox(p), requestBox(p), bar, more));
    // 휴대폰: 느낌을 고르고 → 글을 읽고 → 화면 아래에 늘 있는 버튼으로 승인한다
    return h('div.stack', kindBox(p), note, draftEditor(p, feelBox(p)), factBox(p), requestBox(p), more, bar);
  }
  const approveBtn = (p) => h('button.btn.main.full', { type: 'button', onclick: () => approve(p) }, '승인 & 복사 ', h('small', '(쿠팡 등록 이동)'));
  async function removeProduct(p) {
    if (!(await confirmSheet({ title: '이 상품을 삭제할까요?', text: p.name, yes: '삭제', danger: true }))) return;
    const i = S.products.indexOf(p); S.products.splice(i, 1); if (S.wiz === p.id) S.wiz = ''; save(); render();
    toast('삭제했어요.', { label: '되돌리기', run: () => { S.products.splice(i, 0, p); save(); render(); } });
  }

  /* ================= 상품 정보 입력란 ================= */
  function productForm(o, short) {
    const f = {}, fld = (k, label, el, wide) => { f[k] = el; return h('label.f' + (wide ? '.wide' : ''), h('span', label), el); };
    const t = (k, ph) => h('input', { type: 'text', value: o[k] || '', placeholder: ph || '' });
    const cat = h('select', { value: o.category || '' }, h('option', { value: '' }, '자동으로 고르기'), Object.entries(kb.CATS).map(([k, c]) => h('option', { value: k }, c.name)));
    const el = h('div.grid2',
      fld('name', '상품명', h('textarea', { rows: 2, value: o.name || '' }), true), fld('brand', '브랜드', t('brand')), fld('type', '제품 종류', t('type', E.detectType(o) || '예: 물티슈')),
      fld('option', '선택 옵션', t('option')), fld('color', '색상·사이즈', t('color')), fld('volume', '용량·수량', t('volume')),
      fld('price', '구매 당시 가격(원)', h('input', { type: 'text', inputmode: 'numeric', value: o.price ? n2(o.price) : '', oninput: (e) => { const v = e.target.value.replace(/[^\d]/g, '').slice(0, 9); e.target.value = v ? n2(v) : ''; } })),
      fld('features', '주요 기능·특징(한 줄에 하나)', h('textarea', { rows: 3, value: (o.features || []).join('\n') }), true),
      fld('origin', '원산지', t('origin')), fld('usage', '사용법·주의사항', t('usage')),
      !short && fld('orderDate', '주문일', h('input', { type: 'date', value: o.orderDate || '' })), !short && fld('category', '카테고리', cat), !short && fld('url', '상품 주소', h('input', { type: 'url', value: o.url || '', placeholder: 'https://www.coupang.com/…' }), true));
    return { el, read: () => { const v = {}; Object.keys(f).forEach((k) => { v[k] = f[k].value; }); v.features = v.features.split('\n'); const p = I.normalize(Object.assign({}, short ? { orderDate: o.orderDate, url: o.url } : null, v)); p.category = v.category || undefined; return p; }, focus: () => f.name.focus() };
  }
  function editProduct(p) {
    const f = productForm(p);
    sheet((close) => [h('h2', '상품 정보 수정'), f.el, h('div.acts', h('button.btn.main.full', { type: 'button', onclick: () => {
      const v = f.read(); if (!v.name) { toast('상품명을 적어 주세요.'); return; }
      const path = p.path; if ((v.category || '') !== (p.category || '')) delete p.kind; Object.assign(p, v, { path }); save();
      p.seen = true; delete p.odd; if (p.facts) { p.facts = p.facts.filter((x) => (x.kind === 'feature' ? p.features.includes(x.text) : p[x.kind] === x.text)); if (!p.facts.length) delete p.facts; } save();
      close(async () => { if (await freshen(p)) toast('저장하고 초안에도 반영했어요.'); else if (p.draft && p.status === 'wait') toast('저장했어요. 초안에는 다시 쓸 때 반영돼요.', { label: '다시 쓰기', run: async () => { await writeDraft(p); refresh(p.id); } }); else toast('저장했어요.'); render(); });
    } }, '저장'), h('button.btn.full.warn', { type: 'button', onclick: () => close(() => removeProduct(p)) }, '이 상품 삭제'))]);
  }

  /* ================= 상품 추가 ================= */
  function afterAdd(r) {
    ui.incoming = []; ui.caps = null;
    const msg = [r.added && r.added + '개를 추가했어요.', r.merged && r.merged + '개는 이미 있어서 정보만 채웠어요.'].filter(Boolean).join(' ');
    if (ui.back === 'write' && r.ids.length) { ui.back = ''; S.wiz = r.ids[0]; save(); nav('write/2'); } else { ui.tab = 'wait'; ui.open = r.ids.length === 1 ? r.ids[0] : null; nav('queue'); }
    // 상품을 넣으면 초안까지 이어서 쓴다. AI를 켜 두었으면 자동 실행도 켜 둔 때만 이어 쓴다.
    if (location.hash === '#queue' && handsFree() && waiting().some((p) => !p.draft)) runBulk(msg, true); else toast(msg);
  }
  const ADD = { coupang: '쿠팡에서 가져오기', capture: '캡처 이미지', paste: '붙여넣기·파일', manual: '직접 입력', sample: '샘플' };
  function screenAdd() {
    return [head('상품 추가'), tabs(ADD, ui.add, (k) => { ui.add = k; render(); }), ui.incoming.length ? incomingList() : ADDERS[ui.add]()];
  }
  function incomingList() {
    const on = new Set(ui.incoming.map((_, i) => i)), btn = h('button.btn.main.full', { type: 'button', onclick: () => afterAdd(addProducts(ui.incoming.filter((_, i) => on.has(i)))) });
    const draw = () => { btn.textContent = on.size + '개 추가하기'; btn.disabled = !on.size; }; draw();
    return h('div.stack', h('h2', '상품 ' + ui.incoming.length + '개를 찾았어요'),
      h('div.list', ui.incoming.map((p, i) => h('label.pick.big', h('input', { type: 'checkbox', checked: true, onchange: (e) => { e.target.checked ? on.add(i) : on.delete(i); draw(); } }),
        h('span.grow', h('div', p.name), h('div.sub', [p.option, E.priceText(p) && '구매 당시 가격 ' + E.priceText(p), p.orderDate, p.features.length && '특징 ' + p.features.length + '개'].filter(Boolean).join(' · ')))))),
      btn, h('button.btn.full', { type: 'button', onclick: () => { ui.incoming = []; render(); } }, '취소'));
  }
  function receive(items) { ui.incoming = items.slice(0, 200).map((x) => I.normalize(x || {})).filter((p) => p.name.length > 1); nav('add'); return ui.incoming.length; }

  const appUrl = () => location.href.split('#')[0];
  function phoneGuide(url, org) {
    const q = (t) => h('b', t), li = (...x) => h('li', ...x), app = IOS ? 'Safari' : 'Chrome';
    const setup = h('div.card.stack', h('h2', '처음 한 번: 북마크 넣기'),
      h('ol.how', IOS
        ? [li('아래 버튼으로 코드를 복사해요.'), li('Safari에서 아무 사이트나 열고 공유 버튼을 눌러 ', q('책갈피 추가'), '로 저장해요.'), li('책갈피 목록에서 ', q('편집'), '을 누르고 방금 저장한 것을 골라요.'), li('이름은 ', q(MARK), '로 바꾸고, 주소는 모두 지운 뒤 붙여 넣어요.')]
        : [li('아래 버튼으로 코드를 복사해요.'), li('Chrome에서 아무 사이트나 열고 점 세 개를 누른 뒤 ', q('별 모양'), '을 눌러요.'), li('점 세 개의 ', q('북마크'), '에서 방금 넣은 것 옆의 점 세 개를 누르고 ', q('수정'), '을 골라요.'), li('이름은 ', q(MARK), '로 바꾸고, URL은 모두 지운 뒤 붙여 넣어요.')]),
      copyBtn('북마크 코드 복사', () => X.bookmarklet(url, org, true), '코드를 복사했어요. 북마크의 주소 칸에 붙여 넣어 주세요.', '.main.full'));
    const use = h('div.card.stack', h('h2', '가져올 때마다'),
      h('ol.how', li(app + '에서 쿠팡에 로그인하고 주문목록을 열어요. 쿠팡 앱이 대신 열리면 아래 주소를 복사해 주소창에 붙여 넣어요.'),
        IOS ? li('책갈피에서 ', q(MARK), '를 눌러요.') : li('주소창에 ', q(MARK), '라고 치고, 아래에 나온 ', q(MARK), '를 눌러요. 북마크 메뉴에서 누르면 동작하지 않아요.'),
        li('화면 아래에 뜬 ', q('보내고 초안 쓰기'), '를 눌러요.')),
      h('div.row.wrap', copyBtn('주문목록 주소 복사', () => ORDER_URL, '주소를 복사했어요. ' + app + ' 주소창에 붙여 넣어 주세요.'), h('button.btn.small', { type: 'button', onclick: pasteTake }, '담은 상품 넣기')),
      h('p.sub', IOS ? '홈 화면에 설치한 앱을 쓰면 쿠팡 화면에서 "복사만 하기"를 누른 뒤, 이 앱에서 "담은 상품 넣기"를 눌러 주세요.' : '앱이 열렸는데 상품이 없으면 "담은 상품 넣기"를 눌러 주세요.'));
    const shot = h('div.card.stack', h('h2', '북마크가 안 될 때'), h('p', '쿠팡 주문목록을 캡처해서 올려도 초안까지 써 둬요.'), h('div.row.wrap', h('button.btn.small', { type: 'button', onclick: () => { ui.add = 'capture'; render(); } }, '캡처 올리기'), h('button.btn.small', { type: 'button', onclick: () => { ui.add = 'paste'; render(); } }, '붙여넣기')));
    return S.mark ? [use, setup, shot] : [setup, use, shot];
  }
  const ADDERS = {
    coupang() {
      const url = appUrl(), org = location.origin;
      if (PHONE) return h('div.stack', phoneGuide(url, org));
      const phone = h('div.card.stack', h('h2', '휴대폰에서 가져오기'), h('p', '휴대폰에서 이 앱을 열면 휴대폰 북마크를 넣는 방법이 나와요. 쿠팡 주문목록을 캡처해서 올려도 돼요.'),
        h('div.row.wrap', h('button.btn.small', { type: 'button', onclick: () => { ui.add = 'capture'; render(); } }, '캡처 올리기'), h('button.btn.small', { type: 'button', onclick: () => { ui.add = 'paste'; render(); } }, '붙여넣기')));
      const touch = matchMedia('(max-width: 999px)').matches;
      return h('div.stack', touch && phone,
        h('div.card.stack', h('h2', 'PC에서 한 번에 가져오기'),
          h('p', '아래 버튼을 브라우저의 북마크바로 끌어다 놓으세요. 처음 한 번만 하면 돼요.'),
          h('a.btn.soft', { href: X.bookmarklet(url, org), draggable: 'true', onclick: (e) => { e.preventDefault(); toast('누르지 말고 북마크바로 끌어다 놓으세요.'); } }, '리뷰메이트로 가져오기'),
          h('ol.how', h('li', '쿠팡에 로그인하고 주문목록이나 리뷰 작성 목록을 엽니다.'), h('li', '북마크바의 "리뷰메이트로 가져오기"를 누릅니다.'), h('li', '여러 페이지를 넘기며 눌러도 상품이 계속 모입니다. 다 모이면 "리뷰메이트로 보내기"를 누릅니다.')),
          h('div.row.wrap', h('a.btn.small', { href: ORDER_URL, target: '_blank', rel: 'noopener noreferrer' }, '주문목록 열기'), h('a.btn.small', { href: REVIEW_URL, target: '_blank', rel: 'noopener noreferrer' }, '리뷰 작성 목록 열기'))),
        h('div.card.stack', h('h2', '상세정보 포함 추출'), h('p', '특징, 용량, 원산지까지 넣으려면 상품 페이지를 열고 같은 북마크를 누르세요. 모아 둔 상품에 상세정보가 더해져요. 쿠팡이 한꺼번에 읽는 것을 막는 경우가 많아 이 방법이 가장 확실해요.')),
        !touch && phone,
        h('div.card.stack', h('h2', '북마크를 쓸 수 없을 때'), h('p', '쿠팡 화면에서 F12를 누르고 Console 칸에 스크립트를 붙여 넣으면 똑같이 동작해요. 이 앱에서 복사한 스크립트만 붙여 넣으세요.'),
          h('div.row.wrap', copyBtn('콘솔 스크립트 복사', () => X.script(url, org), '스크립트를 복사했어요.'), copyBtn('북마크 주소 복사', () => X.bookmarklet(url, org), '북마크 주소를 복사했어요.'))));
    },
    capture() {
      if (!ui.caps) ui.caps = { files: [], one: true, forms: null, busy: false, urls: [] };
      const c = ui.caps, inp = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => { addCaps(Array.from(e.target.files)); } });
      const prog = h('i'), pt = h('span', '글자를 읽는 중이에요');
      if (c.forms) return capForms(c);
      const shots = shotInput();
      return h('div.stack', !c.files.length && h('div.card.stack', shots, h('h2', '주문목록 캡처'), h('p', '쿠팡 주문목록이나 리뷰 작성 목록 캡처를 올리면 상품을 하나씩 나눠 넣고 초안까지 써 둬요. 이미 있는 상품과 아직 오는 중인 상품은 빼요.'),
        h('button.btn.main.full', { type: 'button', onclick: () => shots.click() }, '주문목록 캡처 올리기')),
        h('div.card.stack', inp, h('h2', '상품 화면 캡처'),
        h('p', '상품 화면을 올리면 상품명, 옵션, 가격, 특징을 읽어 채워요. 넣기 전에 한 번 확인할 수 있어요.'),
        c.files.length > 0 && h('div.thumbs', c.urls.map((u, i) => h('img', { src: u, alt: '캡처 ' + (i + 1) }))),
        h('button.btn.full', { type: 'button', disabled: c.busy, onclick: () => inp.click() }, c.files.length ? '캡처 더 올리기' : '상품 화면 캡처 고르기'),
        c.files.length > 1 && seg({ one: '같은 상품 캡처', each: '상품마다 한 장씩' }, c.one ? 'one' : 'each', (k) => { c.one = k === 'one'; }, '캡처 묶는 방법'),
        c.files.length > 0 && (c.busy ? h('div.stack', { id: 'capbusy' }, pt, h('div.bar', prog)) : h('button.btn.main.full', { type: 'button', onclick: () => readCaps(c) }, c.files.length + '장에서 정보 읽기')),
        c.files.length > 0 && !c.busy && h('button.link', { type: 'button', onclick: () => { clearCaps(); render(); } }, '모두 빼기')),
        h('p.sub', aiReady() ? '설정에 넣은 ' + AI.PROVIDERS[aiCfg.provider].name + ' 키로 읽어요. 캡처가 ' + AI.PROVIDERS[aiCfg.provider].name + '에 전송되니 주소나 전화번호는 가려 주세요.' : '사진은 이 기기 안에서만 읽어요. 작은 글자는 틀릴 수 있으니 읽은 뒤에 확인해 주세요.'));
    },
    paste() {
      const ta = h('textarea', { rows: 9, 'aria-label': '붙여 넣을 내용', placeholder: '쿠팡 주문목록이나 상품 페이지에서 복사한 글자, 추출기에서 복사한 내용, 상품명 목록을 붙여 넣으세요.' });
      const take = (text) => { const r = I.parseText(text); if (r.error) { toast(r.error); return; } if (!r.items.length) { toast('상품명을 찾지 못했어요. 상품명이 들어 있는지 확인해 주세요.'); return; } ui.incoming = r.items; render(); window.scrollTo(0, 0); };
      const file = h('input', { type: 'file', accept: '.csv,.json,.txt,.tsv', hidden: true, onchange: async (e) => { const f = e.target.files[0]; if (!f) return; const buf = await f.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (x) { t = new TextDecoder('euc-kr').decode(buf); } e.target.value = ''; take(t); } });
      return h('div.card.stack', ta, h('div.acts', h('button.btn.main.full', { type: 'button', onclick: () => take(ta.value) }, '상품 찾기'), h('button.btn.full', { type: 'button', onclick: () => file.click() }, 'CSV·JSON 파일 가져오기')), file,
        h('p.sub', 'CSV 첫 줄에는 상품명, 옵션, 가격, 주문일, URL, 특징 가운데 필요한 제목을 적어 주세요. 상품명은 꼭 있어야 해요.'));
    },
    manual() {
      const f = productForm({});
      return h('div.card.stack', f.el, h('div.acts', { style: 'margin-top:20px' }, h('button.btn.main.full', { type: 'button', onclick: () => { const v = f.read(); if (v.name.length < 2) { toast('상품명을 적어 주세요.'); f.focus(); return; } afterAdd(addProducts([v])); } }, '상품 추가하기')));
    },
    sample() {
      return h('div.stack', h('div.list', RM.samples.map((s) => h('div.pick.big', { style: 'cursor:default' }, h('span.grow', h('div', s.name), h('div.sub', kb.CATS[E.classify(s)].name))))),
        h('button.btn.main.full', { type: 'button', onclick: () => { const n = addSamples(); ui.tab = 'wait'; nav('queue'); toast(n ? '샘플 ' + n + '건을 넣었어요.' : '샘플이 이미 들어 있어요.'); } }, '샘플 6건 넣기'), h('p.sub', '연습용 가상 상품이에요. 실제 리뷰로 올리지 마세요.'));
    },
  };
  function clearCaps() { if (ui.caps) ui.caps.urls.forEach((u) => URL.revokeObjectURL(u)); ui.caps = null; }
  function addCaps(files) {
    const imgs = files.filter((f) => /^image\//.test(f.type)); if (!imgs.length) return;
    if (!ui.caps || ui.caps.forms) { clearCaps(); ui.caps = { files: [], one: true, forms: null, busy: false, urls: [] }; }
    const room = 20 - ui.caps.files.length; if (imgs.length > room) toast('한 번에 20장까지 올릴 수 있어요.');
    imgs.slice(0, room).forEach((f) => { ui.caps.files.push(f); ui.caps.urls.push(URL.createObjectURL(f)); }); render();
  }
  async function readCaps(c) {
    c.busy = true; render();
    const groups = c.one ? [c.files] : c.files.map((f) => [f]), cfg = aiReady(); let list = null, why = '';
    const setP = (v) => { const b = document.querySelector('#capbusy i'); if (b) b.style.width = Math.round(v * 100) + '%'; };
    if (cfg) { try { list = []; for (let i = 0; i < groups.length; i++) { list.push(await AI.readCapture(cfg, await Promise.all(groups[i].map(U.toAiImage)))); setP((i + 1) / groups.length); } } catch (e) { list = null; why = e.message; } }
    if (!list) {
      try { const texts = await U.readText(c.files, setP); c.texts = texts; list = c.one ? [I.parseCapture(texts.join('\n'))] : texts.map((t) => I.parseCapture(t)); }
      catch (e) { c.busy = false; if (ui.caps === c) { render(); toast(e.message || '캡처를 읽지 못했어요.'); } return; }
    }
    c.busy = false; if (ui.caps !== c) return;
    c.forms = list; if (route().name === 'add') render(); toast(why ? why + ' 기기 안에서 대신 읽었어요.' : list.some((p) => p.name) ? '읽은 내용을 확인해 주세요.' : '상품명을 찾지 못했어요. 직접 적어 주세요.');
  }
  function capForms(c) {
    const fs = c.forms.map((o) => productForm(o, true));
    return h('div.stack', fs.map((f, i) => h('div.card.stack', fs.length > 1 && h('h2', '상품 ' + (i + 1)), h('div.thumbs', (c.one ? c.urls : [c.urls[i]]).map((u) => h('img', { src: u, alt: '올린 캡처' }))), f.el)),
      h('button.btn.main.full', { type: 'button', onclick: () => { const vs = fs.map((f) => f.read()).filter((v) => v.name.length > 1); if (!vs.length) { toast('상품명을 적어 주세요.'); fs[0].focus(); return; } const urls = c.urls; afterAdd(addProducts(vs)); urls.forEach((u) => URL.revokeObjectURL(u)); } }, fs.length > 1 ? '상품 ' + fs.length + '개 추가하기' : '상품 추가하기'),
      h('button.btn.full', { type: 'button', onclick: () => { clearCaps(); render(); } }, '다시 올리기'));
  }

  /* 쿠팡 화면의 추출기와 주고받기 */
  function hello() { if (window.opener) { try { window.opener.postMessage({ type: 'reviewmate:ready' }, '*'); } catch (e) { /* 연결이 끊긴 창 */ } } }
  let got = { key: '', at: 0 }; // 같은 전송이 두 번 와도 한 번만 받는다
  window.addEventListener('message', (e) => {
    const ok = /^https:\/\/([a-z0-9-]+\.)*coupang\.com$/.test(e.origin) || (e.origin === location.origin && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && e.source !== window);
    if (!ok || !e.data || e.data.type !== 'reviewmate:items' || !Array.isArray(e.data.items)) return;
    const key = String(e.data.id || JSON.stringify(e.data.items)), again = key === got.key && (e.data.id || Date.now() - got.at < 10000);
    // 새 북마크(auto)는 묻지 않고 초안까지 이어 쓴다. 예전 북마크는 지금처럼 고른 뒤에 넣는다
    if (!again) { if (e.data.auto ? !e.data.items.length : !receive(e.data.items)) return; if (e.data.auto) takeItems(e.data.items); }
    got = { key, at: Date.now() };
    if (e.source) e.source.postMessage({ type: 'reviewmate:done', id: e.data.id }, e.origin);
  });

  /* ================= 6단계 작성 ================= */
  const STEPS = ['상품 등록', '사용 경험', '리뷰 설정', '생성 결과', '최종 점검', '복사 및 저장'];
  function screenWrite(sub) {
    let p = find(S.wiz); if (p && p.status !== 'wait' && !p.draft) p = null;
    let step = Math.max(1, Math.min(6, +sub || 1)); if (!p) step = 1; else if (step > 3 && !p.draft) step = 3;
    const bar = h('div.tabs', { role: 'tablist', 'aria-label': '작성 단계' }, STEPS.map((t, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i + 1 === step), disabled: (i > 0 && !p) || (i > 2 && !p.draft), onclick: () => nav('write/' + (i + 1)) }, t)));
    requestAnimationFrame(() => { const b = bar.querySelector('[aria-selected=true]'); if (b) bar.scrollLeft = b.offsetLeft - bar.offsetLeft - 60; });
    return [head('리뷰 작성', h('span.sub.num', step + ' / 6')), bar, p && step > 1 && h('p.sub', { style: 'margin-bottom:12px' }, p.name), WRITE[step - 1](p)];
  }
  const foot = (back, next, label, dis) => h('div.steps-foot', back && h('button.btn', { type: 'button', onclick: () => nav('write/' + back) }, '이전'), next && h('button.btn.main', { type: 'button', disabled: dis, onclick: typeof next === 'function' ? next : () => nav('write/' + next) }, label || '다음'));
  const WRITE = [
    function pickProduct(cur) {
      const list = waiting(), box = h('div.list'), next = foot(null, 2, '다음', !cur);
      const draw = (q) => box.replaceChildren(...list.filter((p) => !q || (p.name + p.option + p.brand).includes(q)).map((p) => h('label.pick.big', h('input', { type: 'radio', name: 'wp', checked: S.wiz === p.id, onchange: () => { S.wiz = p.id; save(); render(); } }), h('span.grow', h('div', p.name), h('div.sub', [p.sample && '샘플', p.option, p.draft && '초안 있음'].filter(Boolean).join(' · '))))));
      draw('');
      return h('div.stack', h('button.btn.soft.full', { type: 'button', onclick: () => { ui.back = 'write'; nav('add'); } }, '새 상품 등록'),
        list.length > 8 && h('input', { type: 'search', placeholder: '상품명 검색', 'aria-label': '상품명 검색', oninput: (e) => draw(e.target.value.trim()) }), list.length ? box : h('div.card.empty', h('p.sub', '등록한 상품이 없어요. 새 상품을 먼저 등록해 주세요.')), next);
    },
    function experience(p) {
      const x = p.exp, set = (k) => (v) => { x[k] = v; save(); };
      const quick = (k, label, ph, opts) => {
        const inp = h('input', { type: 'text', value: x[k], placeholder: ph, 'aria-label': label, oninput: (e) => { set(k)(e.target.value); mark(); } });
        const chips = h('div.chips', { style: 'margin-top:8px' }, opts.map((o) => h('button.chip', { type: 'button', onclick: () => { inp.value = inp.value === o ? '' : o; set(k)(inp.value); mark(); } }, o)));
        const mark = () => chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === inp.value))); mark();
        return h('div.f', h('span', label), k === 'reason' ? U.voice(inp, label) : inp, chips);
      };
      const stars = h('div.stars', { role: 'group', 'aria-label': '별점' }), drawStars = () => stars.replaceChildren(...[1, 2, 3, 4, 5].map((n) => h('button' + (n <= x.rating ? '.on' : ''), { type: 'button', 'aria-label': n + '점', 'aria-pressed': String(n === x.rating), onclick: () => { set('rating')(x.rating === n ? 0 : n); drawStars(); } }, icon('star')))); drawStars();
      return h('div.stack', h('div.card', h('div.f', h('span', '직접 써 본 느낌'), expField(p, 4)), quick('reason', '구매 계기', '예: 쓰던 제품이 떨어져서', ['쓰던 제품이 떨어져서', '선물하려고', '집에서 쓰려고', '후기가 좋아서'])),
        h('div.card', quick('period', '사용 기간', '예: 2주', ['며칠', '일주일', '2주', '한 달', '3개월']), quick('place', '사용 장소', '예: 거실', ['집', '거실', '주방', '회사', '차 안']), h('div.f', h('span', '별점'), stars)),
        h('div.card', h('div.f', h('span', '구매 유형'), seg({ buy: '일반 구매', trial: '쿠팡 체험단' }, x.mode, set('mode'), '구매 유형')), h('div.f', h('span', '재구매 의사'), seg({ '': '안 밝힘', yes: '있음', no: '없음', unsure: '더 써 보고' }, x.repurchase, set('repurchase'), '재구매 의사'))),
        foot(1, 3));
    },
    function options(p) {
      const st = settingsOf(p), put = (k, v) => { p.settings = Object.assign({}, p.settings, { [k]: v }); save(); };
      const make = async () => { p.mods = {}; await writeDraft(p); ui.edit.delete(p.id); nav('write/4'); };
      const card = h('div.stack', settingsForm(st, put),
        h('div.card.row.wrap', h('button.btn.small', { type: 'button', onclick: () => pickTemplate(p) }, '양식 불러오기'), h('button.btn.small', { type: 'button', onclick: () => saveTemplate(p) }, '이 설정을 양식으로 저장')),
        aiOn() && h('p.sub', AI.PROVIDERS[aiCfg.provider].name + '로 써요. 연결이 안 되면 앱 엔진이 대신 써요.'),
        busy.has(p.id) ? h('div.steps-foot', h('button.btn.main', { type: 'button', disabled: true }, '쓰는 중이에요')) : foot(2, make, p.draft ? '다시 만들기' : '리뷰 만들기'));
      return card;
    },
    function result(p) {
      if (busy.has(p.id)) return h('div.card', h('p', 'AI가 쓰고 있어요. 보통 1분 안에 끝나요.'));
      const rw = async (k) => {
        const r = E.applyRewrite(p.mods || {}, k, settingsOf(p), ko.sentences(p.exp.text).some((s) => ko.polarity(s) > 0));
        if (r.same) { toast(r.msg); return; }
        const seed = p.seed || 0, before = p.mods; ui.edit.delete(p.id);
        const u = p.draft; p.mods = r.mods; p.seed = seed + 1; const job = writeDraft(p, { rewrite: k });
        const st = undo.get(p.id); if (st && st.length) st[st.length - 1] = JSON.stringify({ draft: u, mods: before, seed });
        await job; render(); toast(r.msg, { label: '되돌리기', run: () => { undoDraft(p); render(); } });
      };
      const u = (undo.get(p.id) || []).length;
      return h('div.stack', h('div.card', draftEditor(p)),
        h('div.card.stack', h('h2', '원클릭 재작성'), h('div.chips', Object.entries(E.REWRITES).map(([k, t]) => h('button.chip', { type: 'button', onclick: () => rw(k) }, t))),
          h('div.row.wrap', { style: 'gap:4px 16px' }, h('button.link', { type: 'button', onclick: async () => { p.seed = (p.seed || 0) + 1; p.mods = {}; await writeDraft(p); render(); toast('새로 썼어요.'); } }, '처음부터 새로 쓰기'), u > 0 && h('button.link', { type: 'button', onclick: () => { undoDraft(p); render(); } }, '이전 글로 되돌리기'))),
        foot(3, 5));
    },
    function finalCheck(p) {
      const ev = evalOf(p), fixable = ev.items.some((x) => !x.ok && (x.id === 'closing' || x.id === 'trial'));
      return h('div.stack', h('div.card.stack', h('div', h('div.score.num', ev.score + '점'), h('p.sub', SCORE_NOTE)), checklist(ev), fixable && h('button.btn.soft.full', { type: 'button', onclick: () => { fixFixed(p); render(); toast('빠진 고정 문구를 채웠어요.'); } }, '빠진 고정 문구 채우기')), foot(4, 6));
    },
    function finish(p) {
      return h('div.stack', h('div.card.stack', h('div', h('h3.sub', '제목'), h('p', { style: 'font-weight:600' }, titleOf(p))), h('div', h('h3.sub', '본문 ' + n2(ko.len(p.draft.body)) + '자'), h('div.draft.clip', p.draft.body)),
        h('div.acts', approveBtn(p), h('div.two', copyBtn('제목만 복사', () => titleOf(p), '제목을 복사했어요.', ''), copyBtn('본문만 복사', () => p.draft.body, '본문을 복사했어요.', '')),
          h('div.two', h('button.btn', { type: 'button', onclick: () => { toHistory(p); toast('보관함에 저장했어요.'); } }, '보관함에 저장'), h('button.btn', { type: 'button', onclick: () => saveTemplate(p) }, '양식으로 저장')),
          p.status === 'wait' && h('button.btn', { type: 'button', onclick: () => { markDone(p); nav('queue'); } }, '등록 완료 표시'))),
        h('div.card.stack', h('h2', '함께 올리면 좋은 사진'), photoList(p)), foot(5, () => { S.wiz = ''; save(); nav('write/1'); }, '다른 상품 쓰기'));
    },
  ];

  function settingsForm(st, put) {
    const cur = Object.assign({}, st), g = 'len' + uid(), set = (k, v) => { cur[k] = v; put(k, v); };
    const num = (k, label) => h('label.f', h('span', label), h('input', { type: 'number', inputmode: 'numeric', min: 100, max: 3000, step: 50, value: cur[k], onchange: (e) => { const v = Math.max(100, Math.min(3000, Math.round(+e.target.value) || 700)); set(k, v); if (cur.customMax < cur.customMin + 80) set('customMax', Math.min(3000, cur.customMin + 200)); lo.value = cur.customMin; hi.value = cur.customMax; } }));
    const cust = h('div.grid2', { hidden: cur.length !== 'custom' }, num('customMin', '최소 글자 수'), num('customMax', '최대 글자 수')), [lo, hi] = cust.querySelectorAll('input');
    const pts = h('div', { hidden: cur.checkpoints === false }, h('label.f', h('span', '체크포인트 개수'), h('select', { value: String(cur.points || 0), onchange: (e) => set('points', +e.target.value) }, h('option', { value: '0' }, '분량에 맞게 자동'), [3, 4, 5, 6].map((n) => h('option', { value: String(n) }, n + '개')))));
    return h('div.stack',
      h('div.card', h('h2', '분량'), Object.entries(E.MODES).map(([k, m]) => h('label.pick', h('input', { type: 'radio', name: g, checked: cur.length === k, onchange: () => { set('length', k); cust.hidden = k !== 'custom'; } }), h('span.grow', m.name), h('span.sub.num', m.hint))), cust),
      h('div.card.stack', h('h2', '말투'), seg(E.TONES, cur.tone, (k) => set('tone', k), '말투')),
      h('div.card.stack', h('label.switch', h('span', '✅ 체크포인트로 장점 정리'), h('input', { type: 'checkbox', role: 'switch', checked: cur.checkpoints !== false, onchange: (e) => { set('checkpoints', e.target.checked); pts.hidden = !e.target.checked; } })), pts));
  }
  const SET_KEYS = ['length', 'tone', 'checkpoints', 'points', 'customMin', 'customMax'];
  function saveTemplate(p) {
    const st = settingsOf(p), inp = h('input', { type: 'text', autofocus: true, 'aria-label': '양식 이름', placeholder: '예: 식품 상세 리뷰', value: kb.CATS[E.classify(p)].name.split('/')[0] + ' ' + E.MODES[st.length].name });
    sheet((close) => [h('h2', '양식으로 저장'), h('p.sub', '분량, 말투, 체크포인트와 구매 유형, 사용 장소, 구매 계기를 저장해요.'), inp, h('div.acts', h('button.btn.main.full', { type: 'button', onclick: () => {
      const name = E.clean(inp.value).slice(0, 40); if (!name) { toast('양식 이름을 적어 주세요.'); return; }
      const t = { id: uid(), name, at: Date.now(), settings: Object.fromEntries(SET_KEYS.map((k) => [k, st[k]])), exp: { reason: p.exp.reason, place: p.exp.place, mode: p.exp.mode } };
      const i = S.templates.findIndex((x) => x.name === name); if (i >= 0) S.templates[i] = t; else S.templates.unshift(t);
      save(); close(() => toast('양식을 저장했어요.'));
    } }, '저장'))]);
  }
  function applyTemplate(p, t) { p.settings = Object.assign({}, t.settings); ['reason', 'place'].forEach((k) => { if (!p.exp[k] && t.exp[k]) p.exp[k] = t.exp[k]; }); p.exp.mode = t.exp.mode; save(); }
  function templateText(t) { return [E.MODES[t.settings.length].name, E.TONES[t.settings.tone], t.settings.checkpoints === false ? '줄글' : '체크포인트', t.exp.mode === 'trial' && '체험단'].filter(Boolean).join(' · '); }
  function pickTemplate(p) {
    if (!S.templates.length) { toast('저장한 양식이 아직 없어요.'); return; }
    sheet((close) => [h('h2', '양식 불러오기'), h('div.list', S.templates.map((t) => h('button.item-head', { type: 'button', onclick: () => { applyTemplate(p, t); close(() => { render(); toast('"' + t.name + '" 양식을 불러왔어요.'); }); } }, h('div.grow', h('div.name', t.name), h('div.sub', templateText(t)))))), h('div.acts', h('button.btn.full', { type: 'button', onclick: () => close() }, '닫기'))]);
  }

  /* ================= 보관함 ================= */
  function screenLibrary() {
    return [head('보관함'), tabs({ history: '히스토리 ' + S.history.length, templates: '양식 ' + S.templates.length }, ui.lib, (k) => { ui.lib = k; ui.hopen = null; render(); }), ui.lib === 'history' ? historyView() : templateView()];
  }
  function historyView() {
    if (!S.history.length) return h('div.card.empty', h('p.sub', '승인하거나 저장한 리뷰가 여기에 모여요.'));
    const box = h('div');
    const draw = () => {
      const q = ui.q.trim().toLowerCase(), list = S.history.filter((x) => !q || (x.name + ' ' + x.option + ' ' + x.title + ' ' + x.body).toLowerCase().includes(q));
      box.replaceChildren(list.length ? h('div.list', list.map(row)) : h('div.card.empty', h('p.sub', '찾는 리뷰가 없어요.')));
    };
    const row = (x) => {
      const open = ui.hopen === x.id;
      return h('section.item' + (open ? '.open' : ''), h('button.item-head', { type: 'button', 'aria-expanded': String(open), onclick: () => { ui.hopen = open ? null : x.id; draw(); } }, h('div.grow', h('div.name', x.title || x.name), h('div.sub', x.name), h('div.sub', [day(x.at), n2(x.count) + '자', x.posted ? '등록 완료' : '등록 전', x.trial && '체험단', x.sample && '샘플'].filter(Boolean).join(' · '))), icon('chev', 'chev')),
        open && h('div.item-body.stack', h('div.draft', x.body), h('div.row.wrap', copyBtn('본문 복사', () => x.body, '본문을 복사했어요.'), copyBtn('제목만 복사', () => x.title, '제목을 복사했어요.'),
          find(x.pid) && h('button.btn.small', { type: 'button', onclick: () => { const p = find(x.pid); p.status = 'wait'; S.wiz = p.id; save(); nav('write/4'); } }, '이어서 고치기'),
          h('button.btn.small.warn', { type: 'button', onclick: () => { const i = S.history.indexOf(x); S.history.splice(i, 1); save(); render(); toast('삭제했어요.', { label: '되돌리기', run: () => { S.history.splice(i, 0, x); save(); render(); } }); } }, '삭제'))));
    };
    draw();
    return h('div.stack', h('input', { type: 'search', value: ui.q, placeholder: '상품명, 제목, 본문 검색', 'aria-label': '히스토리 검색', oninput: (e) => { ui.q = e.target.value; draw(); } }), box);
  }
  function templateView() {
    if (!S.templates.length) return h('div.card.empty', h('p.sub', '리뷰 작성의 설정 단계에서 자주 쓰는 설정을 양식으로 저장할 수 있어요.'));
    return h('div.list', S.templates.map((t) => h('div.pick.big', { style: 'cursor:default' }, h('span.grow', h('div', { style: 'font-weight:600' }, t.name), h('div.sub', templateText(t))),
      h('button.btn.small', { type: 'button', onclick: () => { S.settings = Object.assign({}, S.settings, t.settings); save(); toast('기본 설정으로 정했어요. 새로 쓰는 초안부터 적용돼요.'); } }, '기본으로'),
      h('button.btn.small.warn', { type: 'button', onclick: () => { const i = S.templates.indexOf(t); S.templates.splice(i, 1); save(); render(); toast('삭제했어요.', { label: '되돌리기', run: () => { S.templates.splice(i, 0, t); save(); render(); } }); } }, '삭제'))));
  }

  /* ================= 설정 ================= */
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (route().name === 'settings') render(); });
  function screenSettings() {
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); } });
    return [head('설정'), h('div.gap',
      h('section.stack', h('h2', '새 초안의 기본 설정'), settingsForm(S.settings, (k, v) => { S.settings[k] = v; save(); })),
      h('section.stack', h('h2', '나에 대한 정보(선택)'), profileForm()),
      h('section.stack', h('h2', 'AI 연결(선택)'), aiForm()),
      h('section.stack', h('h2', '주문 가져오기 알림'), alarmForm()),
      h('section.stack', h('h2', '백업과 옮기기'), h('div.card.stack', h('p', '내용은 이 기기의 브라우저에만 저장돼요. 다른 휴대폰이나 PC로 옮기려면 백업 파일을 만들어 그 기기에서 불러오세요. API 키는 백업에 들어가지 않아요.'), h('div.row.wrap', h('button.btn.small', { type: 'button', onclick: backup }, '백업 파일 만들기'), h('button.btn.small', { type: 'button', onclick: () => file.click() }, '백업 불러오기')), file)),
      installEvt && h('div.card', h('button.btn.soft.full', { type: 'button', onclick: async () => { const e = installEvt; installEvt = null; e.prompt(); await e.userChoice; render(); } }, '홈 화면에 앱으로 추가')),
      h('div.row.between', h('span.sub', '리뷰메이트 ' + VERSION), h('button.link', { type: 'button', onclick: async () => { if (await confirmSheet({ title: '모든 내용을 지울까요?', text: '상품, 초안, 히스토리, 양식과 저장한 API 키를 이 기기에서 지워요. 되돌릴 수 없어요.', yes: '모두 지우기', danger: true })) { localStorage.removeItem(AI_KEY); aiCfg = loadAi(); S = DEFAULTS(); S.seeded = true; save(); undo.clear(); nav('queue'); toast('모두 지웠어요.'); } } }, '모든 내용 지우기')))];
  }
  function profileForm() {
    const me = S.profile, group = (label, list, isOn, pick) => {
      const box = h('div.chips', { role: 'group', 'aria-label': label }), draw = () => box.replaceChildren(...Object.keys(list).map((k) => h('button.chip', { type: 'button', 'aria-pressed': String(isOn(k)), onclick: (e) => { pick(k); save(); const i = [...box.children].indexOf(e.currentTarget); draw(); box.children[i].focus(); } }, list[k][0])));
      draw(); return h('div.f', h('span', label), box);
    };
    const plain = aiOn() ? [] : waiting().filter((p) => p.draft && p.draft.by === 'app' && !p.draft.edited && !p.approvedAt);
    return h('div.card', h('p', { style: 'margin-bottom:16px' }, '한 번 골라 두면 어울리는 상품의 초안에 자동으로 들어가요. 새로 쓰는 초안부터 적용돼요.'),
      group('함께 사는 사람', kb.HOMES, (k) => me.home === k, (k) => { me.home = me.home === k ? '' : k; }),
      group('물건을 고를 때 먼저 보는 것', kb.CARES, (k) => me.care.includes(k), (k) => { me.care = me.care.includes(k) ? me.care.filter((x) => x !== k) : me.care.concat(k); }),
      plain.length > 0 && h('button.btn.soft.full', { type: 'button', style: 'margin-top:20px', onclick: async () => { for (const p of plain) await writeDraft(p, { keep: true, quiet: true }); toast('초안 ' + plain.length + '건에 반영했어요. 직접 고친 글은 그대로 뒀어요.'); } }, '이미 쓴 초안 ' + plain.length + '건에도 반영'));
  }
  /* 앱이 꺼져 있을 때는 스스로 알릴 수 없어서 휴대폰 캘린더에 매주 일정을 넣는다 */
  const DAYS = { 1: '월', 2: '화', 3: '수', 4: '목', 5: '금', 6: '토', 0: '일' }, ICAL = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  function alarmPlan() {
    const [hh, mm] = S.alarm.time.split(':').map(Number), d = new Date(); d.setHours(hh, mm, 0, 0); d.setDate(d.getDate() + ((S.alarm.day - d.getDay() + 7) % 7)); if (d <= new Date()) d.setDate(d.getDate() + 7);
    const f = (x) => x.getFullYear() + String(x.getMonth() + 1).padStart(2, '0') + String(x.getDate()).padStart(2, '0') + 'T' + String(x.getHours()).padStart(2, '0') + String(x.getMinutes()).padStart(2, '0') + '00';
    return { from: f(d), to: f(new Date(+d + 600000)), rule: 'FREQ=WEEKLY;BYDAY=' + ICAL[S.alarm.day], title: '쿠팡 주문목록 리뷰메이트로 가져오기', note: appUrl() };
  }
  function icsText(a) {
    const safe = (t) => t.replace(/[\\;,]/g, '\\$&');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ReviewMate//KO', 'BEGIN:VEVENT', 'UID:weekly-order-check@reviewmate', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART:' + a.from, 'DTEND:' + a.to, 'RRULE:' + a.rule, 'SUMMARY:' + safe(a.title), 'DESCRIPTION:' + safe(a.note), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + safe(a.title), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  }
  function alarmForm() {
    const google = () => { const a = alarmPlan(); return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(a.title) + '&dates=' + a.from + '/' + a.to + '&recur=' + encodeURIComponent('RRULE:' + a.rule) + '&details=' + encodeURIComponent(a.note) + '&ctz=' + encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone); };
    const link = h('a.btn', { href: google(), target: '_blank', rel: 'noopener noreferrer' }, '구글 캘린더에 넣기'), set = (k, v) => { S.alarm[k] = v; save(); link.href = google(); };
    return h('div.card.stack', h('p', '매주 정한 시간에 휴대폰 캘린더가 알려 줘요. 알림을 보고 쿠팡 주문목록을 가져오면 나머지는 앱이 이어서 해요.'),
      seg(DAYS, String(S.alarm.day), (k) => set('day', +k), '알림 요일'),
      h('label.f', h('span', '시간'), h('input', { type: 'time', value: S.alarm.time, onchange: (e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) set('time', e.target.value); } })),
      h('div.row.wrap', link, h('button.btn', { type: 'button', onclick: () => { const u = URL.createObjectURL(new Blob([icsText(alarmPlan())], { type: 'text/calendar' })), a = h('a', { href: u, download: '리뷰메이트_주간알림.ics' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); toast('일정 파일을 만들었어요. 파일을 열어 캘린더에 저장해 주세요.'); } }, '일정 파일로 받기')));
  }
  function aiForm() {
    const P = AI.PROVIDERS, pv = aiCfg.provider, info = P[pv], dl = h('datalist', { id: 'models' });
    const key = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: info.keyHint, value: aiCfg.keys[pv] || '', oninput: (e) => { aiCfg.keys[pv] = e.target.value.trim(); if (!aiCfg.keys[pv]) { aiCfg.on = false; sw.checked = false; } saveAi(); sw.disabled = !aiCfg.keys[pv]; } });
    const model = h('input', { type: 'text', list: 'models', autocomplete: 'off', spellcheck: 'false', placeholder: info.model, value: aiCfg.models[pv] || '', oninput: (e) => { aiCfg.models[pv] = e.target.value.trim(); saveAi(); } });
    const sw = h('input', { type: 'checkbox', role: 'switch', checked: aiCfg.on && !!aiReady(), disabled: !aiReady(), onchange: (e) => { aiCfg.on = e.target.checked; saveAi(); } });
    const lm = h('button.btn.small', { type: 'button', onclick: async () => { const c = aiReady(); if (!c) { toast('API 키를 먼저 넣어 주세요.'); return; } lm.disabled = true; try { const l = await AI.listModels(c); dl.replaceChildren(...l.map((m) => h('option', { value: m }))); toast('모델 ' + l.length + '개를 불러왔어요. 모델 칸을 눌러 고르세요.'); model.focus(); } catch (e) { toast(e.message); } lm.disabled = false; } }, '모델 목록 불러오기');
    return h('div.card', h('p', { style: 'margin-bottom:16px' }, '키가 없어도 상품 넣기와 초안 쓰기는 자동으로 돼요. 키를 넣으면 AI가 캡처를 더 정확하게 읽고, 상품 상세정보를 웹에서 찾아 넣고, 초안까지 써요.'),
      seg(Object.fromEntries(Object.keys(P).map((k) => [k, P[k].name])), pv, (k) => { aiCfg.provider = k; saveAi(); render(); }, 'AI 회사'), h('div', { style: 'height:16px' }),
      h('label.f', h('span', info.name + ' API 키'), key), h('label.f', h('span', '모델(비워 두면 ' + info.model + ')'), model), dl, h('div', { style: 'margin-top:12px' }, lm),
      h('label.switch', { style: 'margin-top:8px' }, h('span', '초안을 AI로 쓰기'), sw),
      h('label.switch', h('span', '상품을 넣으면 바로 AI로 처리하기'), h('input', { type: 'checkbox', role: 'switch', checked: aiCfg.auto, onchange: (e) => { aiCfg.auto = e.target.checked; saveAi(); } })),
      h('p.sub', { style: 'margin-bottom:8px' }, '켜 두면 상품을 넣을 때마다 상세정보 찾기와 초안 쓰기에 요금이 들어요. 한 번에 ' + AUTO_MAX + '개까지만 자동으로 해요.'),
      h('p.sub', '키는 이 브라우저에만 저장되고, 상품 정보와 경험은 ' + info.name + '로 바로 전송돼요. 사용 요금은 키 주인에게 청구돼요.'));
  }
  function backup() {
    const blob = new Blob([JSON.stringify({ app: 'reviewmate-backup', v: 1, at: new Date().toISOString(), data: S })], { type: 'application/json' }), u = URL.createObjectURL(blob), d = new Date();
    const a = h('a', { href: u, download: '리뷰메이트_백업_' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.json' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); toast('백업 파일을 만들었어요.');
  }
  async function restore(f) {
    let j; try { j = JSON.parse(await f.text()); } catch (e) { j = null; }
    if (!j || j.app !== 'reviewmate-backup' || !j.data) { toast('리뷰메이트 백업 파일이 아니에요.'); return; }
    const d = tidy(j.data);
    if (!(await confirmSheet({ title: '백업을 불러올까요?', text: '상품 ' + d.products.length + '개, 히스토리 ' + d.history.length + '건을 지금 내용에 합쳐요. 같은 상품은 백업 내용으로 바뀌어요.', yes: '불러오기' }))) return;
    ['products', 'history', 'templates'].forEach((k) => { const ids = new Set(d[k].map((x) => x.id)); S[k] = d[k].concat(S[k].filter((x) => !ids.has(x.id))); }); // 백업에 있던 내용이 우선
    const seen = new Set(); S.products = S.products.filter((p) => { if (!p.sample) return true; if (seen.has(p.sampleName)) return false; seen.add(p.sampleName); return true; });
    S.history.sort((a, b) => b.at - a.at); S.settings = d.settings; if (d.profile.home || d.profile.care.length) S.profile = d.profile; save(); render(); toast('백업을 불러왔어요.');
  }

  /* ================= 시작 ================= */
  const SCREENS = { queue: screenQueue, add: screenAdd, write: screenWrite, library: screenLibrary, settings: screenSettings };
  let base = false, leaving = 0;
  window.addEventListener('popstate', (e) => {
    if (U.onPop()) return;
    // 첫 화면에서 뒤로 가기를 눌러도 앱이 바로 닫히지 않게 한다
    if (e.state && e.state.base) {
      if (Date.now() - leaving < 2500) { history.back(); return; }
      leaving = Date.now(); history.pushState({ top: 1 }, ''); toast('뒤로 가기를 한 번 더 누르면 앱이 닫혀요.');
    }
  });
  window.addEventListener('hashchange', () => { if (location.hash === '#shared') takeShared(); else if (location.hash === '#take') startTake(); else if (!U.sheetOpen()) render(); });
  document.addEventListener('pointerdown', () => { if (!base) { base = true; if (history.length <= 2 || matchMedia('(display-mode: standalone)').matches) { history.replaceState({ base: 1 }, ''); history.pushState({ top: 1 }, ''); } } }, { capture: true });
  window.addEventListener('storage', (e) => { if (e.key === KEY && !ui.edit.size) { S = load(); if (!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName)) render(); } if (e.key === AI_KEY) aiCfg = loadAi(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && returning) { const p = find(returning); returning = null; if (p && p.status === 'wait' && !U.sheetOpen()) setTimeout(() => afterApprove(p), 300); } });
  document.addEventListener('paste', (e) => { if (route().name !== 'add' || ui.add !== 'capture') return; const f = Array.from((e.clipboardData || {}).files || []); if (f.length) { e.preventDefault(); addCaps(f); } });

  if (!S.seeded) { S.seeded = true; if (!S.products.length) addSamples(); save(); }
  const renewed = renewOld(), news = renewed ? '초안 ' + renewed + '건을 새 문장으로 바꿨어요.' : '';
  if (location.hash !== '#take') render();
  if (location.hash === '#shared') takeShared();
  else if (location.hash === '#take') startTake();
  else if (route().name === 'queue' && handsFree() && waiting().some((p) => !p.draft)) runBulk(news, true); // 열자마자 검토할 수 있게
  else if (news) toast(news);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
