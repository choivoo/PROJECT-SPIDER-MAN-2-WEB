/** 영구 개조와 업적 */
export const UPGRADES = [
  { id: 'atk', name: '주포 출력', desc: '모든 공격력 +6%', max: 5, cost: [400, 900, 1800, 3200, 5200] },
  { id: 'charge', name: '차지 회로', desc: '차지 게이지 충전 +10%', max: 5, cost: [300, 700, 1400, 2400, 3800] },
  { id: 'bomb', name: '폭탄 적재', desc: '시작 폭탄과 최대 보유량 +1', max: 2, cost: [1200, 3600] },
  { id: 'life', name: '예비 기체', desc: '시작 잔기 +1', max: 2, cost: [2000, 6000] },
  { id: 'power', name: '예열 장전', desc: '시작 파워 +1', max: 2, cost: [900, 2600] },
  { id: 'magnet', name: '회수 자석', desc: '아이템 흡수 범위 +30%', max: 3, cost: [250, 700, 1500] },
  { id: 'speed', name: '추진 노즐', desc: '이동 속도 +4%', max: 3, cost: [300, 800, 1700] },
  { id: 'credit', name: '정산 협상', desc: '획득 크레딧 +10%', max: 5, cost: [500, 1100, 2000, 3200, 4800] },
];
export const ACHS: { id: string; name: string; desc: string; pay: number }[] = [
  { id: 'stage1', name: '서울 상공 방어', desc: '네온 서울을 돌파', pay: 100 }, { id: 'stage2', name: '구름 위로', desc: '궤도 엘리베이터를 돌파', pay: 150 }, { id: 'stage3', name: '국경 없는 풍경', desc: '저궤도를 돌파', pay: 200 }, { id: 'stage4', name: '둥지 파괴자', desc: '소행성 성운을 돌파', pay: 300 }, { id: 'stage5', name: '빛의 가장자리', desc: '강착원반을 돌파', pay: 400 },
  { id: 'clear', name: '1945년의 새벽', desc: '스토리 모드 엔딩을 본다', pay: 1000 }, { id: 'onecc', name: '원 코인', desc: '파일럿 이상, 1스테이지부터 컨티뉴 없이 클리어', pay: 2000 }, { id: 'ace', name: '에이스', desc: '에이스 난이도 클리어', pay: 1500 }, { id: 'legend', name: '살아 있는 전설', desc: '전설 난이도 클리어', pay: 3000 }, { id: 'loop2', name: '반복되는 하루', desc: '2주차 클리어', pay: 2500 },
  { id: 'nodeath', name: '무결점 비행', desc: '한 번도 격추되지 않고 스테이지 클리어', pay: 200 }, { id: 'nobomb', name: '맨손의 파일럿', desc: '폭탄 없이 스테이지 클리어', pay: 200 }, { id: 'rankS', name: 'S 랭크', desc: '스테이지 평가 S 달성', pay: 300 },
  { id: 'combo100', name: '백 콤보', desc: '100 콤보 달성', pay: 150 }, { id: 'combo300', name: '이백 콤보', desc: '200 콤보 달성', pay: 500 }, { id: 'graze1000', name: '종이 한 장', desc: '누적 스침 1,000회', pay: 300 }, { id: 'kill1000', name: '격추왕', desc: '누적 격추 1,000기', pay: 300 }, { id: 'kill10000', name: '하늘의 주인', desc: '누적 격추 10,000기', pay: 1500 },
  { id: 'score1m', name: '백만 달러 파일럿', desc: '한 판 100만 점', pay: 200 }, { id: 'score5m', name: '천만 클럽', desc: '한 판 1,000만 점', pay: 800 }, { id: 'rush', name: '보스 사냥꾼', desc: '보스 러시 완주', pay: 1200 }, { id: 'wave10', name: '열 번째 파도', desc: '무한 모드 웨이브 10', pay: 300 }, { id: 'wave25', name: '끝을 모르는 자', desc: '무한 모드 웨이브 25', pay: 1500 }, { id: 'allships', name: '격납고 만석', desc: '모든 기체를 보유', pay: 1000 },
];
