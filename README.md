# PROJECT-SPIDER-MAN-2-WEB

## 거대한 파도 (Giant Wave)

뒤에서 말려 무너지는 파도를 피해 달리는 빅웨이브 서핑 게임입니다. 파도는 15m에서 시작해 90m까지 커집니다.

**바로 하기: https://giant-wave-surf.netlify.app** (휴대폰, 컴퓨터 모두 가능)

![웹판](docs/web.jpg)

두 가지 판이 있고 파도 모양과 규칙은 같습니다.

- **웹판** (`web/`): 브라우저에서 실행. Three.js 사용
- **Blender판** (`giant_wave_game.py`): Blender 안에서 실행. 파도, 서퍼, 하늘, 소리까지 한 파일의 코드로 생성

## 웹판

### 휴대폰 조작

| 손가락 | 동작 |
| --- | --- |
| 왼쪽 화면을 위아래로 끌기 | 파도 위아래로 이동 |
| 공중에서 왼쪽 화면을 옆으로 밀기 | 스핀 |
| 오른쪽 버튼 | 부스트, 점프, 감속 |

컴퓨터에서는 아래 Blender판과 같은 키를 쓰고, `M` 으로 소리를 끕니다. 최고 점수는 브라우저에 저장됩니다.

### 개발과 배포

```sh
cd web
npm install
npm run dev      # 개발 서버
npm test         # 파도와 규칙이 Blender판과 같은지 확인
npm run build    # web/dist 에 결과물 생성
```

Netlify 설정은 `netlify.toml` 에 있습니다. 지금 사이트는 코드를 직접 올려 배포한 것이라 GitHub에 푸시해도 자동으로 바뀌지 않습니다.
자동 배포를 원하면 Netlify 프로젝트 `giant-wave-surf` 의 설정에서 이 저장소를 연결하세요.

Blender판의 파도나 모델을 고쳤다면 `python web/tools/export_from_blender.py` (bpy 필요)로 웹판 데이터를 다시 뽑습니다. 게임 규칙은 `web/src/game.js` 에서 따로 고쳐야 합니다.
제목 글꼴은 Black Han Sans(SIL OFL 1.1, `web/public/display-font-LICENSE.txt`)에서 쓰는 글자만 추린 것이며, 화면 문구를 바꾸면 `web/tools/make_font.py` 로 다시 만듭니다.

## Blender판

![게임 화면](docs/preview.jpg)

### 실행

1. Blender 4.0 이상을 켜고 **Scripting** 탭으로 이동
2. **Open** 으로 `giant_wave_game.py` 를 열고 ▶ **Run Script** 클릭

터미널에서는 `blender --python giant_wave_game.py` 로 실행할 수 있습니다.
애드온으로 설치하면 3D 뷰의 `N` 패널 → **파도 게임** 탭에서 시작합니다.
작업하던 씬은 그대로 두고 `GiantWave` 라는 새 씬에서 실행됩니다.

### 조작

| 키 | 동작 |
| --- | --- |
| `↑` `↓` / `W` `S` | 파도 위아래로 이동. 오르내리는 리듬이 속도를 만듭니다 |
| `→` / `D` | 부스트 (에너지 사용) |
| `←` / `A` | 감속해서 배럴(파도 터널) 속으로 |
| `SPACE` | 점프, 시작. 공중에서 `←` `→` 로 스핀 |
| `C` `P` `R` `ESC` | 카메라 전환, 일시정지, 다시 시작, 종료 |

### 규칙

- 무너지는 파도에 따라잡히면 끝. 부표, 통나무, 상어에 3번 부딪혀도 끝입니다.
- 파도에 가까이 붙을수록 점수가 x2, x3, 배럴 안에서는 x5가 됩니다.
- 금색 링은 점수와 부스트 에너지를 줍니다. 연속으로 먹으면 콤보가 쌓입니다.
- 가끔 파도가 돌진합니다. 경고가 뜨면 부스트하세요.
- 최고 점수는 씬에 기록되므로, 남기려면 .blend 파일을 저장하세요.

### 바꿔 보기

파일 위쪽의 설정만 고치면 됩니다.

- `WAVE_HEIGHTS`: 단계별 파도 높이(m)
- `LEVEL_DISTANCE`: 단계가 오르는 거리
- `START_HEARTS`: 하트 개수
- `QUALITY`: 느리면 `"LOW"`
- `SOUND`: 소리 켜기/끄기
