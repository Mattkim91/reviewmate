/* 내장 리뷰 생성 엔진: 분류 → 경험 분석 → 구성 → 분량 맞추기 → 점검
   사실은 상품 정보와 사용자 입력에서만 가져온다. */
(function (g) {
  'use strict';
  const RM = (g.RM = g.RM || {});
  const { ko, kb } = RM;
  const { josa, len } = ko;

  const MODES = {
    one: { name: '한 줄 리뷰', hint: '30자 이내', min: 5, max: 30, points: 0 },
    mini: { name: '초간단', hint: '150~300자', min: 150, max: 300, points: 3 },
    short: { name: '짧은 리뷰', hint: '400~600자', min: 400, max: 600, points: 3 },
    normal: { name: '일반 리뷰', hint: '800~1,000자', min: 800, max: 1000, points: 4 },
    detail: { name: '상세 리뷰', hint: '1,200~1,500자', min: 1200, max: 1500, points: 5 },
    long: { name: '긴 리뷰', hint: '1,500~2,000자', min: 1500, max: 2000, points: 6 },
    custom: { name: '직접 지정', hint: '원하는 글자 수', min: 700, max: 900, points: 4 },
  };
  const ORDER = ['mini', 'short', 'normal', 'detail', 'long'];
  const TONES = { friendly: '친근하게', calm: '담백하게', careful: '꼼꼼하게' };

  function modeOf(settings) {
    const m = MODES[settings.length] || MODES.detail;
    if (settings.length !== 'custom') return Object.assign({ id: settings.length || 'detail' }, m);
    const min = Math.max(100, Math.min(2800, +settings.customMin || 700));
    const max = Math.max(min + 80, Math.min(3000, +settings.customMax || min + 200));
    return { id: 'custom', name: m.name, min, max, points: max <= 350 ? 3 : max <= 700 ? 3 : max <= 1100 ? 4 : max <= 1500 ? 5 : 6 };
  }
  const rangeText = (m) => (m.id === 'one' ? '30자 이내' : m.min.toLocaleString() + '~' + m.max.toLocaleString() + '자');

  /* ---------- 난수 ---------- */
  function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* ---------- 상품 ---------- */
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const PROMO = /(특가|한정|초특가|당일발송|무료배송|로켓배송|정품|공식|행사|할인|사은품|신상|최저가|\d\+\d)/g;
  function baseName(name) {
    return clean(clean(name).replace(/[\[【(][^\])】]*[\])】]/g, ' ').split(/,\s*/)[0].replace(PROMO, ' ').replace(/[^\w가-힣\s.+\-%&]/g, ' '));
  }
  function shortName(p, max) {
    const limit = max || 16;
    const full = baseName(p.name), brand = clean(p.brand);
    if (full && len(full) <= limit) return full;
    const ty = detectType(p);
    if (ty) {
      const bt = brand && !ty.includes(brand) ? brand + ' ' + ty : ty;
      if (len(bt) <= limit + 2) return bt;
      if (len(ty) <= limit) return ty;
    }
    const words = baseName(p.name || p.type || '제품').split(' ').filter(Boolean);
    let out = '';
    for (const w of words) { const n = out ? out + ' ' + w : w; if (len(n) > limit) break; out = n; }
    return out || Array.from(words.join(' ') || '제품').slice(0, limit).join('');
  }
  function detectType(p) {
    if (clean(p.type)) return clean(p.type);
    const raw = clean(p.name), n = raw.replace(/\s/g, '');
    let best = '';
    for (const c of Object.values(kb.CATS)) for (const t of c.types) if (len(t) >= 2 && n.includes(t) && len(t) > len(best)) best = t;
    if (!best) return '';
    // 상품명에 띄어 쓴 표기가 있으면 그대로 쓴다: "식기세척기 세제"
    const m = raw.match(new RegExp(Array.from(best).join('\\s?')));
    return m ? m[0] : best;
  }
  const PATH_CAT = [
    ['supplement', /(건강식품|영양제|비타민|건강기능)/], ['books', /(도서|유아동도서|학습|교재|음반)/], ['kids', /(출산|유아동(?!도서)|완구|유아|아동)/],
    ['beauty', /(뷰티|화장품|스킨케어|메이크업|헤어)/], ['fashion', /(패션|의류(?! ?(관리|건조))|신발|잡화|속옷)/], ['electronics', /(가전|디지털|컴퓨터|휴대폰)/],
    ['food', /(식품|신선|과일|정육|음료)/], ['living', /(생활용품|주방|홈인테리어|청소|욕실|세제|반려|문구|자동차)/],
  ];
  function classify(p) {
    if (p.category && kb.CATS[p.category]) return p.category;
    if (p.path) for (const [id, re] of PATH_CAT) if (re.test(p.path)) return id;
    const name = clean([p.name, p.type].join(' '));
    const flat = name.replace(/\s/g, '');
    const extra = clean([p.option, p.volume, (p.features || []).join(' ')].join(' '));
    const pri = ['supplement', 'books', 'kids', 'beauty', 'electronics', 'fashion', 'food', 'living'];
    let best = 'living', top = 0;
    pri.forEach((id) => {
      const c = kb.CATS[id];
      let s = 0;
      let hit = '';
      c.types.forEach((t) => { if (len(t) >= 2 && flat.includes(t) && len(t) > len(hit)) hit = t; });
      if (hit) s += 2 + Math.min(len(hit), 6) * 0.5;
      if (c.kw.test(name)) s += id === 'kids' || id === 'books' || id === 'supplement' ? 3 : 1.6;
      if (c.kw.test(extra)) s += 0.8;
      if (s > top + 0.001) { top = s; best = id; }
    });
    return best;
  }
  const FRESH = /(메추리알|오이(?!비누)|시금치|호박|대파|깻잎|부추|브로콜리|파프리카|옥수수|아보카도|나주배|신고배|햇배|꿀배|토마토|귤|감귤|한라봉|사과|딸기|포도|머스캣|바나나|블루베리|망고|키위|참외|수박|복숭아|고구마|감자|양파|당근|양배추|상추|버섯|나물|계란|달걀|삼겹|목살|한우|돼지고기|소고기|연어|고등어|새우|오징어|두부|채소|과일)/;

  /* 문장 앞 태그별 적용 품목 */
  const SHOES = /(운동화|러닝화|등산화|실내화|로퍼|슬리퍼|샌들|구두|부츠|장화|양말|스타킹|신발|스니커즈)/, ACC = /(모자|비니|장갑|목도리|머플러|벨트|가방|백팩|크로스백|에코백|지갑|우산)/;
  const CONS = /(기저귀|물티슈|로션|분유|이유식|세제|유연제|휴지|화장지|키친타월|청소포|봉투|지퍼백|위생장갑|랩|호일|탈취|방향제|디퓨저|제습제|비누|핸드워시|표백|과탄산|칫솔|수세미|행주|모래|클레이|색연필|세정제|클리너|제거제|치약|핫팩|방지제)/;
  const AGENT = /(세제|유연제|표백|과탄산|세정제|클리너|제거제|비누|핸드워시)/;
  const GADGET = /(이어폰|헤드폰|스피커|배터리|충전|케이블|멀티탭|마우스|키보드|모니터|노트북|태블릿|워치|거치대|허브|메모리|외장|웹캠|프린터|공유기)/;
  const KIDBOOK = /(그림책|동화|전집|사운드북|팝업|스티커|색칠|워크북|학습지|한글|파닉스|유아|초등|어린이|아기|낱말|플래시|교구|아동)/;
  const GROUPS = {
    F: (x) => FRESH.test(x), P: (x) => !FRESH.test(x), C: (x) => CONS.test(x), D: (x) => !CONS.test(x), Z: (x) => AGENT.test(x), Y: (x) => !AGENT.test(x),
    G: (x) => GADGET.test(x), V: (x) => !GADGET.test(x), B: (x) => /(이어폰|헤드폰|스피커|배터리|워치|무선|로봇|전동|면도기|안마기|마사지기|노트북|태블릿)/.test(x),
    Q: (x) => /(청정기|가습|제습|선풍|서큘|히터|청소기|에어프라이어|믹서|커피|드라이|안마|마사지|노트북|프린터|밥솥|키보드|마우스)/.test(x),
    R: (x) => /(샴푸|트리트먼트|바디워시|클렌징|스크럽|폼|염색)/.test(x), L: (x) => !GROUPS.R(x), M: (x) => /(립|틴트|쿠션|파운데이션|컨실러|섀도|라이너|마스카라|브로우|매니큐어|염색)/.test(x),
    H: (x) => SHOES.test(x), A: (x) => ACC.test(x), W: (x) => !SHOES.test(x) && !ACC.test(x), K: (x) => KIDBOOK.test(x), N: (x) => !KIDBOOK.test(x),
  };
  const allow = (tags, x) => !tags || [...tags].some((t) => GROUPS[t] && GROUPS[t](x));

  /* ---------- 경험 ---------- */
  const count = (re, s) => { const m = s.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')); return m ? m.length : 0; };
  function matchCrit(cat, s) {
    const common = kb.COMMON.crit.find((c) => c.kw.test(s));
    if (common) return common;
    let best = null, top = 0;
    cat.crit.forEach((c) => { const n = count(c.kw, s); if (n > top) { top = n; best = c; } });
    return best;
  }
  function analyzeExp(exp, catId) {
    const cat = kb.CATS[catId];
    const list = ko.sentences(exp && exp.text).map((s) => {
      const pol = ko.polarity(s);
      let kind = pol > 0 ? 'pos' : pol < 0 ? 'neg' : 'neutral';
      if (kb.OVERALL.includes(s.replace(/\.$/, ''))) return { s, pol, kind: 'overall', crit: null };
      if (/(려고|위해|때문에|필요해서|필요하|떨어져서|떨어지|다 써서|추천|선물|교체|바꾸)/.test(s) && /(구매|샀|주문|골랐|찾다|찾던|선택|신청)/.test(s)) kind = 'reason';
      else if (pol === 0 && /(째|주|달|개월|년|동안|매일|날마다|며칠|처음)/.test(s) && /(쓰|써|사용|먹|입|읽|바르|보고|구매|챙겨)/.test(s)) kind = 'context';
      return { s, pol, kind, crit: matchCrit(cat, s) };
    });
    const med = catId === 'supplement' ? list.filter((e) => kb.MEDICAL.test(e.s)) : [];
    return { list: list.filter((e) => !med.includes(e)), removed: med.map((e) => e.s) };
  }
  const hasExp = (exp) => !!(exp && ko.sentences(exp.text).length);

  /* ---------- 생성 ---------- */
  function priceText(p) { const n = String(p.price == null ? '' : p.price).replace(/[^\d]/g, ''); return n && +n > 0 ? (+n).toLocaleString('en-US') + '원' : ''; }
  function dateText(d) { const m = String(d || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/); return m ? +m[1] + '년 ' + +m[2] + '월 ' + +m[3] + '일' : ''; }
  const quote = (f) => '"' + clean(f).replace(/["“”]/g, '') + '"';
  const listJoin = (a) => a.map(quote).join(', ');

  /* 빼 달라고 한 이야기: 정해진 주제와 그때 함께 빠지는 낱말, 또는 'w:낱말' */
  const OMIT_WORDS = { price: ['가격'], option: ['옵션'], label: ['원산지', '주의사항'], care: [], home: [], date: [], again: [], feat: [] };
  const wordRe = (w) => (len(w) > 1 ? new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : new RegExp('(^|[\\s"(,·])' + w + '(?=$|[\\s.,·")]|이|은|을|도|의|과|만|에)'));

  function generate(input) {
    const p = input.product, exp = input.exp || {}, settings = input.settings || {}, mods = Object.assign({}, input.mods);
    const catId = classify(p), cat = kb.CATS[catId], C = kb.COMMON;
    const trial = exp.mode === 'trial';
    const tone = mods.tone || settings.tone || 'friendly';
    const mode = modeOf(Object.assign({}, settings, mods.length ? { length: mods.length } : null));
    const r = rng(hash((p.id || p.name) + '|' + (input.seed || 0)));
    const avoid = input.avoid || new Set(), keep = new Map([...(input.keep || [])].map((k, i) => [k, i])), profile = input.profile || {};
    const omit = mods.omit || [], off = (id) => omit.includes(id);
    const cutRe = omit.flatMap((x) => (x.startsWith('w:') ? [x.slice(2)] : OMIT_WORDS[x] || [])).map(wordRe), cut = (t) => cutRe.some((re) => re.test(t));
    const about = clean([p.name, p.type].join(' '));
    const S = shortName(p), rawType = detectType(p), T = rawType || '이런 제품';
    const notes = [], usedKeys = new Set(), usedText = new Set();

    const fill = (t, extra) => t.replace(/\{(\w)(?:\|([가-힣]+))?\}/g, (_, k, j) => {
      const v = k === 'S' ? S : k === 'T' ? T : (extra || {})[k] || '';
      return j ? josa(v, j) : v;
    });
    const S_ = (t, extra) => {
      let raw = t;
      const tag = raw.match(/^([A-Z]+):/);
      if (tag) { if (!allow(tag[1], about)) return null; raw = raw.slice(tag[0].length); }
      const o = { k: t, t: fill(raw, extra) };
      return cut(o.t) ? null : o;
    };
    const U = (s) => ({ k: null, t: s, user: true });
    const pool = (arr, extra) => {
      const a = shuffle(arr.map((t) => S_(t, extra)).filter(Boolean), r);
      // 고쳐 쓸 때는 쓰던 문장을 먼저 써서 이미 읽은 글이 덜 바뀌게 한다
      const rank = (x) => (keep.has(x.k) ? keep.get(x.k) - 1e4 : avoid.has(x.k) ? 2 : 1);
      return a.map((x, i) => [x, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map((x) => x[0]);
    };
    const one = (arr, extra) => pool(arr, extra)[0] || { k: arr[0], t: fill(arr[0], extra) };
    const usedTips = (c) => { const k = c.tips.filter((t) => keep.has(t)).map((t) => keep.get(t)); return k.length ? Math.min(...k) - 1e4 : c.tips.filter((t) => avoid.has(t)).length; };

    /* 경험 */
    const { list: all, removed } = analyzeExp(exp, catId), E = all.filter((e) => e.kind !== 'overall'), overall = all.find((e) => e.kind === 'overall');
    if (removed.length) notes.push('건강 효능으로 읽힐 수 있는 문장 ' + removed.length + '개는 뺐어요.');
    if (trial) E.forEach((e) => { e.s = e.s.replace(/(려고|위해|위해서|필요해서|떨어져서|다 써서|싶어서) 구매했어요\.$/, '$1 써 보게 됐어요.'); });
    const pos = E.filter((e) => e.kind === 'pos' || e.kind === 'neutral');
    const neg = E.filter((e) => e.kind === 'neg');
    const reasons = E.filter((e) => e.kind === 'reason');
    const context = E.filter((e) => e.kind === 'context');
    if (clean(exp.reason)) {
      const rs = ko.polite(exp.reason).text;
      reasons.unshift({ s: (trial ? rs.replace(/ 구매했어요$/, ' 써 보게 됐어요') : rs) + '.', kind: 'reason' });
    }
    const expYes = all.length > 0;

    /* 체크포인트 재료 */
    const formalHead = (h) => h;
    const points = [];
    const byCrit = new Map();
    pos.forEach((e) => { const k = e.crit ? e.crit.id : '_'; if (!byCrit.has(k)) byCrit.set(k, []); byCrit.get(k).push(e); });
    byCrit.forEach((arr, k) => {
      const crit = cat.crit.concat(C.crit).find((c) => c.id === k);
      const good = arr.some((e) => e.pol > 0);
      const joined = arr.map((e) => e.s).join(' ');
      const ph = crit && crit.pos.find((x) => x[0].test(joined));
      points.push({
        type: 'exp', crit: k, good, name: ph ? ph[2] : '사용감',
        head: mods.plain ? (ph ? ph[2] + '에 대해 느낀 점' : C.expNeutralHead) : ph ? (good ? ph[1] : ph[2] + ', ' + C.expNeutralHead) : good ? C.expHead : C.expNeutralHead,
        base: arr.map((e) => U(e.s)), more: crit ? pool(crit.tips) : pool(C.expTip),
      });
    });
    points.sort((a, b) => (b.good ? 1 : 0) - (a.good ? 1 : 0));
    if (mods.pros && points.length && points[0].good) points[0].head = '가장 먼저 꼽고 싶은 장점: ' + points[0].name;

    const feats = (p.features || []).map(clean).filter(Boolean).filter((f) => !(catId === 'supplement' && kb.MEDICAL.test(f)) && !kb.HYPE.test(f) && !off('feat') && !cut(f)).slice(0, 8);
    const facts = [];
    if (feats.length) {
      const base = [S_(one(C.featLead).k, { F: '' })];
      base[0].t = fixQuoteJosa(fill(base[0].k, { F: listJoin(feats.slice(0, 2)) }));
      const more = [];
      for (let i = 2; i < feats.length; i += 2) more.push({ k: null, t: fixQuoteJosa(fill(C.featMore[(i / 2 - 1) % 2], { F: listJoin(feats.slice(i, i + 2)) })) });
      facts.push({ type: 'feat', name: '상품 특징', head: one(C.featHead).t, headKey: 1, base, more: more.concat(pool(C.featTip)) });
    }
    const optBits = [];
    if (clean(p.option) && !off('option')) optBits.push({ k: null, t: trial ? '제공받은 옵션은 ' + quote(p.option) + '예요.' : '제가 고른 옵션은 ' + quote(p.option) + '예요.' });
    const bare = (x) => clean(x).replace(/[\s,/·]/g, '');
    if (clean(p.color) && !off('option') && !bare(p.option).includes(bare(p.color))) optBits.push({ k: null, t: '색상과 사이즈는 ' + quote(p.color) + '예요.' });
    if (clean(p.volume) && !off('option') && !/^1\s?(개|벌|세트|통|켤레|권)$/.test(clean(p.volume)) && !bare(p.option).includes(bare(p.volume))) optBits.push({ k: null, t: '용량과 수량은 ' + quote(p.volume) + '예요.' });
    const price = !trial && !off('price') && priceText(p);
    if (price) optBits.push({ k: null, t: '구매 당시 가격은 ' + price + '이었어요.' });
    optBits.forEach((b) => { b.t = fixQuoteJosa(b.t); });
    if (optBits.length) facts.push({ type: 'opt', name: '옵션·구성', head: one(trial ? C.optHeadTrial : C.optHead).t, base: optBits, more: (price ? pool(C.priceTip).slice(0, 1) : []).concat(pool(C.optTip)) });
    const lab = [];
    if (clean(p.origin) && !off('label')) lab.push({ k: null, t: '원산지는 ' + josa(clean(p.origin), '이에요') + '.' });
    if (clean(p.usage) && !off('label')) lab.push({ k: null, t: fixQuoteJosa('상품 안내에는 ' + quote(p.usage) + '라고 적혀 있어서 그대로 따라 하면 편해요.') });
    if (lab.length) facts.push({ type: 'label', name: lab.length > 1 ? '원산지·사용 안내' : clean(p.origin) ? '원산지' : '사용 안내', head: C.labelHead[lab.length > 1 ? 'both' : clean(p.origin) ? 'origin' : 'usage'], base: lab, more: pool(C.labelTip) });

    const negCrit = new Set(neg.map((e) => e.crit && e.crit.id).filter(Boolean));
    const guide = shuffle(cat.crit.filter((c) => !byCrit.has(c.id) && !negCrit.has(c.id) && !cut(c.check) && !cut(c.name) && allow(c.only, about) && pool(c.tips).length >= 2), r)
      .sort((a, b) => usedTips(a) - usedTips(b))
      .map((c) => { const tips = pool(c.tips); return { type: 'guide', crit: c.id, name: c.name, head: c.check, base: tips.slice(0, 1), more: tips.slice(1) }; });

    shuffle(C.guides, r).filter((c) => !cut(c.check) && pool(c.tips).length).sort((a, b) => usedTips(a) - usedTips(b))
      .forEach((c) => { const tips = pool(c.tips); guide.push({ type: 'guide', crit: c.id, name: c.name, head: c.check, base: tips.slice(0, 1), more: tips.slice(1) }); });

    const factFirst = mods.specific || mods.pro || tone === 'careful';
    let ordered = factFirst ? facts.concat(points, guide) : points.concat(facts, guide);
    if (mods.pros) ordered = points.filter((x) => x.good).concat(facts, points.filter((x) => !x.good), guide);
    let n = Math.max(3, Math.min(6, (+settings.points || mode.points) + (mods.cp || 0)));
    if (mode.id !== 'mini') n = Math.min(6, Math.max(n, Math.min(6, points.length + 1)));
    // 경험 항목은 반드시 들어가고, 상품 정보와 안내 항목이 최소 하나씩 섞이게 한다
    let picked = ordered.slice(0, n);
    const must = points.filter((x) => !picked.includes(x));
    must.forEach((m) => { for (let i = picked.length - 1; i >= 0; i--) if (picked[i].type !== 'exp') { picked.splice(i, 1, m); break; } });
    if (n >= 4 && !picked.some((x) => x.type === 'guide') && guide.length) { const i = picked.map((x) => x.type).lastIndexOf('label'); if (i >= 0) picked[i] = guide[0]; }
    const rest = ordered.filter((x) => !picked.includes(x));

    /* 도입 */
    const verb = catId === 'fashion' ? (GROUPS.H(about) ? '신고' : GROUPS.A(about) ? '쓰고' : '입고') : cat.verb;
    const tried = catId === 'fashion' && !GROUPS.W(about) ? (GROUPS.H(about) ? '신어 본' : '써 본') : cat.tried;
    const intro1 = [], intro2 = [], introMore = [];
    const times = trial || off('again') ? 0 : (p.orders || []).length; // 날짜가 다른 주문 수
    if (trial) intro1.push({ k: null, t: kb.TRIAL_OPEN, fixed: true });
    else if (times > 1 && mode.max <= 350) intro1.push({ k: null, t: josa(S, '은') + ' 다시 주문한 제품이에요.' });
    else intro1.push(one(C.openBuy));
    const needs = pool(cat.need);
    reasons.slice(0, 3).forEach((e) => intro1.push(U(e.s)));
    if (!reasons.length && mode.max > 350) intro1.push(needs.shift());
    const dt = off('date') ? '' : dateText(times > 1 ? p.orders[p.orders.length - 1] : p.orderDate);
    const situ = [];
    if (times > 1 && mode.max > 350) situ.push(one(times > 2 ? C.againMany : C.again));
    if (dt && !trial && mode.max > 350) situ.push({ k: null, t: times > 1 ? '가장 최근에는 ' + dt + '에 주문했어요.' : dt + '에 주문한 제품이에요.' });
    if (clean(exp.period)) situ.push({ k: null, t: '사용한 기간은 ' + clean(exp.period).replace(/(정도|동안)$/, '').trim() + ' 정도예요.' });
    if (clean(exp.place)) situ.push({ k: null, t: '주로 ' + clean(exp.place).replace(/(에서|에)$/, '') + '에서 ' + verb + ' 있어요.' });
    context.forEach((e) => situ.push(U(e.s)));
    const self = [], care = off('care') ? [] : (profile.care || []).map((k) => kb.CARES[k]).filter((c) => c && c[2][catId] !== undefined && allow(c[2][catId], about) && !cut(c[1])).slice(0, 2).map((c) => c[1]);
    if (kb.HOMES[profile.home] && !off('home') && (catId === 'food' || catId === 'living' || (catId === 'kids' && profile.home === 'kid'))) self.push(one(C.homeLine, { H: kb.HOMES[profile.home][1] }));
    if (care.length) self.push(one(C.careLine, { C: care.length > 1 ? josa(care[0], '과') + ' ' + care[1] : care[0] }));
    if (mode.max > 700) situ.push(...self); else introMore.push(...self);
    intro2.push(...situ);
    introMore.push(...needs);

    /* 아쉬운 점 · 참고사항 */
    const before = pool(cat.before);
    const cons = { head: '', base: [], more: [] };
    if (neg.length) {
      cons.head = one(C.consHead).t;
      cons.base = neg.map((e, i) => U(i ? e.s : e.s.replace(/^(다만|하지만|그런데|근데|그래도|단지|단)[,\s]+/, '')));
      const tips = [];
      neg.forEach((e) => { if (e.crit) { const t = pool(e.crit.tips).filter((x) => !tips.some((y) => y.k === x.k))[0]; if (t) tips.push(t); } });
      cons.more = [one(C.consTail)].concat(tips.slice(0, 2), before);
    } else {
      cons.head = one(C.beforeHead).t;
      cons.base = before.slice(0, 1);
      cons.more = before.slice(1);
    }
    if (mods.cons) { const k = Math.min(3, cons.more.length); cons.base = cons.base.concat(cons.more.splice(0, k)); }

    /* 총평 */
    const sum = { base: [], more: [] };
    const goodNames = points.filter((x) => x.good && x.crit !== '_').map((x) => x.name).slice(0, 2);
    const NEG_NAME = [[/포장/, '포장'], [/냄새/, '냄새'], [/향/, '향'], [/크기|사이즈|작|커|컸/, '크기'], [/뜨거|발열/, '발열'], [/먼지|보풀/, '먼지나 보풀'], [/무거|무겁/, '무게'], [/소음|소리|시끄/, '소음'], [/뽑|뚜껑|캡/, '여닫거나 꺼내는 부분'], [/무른|물러|상한|상했/, '받은 상태'], [/양이|수량|적/, '양']];
    const badNames = [...new Set(neg.map((e) => { const m = NEG_NAME.find((x) => x[0].test(e.s)); return m ? m[1] : e.crit ? e.crit.name : ''; }).filter(Boolean))].slice(0, 2);
    const andJoin = (a) => (a.length > 1 ? josa(a[0], '과') + ' ' + a[1] : a[0]);
    const was = (w) => (josa(w, '이').slice(-1) === '이' ? w + '이었' : w + '였');
    const overlap = goodNames.some((x) => badNames.includes(x));
    if (goodNames.length && badNames.length && !overlap) sum.base.push({ k: null, t: '정리하면 ' + josa(andJoin(goodNames), '은') + ' 만족스러웠고, ' + andJoin(badNames) + '만 가볍게 참고하시면 좋겠어요.' });
    else if (goodNames.length) sum.base.push({ k: null, t: '정리하면 ' + S + '에서 만족스러웠던 부분은 ' + was(andJoin(goodNames)) + '어요.' });
    else if (overall) sum.base.push(U('정리하면 ' + josa(S, '은') + ' ' + overall.s));
    else sum.base.push(one(C.sumNoExp));
    if (overall && goodNames.length) sum.base.push(U(overall.s));
    if (+exp.rating >= 1) sum.base.push({ k: null, t: +exp.rating === 5 ? '별점은 다섯 개를 모두 줬어요.' : '별점은 다섯 개 중 ' + ['', '한', '두', '세', '네'][+exp.rating] + ' 개를 줬어요.' });
    const rep = { yes: '다음에도 다시 구매할 생각이 있어요.', no: '재구매는 하지 않을 것 같아요.', unsure: '' }[exp.repurchase];
    if (rep) sum.base.push({ k: null, t: trial && exp.repurchase === 'yes' ? '필요할 때 직접 구매해서 쓸 생각도 있어요.' : trial && exp.repurchase === 'no' ? '직접 구매까지는 하지 않을 것 같아요.' : rep });
    // 추천하는 말은 만족했다고 고른 상품에만 쓴다
    const glad = !!overall && overall.pol > 0 && overall.s.includes('만족') && !mods.plain, down = (overall && overall.pol < 0) || (neg.length && !pos.length);
    const happy = glad ? pool(trial ? C.happy.slice(1) : C.happy) : [];
    if (glad && mode.max > 350) sum.base.push(happy.shift());
    sum.more = happy.concat(mods.plain || down ? [] : pool(cat.fit), pool(C.sumTail));

    const useCp = settings.checkpoints !== false;
    const compact = mode.max <= 350;

    /* 한 줄 리뷰 */
    if (mode.id === 'one') {
      const cand = [];
      pos.filter((e) => e.pol > 0).forEach((e) => cand.push(e.s));
      neg.forEach((e) => cand.push(e.s));
      if (goodNames[0]) cand.push(josa(goodNames[0].split('·')[0], '이') + ' 만족스러웠어요.');
      if (overall) cand.push(overall.s);
      cand.push(josa(rawType || S, '을') + ' 찾는 분께 도움이 되길 바라요.', '궁금한 분께 도움이 되길 바라요.');
      let line = cand.find((s) => len(s) <= 30) || Array.from(cand[cand.length - 1]).slice(0, 30).join('');
      if (tone === 'calm' || mods.pro) { const f = ko.formal(line); if (len(f) <= 30) line = f; }
      const body = [line, trial ? kb.TRIAL_CLOSE : null, kb.CLOSING].filter(Boolean).join('\n\n');
      return pack(body, line);
    }

    /* 조립 */
    const seen = (x) => usedText.has(x.t);
    const mark = (x) => { usedText.add(x.t); if (x.k) usedKeys.add(x.k); };
    const dedupe = (arr) => arr.filter((x) => { if (!x || seen(x)) return false; mark(x); return true; });
    const secs = {
      intro1: dedupe(intro1), intro2: dedupe(intro2), introMore,
      pts: picked.map((q) => mkPoint(q)), cons: { head: cons.head, base: dedupe(cons.base), more: cons.more }, sum: { base: dedupe(sum.base), more: sum.more },
    };
    function mkPoint(q) {
      // 짧은 글에서는 팁 가운데 가장 짧은 문장 하나만 쓴다
      if (compact && q.type === 'guide') { const all = q.base.concat(q.more).filter((x) => !seen(x)).sort((a, b) => len(a.t) - len(b.t)); return { type: q.type, name: q.name, head: q.head, s: dedupe(all.slice(0, 1)), more: all.slice(1) }; }
      return { type: q.type, name: q.name, head: q.head, s: dedupe(compact ? q.base.slice(0, 1) : q.base.slice(0, 5)), more: (compact ? [] : q.base.slice(5)).concat(q.more) };
    }

    const formalOn = tone === 'calm' || mods.pro;
    const out = (x) => (formalOn && !x.fixed ? ko.formal(x.t) : x.t);
    const para = (arr) => arr.map(out).join(' ');
    const headOut = (h) => (formalOn ? ko.formal(h) : h);
    function build() {
      const cp = secs.pts.map((q) => {
        if (compact) return (useCp ? '✅ ' : '') + q.name + ': ' + para(q.s);
        return useCp ? '✅ ' + headOut(q.head) + '\n' + para(q.s) : para(q.s);
      }).join(compact ? '\n' : '\n\n');
      const consText = secs.cons.base.length ? (compact ? '' : headOut(secs.cons.head) + '\n') + para(secs.cons.base) : '';
      // 한 문장짜리 문단이 따로 떨어지지 않게 앞 문단에 붙인다
      const lone = secs.intro2.length === 1;
      const blocks = [para(lone ? secs.intro1.concat(secs.intro2) : secs.intro1), lone ? '' : para(secs.intro2), cp, consText, para(secs.sum.base), trial ? kb.TRIAL_CLOSE : '', kb.CLOSING].filter(Boolean);
      const body = blocks.join('\n\n');
      return { body, n: len(body), cp: len(cp), ratio: len(cp) / Math.max(1, len(body) - len(kb.CLOSING) - (trial ? len(kb.TRIAL_CLOSE) : 0)) };
    }

    const spread = mode.max - mode.min;
    let target = mode.min + spread * (mods.specific ? 0.8 : mods.shorter ? 0.3 : 0.5);
    let cur = build();

    /* 넘치면 줄이기: 안내 항목 → 정보 항목 → 총평 → 경험 순서 */
    const dropped = [];
    while (cur.n > mode.max) {
      const iG = lastIndex(secs.pts, (q) => q.type === 'guide'), iF = lastIndex(secs.pts, (q) => q.type !== 'exp');
      const minPts = 3;
      if (secs.pts.length > minPts && iG >= 0) secs.pts.splice(iG, 1);
      else if (secs.pts.length > minPts && iF >= 0) secs.pts.splice(iF, 1);
      else if (secs.cons.base.length > 1) { const x = secs.cons.base.pop(); if (x.user) dropped.push(x.t); }
      else if (secs.sum.base.length > 1) secs.sum.base.pop();
      else if (secs.intro2.length) { const x = secs.intro2.pop(); if (x.user) dropped.push(x.t); }
      else {
        const q = secs.pts.slice().sort((a, b) => b.s.length - a.s.length)[0];
        const g = compact && secs.pts.filter((x) => x.type === 'guide' && x.s.length === 1 && len(x.s[0].t) > len(x.head) + 1).sort((a, b) => len(b.s[0].t) - len(a.s[0].t))[0];
        if (g) g.s = [{ k: null, t: g.head + '.' }]; // 짧은 글이 넘치면 팁을 한마디로 줄인다
        else if (q && q.s.length > 1) { const x = q.s.pop(); if (x.user) dropped.push(x.t); }
        else if (secs.pts.length > 1) { const x = secs.pts.pop(); x.s.forEach((y) => y.user && dropped.push(y.t)); }
        else if (secs.intro1.length > 1) secs.intro1.pop();
        else break;
      }
      cur = build();
    }
    if (dropped.length) notes.push('분량 때문에 빠진 경험 문장이 ' + dropped.length + '개 있어요. 더 긴 분량을 고르면 모두 들어가요.');

    /* 모자라면 채우기: 체크포인트 60% / 줄글 40%를 따라가며 한 문장씩 */
    let guard = 0;
    while (cur.n < target && guard++ < 200) {
      const wantCp = cur.ratio < 0.6;
      const cpC = secs.pts.filter((q) => q.s.length < (compact ? 2 : mode.max > 1500 ? 6 : 5) && q.more.length).sort((a, b) => a.s.length - b.s.length || (a.type === 'guide') - (b.type === 'guide'));
      const prC = [];
      if (secs.introMore.length && secs.intro1.length < (mode.max > 1500 ? 7 : 4)) prC.push({ s: secs.intro1, more: secs.introMore, w: secs.intro1.length + secs.intro2.length * 0.6 });
      if (secs.cons.more.length && secs.cons.base.length < (mode.max > 1500 ? 8 : 6)) prC.push({ s: secs.cons.base, more: secs.cons.more, w: secs.cons.base.length + (mods.cons ? -1 : 0) });
      if (secs.sum.more.length && secs.sum.base.length < (mode.max > 1500 ? 7 : 5)) prC.push({ s: secs.sum.base, more: secs.sum.more, w: secs.sum.base.length + 0.5 });
      prC.sort((a, b) => a.w - b.w);
      const tgt = wantCp ? cpC[0] || prC[0] : prC[0] || cpC[0];
      if (!tgt) {
        const nx = rest.shift();
        if (nx && secs.pts.length < 6) { secs.pts.push(mkPoint(nx)); const t = build(); if (t.n > mode.max) { secs.pts.pop(); break; } cur = t; continue; }
        break;
      }
      const x = tgt.more.shift();
      if (!x || seen(x)) continue;
      tgt.s.push(x);
      const t = build();
      if (t.n > mode.max) { tgt.s.pop(); continue; }
      mark(x); cur = t;
    }
    if (cur.n < mode.min) notes.push('확인된 정보가 적어서 ' + cur.n.toLocaleString() + '자까지만 썼어요. 경험이나 상품 특징을 더하면 늘어나요.');

    return pack(cur.body, null, cur);

    function pack(body, line, info) {
      return {
        body, titles: titles(), category: catId, mode: mode.id, min: mode.min, max: mode.max,
        count: len(body), ratio: info ? info.ratio : 0, points: info ? secs.pts.length : 0,
        notes, hasExp: expYes, keys: [...usedKeys], line: line || '',
      };
    }

    function titles() {
      const s12 = shortName(p, 12), tt = rawType || s12, a = [];
      const g1 = points.filter((x) => x.good && x.crit !== '_').map((x) => x.name.split('·')[0]);
      if (expYes) {
        pos.filter((e) => e.pol > 0).forEach((e) => {
          let line = e.s.replace(/\.$/, '');
          if (/^(그리고|또|또한|근데|그래도|다만)\s/.test(line) || /^[가-힣]+도 /.test(line)) return;
          const tail = line.match(/(?:서|고) ([가-힣]+[이가] .{4,})$/);
          if (len(tt + ', ' + line) > 30 && tail) line = tail[1];
          if (len(tt + ', ' + line) <= 30) a.push(tt + ', ' + line);
        });
        if (!mods.plain && g1[0]) a.push(s12 + ', ' + josa(g1[0], '이') + ' 만족스러웠어요');
        if (overall && overall.pol >= 0 && len(tt + ', ' + overall.s) <= 31) a.push(tt + ', ' + overall.s.replace(/\.$/, ''));
        if (g1.length && badNames.length) a.push(tt + ' 좋았던 점과 참고할 점');
        a.push(s12 + ' 직접 ' + tried + ' 후기', tt + ' ' + tried + ' 뒤 정리한 후기', s12 + ' 솔직 후기');
      } else {
        const how = { food: '맛있게 즐기는', books: '즐겁게 보는', supplement: '꾸준히 챙기는', fashion: GROUPS.W(about) ? '예쁘게 입는' : '예쁘게 쓰는', beauty: '산뜻하게 쓰는' }[catId] || '알차게 쓰는';
        a.push(tt + ' ' + how + ' 팁', s12 + ' 옵션과 특징 소개', tt + ' 고민하는 분께 남기는 후기', s12 + ' 주문 후기', tt + ' 찾는 분께 드리는 작은 팁');
      }
      if (times > 1) a.splice(expYes ? 1 : 0, 0, tt + ' 다시 주문한 후기');
      if (trial) a.unshift(tt + ' 체험단 ' + (expYes ? '사용 후기' : '제품 정리'));
      const okT = [...new Set(a.map(clean))].filter((t) => len(t) <= 30 && len(t) >= 5 && !kb.HYPE.test(t) && !cut(t));
      const top = okT.slice(0, expYes ? 2 : 1), others = shuffle(okT.slice(top.length), r);
      const res = top.concat(others).slice(0, 3);
      const spare = ['알아 두면 좋은 팁 모음', '옵션과 특징 소개', '도움이 되길 바라며 남긴 후기'];
      while (res.length < 3) res.push(spare[res.length]);
      return res;
    }
  }
  function lastIndex(arr, fn) { for (let i = arr.length - 1; i >= 0; i--) if (fn(arr[i])) return i; return -1; }
  /* 따옴표로 끝나는 말 뒤의 조사를 받침에 맞춘다 */
  function fixQuoteJosa(t) {
    return t.replace(/"([^"]+)"(예요|로|라고|도|를)/g, (_, q, j) => {
      const key = { 예요: '이에요', 로: '으로', 라고: '이라고', 를: '을' }[j];
      return '"' + q + '"' + (key ? josa(q, key).slice(q.length) : j);
    });
  }

  /* ---------- 원클릭 재작성 ---------- */
  const REWRITES = {
    natural: '더 자연스럽게', pro: '더 전문적으로', shorter: '조금 더 짧게', specific: '구체적으로 작성',
    plain: '광고 느낌 줄이기', pros: '장점 강조', cons: '단점 보완', cp: '체크포인트 늘리기',
  };
  function applyRewrite(mods, key, settings, hasPos) {
    const m = Object.assign({}, mods);
    let msg = '';
    if (key === 'natural') { delete m.pro; delete m.tone; delete m.plain; m.tone = 'friendly'; msg = '문장 표현을 바꿔 다시 썼어요.'; }
    if (key === 'pro') { m.pro = true; delete m.tone; msg = '정보를 앞에 두고 격식 있는 말투로 바꿨어요.'; }
    if (key === 'shorter') {
      const cur = m.length || settings.length || 'detail';
      const i = ORDER.indexOf(cur === 'custom' ? 'normal' : cur);
      if (i <= 0) return { mods: m, msg: '이미 가장 짧은 분량이에요. 한 줄 리뷰는 분량 설정에서 고를 수 있어요.', same: true };
      m.length = ORDER[i - 1]; msg = MODES[m.length].name + '(' + MODES[m.length].hint + ')로 줄였어요.';
    }
    if (key === 'specific') { m.specific = true; msg = '옵션, 가격, 표기 사항을 앞으로 옮기고 내용을 더 채웠어요.'; }
    if (key === 'plain') { m.plain = true; msg = '권하는 말을 빼고 제목과 소제목을 담담하게 바꿨어요.'; }
    if (key === 'pros') {
      if (!hasPos) return { mods: m, msg: '직접 느낀 장점이 있어야 강조할 수 있어요. 좋았던 점을 한 줄 적어 주세요.', same: true };
      m.pros = true; msg = '직접 느낀 장점을 맨 앞으로 옮겼어요.';
    }
    if (key === 'cons') { m.cons = true; msg = '참고할 점과 활용 팁을 늘렸어요.'; }
    if (key === 'cp') {
      const base = +settings.points || modeOf(Object.assign({}, settings, m.length ? { length: m.length } : null)).points;
      if (base + (m.cp || 0) >= 6) return { mods: m, msg: '체크포인트는 6개까지 넣을 수 있어요.', same: true };
      m.cp = (m.cp || 0) + 1; msg = '체크포인트를 하나 늘렸어요.';
    }
    return { mods: m, msg };
  }

  /* ---------- 자체 점검 ---------- */
  function splitSent(body) {
    return body.split(/\n+/).filter((l) => l && !/^✅/.test(l)).join(' ').split(/(?<=[.!?♡])\s+/).map((s) => s.trim()).filter((s) => len(s) > 4);
  }
  const bigrams = (s) => { const t = s.replace(/[\s.,!?"'()]/g, ''); const o = new Set(); for (let i = 0; i < t.length - 1; i++) o.add(t.slice(i, i + 2)); return o; };
  function similar(a, b) { const x = bigrams(a), y = bigrams(b); if (!x.size || !y.size) return 0; let n = 0; x.forEach((v) => y.has(v) && n++); return n / (x.size + y.size - n); }

  function evaluate(input) {
    const p = input.product, exp = input.exp || {}, body = String(input.body || ''), title = String(input.title || '');
    const settings = input.settings || {};
    const mode = input.mode ? Object.assign({ id: input.mode }, input.mode === 'custom' ? modeOf(settings) : MODES[input.mode]) : modeOf(settings);
    const trial = exp.mode === 'trial', catId = classify(p), n = len(body), oneLine = mode.id === 'one';
    const core = body.replace(kb.CLOSING, '').replace(kb.TRIAL_CLOSE, '').replace(kb.TRIAL_OPEN, '').trim();
    const sents = splitSent(core);
    const items = [];
    const add = (id, label, max, ratio, note) => items.push({ id, label, max, got: Math.round(max * Math.max(0, Math.min(1, ratio)) * 10) / 10, ok: ratio >= 0.95, note });

    const blob = clean([p.name, p.brand, p.type, p.option, p.color, p.volume, p.price, priceText(p), (p.features || []).join(' '), p.origin, p.usage, p.orderDate, dateText(p.orderDate), (p.orders || []).join(' '), exp.text, exp.period, exp.place, exp.reason, exp.rating].join(' ')).replace(/(\d),(?=\d{3})/g, '$1');
    const known = new Set((blob.match(/\d+(?:\.\d+)?/g) || []).map(Number));
    const odd = [...new Set((core.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) || []).filter((x) => !known.has(Number(x))))];
    add('fact', '사실성', 12, odd.length ? Math.max(0, 0.6 - odd.length * 0.2) : 1, odd.length ? '입력한 정보에 없는 숫자가 있어요: ' + odd.slice(0, 4).join(', ') : '본문의 숫자가 모두 입력한 정보와 맞아요.');

    const es = ko.sentences(exp.text);
    const hit = es.filter((s) => { const w = (s.match(/[가-힣A-Za-z0-9]{2,}/g) || []).map((x) => x.slice(0, 2)); return w.length && w.filter((x) => core.includes(x)).length / w.length >= 0.6; }).length;
    add('exp', '실제 경험 반영', 12, es.length ? hit / Math.min(es.length, oneLine ? 1 : es.length) : 0, es.length ? '입력한 경험 ' + es.length + '개 중 ' + hit + '개가 들어 있어요.' : '직접 써 본 내용이 아직 없어요. 맞는 말을 하나만 눌러도 점수가 올라가요.');

    const politeN = sents.filter((s) => /(요|니다|죠|까)(?:\([^)]*\))?[.!?~♡)"”]*$/.test(s)).length;
    add('tone', '자연스러운 존댓말', 8, sents.length ? politeN / sents.length + 0.05 : 0, politeN === sents.length ? '문장 끝이 모두 존댓말이에요.' : '존댓말로 끝나지 않는 문장이 ' + (sents.length - politeN) + '개 있어요.');

    const factHits = [p.option, p.volume, p.color, p.origin, p.usage, priceText(p), dateText(p.orderDate), exp.period, exp.place].concat(p.features || []).map(clean).filter(Boolean).filter((f) => core.includes(f)).length + hit;
    add('concrete', '구체성', 8, oneLine ? 1 : factHits / (n < 700 ? 2 : 4), oneLine ? '한 줄 리뷰는 구체성을 따로 보지 않아요.' : '옵션, 특징, 경험 같은 구체적인 내용이 ' + factHits + '가지 있어요.');

    const useful = (core.match(/(팁|방법|두면|편해요|편해져요|좋아요|참고)/g) || []).length;
    add('useful', '정보 유용성', 6, oneLine ? 1 : useful / (n < 700 ? 1 : 3), useful ? '읽는 분께 도움이 되는 팁이 들어 있어요.' : '활용 팁을 더하면 좋아요.');

    const cps = (body.match(/^✅/gm) || []).length;
    const paras = core.split(/\n{1,}/).filter(Boolean);
    const longP = paras.filter((x) => len(x) > 340).length;
    const cpOk = settings.checkpoints === false || oneLine || (cps >= 3 && cps <= 6);
    add('read', '가독성', 6, (cpOk ? 0.6 : 0.2) + (longP ? 0.1 : 0.4), !cpOk ? '✅ 체크포인트가 ' + cps + '개예요. 3~6개가 읽기 좋아요.' : longP ? '긴 문단이 ' + longP + '개 있어요. 나누면 읽기 편해요.' : settings.checkpoints === false || oneLine ? '문단 길이가 알맞아요.' : '✅ 체크포인트 ' + cps + '개, 문단 길이가 알맞아요.');

    let dup = 0;
    for (let i = 0; i < sents.length; i++) for (let j = i + 1; j < sents.length; j++) if (similar(sents[i], sents[j]) > 0.7) dup++;
    add('dup', '문장 중복 없음', 8, dup ? 0.5 - dup * 0.15 : 1, dup ? '거의 같은 문장이 ' + dup + '쌍 있어요.' : '반복되는 문장이 없어요.');

    const specIn = (p.features || []).some((f) => clean(f) && core.includes(clean(f)));
    const marked = /(상품 소개|상품 안내|상품 설명|상품 페이지|표기|안내돼|적혀)/.test(core);
    const priceBad = priceText(p) && core.includes(priceText(p)) && !/구매 당시 가격/.test(core);
    add('spec', '사양과 경험 구분', 6, (specIn && !marked ? 0.2 : 1) - (priceBad ? 0.5 : 0), specIn && !marked ? '상품 설명에서 가져온 내용이라는 표시가 필요해요.' : priceBad ? '가격은 "구매 당시 가격"으로 적어 주세요.' : '상품 설명과 직접 경험이 구분돼 있어요.');

    const hype = (core + ' ' + title).match(new RegExp(kb.HYPE.source, 'g')) || [];
    const med = catId === 'supplement' ? core.match(new RegExp(kb.MEDICAL.source, 'g')) || [] : [];
    const medBad = med.filter((m) => !/치료하는 약이 아니/.test(core) || !/^(치료|질병)$/.test(m));
    add('hype', '과장·효능 표현 없음', 8, hype.length || medBad.length ? 0.4 - (hype.length + medBad.length) * 0.1 : 1, hype.length ? '과장으로 읽힐 수 있어요: ' + hype.slice(0, 3).join(', ') : medBad.length ? '효능을 단정하는 말로 읽힐 수 있어요: ' + medBad.slice(0, 3).join(', ') : '과장된 표현이 없어요.');

    const tl = len(title);
    add('title', '제목 30자 이내', 4, tl && tl <= 30 ? 1 : 0, tl ? '제목이 ' + tl + '자예요.' : '제목이 비어 있어요.');
    add('closing', '고정 마무리 문구', 6, body.trimEnd().endsWith(kb.CLOSING) ? 1 : 0, body.trimEnd().endsWith(kb.CLOSING) ? '마지막 문장에 그대로 들어 있어요.' : '마지막 문장이 정해진 문구와 달라요.');
    const hasOpen = body.includes(kb.TRIAL_OPEN), hasClose = body.includes(kb.TRIAL_CLOSE);
    const tr = trial ? ((oneLine || hasOpen ? 0.5 : 0) + (hasClose ? 0.5 : 0)) : /체험단|무상으로 제공/.test(body) ? 0 : 1;
    add('trial', '체험단 고지', 6, tr, trial ? (tr === 1 ? '무상 제공 사실을 밝혔어요.' : '체험단 고지 문구가 빠졌어요.') : tr ? '일반 구매라 체험단 문구가 없어요.' : '일반 구매인데 체험단 문구가 들어 있어요.');
    const ln = oneLine ? len(core) : n;
    const inR = ln >= mode.min && ln <= mode.max;
    add('length', '분량', 6, inR ? 1 : Math.max(0, 0.8 - Math.min(Math.abs(ln - mode.min), Math.abs(ln - mode.max)) / mode.min), ln.toLocaleString() + '자예요. 목표는 ' + rangeText(mode) + '예요.');
    const bal = /(아쉬|아쉽|참고|단점|팁|알아 두|이렇게 하면)/.test(core);
    add('balance', '참고할 점과 팁', 4, oneLine || bal ? 1 : 0, bal || oneLine ? '참고할 점이나 팁이 함께 있어요.' : '참고할 점이나 팁을 더해 주세요.');

    return { score: Math.round(items.reduce((a, x) => a + x.got, 0)), items };
  }

  /* ---------- 고정 문구 보정(AI 결과, 직접 수정 후 복사 전에 사용) ---------- */
  function enforce(body, exp) {
    const trial = exp && exp.mode === 'trial';
    let b = String(body || '').replace(/\r/g, '').split(kb.CLOSING).join('').split(kb.TRIAL_CLOSE).join('').trim();
    b = b.split('\n').filter((l) => !/도움이 돼요.{0,3}\s*꼭 한/.test(l)).join('\n').trim();
    // AI가 후기에 어울리지 않는 안내 말을 쓰면 그 문장만 뺀다
    b = b.split('\n').map((l) => (kb.DRY.test(l) ? l.split(/(?<=[.!?])\s+/).filter((x) => !kb.DRY.test(x)).join(' ') : l)).join('\n').trim();
    if (trial) { if (!b.includes(kb.TRIAL_OPEN)) b = kb.TRIAL_OPEN + ' ' + b; } else b = b.split(kb.TRIAL_OPEN).join('').trim();
    return [b.replace(/\n{3,}/g, '\n\n'), trial ? kb.TRIAL_CLOSE : null, kb.CLOSING].filter(Boolean).join('\n\n');
  }

  /* ---------- 직접 고친 글은 새로 쓰지 않고 그 자리에서 넣고 뺀다 ---------- */
  const tidyText = (b) => b.replace(/[ \t]{2,}/g, ' ').replace(/ +\n/g, '\n').replace(/\n +/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  function takeOut(body, s) {
    const plain = clean(s).replace(/\.$/, '');
    let b = body; [plain, ko.formal(plain)].forEach((x) => { b = b.split(x + '.').join('').split('\n' + x + '\n').join('\n'); });
    return tidyText(b);
  }
  function putIn(body, s, formal) {
    const line = clean(s).replace(/\.$/, ''), t = (formal ? ko.formal(line) : line) + '.';
    if (body.includes(t)) return body;
    const parts = body.split('\n\n'), i = parts.findIndex((x) => x.startsWith('✅')), at = i > 0 ? i - 1 : 0;
    if (parts[at] === kb.CLOSING || i === 0) parts.splice(0, 0, t); else parts[at] += ' ' + t;
    return parts.join('\n\n');
  }

  RM.engine = { ORDER, takeOut, putIn, wordRe, MODES, TONES, REWRITES, modeOf, rangeText, classify, detectType, shortName, analyzeExp, hasExp, generate, applyRewrite, evaluate, enforce, priceText, dateText, clean, similar, splitSent };
})(typeof window !== 'undefined' ? window : globalThis);
