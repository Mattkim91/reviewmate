/* "향이 은은했고 조금 짧게 써 줘"처럼 편하게 한 말을 직접 겪은 내용과 고칠 점으로 나눈다.
   경험은 사용자가 말한 것만 옮기고, 지어 달라는 말은 받지 않는다. */
(function (g) {
  'use strict';
  const RM = (g.RM = g.RM || {});
  const { ko, engine: E } = RM;

  const PLEASE = '(?:줘요?|주세요|주라|줄래요?|주실래요|줄 ?수 ?있\\S*|부탁\\S*|봐요?|보세요|주면 ?(?:좋겠\\S*|돼\\S*))';
  const DO = '(?:써|적어|해|고쳐|바꿔|다듬어|만들어|줄여|늘려|작성해|수정해|맞춰|정리해|말해|표현해)';
  const END = '\\s*(?:' + DO + '\\s*' + PLEASE + '|' + PLEASE + '|바꿔|고쳐)$';
  const LOOSE = '(?:' + END + '|$)'; // "더 짧게"처럼 말끝을 줄여도 알아듣는다
  const TEXT = '(?:(?:글|본문|리뷰|후기|내용|분량|길이|문장|말투|전체)(?:을|를|은|는|이|가|도)?\\s*)?', SOME = '(?:(?:좀|조금|더|훨씬|너무|많이|살짝|그냥)\\s*)*';
  const re = (body, end) => new RegExp('(?:^|[\\s,])' + TEXT + SOME + body + (end || END));

  const NUM = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5 };
  // [이름, 찾을 말, 값]
  const RULES = [
    ['invent', /(경험|후기|느낌|사용감|장점|내용).{0,8}(지어|알아서|적당히|적절히|적절하게|그럴듯|상상)|(지어|꾸며) ?(내|서|줘|주)/],
    ['chars', new RegExp('(?:^|[\\s,])' + TEXT + SOME + '(?:약\\s*)?([\\d,]{3,5})\\s*자\\s*(정도|이내|이하|내외|안쪽|안)?\\s*(?:으로|로|에)?\\s*(?:짧게|길게|맞게)?' + LOOSE), (m) => ({ n: +m[1].replace(/,/g, ''), cap: /이내|이하|안/.test(m[2] || '') })],
    ['one', re('한\\s?줄(?:로|로만|만|평으로)?')],
    ['noCheck', /(체크\s?포인트|체크\s?표시|✅)\S*\s*(?:은|는|을|를|도)?\s*(?:다|전부)?\s*(?:빼|없이|없애|지워|쓰지)\S*(?:\s*\S+){0,2}$/],
    ['cp', /(체크\s?포인트|체크\s?항목)\S*\s*(?:하나|한 개)?\s*(?:더|늘|추가)\S*(?:\s*\S+){0,2}$/],
    ['title', /제목\S*\s*.{0,8}(?:바꿔|바꾸|다르게|다른|다시)\S*(?:\s*\S+){0,2}$/],
    ['plain', /(광고|홍보|협찬|과장)\S*\s*.{0,10}(?:같|느낌|티|줄|빼|안|덜)\S*(?:\s*\S+){0,3}$/],
    ['pros', /(장점|좋은 점|좋았던 점)\S*\s*(?:좀|더|먼저|앞에)?\s*(?:강조|앞|더|늘|부각)\S*(?:\s*\S+){0,2}$/],
    ['cons', /(단점|아쉬운 점|주의할 점|참고사항)\S*\s*(?:좀|더)?\s*(?:늘|더|보완|강조|추가)\S*(?:\s*\S+){0,2}$/],
    ['rating', /별점\S*\s*(?:([1-5])\s*(?:점|개)|(한|두|세|네|다섯)\s*(?:점|개))\S*(?:\s*\S+){0,2}$/, (m) => ({ n: +m[1] || NUM[m[2]] })],
    ['shorter', re('(?:짧게|간단하게|간단히|간결하게|줄여서)', LOOSE)],
    ['shorter', new RegExp('(?:^|[\\s,])(?:(?:글|본문|리뷰|후기|내용|분량|길이)(?:을|를|은|는)?\\s*)?' + SOME + '줄여\\s*' + PLEASE + '$'), null, true],
    ['shorter', /^(?:글|본문|리뷰|후기|내용|분량)\S*\s*(?:좀|너무|조금)*\s*(?:길어요?|길다|기네요?|깁니다)$/],
    ['longer', re('(?:길게|자세히|자세하게|늘려서|풍부하게)', LOOSE)],
    ['longer', new RegExp('(?:^|[\\s,])(?:(?:글|본문|리뷰|후기|내용|분량|길이)(?:을|를|은|는)?\\s*)?' + SOME + '늘려\\s*' + PLEASE + '$'), null, true],
    ['longer', /^(?:글|본문|리뷰|후기|내용|분량)\S*\s*(?:좀|너무|조금)*\s*(?:짧아요?|짧다|짧네요?|짧습니다)$/],
    ['specific', re('구체적으로', LOOSE)],
    ['calm', re('(?:담백하게|담담하게|차분하게|격식 ?있게|합니다체로|정중하게|진지하게)', LOOSE)],
    ['friendly', re('(?:친근하게|편하게|해요체로|부드럽게|다정하게|친구처럼)')],
    ['bright', re('(?:밝게|산뜻하게|상큼하게|발랄하게|기분 ?좋게|긍정적(?:으로|이게))', LOOSE)],
    ['natural', re('(?:자연스럽게|사람처럼|사람이 쓴 것처럼)', LOOSE)],
    ['pro', re('(?:전문적으로|전문가처럼)', LOOSE)],
    ['again', re('(?:다시|새로|다르게|다른 ?(?:말|표현|느낌|식)로?(?:으로)?|처음부터(?: 다시)?)', '\\s*(?:써|쓰|작성해|만들어|적어|해)?\\s*' + PLEASE + '$')],
  ];
  const TALK = '(?:얘기|이야기|내용|부분|문장|말|언급|표현|관련|소리)';
  const OUT = new RegExp('^(.+?)\\s*' + TALK + '?(?:은|는|을|를|도|만|이|가)?\\s*(?:좀|다|전부|모두|꼭)?\\s*(?:빼고|빼|지워|삭제해|제외하고|제외해)(?:\\s*' + DO + ')?(?:\\s*' + PLEASE + ')?$');
  const OUT2 = new RegExp('^(.+?)\\s*' + TALK + '(?:은|는|을|를|도)?\\s*(?:좀|다)?\\s*없애(?:\\s*' + PLEASE + ')?$');
  const DONT = new RegExp('^(.+?)\\s*' + TALK + '?(?:은|는|을|를|도)?\\s*(?:쓰|넣|적|하)지\\s*(?:마|말아|말고)\\S*(?:\\s*' + PLEASE + ')?$');
  const PUT = '(?:을|를|도|으로|로)?\\s*(?:꼭|좀|더|같이|함께)?\\s*(?:넣어|추가해|추가|덧붙여|적어|써|반영해|반영|포함해)\\s*' + PLEASE + '?$';
  const ADD = new RegExp('^(.+(?:[다]))(?:고|는|라고)\\s*(?:내용|얘기|이야기|말|점|걸|것|거)?' + PUT), ADD2 = new RegExp('^(.+[가-힣])던\\s*(?:내용|얘기|이야기|점|걸|것|거)' + PUT);
  const ADD3 = new RegExp('^(.+[가-힣])(?:으니까|니까|으니)\\s*(?:그것|이것|그거|이거)' + PUT);
  const TOPICS = [['price', /^(구매 ?)?(가격|금액|얼마)/], ['date', /(주문 ?날짜|주문일|날짜|구매일)/], ['again', /(재구매|다시 주문|여러 번 주문)/], ['option', /^(옵션|구성|용량|수량)/], ['label', /(원산지|제조국|사용법|주의사항|표기)/], ['feat', /(상품 ?특징|상품 ?설명|특징)/], ['home', /(가족|혼자 사|혼자 산|둘이 사|아이와 함께 사|집 구성)/], ['care', /(고르는 기준|고를 때|제 기준)/]];
  const TOO_WIDE = /^(제품|상품|후기|리뷰|글|본문|전체|전부|다|이거|그거|저거|이|그|저|마지막|처음|앞|뒤|첫|경험)$/;
  const REQUEST = new RegExp('(?:' + DO + '|넣어|빼|지워|없애|올려|골라|찾아|추가해|반영해)\\s*' + PLEASE + '$|(?:어때|될까|가능해|맞아|뭐야|왜)요?$');
  const FILL = /^(?:그리고|그런데|근데|그냥|일단|음+|어+|아|저기|혹시|가능하면|그럼|좋아|네|응)[\s,]+/;

  const CONNECT = /(고|는데|은데|지만|으니까|니까|으니|면서|며)$/;
  /* "향이 은은했고" → "향이 은은했어요" */
  function finish(t) {
    let s = t.replace(/[\s,]+$/, '').replace(FILL, '');
    const m = s.match(CONNECT);
    if (m && /[가-힣]{2,}/.test(s)) { const stem = s.slice(0, -m[1].length); if (/[가-힣]$/.test(stem) && !/이$/.test(stem)) s = ko.conj(stem); }
    return s;
  }
  function words(head) {
    let s = head.replace(/[\s,]+$/, '').replace(FILL, '').replace(/^(?:그|저|이|제가 쓴)\s/, '');
    s = s.replace(new RegExp('\\s*' + TALK + '$'), '');
    if (s.length > 2) s = s.replace(/(?:이|가|은|는|을|를|에 대한|관련)$/, '');
    return s.trim();
  }

  function parse(text) {
    const out = { exp: [], ops: [], unknown: [], invent: false };
    const src = String(text || '').replace(/\s+\n/g, '\n').split(/[\n.!?。~]+|(?<=[가-힣](?:요|죠|니다))\s+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    src.forEach((line) => {
      let s = line.replace(FILL, ''), guard = 0, hit = false;
      while (s && guard++ < 6) {
        const got = one(s, out); if (!got) break;
        hit = true; s = got.rest.replace(/[\s,]+$/, '');
        // "짧게 하고 담백하게 써 줘"처럼 이어 말한 앞부분도 요청으로 읽는다
        if (/(?:게|로|여|려|빼|워|히)\s*(?:하고|해 ?주고|써 ?주고|주고|쓰고)$/.test(s)) s = s.replace(/\s*(?:하고|해 ?주고|써 ?주고|주고|쓰고)$/, ' 해 줘').replace(/(빼|워|려|여) 해 줘$/, '$1 줘');
        else if (/(?:짧|길|담백하|자연스럽|친근하|간단하)게$/.test(s)) s += ' 해 줘';
      }
      if (!s) return;
      if (hit && /^(?:글|본문|리뷰|후기|분량|말투|문장|제목|내용|전체|이거|그거)(?:이|가|은|는|을|를|도)?(?:\s|$)/.test(s)) return;
      if (REQUEST.test(s) && !/[을를]\s*(?:줄여|없애|잡아|지워|찾아|올려)\s*줘요$/.test(s)) { out.unknown.push(s); return; }
      const t = finish(s); if (ko.len(t) >= 3 && /[가-힣]{2}/.test(t)) out.exp.push(...ko.sentences(t).map((x) => x.replace(/\.$/, '')));
    });
    out.exp = [...new Set(out.exp)];
    return out;
  }
  function one(s, out) {
    for (const [id, r, val, noObject] of RULES) {
      const m = s.match(r); if (!m) continue;
      const rest = s.slice(0, m.index);
      if (noObject && /[을를]$/.test(rest.trim())) continue; // "소음을 줄여 줘요"는 제품 이야기다
      if (id === 'invent') { out.invent = true; return { rest: '' }; }
      out.ops.push(Object.assign({ id }, val ? val(m) : null));
      return { rest };
    }
    let m = s.match(ADD); if (m) { out.exp.push(...ko.sentences(m[1].replace(FILL, '')).map((x) => x.replace(/\.$/, ''))); return { rest: '' }; }
    m = s.match(ADD2); if (m) { out.exp.push(...ko.sentences(ko.conj(m[1].replace(FILL, ''))).map((x) => x.replace(/\.$/, ''))); return { rest: '' }; }
    m = s.match(ADD3); if (m) { out.exp.push(...ko.sentences(ko.conj(m[1].replace(FILL, ''))).map((x) => x.replace(/\.$/, ''))); return { rest: '' }; }
    m = s.match(OUT) || s.match(OUT2) || s.match(DONT);
    if (m) {
      const w = words(m[1]);
      const cut = w.match(/^(.+(?:고|는데|은데|지만))\s+(\S+(?:\s\S+)?)$/), word = cut ? cut[2] : w; // "잘 닦였고 가격은 빼 줘"
      if (!word || TOO_WIDE.test(word) || word.length > 14) { out.unknown.push(s); return { rest: '' }; }
      const topic = TOPICS.find(([, r]) => r.test(word));
      out.ops.push({ id: 'omit', key: topic ? topic[0] : 'w:' + word, word });
      return { rest: cut ? cut[1] : '' };
    }
    return null;
  }

  /* 요청을 상품에 반영한다. p의 경험과 설정은 복사해서 돌려주고 원래 값은 건드리지 않는다. */
  const SAY = { bright: '밝고 산뜻하게 다시 썼어요', shorter: '짧게 줄였어요', longer: '더 길게 썼어요', calm: '담백한 말투로 바꿨어요', friendly: '친근한 말투로 바꿨어요', noCheck: '체크포인트를 뺐어요', again: '새로 썼어요', title: '제목을 바꿨어요', one: '한 줄 리뷰로 바꿨어요', rating: '별점을 넣었어요' };
  const FIXED = ['natural', 'pro', 'specific', 'plain', 'pros', 'cons', 'cp'];
  function apply(p, text, base) {
    const q = parse(text), r = { exp: Object.assign({}, p.exp), settings: Object.assign({}, p.settings), mods: Object.assign({}, p.mods), added: [], said: [], failed: [], invent: q.invent, rewrite: false, reseed: false, title: false };
    const body = (p.draft && p.draft.body) || '', now = () => Object.assign({}, base, r.settings, r.mods.length ? { length: r.mods.length } : null);
    let lines = splitExp(r.exp.text);
    q.exp.forEach((x) => { if (!lines.some((y) => same(y, x))) { lines.push(x); r.added.push(x); } });
    if (r.added.length) r.said.push('경험 ' + r.added.length + '개를 넣었어요');
    q.ops.forEach((o) => {
      if (o.id === 'title') { r.title = true; r.said.push(SAY.title); return; }
      if (o.id === 'rating') { r.exp.rating = o.n; r.rewrite = true; r.said.push(SAY.rating); return; }
      if (o.id === 'omit') {
        const w = o.word, hit = E.wordRe(w), had = lines.length; lines = lines.filter((x) => !hit.test(x) || r.added.includes(x));
        if (o.key.startsWith('w:') && had === lines.length && !hit.test(body)) { r.failed.push('"' + w + '" 이야기는 본문에 없어요'); return; }
        r.mods.omit = [...new Set((r.mods.omit || []).concat(o.key))]; r.rewrite = true; r.said.push(w + ' 이야기를 뺐어요'); return;
      }
      if (o.id === 'chars') {
        const n = Math.max(200, Math.min(2900, o.n)); if (o.n < 100) { r.failed.push('글자 수는 200자부터 정할 수 있어요'); return; }
        r.settings = Object.assign(r.settings, { length: 'custom', customMin: Math.max(100, o.cap ? n - 200 : n - 100), customMax: o.cap ? n : n + 100 }); delete r.mods.length; r.rewrite = true; r.said.push(n.toLocaleString('en-US') + '자에 맞췄어요'); return;
      }
      r.rewrite = true;
      if (o.id === 'one') { r.mods.length = 'one'; r.said.push(SAY.one); return; }
      if (o.id === 'noCheck') { r.settings.checkpoints = false; r.said.push(SAY.noCheck); return; }
      if (o.id === 'calm') { r.mods.tone = 'calm'; r.said.push(SAY.calm); return; }
      if (o.id === 'friendly') { r.mods.tone = 'friendly'; delete r.mods.pro; r.said.push(SAY.friendly); return; }
      if (o.id === 'bright') { r.mods.tone = 'friendly'; delete r.mods.pro; delete r.mods.plain; r.reseed = true; r.said.push(SAY.bright); return; }
      if (o.id === 'again') { r.reseed = true; r.said.push(SAY.again); return; }
      if (o.id === 'longer') {
        const st = now(), cur = st.length === 'one' ? -1 : E.ORDER.indexOf(st.length === 'custom' ? 'normal' : st.length || 'detail');
        if (cur >= E.ORDER.length - 1) { r.rewrite = r.said.length > 0; r.failed.push('이미 가장 긴 분량이에요'); return; }
        r.mods.length = E.ORDER[cur + 1]; r.said.push(SAY.longer); return;
      }
      const x = E.applyRewrite(r.mods, o.id, now(), lines.some((l) => ko.polarity(l) > 0));
      if (x.same) { r.failed.push(x.msg.replace(/\.$/, '')); return; }
      r.mods = x.mods; if (o.id === 'natural') r.reseed = true;
      r.said.push(o.id === 'shorter' ? SAY.shorter : x.msg.replace(/\.$/, ''));
    });
    if (q.ops.length && !r.said.length) r.rewrite = false;
    r.exp.text = lines.join('\n'); r.unknown = q.unknown;
    return r;
  }
  const key = (s) => String(s).replace(/[\s.,!~]/g, '');
  const same = (a, b) => key(a) === key(b);
  const splitExp = (t) => String(t || '').split(/\n+|(?<=[.!?])\s+/).map((s) => s.trim().replace(/\.$/, '')).filter(Boolean);

  RM.request = { parse, apply, splitExp, same };
})(typeof window !== 'undefined' ? window : globalThis);
