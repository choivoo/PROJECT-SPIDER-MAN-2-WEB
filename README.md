# 테더라인: 미르항

브라우저에서 바로 실행되는 3D 오픈월드 액션 게임입니다. 중력을 다루는 **윤도하**와 소리를 다루는 **서라온**을 오가며, 줄을 걸어 항구 도시를 건너고 잿빛 조수단과 맞섭니다.

이 게임은 오리지널 작품입니다. 이름, 세계관, 외형, 이야기, 도시, 소리는 모두 이 저장소의 코드로 만들었고, 기존 상용 게임의 자산이나 캐릭터를 쓰지 않습니다.

## 실행

Node 22 이상이 필요합니다.

```bash
npm install
npm run dev        # 개발 서버
npm run build      # 타입 검사와 프로덕션 빌드 (dist/)
npm run preview    # 빌드 결과 확인 (포트 4173)
npm run build:single   # HTML 파일 하나로 묶기 (dist-single/index.html)
```

`dist/`는 정적 파일이라 어떤 정적 호스팅에도 올릴 수 있습니다. 서버나 유료 API는 쓰지 않습니다.

주소 옵션: `?webgl=1` WebGL2 강제, `?quality=low|medium|high|ultra`, `?seed=숫자` 다른 도시.

## 조작

| 동작 | 키보드·마우스 | 터치 |
| --- | --- | --- |
| 이동 / 시점 | WASD / 마우스 | 왼쪽 스틱 / 빈 곳 끌기 |
| 점프, 스윙 | Space, 공중에서 Shift 누르고 있기 | 점프, 스윙 |
| 집, 활공, 급강하·벽 붙기 | E, G, C | 집, 활공, 급강하 |
| 공격, 강타, 묶기, 당김 | 왼쪽 버튼, V, 오른쪽 버튼, R | 같은 이름의 버튼 |
| 회피, 패링·상호작용 | Q, F | 회피, 패링 |
| 능력, 도구, 도구 변경 | 1~4, T, Y | 아이콘 버튼 |
| 필살, 회복, 히어로 교대 | X, H, Tab | 위쪽 버튼 |
| 메뉴, 지도, 사진, 디버그 | Esc, M, P, F3 | II |

게임패드도 지원합니다. 전체 목록은 게임 안 **조작** 탭에 있습니다.

## 검사

```bash
npm test               # 단위·시뮬레이션 테스트 (이동, 전투, 모든 임무 완주)
npm run build && npm run test:e2e   # 실제 브라우저 시나리오 (Playwright 필요)
npm run city:report    # 도시 생성 검사
npm run assets:export && npm run assets:validate   # GLB 내보내기와 검사
```

구조는 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), 진행 상태와 한계는 [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md)를 보세요.
