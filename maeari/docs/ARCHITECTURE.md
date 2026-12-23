# 구조

| 위치 | 역할 |
|---|---|
| `data/*.json` | 음색, 기술, 생물, 도구, 조율사, 이야기. 규칙 수치는 모두 여기에 있음 |
| `data/areas/*.json` | `build_areas.py`가 만든 높이, 지면 칠, 배치, 인물, 통로 |
| `scripts/core` | `Db`(읽기 전용 데이터), `Game`(진행 상태), `Look`(재질), `Sound` |
| `scripts/battle/battle_core.gd` | 노드가 없는 순수 전투 규칙. 행동을 넣으면 사건 목록을 돌려줌 |
| `scripts/battle/battle.gd`, `vfx.gd` | 사건 목록을 카메라, 동작, 이펙트로 재생. 계산은 하지 않음 |
| `scripts/world` | 지형, 하늘, 플레이어, 야생 울림이, 이벤트 진행 |
| `scripts/save/save_file.gd` | 버전, 검증값, 임시 파일 쓰기, 백업 복구, 이전 버전 변환 |
| `tools/` | 모델·음악·지역 생성기, Blender 변환기, 라이선스 대장, 검증기 |

- 생물 id와 모델 파일 이름이 같아서 GLB만 바꿔도 전투 데이터에는 영향이 없습니다.
- 모델 재질 이름은 `종류__부위`이고 `Look`이 게임 셰이더로 바꿉니다.
- 전투는 별도 장면이 아니라 현재 지형의 평평한 자리(`Terrain.arena`)에서 벌어집니다.
- 한 줄짜리 `if`/`for` 뒤에 `;`로 이은 문장은 모두 그 블록에 속합니다. 수정할 때 주의하세요.

## 외부 모델 넣기
1. `tools/model_pipeline/convert.py in.fbx out.glb --height 1.2 --max-tris 40000` (`pip install bpy`)
2. `manifest.py add creatures/이름.glb <라이선스> <출처> <제작자>`: 미승인 상태로 등록됩니다.
3. 사람이 조건을 확인한 뒤 `manifest.py approve creatures/이름.glb`. 승인되지 않은 모델이 있으면 `validate.py`가 실패합니다.
