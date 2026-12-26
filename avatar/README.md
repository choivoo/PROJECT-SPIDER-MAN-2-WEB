# CrimsonLock.vrm

캐릭터 시트를 기준으로 만든 VRM 0.x 아바타입니다. (MToon 셰이더, 약 18만 삼각형, 키 1.61 m)

| | |
|---|---|
| 본 | 휴머노이드 54개(손가락 30개 포함), 총 321개 |
| 표정 | 중립, A I U E O, 깜빡임(양쪽/왼쪽/오른쪽), Joy, Angry, Sorrow, Fun, Surprised |
| 흔들림 | 트윈테일, 고리 머리, 앞머리, 더듬이 머리, 코트, 치마, 리본, 자물쇠 등 |

![전신](preview/body.png)
![얼굴](preview/face.png)
![표정](preview/expressions.png)
![포즈](preview/pose.png)

## 눈이 머리카락 위에 보이는 방식

앞머리 아래쪽(`HairFront`)을 피부 다음, 눈 이전에 그립니다. 눈 흰자, 눈동자, 아이라인, 눈썹은 그 뒤에 그려서 항상 앞머리 위에 보입니다.
렌더 큐 순서: `HairFront` 2960 → 흰자 2970 → 눈동자 2972 → 하이라이트 2974 → 아이라인 2976 → 눈썹 2980.
Unity에서 재질을 바꿀 때는 이 순서를 유지해야 합니다.

## 바탕 모델과 사용 조건

- 몸과 얼굴의 바탕은 VRoid Project(pixiv Inc.)의 `AvatarSample_A`이며, 비율, 얼굴형, 눈을 시트에 맞게 고쳤습니다. 파일에 적힌 조건은 누구나 사용, 수정, 재배포, 상업 이용 가능입니다.
- 머리, 의상, 장신구와 텍스처는 `src/`의 코드로 새로 만들었습니다. 일부 문양은 캐릭터 시트에서 따왔습니다.
- VRM 메타의 사용 허가는 "본인만 사용, 재배포 금지"로 넣었습니다. 바꾸려면 `src/p_vrm.py`의 `m.meta`를 수정합니다.

## 다시 만들기

```
pip install numpy scipy pillow
python avatar/src/build.py <AvatarSample_A.vrm> <캐릭터 시트 이미지> <작업 폴더> avatar/CrimsonLock.vrm
```

바탕 VRM과 캐릭터 시트 원본은 저장소에 넣지 않았습니다. 바탕 VRM은 npm 패키지 `@v-idol/vidol-agent-sample-a`의 `model.vrm`입니다.

## 게임의 여섯 인물

`src/crew.py`는 같은 몸에서 채운, 유리안, 리아, 카엘라, 테온, 세레인을 만듭니다. 머리, 옷, 장신구는 `src/p_crew.py`에 있습니다.

```
python avatar/src/crew.py <AvatarSample_A.vrm> <작업 폴더> <나올 파일.vrm> chae
```

`CrimsonLock.vrm`은 처음에 캐릭터 시트로 만든 아바타이고 그대로 남겨 두었습니다. 게임은 새로 디자인한 채운을 씁니다.
