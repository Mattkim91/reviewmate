/* 처음 열었을 때 흐름을 시험해 보는 샘플 6건. 가상의 상품이며 실제 리뷰로 올리면 안 된다. */
(function (g) {
  'use strict';
  const RM = (g.RM = g.RM || {});
  RM.samples = [
    {
      name: '초록들 대추방울토마토, 1박스, 2kg', brand: '초록들', type: '방울토마토', option: '1박스, 2kg', color: '', volume: '2kg', price: '13900', orderDate: '2026-12-08',
      features: ['국내산', '산지 직송', '숨구멍이 있는 종이 상자 포장'], origin: '국내산(충남 부여)', usage: '받은 뒤 꼭지를 떼고 냉장 보관',
      exp: { text: '단맛이 진하고 껍질이 얇아서 아이가 잘 먹었어요. 포장도 꼼꼼했어요. 다만 몇 개는 물러 있었어요.', reason: '아이 간식으로 주려고', period: '일주일', place: '집', rating: 4, mode: 'buy', repurchase: 'yes' },
    },
    {
      name: '포근결 엠보싱 아기 물티슈 캡형, 100매, 10팩', brand: '포근결', type: '물티슈', option: '캡형, 100매 10팩', color: '', volume: '100매 10팩', price: '15900', orderDate: '2026-12-02',
      features: ['엠보싱 원단', '플라스틱 캡 부착', '무향'], origin: '대한민국', usage: '변기에 버리지 말고 직사광선을 피해 보관',
      exp: { text: '도톰해서 한 장으로도 잘 닦였어요. 캡이 있어서 마르지 않고 편했어요. 한 손으로 뽑을 때 두 장씩 나올 때가 있어서 아쉬웠어요.', reason: '쓰던 물티슈가 떨어져서', period: '2주', place: '거실', rating: 4, mode: 'buy', repurchase: 'unsure' },
    },
    {
      name: '싹싹한집 식기세척기 세제 올인원 타블렛, 60개입', brand: '싹싹한집', type: '식기세척기 세제', option: '60개입 1통', color: '', volume: '60개', price: '17900', orderDate: '2026-11-28',
      features: ['낱개 수용성 필름 포장', '린스 겸용', '무향'], origin: '독일', usage: '젖은 손으로 만지지 말고 밀봉해서 보관',
      exp: { text: '', reason: '', period: '', place: '', rating: 0, mode: 'buy', repurchase: '' },
    },
    {
      name: '모아전자 GaN 65W 멀티 고속충전기 3포트 MA-65T, 1개, 화이트', brand: '모아전자', type: '고속충전기', option: '1개, 화이트', color: '화이트', volume: '1개', price: '32900', orderDate: '2026-12-10',
      features: ['최대 65W 출력', 'C타입 2포트와 A타입 1포트', '접이식 플러그'], origin: '중국', usage: '통풍이 되는 곳에서 사용',
      exp: { text: '노트북이랑 휴대폰을 같이 충전할 수 있어서 편했어요. 크기가 작아서 가방에 넣기 좋아요. 오래 충전하면 조금 뜨거워요.', reason: '충전기를 하나로 줄이려고', period: '10일', place: '사무실', rating: 5, mode: 'trial', repurchase: 'yes' },
    },
    {
      name: '데일리온 남녀공용 기모 맨투맨, 네이비, L', brand: '데일리온', type: '맨투맨', option: '네이비, L', color: '네이비 / L', volume: '1벌', price: '21900', orderDate: '2026-12-05',
      features: ['안쪽 기모 원단', '면 60%, 폴리에스터 40%', '넉넉한 핏'], origin: '베트남', usage: '뒤집어서 찬물 세탁',
      exp: { text: '안감이 부드럽고 따뜻해요. 사이즈는 평소 입는 대로 골랐더니 잘 맞았어요. 처음 빨 때 먼지가 조금 묻어나서 아쉬웠어요.', reason: '', period: '', place: '', rating: 4, mode: 'buy', repurchase: '' },
    },
    {
      name: '바른하루 오메가3 1000mg, 60캡슐, 2개', brand: '바른하루', type: '오메가3', option: '60캡슐 2개', color: '', volume: '120캡슐', price: '28900', orderDate: '2026-11-20',
      features: ['1일 1캡슐', '비타민E 함유', '개별 PTP 포장'], origin: '노르웨이산 원료', usage: '1일 1회, 1캡슐을 물과 함께 섭취',
      exp: { text: '', reason: '', period: '', place: '', rating: 0, mode: 'buy', repurchase: '' },
    },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
