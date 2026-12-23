# 메아리 군도 — 제1장 · 금 간 종

소리가 사라진 섬들을 되깨우는 오리지널 3D 몬스터 수집 RPG입니다. (Godot 4.4.1)
세계, 생물, 인물, 이야기, 규칙, 모델, 음악은 모두 이 프로젝트에서 새로 만들었습니다.

## 실행
1. [Godot 4.4.1](https://github.com/godotengine/godot/releases/tag/4.4.1-stable)에서 이 폴더의 `project.godot`를 열고 F5를 누릅니다.
2. Windows 빌드: `mkdir -p build/windows && godot --headless --export-release Windows build/windows/maeari.exe` (내보내기 템플릿 필요)

| 조작 | 키보드·마우스 | 패드 |
|---|---|---|
| 이동 / 달리기 | WASD / Shift | 왼쪽 스틱 / B |
| 시점 / 거리 | 마우스 / 휠 | 오른쪽 스틱 |
| 상호작용·확인 | E, Space, Enter | A |
| 메뉴 / 지도 | Tab, Esc / M | Start / Back |

## 규칙 요약
- **타임라인**: 기술마다 박(시간)이 다르고, 빠른 울림이일수록 차례가 자주 돌아옵니다.
- **음색 고리**: 북 → 유리 → 현 → 숨 → 심 → 북. 앞 음색이 뒤 음색에 강합니다.
- **균열과 열림**: 약한 음색으로 균열을 채우면 상대의 마음이 열려 차례가 밀리고 피해가 커집니다.
- **화음**: 서로 다른 세 음색을 이어 쓰면 모든 적에게 울립니다.
- **조율**: 바늘을 박자에 맞춰 멈춰 동료로 맞이합니다. 체력을 깎아도 유리해지지 않습니다.

## 에셋과 데이터 다시 만들기
```
pip install numpy scipy scikit-image pillow soundfile
python3 tools/model_forge/build.py            # 모델
python3 tools/audio_forge/build_audio.py      # 음악·효과음
python3 tools/area_builder/build_areas.py     # 지형·배치·SQLite 색인
python3 tools/model_pipeline/manifest.py sync # 라이선스 대장
tests/run_all.sh                              # 전체 검사
```
