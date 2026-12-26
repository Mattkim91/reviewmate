/* 자동 검증: node tools/check.js
   1) 샘플 6건을 앱과 같은 방식으로 일괄 생성해 필수 규칙을 확인
   2) 분량 7종, 말투 3종, 재작성 8종, 품목 48종을 섞어 같은 규칙을 넓게 확인 */
const path = require('path');
['korean', 'kb', 'engine', 'samples'].forEach((f) => require(path.join(__dirname, '..', 'js', f + '.js')));
const { engine: E, kb, ko, samples } = globalThis.RM;
let bad = 0, total = 0;
const fail = (where, what) => { bad++; if (bad <= 40) console.log('  실패 [' + where + '] ' + what); };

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

console.log('2. 넓은 조합 검증');
const NAMES = {
  food: ['제주 노지 감귤 5kg', '찹쌀 누룽지 과자 개별포장, 1개, 600g', '냉동 왕만두 1.4kg 2개', '콜롬비아 원두 커피 1kg', '무항생제 계란 30구', '크림치즈 200g'],
  kids: ['아기 기저귀 팬티형 4단계, 120매', '유아 자석블록 100피스', '신생아 젖병 260ml 2개', '어린이 킥보드', '유아 식판 3종 세트', '아기 로션 200ml'],
  living: ['캡슐세제 100개입', '3겹 화장지 30롤', '투명 리빙박스 50L 3개', '코팅 프라이팬 28cm', '섬유유연제 리필 2L 4개', '호텔 수건 10장'],
  electronics: ['블루투스 이어폰 노이즈캔슬링', '무선 청소기 BLDC', '보조배터리 10000mAh', '초음파 가습기 4L', '기계식 키보드 87키', '에어프라이어 5L'],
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

console.log('3. 말투 변환과 경험 문장');
const leftover = new Set();
Object.values(kb.CATS).forEach((c) => c.crit.flatMap((x) => x.tips.concat(x.check || [])).concat(c.need, c.before, c.fit).forEach((t) => {
  const f = ko.formal(t); if (/요\.?$/.test(f)) leftover.add(t + ' → ' + f);
}));
if (leftover.size) fail('합니다체', [...leftover].slice(0, 8).join('\n     '));
const EX = { 맛있음: '맛있어요', '세척 불편': '세척이 불편해요', '잘 닦인다': '잘 닦여요', '냄새 안 남': '냄새 안 나요', '포장 꼼꼼함': '포장이 꼼꼼해요', '설치 쉬움': '설치가 쉬워요', '가격대비 최고': '가격대비 최고예요', '사이즈가 딱 맞았다': '사이즈가 딱 맞았어요' };
Object.keys(EX).forEach((k) => { total++; const r = ko.polite(k).text; if (r !== EX[k]) fail('존댓말 변환', k + ' → ' + r); });
Object.values(kb.CATS).map((c) => c.chips).concat(Object.values(kb.CHIP_SETS).flat().map((x) => x[1])).flat().forEach((x) => { total++; if (!ko.polarity(x)) fail('칩 긍정·부정 판별', x); });

console.log(bad ? '\n결과: ' + total + '건 중 문제 ' + bad + '개' : '\n결과: ' + total + '건 모두 통과');
process.exit(bad ? 1 : 0);
