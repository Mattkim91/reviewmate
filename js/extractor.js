/* 쿠팡 화면에서 실행되는 추출기.
   앱은 이 함수를 글자로 바꿔 북마클릿과 콘솔 스크립트로 내보낸다. 그래서 함수 밖의 것은 쓰지 않는다.
   사용자가 직접 연 화면에 보이는 내용만 읽고, 쿠팡이 막으면 우회하지 않고 멈춘다. */
(function (g) {
  'use strict';
  const RM = (g.RM = g.RM || {});

  function reviewmateExtractor(APP_URL, APP_ORIGIN, PHONE) {
    var STORE = 'reviewmate.items';
    var onCoupang = /(^|\.)coupang\.com$/.test(location.hostname);
    if (!onCoupang && location.origin !== APP_ORIGIN) { alert('쿠팡 주문목록, 리뷰 목록, 상품 페이지에서 눌러 주세요.'); return; }
    var old = document.getElementById('reviewmate-panel'); if (old) old.remove();

    var clean = function (s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); };
    var pid = function (u) { var m = String(u || '').match(/(?:products\/|productId[=:"'\s]+)(\d{5,})/); return m ? m[1] : ''; };
    var ymd = function (v) {
      if (!v) return '';
      if (typeof v === 'number' || /^\d{12,13}$/.test(v)) { var d = new Date(+v); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
      var m = String(v).match(/(20\d{2})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/);
      return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : '';
    };
    var won = function (s) { var m = clean(s).match(/(\d{1,3}(?:,\d{3})+|\d{3,})\s*원/); return m ? m[1].replace(/,/g, '') : ''; };
    var items = []; try { items = JSON.parse(sessionStorage.getItem(STORE) || '[]'); } catch (e) { items = []; }

    function splitName(full) {
      var t = clean(full), i = t.search(/,\s/);
      return i > 3 ? { name: t.slice(0, i), option: t.slice(i + 1).trim() } : { name: t, option: '' };
    }
    function vid(u) { var m = String(u || '').match(/vendorItemId=(\d+)/); return m ? m[1] : ''; }
    function core(t) { return clean(t).replace(/,?\s*\d+개 주문$/, ''); } // 주문 수량은 옵션 비교에서 뺀다
    function add(o, isPage) {
      o.name = clean(o.name); if (o.name.length < 3) return;
      if (!o.option) { var s = splitName(o.name); if (s.option) { o.name = s.name; o.option = s.option; } }
      var id = pid(o.url) || o.productId || '', v = vid(o.url);
      // 옵션 번호가 같으면 같은 상품이다. 번호가 없을 때만 상품 번호와 이름, 옵션으로 찾는다.
      var hit = v ? items.filter(function (x) { return vid(x.url) === v; })[0] || null : null;
      if (!hit && isPage && id) hit = items.filter(function (x) { return pid(x.url) === id && !(v && vid(x.url)); })[0] || null;
      else if (!hit) items.forEach(function (x) {
        if (v && vid(x.url)) return;
        if (id && pid(x.url) ? pid(x.url) === id && (!o.option || !x.option || core(x.option) === core(o.option)) : x.name === o.name && (!o.option || core(x.option) === core(o.option))) hit = hit || x;
      });
      if (hit && pid(o.url) && !pid(hit.url)) hit.url = o.url;
      if (!hit) { hit = { name: o.name }; items.push(hit); }
      var days = (hit.orders || []).concat(o.orders || []).filter(function (d, i, a) { return d && a.indexOf(d) === i; });
      if (days.length) hit.orders = days;
      Object.keys(o).forEach(function (k) { var v = o[k]; if (k === 'orders' || v == null || v === '' || (Array.isArray(v) && !v.length)) return; if (!hit[k] || (Array.isArray(v) && v.length > (hit[k] || []).length)) hit[k] = v; });
      return hit;
    }

    /* 1) 화면에 함께 실려 온 자료(JSON)에서 찾기 */
    function walk(o, ctx, depth, sure) {
      if (!o || typeof o !== 'object' || depth > 14) return;
      if (Array.isArray(o)) { o.forEach(function (x) { walk(x, ctx, depth + 1, sure); }); return; }
      if (o.allCanceled === true) return;
      var date = ymd(o.orderedAt || o.orderDate || o.orderedDate || o.paidAt) || ctx, ordered = ymd(o.orderedAt || o.orderedDate) || sure || ''; // ordered: 결제일이 아닌 주문일
      var name = o.productName || o.vendorItemPackageName || o.vendorItemName || o.itemName;
      if (typeof name === 'string' && name.length > 3 && (o.productId || o.vendorItemId || o.unitPrice || o.quantity)) {
        var full = clean(o.vendorItemName || o.itemName || ''), base = clean(o.productName || name), opt = '';
        if (full && full !== base) opt = full.indexOf(base) === 0 ? full.slice(base.length).replace(/^[,\s]+/, '') : full.length < 60 ? full : '';
        var q = +o.quantity || 0, gone = (+o.cancelQuantity || 0) + (+o.returnReceiptQuantity || 0);
        // 다른 페이지의 자료가 남아 있을 수 있어서, 지금 화면에 보이고 취소되지 않은 상품만 담는다
        if (!(q && gone >= q) && shown(base) && !dead[o.vendorItemId]) add({
          name: base, option: opt + (q > 1 ? (opt ? ', ' : '') + q + '개 주문' : ''), orderDate: date, orders: [ordered],
          price: String(o.discountedUnitPrice || o.combinedUnitPrice || o.unitPrice || o.salePrice || '').replace(/[^\d]/g, ''),
          url: o.productId ? 'https://www.coupang.com/vp/products/' + o.productId + (o.vendorItemId ? '?vendorItemId=' + o.vendorItemId : '') : '',
        });
      }
      Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object' && !/cancel|receipt/i.test(k)) walk(o[k], date, depth + 1, ordered); });
    }

    /* 2) 화면 글자에서 찾기 */
    var NOISE = /^(20\d{2}\s*[.\-\/년]|\d{1,2}\/\d{1,2}|배송|도착|주문|장바구니|교환|반품|취소|리뷰|상세|문의|판매자|로켓|무료|재구매|구매|확정|완료|내일|오늘|별점|작성|삭제|수정|더보기|\d+\s*(원|개|건|%)|[\d.,\s원개·()%\-]+$)/;
    function lines(el) { return (el.innerText || el.textContent || '').split('\n').map(clean).filter(Boolean); }
    function best(ls) { var b = ''; ls.forEach(function (l) { if (!NOISE.test(l) && !won(l) && letters(l) > letters(b) && l.length < 200) b = l; }); return b; }
    function letters(s) { return (s.match(/[가-힣A-Za-z]/g) || []).length; }
    function dateNear(el) { for (var n = el, i = 0; n && i < 18; n = n.parentElement, i++) { var m = (n.innerText || n.textContent || '').match(i < 9 ? /20\d{2}\s*[.\-\/]\s*\d{1,2}\s*[.\-\/]\s*\d{1,2}(?!\d|\.?\s*(배송|도착|출고))/ : /20\d{2}\s*[.\-\/]\s*\d{1,2}\s*[.\-\/]\s*\d{1,2}\s*주문/); if (m) return ymd(m[0]); } return ''; }
    /* "2026. 12. 8 주문"처럼 주문일이라고 적힌 날짜만. 여러 주문이 한 묶음에 보이면 어느 것인지 알 수 없어 넘긴다 */
    function orderedOn(el) {
      for (var n = el, i = 0; n && i < 18; n = n.parentElement, i++) { var m = (n.innerText || n.textContent || '').match(/20\d{2}\s*[.\-\/]\s*\d{1,2}\s*[.\-\/]\s*\d{1,2}\.?\s*주문/g); if (m) return m.length === 1 ? ymd(m[0]) : ''; }
      return '';
    }
    function box(el, need) { for (var n = el, i = 0; n && i < 7; n = n.parentElement, i++) { var t = n.innerText || n.textContent || ''; if (need(n, t) && t.length < 700) return n; } return null; }
    /* 상품 묶음은 "취소완료", "배송중"처럼 상태로 시작한다. gone: 취소·반품, coming: 아직 오는 중, got: 받음 */
    function stage(el) {
      for (var n = el, i = 0; n && i < 11; n = n.parentElement, i++) {
        var t = clean(n.innerText || n.textContent).slice(0, 26);
        if (/^(취소|반품|환불|회수)\s*(완료|접수|요청|진행|처리)/.test(t)) return 'gone';
        if (/^(배송\s*완료|구매\s*확정|교환\s*(완료|접수|진행))/.test(t)) return 'got';
        if (/^(배송\s*(중|준비|지시)|상품\s*준비|결제\s*완료|주문\s*접수)/.test(t) || /^(오늘|내일|모레|\d{1,2}\/\d{1,2}|\d{1,2}월)[^가-힣]*.{0,12}도착\s*예정/.test(t)) return 'coming';
      }
      return '';
    }
    function canceled(el) { return stage(el) === 'gone'; }
    /* 아직 받지 않은 상품은 후기를 쓸 수 없으니 표시해 둔다. 한 번이라도 받은 상품은 표시하지 않는다 */
    function mark(x, stages) {
      if (!stages.length) return;
      if (stages.some(function (s) { return s !== 'coming'; })) x.got = 1;
      if (x.got) delete x.coming; else x.coming = 1;
    }
    var LINKS = 'a[href*="/products/"], a[href*="productId="], a[href*="vendorItemId="]';
    function links() { return Array.prototype.filter.call(document.querySelectorAll(LINKS), function (a) { return !a.closest('#reviewmate-panel') && !a.closest('header, footer, nav, aside'); }); }
    var dead = {}, squash = function (s) { return String(s || '').replace(/\s+/g, ''); }, pageText = squash(document.body.innerText || document.body.textContent);
    function shown(name) { return pageText.indexOf(squash(name).slice(0, 16)) >= 0; }
    function scanLinks() {
      var all = links(), withText = all.filter(function (a) { return best(lines(a)); });
      // 이름이 적힌 링크를 먼저 읽고, 그림뿐인 링크는 아직 못 찾은 상품일 때만 그림 설명으로 읽는다
      withText.concat(all.filter(function (a) { return withText.indexOf(a) < 0; })).forEach(function (a, i) {
        var v = vid(a.href), img = a.querySelector('img'), nm = i < withText.length ? best(lines(a)) : (img && clean(img.alt)) || '';
        if (nm.length < 4 || (i >= withText.length && v && items.some(function (x) { return vid(x.url) === v; })) || canceled(a)) return;
        var b = box(a, function (n, t) { return /\d\s*원/.test(t); }), bt = b ? clean(b.innerText || b.textContent) : '', q = +((bt.match(/원\s*[·•]?\s*(\d+)\s*개/) || [])[1] || 0);
        var s = splitName(nm); if (q > 1) s.option += (s.option ? ', ' : '') + q + '개 주문';
        add({ name: s.name, option: s.option, url: pid(a.href) ? a.href : v ? 'https://mc.coupang.com/ssr/sdp/link?vendorItemId=' + v : a.href, price: won(bt), orderDate: dateNear(a), orders: [orderedOn(a)] });
      });
    }
    /* 휴대폰 화면처럼 상품에 링크가 없을 때: 상품 사진 둘레의 글자로 찾는다. 주문일과 "12,900원 · 1개"가 함께 있는 것만 담아 광고와 추천 상품을 거른다 */
    function scanThumbs() {
      document.querySelectorAll('img, [style*="background-image"]').forEach(function (im) {
        if (im.closest('#reviewmate-panel, header, footer, nav, aside')) return;
        var QTY = /원\s*[^\d가-힣]{0,3}\s*(\d+)\s*개/, b = box(im, function (n, t) { return QTY.test(clean(t)) && best(t.split('\n').map(clean)).length > 3; }); if (!b) return;
        var day = '', st = stage(b), t = clean(b.innerText || b.textContent), q = +(t.match(QTY) || [])[1] || 0; if (st === 'gone') return;
        for (var n = b, i = 0; n && i < 8 && !day; n = n.parentElement, i++) { var m = (n.innerText || n.textContent || '').match(/20\d{2}\s*[.\-\/년]\s*\d{1,2}\s*[.\-\/월]\s*\d{1,2}\s*[.일]?\s*주문/g); if (m) { if (m.length > 1) return; day = ymd(m[0]); } }
        if (!day) return;
        var s = splitName(best(lines(b))); if (q > 1) s.option += (s.option ? ', ' : '') + q + '개 주문';
        var x = add({ name: s.name, option: s.option, price: won(t), orderDate: day, orders: [day] }); if (x) mark(x, [st]);
      });
    }
    function scanReview() {
      document.querySelectorAll('a, button').forEach(function (b) {
        if (!/리뷰\s*(작성|쓰기|남기기)/.test(clean(b.textContent)) || b.closest('#reviewmate-panel') || canceled(b)) return;
        var c = box(b, function (n, t) { return best(t.split('\n').map(clean)).length > 5; });
        if (!c) return;
        var li = b.closest('li'), html = (li && li.contains(c) ? li : c).outerHTML, num = function (re) { return (html.match(re) || [])[1] || ''; };
        var id = num(/[-"'\s]product_?id["'\s:=]+(\d{5,})/i) || pid(html), v = num(/[-"'\s]vendor_?item_?id["'\s:=]+(\d{5,})/i);
        add({ name: best(lines(c)), url: id ? 'https://www.coupang.com/vp/products/' + id + (v ? '?vendorItemId=' + v : '') : '', orderDate: dateNear(c), price: '' });
      });
    }

    /* 3) 상품 상세 페이지 한 장 읽기 */
    function detail(doc, url) {
      var o = { url: String(url).split('#')[0], features: [] }, ld = null, crumbs = [];
      doc.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
        try { var j = JSON.parse(s.textContent); if (j['@type'] === 'Product') ld = j; if (j['@type'] === 'BreadcrumbList') crumbs = (j.itemListElement || []).map(function (x) { return x.name; }).slice(1); } catch (e) { /* 형식이 다르면 건너뜀 */ }
      });
      var h1 = doc.querySelector('h1');
      o.name = clean((ld && ld.name) || (h1 && h1.textContent) || '');
      if (!o.name) return null;
      // 상품 페이지의 가격은 지금 판매가라서 담지 않는다. 구매 당시 가격은 주문목록에서만 받는다.
      if (ld && ld.brand) o.brand = clean(ld.brand.name || ld.brand);
      o.path = crumbs.join(' > ');
      var pairs = [], skip = /(참조|해당사항 없음|상품번호|품목|제품명|품질보증|소비자상담|A\/S|배송|인증|크기$|제조년월|제조연월|소비기한|유통기한|고객|문의|상품가|판매자|\d원)/;
      var lis = doc.querySelectorAll('.product-description li');
      Array.prototype.forEach.call(lis.length ? lis : doc.querySelectorAll('li'), function (li) {
        var t = clean(li.textContent), m = t.match(/^([^:]{1,18}):\s*(.{1,80})$/);
        if (m && !li.querySelector('li') && !li.closest('#reviewmate-panel, header, footer, nav')) pairs.push([m[1], m[2]]);
      });
      doc.querySelectorAll('table:not(.prod-delivery-return-policy-table) tr').forEach(function (tr) {
        var c = Array.prototype.map.call(tr.children, function (x) { return clean(x.textContent); });
        for (var i = 0; i + 1 < c.length; i += 2) if (c[i].length < 30 && c[i + 1].length < 120) pairs.push([c[i], c[i + 1]]);
      });
      // "개별 포장 여부: Y" → 개별 포장, "맛: 고소한 맛" → 고소한 맛
      var yes = /^(Y|예|있음|O)$/i, unit = /\d\s*(ml|l|g|kg|mg|리터|그램|정|매|cm|mm)/i;
      var ft = function (k, v) { k = k.replace(/\s*여부$/, ''); return yes.test(v) || v.split(' ').every(function (w) { return k.indexOf(w) >= 0; }) ? k : v.indexOf(k) >= 0 ? v : k + ' ' + v; };
      var seen = {};
      pairs.forEach(function (p) {
        var k = p[0], v = p[1]; if (skip.test(k + ' ' + v) || seen[k] || !v) return; seen[k] = 1;
        if (yes.test(v)) { if (o.features.length < 8) o.features.push(ft(k, v)); }
        else if (/(원산지|제조국)/.test(k)) o.origin = o.origin || v;
        else if (/(색상|컬러|사이즈|치수)/.test(k)) o.color = o.color ? o.color + ' / ' + v : v;
        else if (/(중량|용량|수량|개수|입수)/.test(k)) o.volume = !o.volume || (unit.test(v) && !unit.test(o.volume)) ? v : o.volume;
        else if (/(주의|사용법|사용방법|섭취|보관|취급)/.test(k)) o.usage = o.usage ? o.usage : (/(보관)/.test(k) ? '보관: ' : '') + v;
        else if (/브랜드/.test(k)) o.brand = o.brand || v;
        else if (o.features.length < 8 && v.length < 60) o.features.push(ft(k, v));
      });
      var op = doc.querySelector('.option-picker-container'); if (op) { var ot = clean(op.innerText || op.textContent).replace(/^[^:]{1,20}:\s*/, ''); if (ot.length < 60) o.option = ot; }
      return o;
    }

    var isDetail = /\/v[pm]\/products\/\d+/.test(location.pathname) || document.querySelector('[data-reviewmate-detail]');
    if (isDetail) { var d0 = detail(document, location.href); if (d0) add(d0, true); }
    else {
      var alive = {}; links().forEach(function (a) { var v = vid(a.href); if (v) { if (canceled(a)) dead[v] = 1; else alive[v] = 1; } });
      Object.keys(alive).forEach(function (v) { delete dead[v]; });
      document.querySelectorAll('script#__NEXT_DATA__, script[type="application/json"]').forEach(function (s) { try { walk(JSON.parse(s.textContent), '', 0); } catch (e) { /* 건너뜀 */ } });
      scanLinks(); scanReview(); if (!links().length) scanThumbs();
      var ls = links().map(function (a) { return { v: vid(a.href), p: pid(a.href), t: squash(a.innerText || a.textContent), s: stage(a) }; });
      items.forEach(function (x) {
        var v = vid(x.url), p = pid(x.url), near = v ? ls.filter(function (l) { return l.v === v; }) : [];
        if (!near.length) near = ls.filter(function (l) { return (!v || !l.v) && (p && l.p ? l.p === p : l.t.indexOf(squash(x.name)) === 0); });
        mark(x, near.map(function (l) { return l.s; }));
      });
    }
    save();
    function save() { try { sessionStorage.setItem(STORE, JSON.stringify(items)); } catch (e) { /* 저장 못 해도 계속 */ } }
    function json() { return JSON.stringify({ app: 'reviewmate', version: 2, auto: 1, items: items }, null, 1); }

    /* 작은 안내 창 */
    var P = document.createElement('div'); P.id = 'reviewmate-panel';
    P.style.cssText = 'position:fixed;z-index:2147483647;right:12px;bottom:12px;width:min(340px,calc(100vw - 24px));max-height:70vh;overflow:auto;background:#fff;color:#1b1f24;border-radius:16px;box-shadow:0 8px 40px rgba(0,0,0,.28);padding:18px;font:15px/1.5 -apple-system,"Malgun Gothic",sans-serif;text-align:left';
    function el(tag, text, css, fn) { var e = document.createElement(tag); if (text) e.textContent = text; if (css) e.style.cssText = css; if (fn) e.addEventListener('click', fn); return e; }
    var BTN = 'display:block;width:100%;margin-top:8px;padding:12px;border:0;border-radius:10px;font:600 15px/1.3 inherit;font-family:inherit;cursor:pointer;';
    var title = el('div', '', 'font-weight:700;font-size:17px'), list = el('div', '', 'margin:8px 0;font-size:14px;color:#4b5563'), msg = el('div', '', 'margin-top:8px;font-size:14px;color:#0b6b4f');
    function draw() {
      var wait = items.filter(function (x) { return x.coming; }).length, n = items.length - wait;
      title.textContent = '상품 ' + n + '개를 모았어요';
      go.textContent = PHONE ? n + '개 보내고 초안 쓰기' : '리뷰메이트로 보내기'; go.style.display = PHONE && !n ? 'none' : 'block';
      list.textContent = '';
      items.filter(function (x) { return !x.coming; }).slice(-6).forEach(function (x) { list.appendChild(el('div', x.name + ((x.features || []).length ? ' (상세 있음)' : ''), 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis')); });
      if (wait) list.appendChild(el('div', '아직 오는 중인 ' + wait + '개는 받은 뒤에 넣어요.', 'margin-top:6px;color:#6b7280'));
      if (!items.length) list.textContent = '이 화면에서는 상품을 찾지 못했어요. 주문목록이나 상품 페이지가 다 열린 뒤에 다시 눌러 주세요.';
    }
    function copy() {
      var ta = document.createElement('textarea'); ta.value = json(); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, ta.value.length);
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (!ok && navigator.clipboard) navigator.clipboard.writeText(json()).catch(function () { if (/^복사했어요/.test(msg.textContent)) msg.textContent = '복사하지 못했어요. 버튼을 한 번 더 눌러 주세요.'; });
      msg.textContent = '복사했어요. 리뷰메이트에서 "담은 상품 넣기"를 누르거나 붙여 넣어 주세요.';
    }
    function send() {
      copy();
      if (!/^https?:/.test(APP_URL)) return;
      var w = window.open(APP_URL + '#take', 'reviewmate');
      if (!w) { msg.textContent = '새 창이 막혔어요. 복사는 됐으니 리뷰메이트에 붙여 넣어 주세요.'; return; }
      // 번호를 붙여 두 번 도착해도 앱이 한 번만 받게 한다. 앱이 이미 열려 있어 준비 신호가 없으면 먼저 보낸다.
      var id = Date.now() + '-' + Math.random().toString(36).slice(2), tries = 0;
      var post = function () { w.postMessage({ type: 'reviewmate:items', items: items, id: id, auto: 1 }, APP_ORIGIN); };
      var timer = setInterval(function () { if (w.closed || ++tries > 10) clearInterval(timer); else post(); }, 1500);
      window.addEventListener('message', function on(e) {
        if (e.origin !== APP_ORIGIN || !e.data) return;
        if (e.data.type === 'reviewmate:ready') post();
        if (e.data.type === 'reviewmate:done' && (!e.data.id || e.data.id === id)) { clearInterval(timer); window.removeEventListener('message', on); msg.textContent = '리뷰메이트로 보냈어요.'; }
      });
    }
    /* PC에서만 */
    async function readDetails() {
      var todo = items.filter(function (x) { return x.url && !(x.features || []).length; }).slice(0, 20), done = 0;
      if (!todo.length) { msg.textContent = '더 읽을 상세정보가 없어요.'; return; }
      for (var i = 0; i < todo.length; i++) {
        msg.textContent = '상세정보 읽는 중 ' + (i + 1) + ' / ' + todo.length;
        try {
          var r = await fetch(todo[i].url, { credentials: 'include' });
          if (!r.ok) throw new Error('blocked');
          var o = detail(new DOMParser().parseFromString(await r.text(), 'text/html'), todo[i].url);
          if (!o) throw new Error('empty');
          var keep = todo[i]; ['brand', 'path', 'origin', 'usage', 'volume', 'color'].forEach(function (k) { if (!keep[k] && o[k]) keep[k] = o[k]; });
          keep.features = o.features; done++; save(); draw();
        } catch (e) {
          msg.textContent = (done ? done + '개는 읽었어요. ' : '') + '쿠팡이 한꺼번에 읽는 것을 막고 있어요. 필요한 상품 페이지를 직접 열고 이 버튼을 다시 누르면 상세정보가 이 목록에 더해져요.';
          return;
        }
        await new Promise(function (ok) { setTimeout(ok, 1500); });
      }
      msg.textContent = '상세정보 ' + done + '개를 읽었어요.';
    }
    /* PC에서만 끝 */
    P.appendChild(title); P.appendChild(list);
    var go = el('button', '', BTN + 'background:#0b6b4f;color:#fff', send); P.appendChild(go);
    /* PC에서만 */
    if (!isDetail) P.appendChild(el('button', '상세정보 포함 추출', BTN + 'background:#e8f2ee;color:#0b6b4f', readDetails));
    /* PC에서만 끝 */
    P.appendChild(el('button', '복사만 하기', BTN + 'background:#eef0f2;color:#1b1f24', copy));
    P.appendChild(msg);
    var foot = el('div', '', 'display:flex;gap:16px;margin-top:12px;font-size:14px');
    foot.appendChild(el('a', '목록 비우기', 'color:#6b7280;cursor:pointer;text-decoration:underline', function () { items = []; save(); draw(); msg.textContent = '비웠어요.'; }));
    foot.appendChild(el('a', '닫기', 'color:#6b7280;cursor:pointer;text-decoration:underline', function () { P.remove(); }));
    P.appendChild(foot); draw(); document.body.appendChild(P);
    return items;
  }

  /* 북마크에 넣을 글자를 줄인다: 설명과 들여쓰기를 빼고, 휴대폰용에서는 상품 페이지를 이어서 읽는 부분도 뺀다 */
  function code(url, origin, phone) {
    let s = reviewmateExtractor.toString().replace(/\r/g, '');
    if (phone) s = s.replace(/\/\* PC에서만 \*\/[\s\S]*?\/\* PC에서만 끝 \*\//g, '');
    s = s.split('\n').map((l) => l.trim().replace(/^\/\*.*\*\/$/, '').replace(/^\/\/.*$/, '').replace(/\s\/\/ [^'"`]*$/, '')).filter(Boolean).join('\n');
    return '(' + s + ')(' + [url, origin, !!phone].map((x) => JSON.stringify(x)).join(',') + ');';
  }
  RM.extractor = { fn: reviewmateExtractor, script: code, bookmarklet: (url, origin, phone) => 'javascript:' + encodeURIComponent(code(url, origin, phone) + 'void 0;') };
})(typeof window !== 'undefined' ? window : globalThis);
