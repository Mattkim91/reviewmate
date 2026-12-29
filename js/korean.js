/* 한국어 처리: 조사 붙이기, 메모체를 존댓말로 바꾸기, 해요체를 합니다체로 바꾸기 */
(function (g) {
  'use strict';
  const RM = (g.RM = g.RM || {});
  const BASE = 0xac00;

  const dec = (ch) => {
    if (!ch) return null;
    const c = ch.charCodeAt(0) - BASE;
    return c < 0 || c > 11171 ? null : [Math.floor(c / 588), Math.floor((c % 588) / 28), c % 28];
  };
  const comp = (a, b, c) => String.fromCharCode(BASE + a * 588 + b * 28 + c);
  const len = (s) => Array.from(s || '').length;

  /* ---------- 조사 ---------- */
  const DIGIT_JONG = { 0: 21, 1: 8, 2: 0, 3: 16, 4: 0, 5: 0, 6: 1, 7: 8, 8: 8, 9: 0 };
  function lastJong(word) {
    let w = String(word || '').replace(/\([^)]*\)\s*$/, '').replace(/["'”’\]\s.…]+$/, '');
    if (/(ml|l|cm|mm|m|kw|w|v)$/i.test(w) && /\d\s*[a-z]+$/i.test(w)) return 0;
    if (/\d\s*(kg|g|mg)$/i.test(w)) return 16;
    if (/오메가\s?3$/.test(w)) return 0;
    const ch = w.slice(-1);
    const d = dec(ch);
    if (d) return d[2];
    if (/\d/.test(ch)) return DIGIT_JONG[ch];
    if (/[lr]/i.test(ch)) return 8;
    if (/[mn]/i.test(ch)) return 16;
    return 0;
  }
  const PAIRS = {
    은: ['은', '는'], 이: ['이', '가'], 을: ['을', '를'], 과: ['과', '와'],
    이에요: ['이에요', '예요'], 이라고: ['이라고', '라고'], 이라면: ['이라면', '라면'], 이나: ['이나', '나'],
  };
  function josa(word, p) {
    const j = lastJong(word);
    if (p === '으로') return word + (j === 0 || j === 8 ? '로' : '으로');
    const pair = PAIRS[p];
    return word + (pair ? (j ? pair[0] : pair[1]) : p);
  }

  /* ---------- 어간 → 해요체 ---------- */
  const REG_B = new Set(['입', '잡', '씹', '뽑', '집', '접', '좁', '업', '꼽', '굽']);
  const D_IRR = new Set(['듣', '걷', '싣', '깨닫']);
  const S_IRR = new Set(['낫', '짓', '붓', '잇', '긋']);
  function conj(stem) {
    const last = stem.slice(-1), head = stem.slice(0, -1);
    const d = dec(last);
    if (!d) return stem + '해요';
    const [a, b, c] = d;
    if (last === '하') return head + '해요';
    if (stem.endsWith('아니')) return stem + '에요';
    if (c === 0) {
      if (last === '르' && head) {
        const p = dec(head.slice(-1));
        if (p && p[2] === 0) return head.slice(0, -1) + comp(p[0], p[1], 8) + (p[1] === 0 || p[1] === 8 ? '라요' : '러요');
      }
      if ([0, 1, 4, 5, 6].includes(b)) return stem + '요';
      if (b === 8) return head + comp(a, 9, 0) + '요';
      if (b === 13) return head + comp(a, 14, 0) + '요';
      if (b === 11) return head + comp(a, 10, 0) + '요';
      if (b === 18) {
        const p = dec(head.slice(-1));
        return head + comp(a, p && (p[1] === 0 || p[1] === 8) ? 0 : 4, 0) + '요';
      }
      if (b === 20) return head + comp(a, 6, 0) + '요';
      return stem + '어요';
    }
    const bright = b === 0 || b === 8 || b === 2;
    if (c === 20) return stem + '어요';
    if (c === 17 && !REG_B.has(last)) return head + comp(a, b, 0) + (last === '돕' || last === '곱' ? '와요' : '워요');
    if (c === 7 && D_IRR.has(last)) return head + comp(a, b, 8) + (bright ? '아요' : '어요');
    if (c === 19 && S_IRR.has(last)) return head + comp(a, b, 0) + (bright ? '아요' : '어요');
    return stem + (bright ? '아요' : '어요');
  }

  const NOUN_M = /(느낌|그림|크림|아침|점심|마음|사람|이름|게임|프레임|조림|볶음|얼음|웃음|처음|다음|구김|튀김|비빔|무침|찜|힘|몸|밤|봄|꿈|참|잠|김|시럽|필름|알람|프로그램|아이템|시스템|폼)$/;
  const I_STEM = /(보|쌓|높|줄|쓰|붙|먹|끓|덮|섞|꺾|기울|들)이$/;
  const HADA = /(만족|불만족|불편|편리|편안|깔끔|튼튼|넉넉|촉촉|쫄깃|쫀득|바삭|신선|저렴|간편|적당|충분|부족|유용|꼼꼼|단단|탄탄|시원|따뜻|포근|조용|무난|추천|비추천|정확|심플|가능|불가능|달달|달콤|고소|담백|진|순|부드러|귀엽|쨍|선명|산뜻|폭신|말랑|끈적|뻑뻑|헐렁|넉넉|강력|미미|양호|훌륭|비슷|동일)$/;
  const L_DROP = { 만드: '만들', 드: '들', 힘드: '힘들', 노: '놀', 기: '길', 머: '멀' };
  const undrop = (stem) => {
    for (const k of Object.keys(L_DROP)) if (stem === k || stem.endsWith(' ' + k) || (k.length > 1 && stem.endsWith(k))) return stem.slice(0, -k.length) + L_DROP[k];
    return stem;
  };
  const copula = (noun) => josa(noun, '이에요');

  /* 메모체 한 조각을 해요체로. known=false면 명사로 끝나서 '이에요'를 붙인 경우 */
  function politeRaw(input) {
    let t = String(input || '').replace(/[\s.!~…ㅎㅋㅠㅜ^,;♡♥]+$/g, '').replace(/^[\s\-•·*]+/, '').replace(/\s+/g, ' ');
    if (!t) return { text: '', known: true };
    const ok = (text) => ({ text, known: true });
    if (/(요|니다|죠|니까)$/.test(t)) return ok(t);
    if (/(최고|별로|굿)$/.test(t)) return ok(copula(t));
    if (/(재구매|구매|주문|사용|복용|착용)$/.test(t)) return ok(t + '했어요');
    if (HADA.test(t)) return ok(/부드러$/.test(t) ? t + '워요' : /귀엽$/.test(t) ? t.slice(0, -1) + '여워요' : t + '해요');
    if (/아님$/.test(t)) return ok(t.slice(0, -1) + '니에요');
    if (/힘듦$|힘듬$/.test(t)) return ok(t.slice(0, -1) + '들어요');
    if (NOUN_M.test(t)) return { text: copula(t), known: false };
    if (/임$/.test(t)) {
      const st = t.slice(0, -1) + '이';
      return ok(I_STEM.test(st) ? conj(st) : copula(t.slice(0, -1)));
    }
    if (/음$/.test(t) && t.length > 1) return ok(conj(t.slice(0, -1).trim()));
    const d = dec(t.slice(-1));
    if (d && d[2] === 16) return ok(conj(t.slice(0, -1) + comp(d[0], d[1], 0)));
    if (d && d[2] === 10) return ok(conj(t.slice(0, -1) + comp(d[0], d[1], 8)));
    if (/다$/.test(t) && t.length > 1) {
      let s = t.slice(0, -1);
      if (/아니$/.test(s)) return ok(s + '에요');
      if (/는$/.test(s) && dec(s.slice(-2, -1)) && dec(s.slice(-2, -1))[2]) return ok(conj(s.slice(0, -1)));
      if (/이$/.test(s) && !I_STEM.test(s)) return ok(copula(s.slice(0, -1)));
      const e = dec(s.slice(-1));
      if (e && e[2] === 4) return ok(conj(undrop(s.slice(0, -1) + comp(e[0], e[1], 0))));
      if (e) return ok(conj(s));
    }
    if (/(려고|위해|위해서|때문에|용으로|필요해서|떨어져서|다 써서|싶어서|추천받아|추천받아서|추천으로|선물로)$/.test(t)) return ok(t + ' 구매했어요');
    if (/(는데|은데|한데|지만|고|서|니까|거든|더라고|네)$/.test(t)) return ok(t + '요');
    if (/더라$/.test(t)) return ok(t + '고요');
    if (/거야$/.test(t)) return ok(t.slice(0, -1) + '예요');
    if (/(이야)$/.test(t)) return ok(copula(t.slice(0, -2)));
    if (/(최고|별로|굿|진짜|정도)야$/.test(t)) return ok(copula(t.slice(0, -1)));
    if (/듯$/.test(t)) return ok(t + '해요');
    if (/(중|편)$/.test(t)) return ok(t + '이에요');
    if (/괜찮$/.test(t)) return ok(t + '아요');
    if (/[가-힣](아|어|해|돼|워|와|려|여|져|커|써|봐|줘|둬|켜|쳐|라)$/.test(t) && !/(커버|사이즈|세제)$/.test(t)) return ok(t + '요');
    return { text: copula(t), known: false };
  }

  /* "포장 꼼꼼해요" → "포장이 꼼꼼해요" */
  const SUBJ = /^(포장|배송|세척|설치|맛|향|양|가격|사이즈|크기|색상|색감|색|소음|소리|뚜껑|재질|소재|촉감|식감|신선도|흡수|발림성|착용감|용량|디자인|마감|성능|세정력|거품|그림|글밥|목넘김|무게|품질|구성|당도|단맛) ((?:잘|안|정말|아주|조금|좀|너무|꽤|매우|생각보다) )?(\S+)$/;
  function polite(input) {
    const r = politeRaw(input);
    const m = r.text.match(SUBJ);
    if (m && r.known && !/^(없|있)/.test(m[3])) r.text = josa(m[1], '이') + ' ' + (m[2] || '') + m[3];
    return r;
  }

  /* ---------- 긍정·부정 ---------- */
  const NEG_OFF = /미끄럽지 않|번지지 않|눌어붙지 않|흔들림이 적|녹지 않|새지 않|당기지 않|달지 않|깨진 것 없|안 ?(?:끊[기겨겼]|아[프파팠])|(냄새|비린|비린내|잡내|멀미|자극|소음|부작용|불편|아쉬|걱정|번거|문제|잔여|끈적|단점|부담|상처|무른|깨진|불량|구김|보풀|누수)[^.]{0,10}(없|안 |않|적|덜)/;
  const NEG = /(안 좋|좋지 ?않|좋지는|불편|아쉬|아쉽|별로|약하|약한|약해|약했|약함|강한 편|강했|번거|비싸|비쌌|비쌈|부족|실망|무거|무겁|불만|느려|느렸|느리|느림|시끄|뻑뻑|헐렁|까다|어렵|어려|힘들|힘든|깨져|깨진|찢|터져|터진|흐물|무른|물러|상한|불량|잘 안|안 되|안 돼|안돼|안됨|안 맞|안 먹|안먹|싱거|싱겁|(맛이|좀|너무|조금|많이) ?짜|너무 ?(크|커|작|강|약|진|달|세|얇|두꺼|길|짧|많)|(양|수량|용량|개수)[이은는도]? ?(너무 |좀 |조금 |생각보다 )?적|(좀|조금|생각보다) (작|커|크|얇|짧|길)|냄새[가이는]? ?(조금 |좀 |약간 |살짝 |심하게 )?(나|났|남)|(관심|반응)[이은도]? ?(별로 )?없|(큰|짧은|긴|무거운|두꺼운|높은) 편|실밥|구겨|끊[겼기겨]|아팠|아파요|아픈 편|건조했|건조해요|건조한 편|잔여|떨어져 나|보풀|구김이|따가|끈적|작아서|커서 불|작은 편|좁아|얇은 편|흠이|단점|거슬|뜨거워|뜨거웠|짰어|컸어|번짐|새요|샘$|부담|찌그러|부서[진졌]|꺾여|뻣뻣|낯설|미끄러(웠|워요)|두 장씩|딱딱했|백탁이 (조금 )?있|번졌|흔들렸|녹아서|날렸|날려요|느린 편|차지했|(길이|소매|기장)가 (길|짧)었|(허리|발볼|사이즈|품|크기)[가이] (작|좁|컸|끼)|두꺼웠|어두웠|연했|안 맞았|제각각|시들|질겼|매웠|눅눅|조금 샜|닳았|문질러야|기름이 많|(속|거품|건더기)[이가] 적)/;
  const POS = /(좋|만족|편하|편해|편했|편함|편리|편안|맛있|달고|달아|달았|달콤|신선|싱싱|튼튼|탄탄|단단|부드|잘 |빠르|빨라|빨랐|빠름|깔끔|깨끗|예쁘|예뻐|예뻤|예쁨|촉촉|넉넉|충분|가벼|가볍|조용|쉽|쉬워|쉬웠|쉬움|쉬운|진해|진하|순해|순하|간편|저렴|마음에|맘에|추천|딱|훌륭|든든|재밌|재미|귀엽|귀여|고소|담백|바삭|쫄깃|아삭|시원|따뜻|포근|괜찮|최고|꼼꼼|뽀송|산뜻|흡족|유용|알차|알찬|선명|은은|도톰|적당|알맞|여러 번 꺼내|자주 꺼내|또 꺼내|무난|개운|상쾌|오래갔|오래가요|풍성|순했|흡수됐|가려졌|줄었|잘렸|굵었|탱글|국물이 진했|(먼지|비침|백탁|소음|냄새|보풀)[가이]? ?적었)/;
  const POS_END = /(좋|만족|편해|편하|편리|맛있|괜찮|마음에|맘에|최고|추천)/;
  function polarity(s) {
    const tail = s.slice(-9);
    if (POS_END.test(tail) && !NEG.test(tail) && !/(않|못|안 )/.test(tail)) return 1;
    if (NEG_OFF.test(s)) return 1;
    if (NEG.test(s)) return -1;
    if (POS.test(s)) return 1;
    return 0;
  }

  /* "맛은 좋은데 양이 적어요"처럼 앞뒤 느낌이 다를 때만 둘로 나눈다 */
  function splitContrast(s) {
    const m = s.match(/^(.{3,}?)(지만|는데|은데|ㄴ데|데)[,\s]+(.{3,})$/);
    if (!m) return [s];
    let left = m[1], tail = m[2];
    const right = m[3];
    if (polarity(left + tail) === polarity(right) || !polarity(left + tail) || !polarity(right)) return [s];
    if (tail === '데') {
      const d = dec(left.slice(-1));
      if (!d || d[2] !== 4) return [s];
      if (/인$/.test(left)) return [copula(left.slice(0, -1)), right];
      left = undrop(left.slice(0, -1) + comp(d[0], d[1], 0));
    }
    return [conj(left), right];
  }

  /* 자유 메모 → 문장 배열 */
  function sentences(text) {
    const out = [];
    String(text || '').split(/\n+|(?<=[.!?。])\s+|(?<=[요다죠음함됨임])[.!?]+/).forEach((line) => {
      const l = line.trim();
      if (!l) return;
      const frag = l.split(/\s*[,/]\s*/).filter(Boolean);
      const parts = frag.length > 1 && frag.every((f) => len(f) >= 3 && polite(f).known && !/(고|서|는데|지만|며)$/.test(f)) ? frag : [l];
      parts.forEach((p) => splitContrast(p).forEach((q) => {
        const r = polite(q).text;
        if (len(r) >= 3) out.push(r + '.');
      }));
    });
    return out;
  }

  /* ---------- 해요체 → 합니다체 ---------- */
  const B_WORD = /(쉬|어려|가벼|무거|가까|새로|번거로|해로|아쉬|스러|부드러|매|싱거|고마|뜨거|차가|두꺼|어두|까다로|귀여|즐거|더|추|미끄러|날카로|자유로|여유로)워요$/;
  function fin(stem) {
    const d = dec(stem.slice(-1));
    if (!d) return stem + '입니다';
    if (d[2] === 0 || d[2] === 8) return stem.slice(0, -1) + comp(d[0], d[1], 17) + '니다';
    return stem + '습니다';
  }
  function formalWord(t) {
    if (!/요$|죠$/.test(t)) return t;
    if (/(더라고|까|고|데|아서|어서|해서|라서|니까|지만)요$/.test(t)) return t;
    if (/거든요$/.test(t)) return fin(t.slice(0, -3));
    if (/죠$/.test(t)) return fin(t.slice(0, -1));
    if (/지요$|네요$/.test(t)) return fin(t.slice(0, -2));
    if (/을게요$/.test(t)) return t.slice(0, -3) + '겠습니다';
    if (/게요$/.test(t)) {
      const d = dec(t.slice(-3, -2));
      if (d && d[2] === 8) return t.slice(0, -3) + comp(d[0], d[1], 0) + '겠습니다';
    }
    if (/거예요$/.test(t)) return t.slice(0, -3) + '겁니다';
    if (/아니에요$/.test(t)) return t.slice(0, -4) + '아닙니다';
    if (/이에요$/.test(t)) return t.slice(0, -3) + '입니다';
    if (/예요$/.test(t)) return t.slice(0, -2) + '입니다';
    if (/세요$/.test(t)) return t.slice(0, -2) + '시기 바랍니다';
    if (/주시?면 돼요$/.test(t)) return t.slice(0, -2) + '됩니다';
    const s = t.slice(0, -1), last = s.slice(-1), head = s.slice(0, -1);
    const d = dec(last);
    if (!d) return t;
    if (last === '해') return head + '합니다';
    if ((last === '아' || last === '어') && head) return fin(head);
    if (B_WORD.test(t)) {
      const p = dec(head.slice(-1));
      return head.slice(0, -1) + comp(p[0], p[1], 17) + '습니다';
    }
    if (/도와$/.test(s)) return s.slice(0, -2) + '돕습니다';
    const [a, b, c] = d;
    if (c) return t;
    if ((last === '라' || last === '러') && dec(head.slice(-1)) && dec(head.slice(-1))[2] === 8) {
      const p = dec(head.slice(-1));
      return head.slice(0, -1) + comp(p[0], p[1], 0) + '릅니다';
    }
    if (/[커써꺼떠뻐빠파퍼]$/.test(last)) return head + comp(a, 18, 17) + '니다';
    const back = { 9: 8, 14: 13, 10: 11, 6: 20 }[b];
    return head + comp(a, back === undefined ? b : back, 17) + '니다';
  }
  function formal(sentence) {
    const m = String(sentence).match(/^([\s\S]*?)([.!?]*)$/);
    return formalWord(m[1]) + (m[2] || '');
  }

  RM.ko = { dec, comp, len, josa, conj, polite, polarity, sentences, formal, splitContrast };
})(typeof window !== 'undefined' ? window : globalThis);
