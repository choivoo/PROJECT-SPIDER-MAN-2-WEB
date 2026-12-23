# 구조

시뮬레이션과 화면을 나눴습니다. `World`는 렌더러 없이 돌아가므로 테스트가 실제 물리와 규칙으로 임무를 끝까지 진행할 수 있습니다.

```
입력(키보드·패드·터치) → InputState → World.step (60Hz 고정) → EventBus → Views / Fx / Audio / Hud
                                        ├ HeroController (상태 기계, 스윙, 활공, 벽)
                                        ├ CombatSystem / AbilitySystem / Enemy
                                        ├ MissionSystem (data.ts 의 단계를 실행)
                                        └ PhysicsWorld (Rapier 캡슐, 레이캐스트, 상자)
```

| 폴더 | 내용 |
| --- | --- |
| `src/engine` | `World`(규칙), `Game`(부팅·렌더 루프·품질), `Views`(상태를 화면으로) |
| `src/traversal` | 앵커 탐색, 구속 진자 스윙, 활공 공기역학, 상태 전이표, 튜닝 값 |
| `src/characters`, `src/animation` | 히어로 정의, 코드로 만드는 스킨 메시와 동작 |
| `src/combat`, `src/abilities`, `src/enemies` | 전투 판정, 능력, 적 행동과 보스 단계 |
| `src/missions` | 임무 데이터와 실행기 |
| `src/city`, `src/rendering`, `src/traffic` | 시드 기반 도시, 셰이더, 하늘·날씨, 차량·보행자 |
| `src/save`, `src/ui`, `src/audio` | 저장, 화면 요소, 합성 음향 |

## 알아 둘 결정

- **스윙**: 줄은 벽면에 붙어 보이지만 물리 축은 좌우 편차를 30%로 줄인 지점입니다. 옆 건물에 걸어도 벽으로 빨려 들지 않습니다. 값은 `src/traversal/config.ts`에 있습니다.
- **지면 충돌체**는 약 60m 타일로 나눕니다. 큰 상자 하나로 두면 Rapier 오차로 캡슐이 가라앉습니다.
- **임무 추가**는 `src/missions/data.ts`에 단계를 적으면 됩니다. 각 단계의 시작이 체크포인트입니다.
- **렌더러**는 WebGPU를 먼저 시도하고, 안 되면 WebGL2로 바꿉니다. 장치가 끊기면 저장한 뒤 다음 실행부터 WebGL2를 씁니다.
- **저장**은 IndexedDB, localStorage, 메모리 순으로 물러나며 직전 저장본을 `.bak`으로 남깁니다. 읽을 때 항상 `sanitizeProfile`을 거칩니다.
- 브라우저 콘솔의 `__game`으로 상태를 볼 수 있고, `__game.advance(초)`로 시뮬레이션만 앞당길 수 있습니다. `?offscreen=1`은 WebGPU 픽셀 검사용입니다.
