/* 붙여넣기·CSV·JSON·캡처 글자를 상품 정보로 바꾸기 */
(function (g) {
  'use strict';
  const RM = (g.RM = g.RM || {});
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  const FIELDS = [
    ['name', '상품명'], ['brand', '브랜드'], ['type', '제품 종류'], ['option', '선택 옵션'], ['color', '색상·사이즈'], ['volume', '용량·수량'],
    ['price', '구매 당시 가격'], ['features', '주요 기능·특징'], ['origin', '원산지'], ['usage', '사용법·주의사항'],
  ];
  const HEAD = {
    name: /^(상품명|제품명|품명|이름|name|product ?name|title)$/i, brand: /^(브랜드|brand|제조사)$/i, type: /^(제품 ?종류|종류|분류|type)$/i, option: /^(옵션|선택 ?옵션|구매 ?옵션|option)$/i,
    color: /^(색상|컬러|사이즈|색상.?사이즈|color|size)$/i, volume: /^(용량|수량|중량|용량.?수량|volume|quantity|qty)$/i, price: /^(가격|구매 ?가격|결제 ?금액|판매 ?가격|판매가|금액|구매 당시 가격|price)$/i,
    features: /^(특징|주요 ?특징|기능|주요 ?기능|설명|features?)$/i, origin: /^(원산지|제조국|origin)$/i, usage: /^(사용법|주의사항|사용법.?주의사항|보관방법|보관 ?방법|섭취방법|usage)$/i,
    orderDate: /^(주문일|구매일|주문일자|주문 ?날짜|구매 ?날짜|날짜|order ?date|date)$/i, url: /^(url|링크|상품 ?url|상품 ?링크|link)$/i, path: /^(카테고리|category)$/i,
  };
  const keyOf = (h) => Object.keys(HEAD).find((k) => HEAD[k].test(clean(h)));

  function toDate(v) {
    const m = String(v || '').match(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/);
    return m ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : '';
  }
  function safeUrl(u) { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } }
  function normalize(o) {
    const feats = Array.isArray(o.features) ? o.features : String(o.features || '').split(/\n|[;·•|]|,\s(?=[가-힣])/);
    const cut = (s, n) => Array.from(clean(s)).slice(0, n).join('');
    const p = {
      name: cut(o.name || o.productName || o.title, 200), brand: cut(o.brand, 60), type: cut(o.type, 40), option: cut(o.option, 160), color: cut(o.color, 80), volume: cut(o.volume, 80),
      price: String(o.price == null ? '' : o.price).replace(/[^\d]/g, '').slice(0, 9), features: feats.map((f) => cut(f, 80)).filter((f) => f.length > 1).slice(0, 8), origin: cut(o.origin, 80), usage: cut(o.usage, 160),
      orders: [...new Set((Array.isArray(o.orders) ? o.orders : []).map(toDate).filter(Boolean))].sort().slice(-30), // 주문일이 확실한 주문만
      orderDate: toDate(o.orderDate || o.date), url: safeUrl(o.url), path: cut(o.path, 160),
    };
    if (!p.option) { const m = p.name.match(/^(.{4,}?),\s+(.+)$/); if (m) { p.name = m[1]; p.option = m[2]; } }
    return p;
  }

  function parseCsv(text) {
    const delim = (text.split('\n')[0].match(/\t/g) || []).length ? '\t' : ',';
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch !== '\r') cell += ch;
    }
    row.push(cell); rows.push(row);
    const data = rows.filter((r) => r.some((c) => clean(c)));
    if (data.length < 2) return null;
    const keys = data[0].map((h) => keyOf(h.replace(/^\ufeff/, '')));
    if (!keys.includes('name')) return null;
    return data.slice(1).map((r) => { const o = {}; keys.forEach((k, i) => { if (k) o[k] = r[i]; }); return normalize(o); }).filter((p) => p.name.length > 1);
  }

  const NOISE = /^(배송|도착|주문 ?상세|주문번호|장바구니|교환|반품|취소|리뷰|상세보기|문의|판매자|로켓|무료배송|재구매|구매확정|구매 ?후기|내일|오늘|모레|별점|작성|삭제|수정|더보기|홈|검색|카테고리|마이쿠팡|찜|공유|쿠폰|와우|적립|카드|바로구매|옵션 ?선택|상품평|상품문의|품절|최근|이전|다음|전체|결제|합계|총 |상품 ?정보|필수 ?표기|함께 ?비교|\(?[\d,]+\)?$|[\d:%.,\s★☆()\-/]+$|[<>|=_~^*#\\]+)/;
  const priceIn = (l) => { const m = l.match(/(\d{1,3}(?:[,.]\d{3})+|\d{4,7})\s*원/); return m ? m[1].replace(/[,.]/g, '') : ''; };
  const VOL = /\d+(?:\.\d+)?\s?(?:kg|g|mg|ml|l|리터|매|개입|개|정|캡슐|포|팩|입|롤|켤레|권|병|봉|박스|세트|장|구|인분)(?![가-힣a-z])/gi;

  const yes = /^(Y|예|있음|O)$/i;
  function featText(k, v) { k = k.replace(/\s*여부$/, ''); return yes.test(v) || v.split(' ').every((w) => k.includes(w)) ? k : v.includes(k) ? v : k + ' ' + v; }

  /* 캡처 글자나 상품 페이지 글자 → 10개 항목 */
  function parseCapture(text) {
    const ls = String(text || '').split('\n').map((l) => clean(l.replace(/[|｜]/g, ' ').replace(/^[\s*＊•·▪●◦※\-–—]+/, '')
      // 글자 인식이 "원"을 숫자로 잘못 읽은 경우: 15,9008 → 15,900원
      .replace(/(\d{1,3}[,.]\d{3})\d(?=\s|$)/g, '$1원'))).filter((l) => l.length > 1);
    const o = { features: [] };
    const used = new Set();
    ls.forEach((l, i) => {
      const m = l.match(/^([^:：]{1,16})\s*[:：]\s*(.{1,120})$/);
      if (!m) return;
      const k = keyOf(m[1]) || (/(원산지|제조국)/.test(m[1]) ? 'origin' : /(중량|용량|수량)/.test(m[1]) ? 'volume' : /(보관|주의|사용|섭취)/.test(m[1]) ? 'usage' : /(색상|사이즈)/.test(m[1]) ? 'color' : /(옵션|구성)/.test(m[1]) ? 'option' : '');
      if (/(참조|상품번호|배송|카드|적립|쿠폰|소비기한|유통기한)/.test(l)) { used.add(i); return; }
      used.add(i);
      if (yes.test(m[2])) o.features.push(featText(m[1], m[2]));
      else if (k === 'features') o.features.push(m[2]);
      else if (k) { if (!o[k]) o[k] = m[2]; }
      else if (m[2].length < 60) o.features.push(featText(m[1], m[2]));
    });
    let priceLine = ls.length;
    ls.forEach((l, i) => { const v = priceIn(l); if (v && !/당\s*[\d,]+\s*원/.test(l.replace(/\(.*?\)/g, '')) && !/(배송|이상|적립|캐시|쿠폰)/.test(l)) { if (!o.price || +v < +o.price) o.price = v; priceLine = Math.min(priceLine, i); used.add(i); } });
    if (!o.name) {
      let bi = -1;
      const score = (l) => (l.match(/[가-힣]/g) || []).length + Math.min(l.length, 60) * 0.2;
      ls.forEach((l, i) => { if (used.has(i) || i > priceLine + 1 || NOISE.test(l) || (l.match(/[가-힣]/g) || []).length < 4) return; if (bi < 0 || score(l) > score(ls[bi])) bi = i; });
      if (bi < 0) ls.forEach((l, i) => { if (!used.has(i) && !NOISE.test(l) && (l.match(/[가-힣A-Za-z]/g) || []).length >= 4 && (bi < 0 || l.length > ls[bi].length)) bi = i; });
      if (bi >= 0) {
        o.name = ls[bi]; used.add(bi);
        const nx = ls[bi + 1];
        if (nx && !used.has(bi + 1) && bi + 1 < priceLine && !NOISE.test(nx) && ls[bi].length >= 14 && nx.length <= 40 && !/(브랜드|평가|리뷰|옵션)/.test(nx)) { o.name += ' ' + nx; used.add(bi + 1); }
      }
    }
    ls.forEach((l, i) => {
      if (used.has(i)) return;
      if (!o.brand && /브랜드/.test(l)) { o.brand = clean(l.replace(/브랜드\s*(샵|관|스토어)?|바로가기|[>›]/g, '')); return; }
      if (!o.usage && /(보관|주의|섭취|직사광선|사용하지)/.test(l) && l.length < 100) { o.usage = l; return; }
      if (!o.origin && /(국내산|원산지|제조국|수입산|Made in)/i.test(l) && l.length < 40) { o.origin = clean(l.replace(/원산지|제조국|[:：]/g, '')); return; }
      if (o.features.length < 6 && i > priceLine && !NOISE.test(l) && l.length >= 4 && l.length <= 40 && (l.match(/[가-힣]/g) || []).length / l.length > 0.5) o.features.push(l);
    });
    if (/%/.test(o.volume || '')) o.volume = '';
    if (!o.volume) { const v = (o.option || '').match(VOL) || (o.name || '').match(VOL); if (v) o.volume = [...new Set(v.map(clean))].slice(0, 3).join(' '); }
    const p = normalize(o);
    p.type = p.type || RM.engine.detectType(p);
    return p;
  }

  /* 붙여 넣은 글자 → 상품 여러 개 */
  function parseText(text) {
    const t = String(text || '').trim();
    if (!t) return { items: [], how: '' };
    if (/^[[{]/.test(t)) {
      try {
        const j = JSON.parse(t), arr = Array.isArray(j) ? j : j.items || j.products || [j];
        return { items: arr.map(normalize).filter((p) => p.name.length > 1), how: 'JSON' };
      } catch (e) { return { items: [], how: 'JSON', error: 'JSON 형식이 끝까지 복사되지 않은 것 같아요. 다시 복사해서 붙여 넣어 주세요.' }; }
    }
    const csv = parseCsv(t);
    if (csv && csv.length) return { items: csv, how: '표' };
    const ls = t.split('\n').map(clean).filter(Boolean);
    const priced = ls.filter((l) => priceIn(l)).length;
    const ordered = ls.filter((l) => priceIn(l) && /원\s*[·ㆍ∙,/x×]?\s*\d+\s*개/.test(l)).length;
    // 주문목록 복사: 날짜 → 상품명 → "12,900 원 · 1 개"가 반복
    if (ordered >= 1 || (priced >= 1 && ls.some((l) => /20\d{2}\s*\.\s*\d{1,2}\s*\.\s*\d{1,2}\s*주문/.test(l)))) {
      const items = []; let date = '', last = '', sure = false;
      ls.forEach((l) => {
        const d = toDate(l);
        if (d && l.length < 30) { date = d; last = ''; sure = /주문/.test(l); return; }
        const pr = priceIn(l);
        if (pr && l.length < 40) { if (last) { const q = l.match(/(\d+)\s*개/); const p = normalize({ name: last, price: pr, orderDate: date, orders: sure ? [date] : [] }); if (q && +q[1] > 1) p.option = (p.option ? p.option + ', ' : '') + q[1] + '개 주문'; items.push(p); last = ''; } return; }
        if (!NOISE.test(l) && l.length >= 5 && (l.match(/[가-힣A-Za-z]/g) || []).length >= 4) last = l;
      });
      if (items.length) return { items, how: '주문목록' };
    }
    if (ls.length >= 2 && !priced && ls.every((l) => l.length >= 5 && !/^[^:：]{2,16}\s*[:：]/.test(l) && !NOISE.test(l))) return { items: ls.map((l) => normalize({ name: l })), how: '상품명 목록' };
    const one = parseCapture(t);
    return { items: one.name ? [one] : [], how: '상품 정보' };
  }

  /* 주문목록이나 리뷰 작성 목록 캡처 한 장 → 상품 여러 개.
     글자 인식은 낱말 사이를 멋대로 띄우므로 상태와 버튼 글자는 빈칸을 뺀 모양으로 찾는다. */
  const DEAD = /^(취소|반품|환불|회수)(완료|접수|요청|진행|처리)/, COMING = /^(배송(중|준비|지시|시작|예정)|상품준비|결제완료|주문접수|출고)/, ARRIVED = /^(배송완료|구매확정|수령완료|교환완료)/;
  const WRITE = /^(리뷰|상품평|구매후기)(작성하기|작성|쓰기|남기기)[>›]?$/;
  const SHOT_NOISE = /^(주문목록|주문내역|주문상세|주문번호|장바구니|교환|반품|배송조회|배송지|배송중|주문취소|취소|리뷰|작성한|작성가능|작성기한|작성하|판매자|문의|재구매|바로구매|무료배송|무료반품|로켓(배송|프레시|와우|직구)?$|최근\d|전체$|필터|검색|홈$|카테고리$|마이쿠팡|찜|문앞|최대[\d,]+|[\d,]+원적립|적립|\d{1,2}:\d{2}|\d{1,2}\/\d{1,2}|\d{1,2}월\d{1,2}일|\d+일남음|삭제|더보기|구매한상품|도착)/;
  const squash = (l) => l.replace(/\s+/g, '');
  const words = (l) => (l.match(/[가-힣A-Za-z]/g) || []).length;
  // "12,900원 · 1개". 글자 인식이 "1개"를 "17}"처럼 읽기도 해서 "원" 뒤는 짧기만 하면 받고, 개수는 "개"가 보일 때만 믿는다
  function priceQty(l) {
    const t = squash(l), m = t.match(/^[^\d가-힣A-Za-z]{0,2}(\d{1,3}(?:[,.]\d{3})+|\d{1,7})원(.{0,7})$/) || t.match(/^[^\d가-힣A-Za-z]{0,2}(\d{1,3}(?:[,.]\d{3})+)\d?([^\d가-힣]{0,3}\d{1,2}개.{0,2})$/);
    return m ? { price: m[1].replace(/[,.]/g, ''), qty: +((m[2].match(/(\d{1,2})개/) || [])[1] || 1) } : null;
  }
  function parseShot(text) {
    const ls = String(text || '').split('\n').map((l) => clean(l.replace(/[|｜]/g, ' ').replace(/^[\s*＊•·▪●◦※\-–—_=~"'`.,:;()[\]{}<>]+/, ''))).filter((l) => l.length > 1);
    const flat = ls.map(squash), dated = (t) => /20\d{2}[.\-/년]\d{1,2}[.\-/월]\d{1,2}.{0,3}주문/.test(t);
    const marks = flat.filter((t) => dated(t) || DEAD.test(t) || ARRIVED.test(t) || WRITE.test(t)).length;
    if (!marks || !(ls.some(priceQty) || flat.some((t) => WRITE.test(t)))) return { list: false, items: [], coming: 0, dead: 0 };
    const out = { list: true, items: [], coming: 0, dead: 0 }; let date = '', state = '', buf = [], cut = false; const toWrite = flat.some((t) => WRITE.test(t)) && !flat.some(dated);
    const put = (price, qty) => {
      const name = clean(buf.join(' ')).replace(/(^|[\s,])S(?=(kg|g|ml)(?![A-Za-z]))/g, '$15').replace(/^([a-z]|[^가-힣A-Za-z0-9])\s+/, ''); buf = []; cut = false;
      if (words(name) < 3) return;
      if (state === 'dead') { out.dead++; return; }
      if (state === 'coming') { out.coming++; return; }
      const p = normalize({ name, price, orderDate: date, orders: date ? [date] : [] });
      if (qty > 1) p.option = (p.option ? p.option + ', ' : '') + qty + '개 주문';
      p.shot = true; out.items.push(p);
    };
    ls.forEach((l, i) => {
      const t = flat[i], pq = priceQty(l);
      if (dated(t)) { date = toDate(t); state = ''; buf = []; return; }
      if (DEAD.test(t) || COMING.test(t) || ARRIVED.test(t)) { state = DEAD.test(t) ? 'dead' : COMING.test(t) ? 'coming' : 'done'; buf = []; return; }
      if (pq) { if (buf.length) put(pq.price, pq.qty); return; }
      if (WRITE.test(t)) { if (buf.length) put('', 1); return; }
      if (SHOT_NOISE.test(t)) { if (!buf.length) return; if (/^장바구니/.test(t)) put('', 1); else if (/^(교환|배송조회|주문상세)/.test(t)) buf = []; else cut = toWrite; return; }
      if (cut && words(l) >= 3) put('', 1); // 버튼 글자를 못 읽어도 배송일 다음 글은 다른 상품이다
      if (words(l) >= 2 || (buf.length && /\d/.test(l))) { buf.push(l); buf = buf.slice(-3); }
    });
    if (cut && buf.length) put('', 1);
    return out;
  }
  /* 겹쳐 찍은 캡처나 지난주에 찍은 캡처의 같은 상품인지. 용량과 개수가 다르면 다른 상품으로 본다 */
  function near(a, b) {
    const full = (p) => (p.name + ' ' + String(p.option || '').replace(/,?\s*\d+개 주문$/, '')).toLowerCase(), key = (t) => t.replace(/[^가-힣a-z0-9]/g, '');
    const x = full(a), y = full(b); let k = key(x), m = key(y); if (!k || !m) return false; if (k === m) return true;
    if (/(…|\.\.\.?)\s*$/.test(x) || /(…|\.\.\.?)\s*$/.test(y)) { const n = Math.min(k.length, m.length); if (n < 8) return false; k = k.slice(0, n); m = m.slice(0, n); if (k === m) return true; }
    const only = (t, re) => (t.match(re) || []).join();
    if (only(k, /\d+/g) !== only(m, /\d+/g) || only(k, /[a-z]+/g) !== only(m, /[a-z]+/g) || only(x, COLOR) !== only(y, COLOR)) return false;
    return Math.min(k.length, m.length) >= 8 && typos(k, m) <= (Math.min(k.length, m.length) >= 20 ? 2 : 1);
  }
  const COLOR = /블랙|화이트|네이비|그레이|블루|핑크|레드|옐로우?|그린|브라운|베이지|퍼플|민트|아이보리|카키|오렌지|실버|골드|차콜|검정|흰색|회색|파랑|빨강|노랑|초록|분홍|보라|갈색|스몰|미디엄|라지|소형|중형|대형/g;
  function typos(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const nx = [i]; for (let j = 1; j <= b.length; j++) nx[j] = Math.min(row[j] + 1, nx[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = nx; }
    return row[b.length];
  }
  /* 같은 캡처를 두 번 읽은 결과를 합친다. 숫자가 서로 다르게 읽혔는데 어느 쪽이 맞는지 알 수 없으면 그 말은 뺀다(틀린 용량이 후기에 들어가지 않게) */
  const UNIT = /^\d+(\.\d+)?(kg|g|mg|ml|l|cm|mm|m|w|v|gb|tb|인치|리터|매|매입|개입|개|정|캡슐|포|팩|입|롤|켤레|권|병|봉|박스|세트|장|구|인분|피스|호|단|종|회|p|in1)$/i;
  function trust(t) {
    if (UNIT.test(t)) return 4; if (/^[가-힣]+$/.test(t)) return 3; if (/^[가-힣A-Za-z]+$/.test(t)) return /[가-힣]/.test(t) && /[A-Za-z]/.test(t) ? 1 : 2;
    if (/^\d+$/.test(t)) return 1; return /^[가-힣A-Za-z0-9.%+\-/()×x&]+$/.test(t) ? 2 : 0;
  }
  const bits = (p) => (p.name + (p.option ? ', ' + p.option.replace(/,?\s*\d+개 주문$/, '') : '')).split(/(,?\s+)/);
  function blend(p, q) {
    const a = bits(p), b = q ? bits(q) : [], pair = a.length === b.length; let odd = !pair; const out = [];
    a.forEach((t, i) => {
      if (i % 2) { out.push(t); return; }
      const u = pair ? b[i] : t; let pick = t;
      if (t !== u) { const x = trust(t), y = trust(u); if (Math.max(x, y) < 4) odd = true; pick = y > x ? u : t; if (/\d/.test(t + u) && (x === y || Math.max(x, y) < 2)) pick = ''; } else if (trust(t) === 0) { odd = true; if (/\d/.test(t)) pick = ''; }
      if (/\d/.test(pick) && !pair && !UNIT.test(pick) && i) { odd = true; pick = ''; }
      out.push(pick);
    });
    const c = normalize(Object.assign({}, p, { name: clean(out.join('')).replace(/(,\s*)+(?=,|$)/g, '').replace(/\s+,/g, ',').replace(/^,\s*/, ''), option: '' })), n = (String(p.option).match(/\d+개 주문$/) || q && String(q.option).match(/\d+개 주문$/) || [])[0];
    if (n) c.option = (c.option ? c.option + ', ' : '') + n;
    if (q && !c.price) c.price = q.price; else if (q && q.price && q.price !== c.price) { c.price = ''; odd = true; }
    c.shot = true; if (odd) c.odd = true; return c;
  }
  const alike = (p, q) => { const f = (x) => (x.name + String(x.option || '').replace(/,?\s*\d+개 주문$/, '')).replace(/[^가-힣A-Za-z0-9]/g, ''), a = f(p), b = f(q); return typos(a, b) <= Math.max(a.length, b.length) * 0.35 && (!p.price || !q.price || p.price === q.price); };
  /* 이미 목록에 있는 상품인지. 주문일과 금액이 같으면 글자를 조금 다르게 읽었어도 같은 상품으로 본다 */
  function same(p, x) {
    if (near(p, x)) return true; if (!p.orderDate || !p.price || p.price !== x.price || !(p.orderDate === x.orderDate || (x.orders || []).includes(p.orderDate))) return false;
    return p.odd || x.odd || x.seen ? alike(p, x) : false;
  }
  function twice(a, b) {
    if (!a.list || !b.list) return a.list ? a : b.list ? b : a;
    const left = b.items.slice(), items = a.items.map((p) => { const i = left.findIndex((q) => alike(p, q)); return blend(p, i < 0 ? null : left.splice(i, 1)[0]); });
    return { list: true, items: items.concat(left.map((q) => blend(q, null))), coming: Math.max(a.coming, b.coming), dead: Math.max(a.dead, b.dead) };
  }

  /* 캡처 여러 장: 목록은 상품마다 나누고, 상품 화면 캡처는 따로 돌려준다 */
  function parseShots(texts, again) {
    const r = { items: [], singles: [], coming: 0, dead: 0 };
    texts.forEach((t, i) => {
      const o = again ? twice(parseShot(t), parseShot(again[i])) : parseShot(t); r.coming += o.coming; r.dead += o.dead;
      if (o.list) o.items.forEach((p) => { const old = r.items.find((x) => near(x, p) && (!x.orderDate || !p.orderDate || x.orderDate === p.orderDate)); if (old) { if (old.odd && !p.odd) { old.name = p.name; old.option = p.option; delete old.odd; } if (!old.price) old.price = p.price; if (!old.orderDate) { old.orderDate = p.orderDate; old.orders = p.orders; } } else r.items.push(p); });
      else r.singles.push({ i, item: parseCapture(t) });
    });
    return r;
  }

  function mergeProducts(list) {
    const o = { features: [] };
    list.forEach((p) => { Object.keys(p).forEach((k) => { if (k === 'orders') return; if (k === 'features') { p.features.forEach((f) => { if (!o.features.includes(f) && o.features.length < 8) o.features.push(f); }); } else if (p[k] && (!o[k] || (k === 'name' && p[k].length > o[k].length && o[k].length < 8))) o[k] = p[k]; }); });
    return normalize(o);
  }

  RM.importer = { FIELDS, normalize, parseText, parseCapture, parseShot, twice, parseShots, near, same, mergeProducts, toDate };
})(typeof window !== 'undefined' ? window : globalThis);
