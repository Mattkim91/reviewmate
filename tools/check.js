/* 자동 검증: node tools/check.js (한 부분만 보려면 뒤에 1~7을 붙인다: node tools/check.js 4)
   1) 샘플 6건을 앱과 같은 방식으로 일괄 생성해 필수 규칙을 확인
   2) 분량 7종, 말투 3종, 재작성 8종, 품목 48종을 섞어 같은 규칙을 넓게 확인
   3) 말투 변환과 경험 문장  4) 말로 한 요청, 눌러 넣는 경험, 내 정보와 다시 주문한 기록
   5) 주문목록 캡처에서 읽은 글자를 상품으로 나누기
   6) 북마크 코드가 줄인 뒤에도 문법에 맞고, 휴대폰용에는 상품 페이지를 이어 읽는 부분이 없는지
   7) 상품명에서 종류를 알아보기, 모르는 상품은 묻기, 다른 후기와 겹치는 문장, 엉뚱한 글을 잡는 자체 점검 */
const path = require('path');
['korean', 'kb', 'kinds', 'engine', 'request', 'samples', 'import', 'extractor'].forEach((f) => require(path.join(__dirname, '..', 'js', f + '.js')));
const { engine: E, request: Q, kb, ko, samples } = globalThis.RM;
const only = process.argv[2] || '', part = (n) => !only || only === String(n);
let bad = 0, total = 0;
const fail = (where, what) => { bad++; if (bad <= 40) console.log('  실패 [' + where + '] ' + what); };

const FAKE = /(써 ?보니|먹어 ?보니|입어 ?보니|사용해 ?보니|발라 ?보니|만족스러웠|만족했|마음에 들었|좋았어요|맛있었|편했어요|추천하고 싶|잘했다는|예뻤어요|기억에 남았)/;
function rules(where, p, exp, settings, o, opt) {
  total++;
  opt = opt || {};
  const b = o.body, n = ko.len(b), trial = exp.mode === 'trial';
  if (!b.endsWith(kb.CLOSING)) fail(where, '마무리 문구');
  if (b.split(kb.CLOSING).length !== 2) fail(where, '마무리 문구 중복');
  if (o.titles.length !== 3 || new Set(o.titles).size !== 3) fail(where, '제목 3개');
  o.titles.forEach((t) => { if (ko.len(t) > 30 || ko.len(t) < 5) fail(where, '제목 길이 ' + t); if (kb.HYPE.test(t)) fail(where, '제목 과장 ' + t); });
  const core = b.replace(kb.CLOSING, '');
  kb.BANNED.forEach((x) => { if (b.includes(x)) fail(where, '금지 표현 ' + x); });
  if (kb.HYPE.test(core)) fail(where, '과장 표현 ' + core.match(kb.HYPE)[0]);
  if (kb.DRY.test(core)) fail(where, '후기에 어색한 안내 말: ' + core.match(new RegExp('.{0,15}' + kb.DRY.source + '.{0,10}'))[0]);
  // 써 본 내용을 하나도 고르지 않았으면 써 본 것처럼 읽히는 말이 없어야 한다
  if (!ko.sentences(exp.text).length && !exp.rating && FAKE.test(core)) fail(where, '고르지 않은 느낌이 들어감: ' + core.match(new RegExp('.{0,15}' + FAKE.source + '.{0,10}'))[0]);
  if (/[{}]|undefined|null|NaN|\|/.test(core)) fail(where, '치환 안 된 글자: ' + core.match(/.{0,15}([{}]|undefined|null|NaN|\|).{0,15}/)[0]);
  if (trial) {
    if (o.mode !== 'one' && !b.startsWith(kb.TRIAL_OPEN)) fail(where, '체험단 도입 문구');
    if (!b.includes(kb.TRIAL_CLOSE)) fail(where, '체험단 고지');
    if (/구매 당시 가격/.test(b)) fail(where, '체험단인데 구매 가격 표기');
  } else if (/체험단|무상/.test(b)) fail(where, '일반 구매에 체험단 문구');
  if (o.mode === 'one') { if (ko.len(o.line) > 30) fail(where, '한 줄 30자 초과 ' + o.line); return n; }
  if (n > o.max) fail(where, '분량 초과 ' + n + ' / ' + o.max);
  if (n < o.min && !opt.allowShort) fail(where, '분량 부족 ' + n + ' / ' + o.min);
  const cps = (b.match(/^✅/gm) || []).length;
  if (settings.checkpoints !== false && (cps < 3 || cps > 6) && !opt.allowShort) fail(where, '체크포인트 ' + cps + '개');
  const S = E.splitSent(core);
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) if (E.similar(S[i], S[j]) > 0.7) fail(where, '비슷한 문장: ' + S[i] + ' / ' + S[j]);
  S.forEach((s) => { if (!/(요|니다|죠)(\([^)]*\))?[.!?]?$/.test(s)) { const t = s.split('\n').pop(); if (!/(점|부분|주세요|내용|구성|정보|특징|표기)$/.test(t)) fail(where, '존댓말 아님: ' + s); } });
  if (/(은는|을를|요요|다요\.|요\.요|\.\.|[가-힣]이가를|"")/.test(core)) fail(where, '조사·어미 오류 ' + core.match(/.{0,12}(은는|을를|요요|다요\.|요\.요|\.\.|[가-힣]이가를|"").{0,8}/)[0]);
  return n;
}

if (part(1)) {
console.log('1. 샘플 6건 일괄 초안(상세 리뷰 1,200~1,500자)');
const avoid = new Set();
samples.forEach((s, i) => {
  const p = Object.assign({ id: 'sample-' + (i + 1) }, s), st = { length: 'detail', tone: 'friendly', checkpoints: true };
  const o = E.generate({ product: p, exp: s.exp, settings: st, seed: 0, avoid });
  o.keys.forEach((k) => avoid.add(k));
  const before = bad;
  const n = rules('샘플 ' + (i + 1), p, s.exp, st, o);
  const q = E.evaluate({ product: p, exp: s.exp, settings: st, title: o.titles[0], body: o.body });
  console.log('  ' + (bad === before ? '통과' : '실패') + '  ' + kb.CATS[o.category].name + ' · ' + n + '자 · 제목 ' + o.titles.map((t) => ko.len(t)).join('/') + '자 · ✅ ' + o.points + '개 · ✅ 비율 ' + Math.round(o.ratio * 100) + '% · 자체 점수 ' + q.score);
});

}
const NAMES = {
  food: ['제주 노지 감귤 5kg', '찹쌀 누룽지 과자 개별포장, 1개, 600g', '냉동 왕만두 1.4kg 2개', '콜롬비아 원두 커피 1kg', '무항생제 계란 30구', '크림치즈 200g', '깐 메추리알 500g', '다다기 백오이 5개', '아삭한 신고 배 5kg', '플레인 요구르트 20개입', '시금치 300g'],
  kids: ['아기 기저귀 팬티형 4단계, 120매', '유아 자석블록 100피스', '신생아 젖병 260ml 2개', '어린이 킥보드', '유아 식판 3종 세트', '아기 로션 200ml'],
  living: ['캡슐세제 100개입', '3겹 화장지 30롤', '투명 리빙박스 50L 3개', '코팅 프라이팬 28cm', '섬유유연제 리필 2L 4개', '호텔 수건 10장', '민트 치약 120g 3개', '손난로 핫팩 20매', '샤워기 거치대 무타공', '의류관리기 시트 40매'],
  electronics: ['블루투스 이어폰 노이즈캔슬링', '무선 청소기 BLDC', '보조배터리 10000mAh', '초음파 가습기 4L', '기계식 키보드 87키', '에어프라이어 5L', '의류관리기 3벌용'],
  fashion: ['남성 와이드 슬랙스 블랙 XL', '여성 발열내의 세트 M', '러닝화 운동화 화이트 265', '캔버스 에코백', '수면 양말 5켤레', '경량 패딩 조끼'],
  beauty: ['수분크림 100ml', '약산성 샴푸 1000ml', '선크림 SPF50+ 50ml 2개', '벨벳 립스틱 로즈', '클렌징폼 150ml', '향수 오드퍼퓸 50ml'],
  supplement: ['비타민D 2000IU 180정', '프로바이오틱스 유산균 60포', '루테인 지아잔틴 90캡슐', '홍삼정 스틱 30포', '마그네슘 120정', '어린이 종합비타민 젤리'],
  books: ['공룡 그림책 전집 20권', '초등 3학년 수학 문제집', '장편 소설 겨울의 끝', '유아 스티커북 5권 세트', '집밥 요리책', '파닉스 영어책 세트'],
};
const EXPS = [
  { text: '' },
  { text: '좋음', rating: 5 },
  { text: '생각보다 크기가 작아서 아쉬웠어요', rating: 3, repurchase: 'no' },
  { text: '배송 빠름, 포장 꼼꼼함\n품질은 좋은데 가격이 조금 비싸요', reason: '선물용으로', period: '한 달', place: '집에서', rating: 4, repurchase: 'unsure' },
  { text: '3주째 매일 쓰고 있어요. 냄새가 없어서 좋았어요. 튼튼하고 마감이 깔끔함. 설명서가 조금 어려움', mode: 'trial', rating: 4 },
];
if (part(2)) {
console.log('2. 넓은 조합 검증');
const wrongCat = [];
Object.keys(NAMES).forEach((cat) => NAMES[cat].forEach((name, ni) => {
  const got = E.classify({ name });
  if (got !== cat) wrongCat.push(name + ' → ' + kb.CATS[got].name);
  EXPS.forEach((exp, ei) => {
    ['one', 'mini', 'short', 'normal', 'detail', 'long', 'custom'].forEach((length, li) => {
      const tone = ['friendly', 'calm', 'careful'][(ni + ei + li) % 3];
      const p = { id: cat + ni, name, category: cat, features: ei % 2 ? ['특징 하나', '특징 둘', '특징 셋'] : [], option: ei % 3 ? '기본 옵션' : '', price: ei % 2 ? '12,900' : '' };
      const st = { length, tone, checkpoints: (ni + li) % 5 !== 0, customMin: 700, customMax: 900 };
      const o = E.generate({ product: p, exp, settings: st, seed: ni + li });
      rules([name, length, tone, '경험' + ei].join(' / '), p, exp, st, o, { allowShort: false });
    });
  });
}));
if (wrongCat.length) fail('분류', wrongCat.join(' | '));

samples.forEach((s, i) => Object.keys(E.REWRITES).forEach((key) => {
  const p = Object.assign({ id: 'sample-' + (i + 1) }, s), st = { length: 'detail', tone: 'friendly', checkpoints: true };
  const a = E.generate({ product: p, exp: s.exp, settings: st, seed: 0 });
  const r = E.applyRewrite({}, key, st, true);
  const o = E.generate({ product: p, exp: s.exp, settings: st, mods: r.mods, seed: 1 });
  rules('재작성 ' + E.REWRITES[key] + ' 샘플' + (i + 1), p, s.exp, st, o);
  if (o.body === a.body) fail('재작성 ' + key, '바뀐 내용 없음');
  if (key === 'shorter' && !(o.count < a.count)) fail('재작성 짧게', a.count + ' → ' + o.count);
  if (key === 'cp' && !(o.points > a.points)) fail('체크포인트 늘리기', a.points + ' → ' + o.points);
}));

}
if (part(3)) {
console.log('3. 말투 변환과 경험 문장');
const leftover = new Set();
Object.values(kb.CATS).forEach((c) => c.crit.flatMap((x) => x.tips.concat(x.check || [])).concat(c.need, c.before, c.fit).forEach((t) => {
  const f = ko.formal(t); if (/요\.?$/.test(f)) leftover.add(t + ' → ' + f);
}));
const stiff = Object.values(kb.CATS).flatMap((c) => c.crit.flatMap((x) => x.tips.concat(x.check)).concat(c.need, c.before, c.fit)).concat(Object.values(kb.COMMON).flat(3).filter((t) => typeof t === 'string'), kb.COMMON.guides.concat(kb.COMMON.crit).flatMap((x) => x.tips.concat(x.check || [])));
total++; { const x = stiff.filter((t) => kb.DRY.test(t) || /(확인|반품|문의|감안|단점)/.test(t)); if (x.length) fail('딱딱한 안내 문장', x.slice(0, 5).join(' / ')); }
if (leftover.size) fail('합니다체', [...leftover].slice(0, 8).join('\n     '));
const EX = { 맛있음: '맛있어요', '세척 불편': '세척이 불편해요', '잘 닦인다': '잘 닦여요', '냄새 안 남': '냄새 안 나요', '포장 꼼꼼함': '포장이 꼼꼼해요', '설치 쉬움': '설치가 쉬워요', '가격대비 최고': '가격대비 최고예요', '사이즈가 딱 맞았다': '사이즈가 딱 맞았어요' };
Object.keys(EX).forEach((k) => { total++; const r = ko.polite(k).text; if (r !== EX[k]) fail('존댓말 변환', k + ' → ' + r); });
Object.values(kb.CATS).map((c) => c.chips).concat(Object.values(kb.CHIP_SETS).flat().map((x) => x[1])).flat().forEach((x) => { total++; if (!ko.polarity(x)) fail('칩 긍정·부정 판별', x); });

}
if (part(4)) {
console.log('4. 말로 한 요청, 눌러 넣는 경험, 내 정보');
const eq = (where, got, want) => { total++; if (JSON.stringify(got) !== JSON.stringify(want)) fail(where, JSON.stringify(got) + ' / 기대 ' + JSON.stringify(want)); };
const ASK = {
  '향이 은은했고 조금 짧게 써 줘': [['향이 은은했어요'], ['shorter']], '가격 빼고 담백하게 써 줘': [[], ['calm', 'omit:price']], '향 얘기는 빼 주세요': [[], ['omit:w:향']],
  '아이가 잘 먹었다고 넣어 줘': [['아이가 잘 먹었어요'], []], '포장 꼼꼼했던 것도 추가해 줘': [['포장이 꼼꼼했어요'], []], '1,000자 이내로 써 주세요': [[], ['chars']], '글이 너무 길어요': [[], ['shorter']],
  '선이 너무 길어요': [['선이 너무 길어요'], []], '소음을 줄여 줘요': [['소음을 줄여 줘요'], []], '편하게 써요': [['편하게 써요'], []], '부드럽게 발렸어요': [['부드럽게 발렸어요'], []], '간단하게 설치했어요': [['간단하게 설치했어요'], []],
  '잘 닦였고 가격은 빼 줘': [['잘 닦였어요'], ['omit:price']], '짧게 하고 담백하게 써 줘': [[], ['calm', 'shorter']], '다시 써 줘': [[], ['again']], '제목 바꿔 줘': [[], ['title']], '별점은 4점으로 해 줘': [[], ['rating']],
  '아이가 좋아했으니까 그것도 넣어 줘': [['아이가 좋아했어요'], []], '다음에도 살 거야': [['다음에도 살 거예요'], []], '재밌게 써 줘': [[], []], '긍정적으로 써 줘': [[], ['bright']], '산뜻하게 발렸어요': [['산뜻하게 발렸어요'], []], '경험은 알아서 지어 줘': [[], []], '경험을 적절하게 넣어 줘': [[], []],
};
Object.keys(ASK).forEach((t) => { const r = Q.parse(t); eq('요청 "' + t + '"', [r.exp, r.ops.map((o) => (o.id === 'omit' ? 'omit:' + o.key : o.id))], ASK[t]); });
eq('지어 달라는 요청', ['경험은 알아서 지어 줘', '경험을 적절하게 넣어 줘', '느낌은 적당히 써 줘'].map((t) => Q.parse(t).invent), [true, true, true]);

const DETAIL = { length: 'detail', tone: 'friendly', checkpoints: true }, meAll = { home: 'two', care: Object.keys(kb.CARES) };
const chipsAll = new Set(Object.values(kb.CATS).flatMap((c) => c.chips).concat(Object.values(kb.CHIP_SETS).flat().flatMap((x) => x[1]), kb.OVERALL));
Object.keys(NAMES).forEach((cat) => NAMES[cat].forEach((name, ni) => {
  const p = { id: 'q' + cat + ni, name, category: cat, option: '기본 옵션', price: '12,900', orderDate: '2026-12-01', orders: ['2026-10-01', '2026-12-01'], features: ['특징 하나', '특징 둘'] };
  ['mini', 'normal', 'detail', 'long'].forEach((length) => {
    const st = Object.assign({}, DETAIL, { length }), a = E.generate({ product: p, exp: { text: '' }, settings: st, profile: meAll });
    rules([name, length, '경험 없음, 내 정보'].join(' / '), p, { text: '' }, st, a);
    // 누르지 않은 경험은 본문에 없어야 한다
    chipsAll.forEach((c) => { if (a.body.includes(c)) fail(name, '누르지 않은 경험이 들어감: ' + c); });
    if (!/(다시 주문|여러 번|또 주문|여러 차례)/.test(a.body)) fail(name, '다시 주문한 기록이 빠짐 ' + length);
    kb.OVERALL.concat(kb.chipsFor(cat, E.detectType(p), name)[0], kb.chipsFor(cat, E.detectType(p), name).slice(-1)[0]).forEach((c) => {
      const exp = { text: c }, b = E.generate({ product: p, exp, settings: st, profile: meAll, keep: new Set(a.keys) });
      rules([name, length, c].join(' / '), p, exp, st, b);
      if (!b.body.includes(c.replace(/\.$/, ''))) fail(name, '누른 경험이 빠짐: ' + c + ' ' + length);
      const cheer = /(잘했다는 생각|추천하고 싶|기분 좋게 남기는)/.test(b.body);
      if (cheer && c !== kb.OVERALL[0]) fail(name, '만족했다고 고르지 않았는데 추천함: ' + c);
      if (!cheer && c === kb.OVERALL[0] && length !== 'mini') fail(name, '만족했다고 골랐는데 추천하는 말이 없음 ' + length);
      if (c === kb.OVERALL[2] && /후보(로|에) 담아|후보에 올려/.test(b.body)) fail(name, '아쉬웠다고 했는데 권함');
      if (length === 'detail') { const A = E.splitSent(a.body), same = A.filter((x) => b.body.includes(x)).length / A.length; if (same < 0.6) fail(name, '한 번 눌렀는데 글이 많이 바뀜: ' + Math.round(same * 100) + '% 유지, ' + c); }
    });
  });
  const base = { id: p.id, exp: { text: '가격이 저렴했어요' }, settings: {}, mods: {}, draft: { body: '가격' } };
  ['가격은 빼 줘', '옵션 얘기 빼 줘', '원산지는 빼 줘', '날짜 빼 줘', '800자로 줄여 줘', '길게 써 줘', '짧게 써 줘', '담백하게 써 줘', '한 줄로 써 줘', '체크포인트 빼 줘'].forEach((t) => {
    const r = Q.apply(base, t, DETAIL), st = Object.assign({}, DETAIL, r.settings), o = E.generate({ product: p, exp: r.exp, settings: st, mods: r.mods, profile: meAll });
    rules([name, t].join(' / '), p, r.exp, Object.assign({}, st, r.mods.length === 'one' ? { checkpoints: false } : null), o);
    if (t.startsWith('가격') && /가격/.test(o.body)) fail(name, '가격이 남음: ' + o.body.match(/.{0,20}가격.{0,10}/)[0]);
    if (t.startsWith('날짜') && /2026년/.test(o.body)) fail(name, '날짜가 남음');
    if (/^(짧게|800)/.test(t) && !(o.count <= 1000)) fail(name, t + ' → ' + o.count);
    if (t.startsWith('길게') && !(o.count >= 1500)) fail(name, t + ' → ' + o.count);
  });
}));
total++; { const b = '첫 문단이에요.\n\n✅ 하나\n내용이에요.\n\n' + kb.CLOSING, x = E.putIn(b, '향이 은은했어요'); if (!x.startsWith('첫 문단이에요. 향이 은은했어요.\n\n✅') || E.takeOut(x, '향이 은은했어요') !== b) fail('직접 고친 글', x); }

}
if (part(5)) {
  console.log('5) 주문목록 캡처');
  const I = globalThis.RM.importer, show = (r) => r.items.map((p) => [p.name, p.option, p.price, p.orderDate].join('|')).join(' / ');
  const eq = (where, got, want) => { total++; if (got !== want) fail(where, '\n    나온 값 ' + got + '\n    맞는 값 ' + want); };
  // 실제로 글자 인식이 내놓은 모양 그대로(가상 상품)
  const A1 = '주문목록\n2026. 12. 20 주문                   주문 상세보기 >\n배송완료 .12/21(일) 도착\n모의 순한 물티슈 TE, 1000, 10팩\n12,900 원 - 17\n장바구니 담기\n모의 제주 감귤, 5<0, 1박스\n18,500 원 ㆍ2개\n장바구니 담기\n교환, 반품 신청                배송 조회\n취소완료\n모의 도자기 화분, 중형, 1개\n7,700 원 - 174\n장바구니 담기\n2026. 12. 18 주문                   주문 MME] >\n상품준비중 ㆍ니일(월) 도착 예정\n모의 저소음 무선 마우스, 블랙, 1개\n21,000 원 ㆍ1개\n장바구니 담기\n배송완료. 12/19(금) 도착\n모의 실내용 섬유유연제 리필 코튼향,\n21, 2개\n9,800 원 ㆍ1개';
  const A2 = A1.replace('TE, 1000', '캡형, 100매').replace('5<0', '50').replace('21, 2개', '2L, 2개');
  const r = I.parseShots([A1], [A2]);
  eq('두 번 읽어 합치기', show(r), '모의 순한 물티슈 캡형|100매, 10팩|12900|2026-12-20 / 모의 제주 감귤|1박스, 2개 주문|18500|2026-12-20 / 모의 실내용 섬유유연제 리필 코튼향|2L, 2개|9800|2026-12-18');
  eq('오는 중, 취소한 상품은 뺌', r.coming + ',' + r.dead, '1,1');
  eq('알 수 없는 숫자는 빼고 표시', String(!!r.items[1].odd), 'true');
  const W = '리뷰 관리\n작성 가능한 리뷰 3           작성한 리뷰\n모의 순한 물티슈 캡형, 100매, 10팩\n12/21 배송\n리뷰 작성하기\n모의 두꺼운 겨울 양말 5켤레, 그레이\n12/15 배송\n모의 유아 자석블록, 100피스\n12/14 배송';
  eq('리뷰 작성 목록', show(I.parseShots([W])), '모의 순한 물티슈 캡형|100매, 10팩|| / 모의 두꺼운 겨울 양말 5켤레|그레이|| / 모의 유아 자석블록|100피스||');
  eq('겹쳐 찍은 캡처는 한 번만', String(I.parseShots([A2, W, A2]).items.length), '5');
  eq('상품 화면은 목록이 아님', String(I.parseShot('모의 저자극 샴푸 500ml\n15,900원\n로켓배송\n장바구니 담기 바로구매').list), 'false');
  eq('주문과 무관한 사진', String(I.parseShot('오늘 날씨\n맑음 12도\n내일은 비').list), 'false');
  const n = (a, b) => I.near({ name: a }, { name: b });
  eq('같은 상품', [n('모의 순한 물티슈 캡형, 100매', '모의 순한 물터슈 캡형, 100매'), n('모의 순한 물티슈 캡형 도톰한 엠보…', '모의 순한 물티슈 캡형 도톰한 엠보싱, 100매')].join(), 'true,true');
  eq('다른 옵션', [n('모의 베이직 반팔 티셔츠, 블랙', '모의 베이직 반팔 티셔츠, 블루'), n('모의 두꺼운 양말, L', '모의 두꺼운 양말, M'), n('모의 물티슈 100매', '모의 물티슈 70매')].join(), 'false,false,false');
  eq('다음 주에 다시 올린 상품', String(I.same(Object.assign({}, r.items[1], { name: '모의 제주 감글' }), I.normalize({ name: '모의 제주 감귤', option: '5kg, 1박스', price: '18500', orderDate: '2026-12-20', orders: ['2026-12-20'] }))), 'true');
}
if (part(6)) {
  console.log('6) 북마크 코드');
  const X = globalThis.RM.extractor, want = (name, ok) => { total++; if (!ok) fail(name, '기대와 다름'); };
  [false, true].forEach((phone) => {
    const who = phone ? '휴대폰' : 'PC', s = X.script('https://example.com/index.html', 'https://example.com', phone), b = X.bookmarklet('https://example.com/index.html', 'https://example.com', phone);
    let ok = true; try { new Function(s); } catch (e) { ok = false; } want(who + ' 문법', ok);
    want(who + ' 북마크를 풀면 같은 코드', decodeURIComponent(b.slice('javascript:'.length)) === s + 'void 0;'); want(who + ' 줄바꿈이 그대로 남지 않음', !/[\n\s]/.test(b));
    want(who + ' 상품 페이지 이어 읽기', /fetch\(/.test(s) === !phone && /상세정보 포함 추출/.test(s) === !phone); want(who + ' 설명은 뺌', !/^\s*\/[/*]/m.test(s));
  });
}
if (part(7)) {
  console.log('7) 상품 종류와 겹치는 문장');
  const want = (name, ok, got) => { total++; if (!ok) fail(name, '기대와 다름 ' + (got || '')); }, S = { length: 'detail', tone: 'friendly' };
  const P = (name, x) => Object.assign({ id: name, name, option: '1개', price: '12900', orderDate: '2026-12-20', features: [] }, x), write = (p, x) => E.generate(Object.assign({ product: p, exp: { text: '' }, settings: S, mods: {}, seed: 0, profile: {} }, x));
  const score = (p, body) => { const ev = E.evaluate({ product: p, exp: {}, settings: S, title: '팁', body }); return { ev, kind: ev.items.find((i) => i.id === 'kind') }; };
  // 재료, 색, 무늬, 상표에 든 말을 상품으로 착각하지 않는지
  `living 고양이 모래 두부 무향|living 딸기 수세미|living 바나나 걸이|fashion 수면바지 딸기|living 쿠션 커버 45x45|beauty 쿠션 파운데이션 21호|living 에어프라이어 종이호일|electronics 에어프라이어 5.5L|living 커피잔 세트 도자기|food 커피머신 캡슐 50개|electronics 캡슐 커피머신|food 비타민 음료|beauty 비타민C 세럼 30ml|supplement 비타민C 1000 200정|living 강아지 옷 겨울 패딩|fashion 에코백 고양이 무늬|living 상추 씨앗|living 과일 도시락통 3단|fashion 통굽 쿠션 슬리퍼|kids 어린이 자전거 헬멧|books 초등 한자 쓰기책|electronics 스마트 플러그 와이파이|kids 아기 이유식 소고기죽|beauty 네일 리무버 아세톤|living 실리콘 이유식 주걱|food 쌀과자 뻥튀기`.split('|').forEach((x) => {
    const i = x.indexOf(' '), l = E.look({ name: x.slice(i + 1) }); want(x, l.cat === x.slice(0, i) && l.sure, l.cat + '/' + l.type);
  });
  '프라임 샤프란 이니스프리 브라운 체리쉬 당근마켓 배스킨 에코백스 망고슬래브'.split(' ').forEach((n) => { const l = E.look({ name: n }); want('상표만 있는 이름 ' + n, !l.sure, l.cat + '/' + l.type); });
  // 모르는 상품에는 어디에나 맞는 말만 쓰고, 고르면 그에 맞게 쓴다
  const odd = P('프라임 멀티 리무버 키트'), plain = write(odd).body, own = Object.keys(kb.CATS).flatMap((c) => kb.CATS[c].crit.flatMap((q) => q.tips.map((t) => t.replace(/^[A-Z]+:/, ''))));
  want('모르는 상품', !E.look(odd).sure && !own.some((t) => plain.includes(t)));
  want('모르는 상품은 고르라고 알림', /골라 주세요/.test(score(odd, plain).kind.note));
  want('종류를 고르면 바뀜', E.look(P(odd.name, { category: 'food' })).sure && write(P(odd.name, { category: 'food' })).body !== plain);
  // 자체 점검
  const litter = P('고양이 모래 두부 무향'), wrong = score(litter, write(P(litter.name, { category: 'food' })).body);
  want('엉뚱한 글은 50점까지', wrong.ev.score <= 50 && !wrong.kind.ok, wrong.ev.score); want('맞는 글은 지적하지 않음', score(litter, write(litter).body).kind.ok);
  want('항목 14개', wrong.ev.items.length === 14, wrong.ev.items.length);
  // 이어서 쓴 후기끼리 겹치는 문장, 한 문장짜리 소제목
  const food = ['생수 2L', '제주 감귤 5kg', '구운 아몬드', '라면 5개입', '현미 10kg', '냉동 만두', '참기름', '커피 원두', '닭가슴살', '김치 3kg'].map((n) => P(n)), keys = [];
  food.forEach((p) => { const g = write(p, { avoid: E.usedIn(food, p) }); p.status = 'wait'; p.draft = { body: g.body, keys: g.keys }; keys.push(new Set(E.sentKeys(g.body))); });
  let top = 0; keys.forEach((a, i) => keys.forEach((b, j) => { if (i < j) top = Math.max(top, [...a].filter((x) => b.has(x)).length / Math.min(a.size, b.size)); }));
  want('식품 10개를 이어서 써도 두 글이 40% 넘게 겹치지 않음', top <= 0.4, Math.round(top * 100) + '%');
  globalThis.RM.kinds.list.forEach((q) => { const b = write(P(q.name, { category: q.cat, kind: q.id })).body; want('한 문장짜리 소제목 ' + q.name, !b.split('\n\n').some((x) => x.startsWith('✅') && ko.sentences(x.split('\n').slice(1).join(' ')).length < 2)); });
}
console.log(bad ? '\n결과: ' + total + '건 중 문제 ' + bad + '개' : '\n결과: ' + total + '건 모두 통과');
process.exit(bad ? 1 : 0);
