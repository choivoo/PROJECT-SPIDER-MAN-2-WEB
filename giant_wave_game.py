# -*- coding: utf-8 -*-
"""
거대한 파도 (GIANT WAVE) - Blender 안에서 플레이하는 빅웨이브 서핑 게임
======================================================================

실행 방법
  1. Blender 4.0 이상을 켜고 상단 [Scripting] 탭으로 이동
  2. [Open] 으로 이 파일을 열고 ▶ (Run Script) 클릭  ->  바로 게임 시작
  * 애드온으로 설치해도 됩니다. 3D 뷰에서 N 키 -> [파도 게임] 탭 -> 게임 시작

조작
  ↑ / W : 파도 위로        ↓ / S : 파도 아래로 (가속)
  → / D : 부스트           ← / A : 감속 (배럴 속으로)
  SPACE : 점프 / 시작      공중에서 ← → : 스핀
  C : 카메라 전환   P : 일시정지   R : 다시 시작   ESC : 종료

외부 에셋 없이 파도, 서퍼, 하늘, 소리까지 전부 코드로 만듭니다.
원래 작업하던 씬은 건드리지 않고 "GiantWave" 라는 새 씬에서 실행됩니다.
"""

bl_info = {
    "name": "거대한 파도 (Giant Wave)",
    "author": "Giant Wave",
    "version": (1, 0, 0),
    "blender": (4, 0, 0),
    "location": "3D View > Sidebar (N) > 파도 게임",
    "description": "거대한 파도를 타는 서핑 게임",
    "category": "Game Engine",
}

import math
import random
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

# ----------------------------------------------------------------------
#  설정 - 여기 숫자만 바꿔도 게임이 달라집니다
# ----------------------------------------------------------------------
WAVE_HEIGHTS = [15, 20, 25, 32, 40, 50, 62, 76, 90]  # 단계별 파도 높이(m)
LEVEL_DISTANCE = 450      # 다음 단계까지 거리(m)
START_HEARTS = 3
QUALITY = "HIGH"          # "LOW" | "MEDIUM" | "HIGH"  (느리면 LOW)
SOUND = True

GRID_X = {"LOW": 110, "MEDIUM": 170, "HIGH": 240}[QUALITY]
GRID_S = {"LOW": 60, "MEDIUM": 84, "HIGH": 112}[QUALITY]
SPRAY_COUNT = {"LOW": 350, "MEDIUM": 800, "HIGH": 1400}[QUALITY]

SCENE_NAME = "GiantWave"
PREFIX = "GW_"
G = 9.81
TAU = math.tau


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else hi if v > hi else v


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def damp(rate, dt):
    """프레임레이트와 무관한 감쇠 보간 계수."""
    return 1.0 - math.exp(-rate * dt)


# ======================================================================
#  1. 파도 모양
#
#  파도 단면을 17개의 제어점으로 정의하고, 말리는 지점(curl)에서의 거리
#  q = (x - curl) / 파도높이 에 따라 여러 단면을 이어 붙입니다.
#      q 큼 : 아직 안 깨진 어깨 -> 가파른 벽 -> 립이 던져짐 -> 배럴 -> 거품 : q 작음
#
#  좌표: X = 서퍼 진행 방향, -Y = 해변 쪽, Z = 위
# ======================================================================
#  제어점: 0-3 앞바다, 4 골, 5-8 파도 면, 9 립 안쪽, 10 립 끝, 11 립 바깥, 12 마루, 13-16 뒤
#  값: (해변 쪽 거리, 높이)  단위는 파도 높이
_F0, _F1, _B15, _B16 = (14, -.12), (8, -.01), (-3.5, .05), (-14, -.12)

SHAPES = {
    "shoulder": [_F0, _F1, (5, 0), (3.4, .01), (2.4, .04), (1.7, .13), (1.15, .27), (.72, .41), (.4, .5),
                 (.15, .545), (0, .555), (-.15, .55), (-.4, .52), (-1.0, .4), (-2.0, .2), _B15, _B16],
    "swell": [_F0, _F1, (4.5, 0), (2.8, 0), (1.9, .03), (1.25, .2), (.8, .48), (.45, .77), (.2, .95),
              (.06, 1.02), (-.02, 1.04), (-.1, 1.03), (-.25, .98), (-.7, .78), (-1.6, .4), _B15, _B16],
    "steep": [_F0, _F1, (4.2, 0), (2.4, -.03), (1.4, -.01), (.75, .15), (.36, .45), (.16, .77), (.09, .98),
              (.1, 1.07), (.14, 1.1), (.03, 1.11), (-.2, 1.04), (-.65, .8), (-1.5, .4), _B15, _B16],
    "pitch": [_F0, _F1, (4, -.01), (2.1, -.05), (1.1, -.05), (.42, .1), (.08, .42), (.02, .77), (.16, 1.03),
              (.46, 1.13), (.86, .98), (.5, 1.23), (-.05, 1.14), (-.55, .85), (-1.4, .4), _B15, _B16],
    "barrel": [_F0, _F1, (4, -.02), (2.1, -.06), (1.05, -.08), (.27, .05), (-.1, .4), (-.07, .8), (.27, 1.08),
               (.85, 1.06), (1.42, .42), (1.02, 1.17), (.1, 1.2), (-.5, .88), (-1.4, .4), _B15, _B16],
    "closed": [_F0, _F1, (4.2, .02), (2.5, .04), (1.3, -.06), (.3, .03), (-.12, .36), (-.06, .74), (.33, .98),
               (1.0, .84), (1.85, -.1), (1.4, .88), (.25, 1.1), (-.45, .84), (-1.4, .4), _B15, _B16],
    "foam": [_F0, _F1, (5, .02), (3.6, .1), (3.0, .26), (2.6, .4), (2.2, .5), (1.8, .57), (1.4, .63),
             (1.05, .68), (.7, .71), (.35, .72), (0, .71), (-.6, .62), (-1.6, .34), _B15, _B16],
    "wash": [_F0, _F1, (5.5, .03), (4.2, .1), (3.5, .17), (3.0, .23), (2.5, .27), (2.0, .3), (1.5, .32),
             (1.1, .335), (.7, .34), (.3, .34), (-.1, .335), (-.8, .3), (-1.8, .2), _B15, _B16],
}
#  거품 / 투명하게 빛나는 정도 / 울퉁불퉁함 / 그늘 (제어점별 17개)
FOAM = {
    "shoulder": [0] * 17,
    "swell": [0] * 9 + [.05, .12, .08] + [0] * 5,
    "steep": [0] * 8 + [.05, .25, .5, .4, .15, 0, 0, 0, 0],
    "pitch": [0, 0, 0, 0, 0, .04, .06, .05, .06, .28, .95, .6, .3, .1, 0, 0, 0],
    "barrel": [0, 0, 0, .15, .16, .1, .08, .06, .06, .3, 1, .75, .4, .2, .05, 0, 0],
    "closed": [0, 0, .5, 1, .6, .3, .16, .12, .2, .55, 1, 1, .6, .35, .15, 0, 0],
    "foam": [0, .1, .7, 1, 1, 1, 1, 1, 1, 1, 1, 1, .95, .7, .4, .1, 0],
    "wash": [0, .3, .8, .9, .95, 1, 1, 1, .9, .85, .8, .75, .7, .6, .45, .2, 0],
}
GLOW = {
    "shoulder": [0] * 8 + [.08, .14, .16, .12, .04, 0, 0, 0, 0],
    "swell": [0] * 6 + [.04, .16, .36, .5, .5, .3, .1, 0, 0, 0, 0],
    "steep": [0] * 5 + [.02, .12, .34, .66, .85, .8, .5, .15, 0, 0, 0, 0],
    "pitch": [0] * 5 + [.05, .18, .46, .85, 1, .8, .6, .2, 0, 0, 0, 0],
    "barrel": [0] * 5 + [.08, .22, .5, .85, 1, .7, .6, .25, 0, 0, 0, 0],
    "closed": [0] * 5 + [.08, .18, .35, .5, .6, .4, .3, .1, 0, 0, 0, 0],
    "foam": [0] * 17,
    "wash": [0] * 17,
}
ROUGH = {
    "shoulder": [0] * 17, "swell": [0] * 17, "steep": [0] * 17,
    "pitch": [0] * 10 + [.12, .1] + [0] * 5,
    "barrel": [0] * 9 + [.05, .35, .2, .05, 0, 0, 0, 0],
    "closed": [0, 0, .3, .5, .15, 0, 0, 0, 0, .1, .8, .6, .2, .05, 0, 0, 0],
    "foam": [0, 0, .5, .9, 1, 1, 1, 1, 1, 1, 1, 1, .8, .5, .2, 0, 0],
    "wash": [0, 0, .3, .5, .6, .6, .6, .6, .6, .55, .5, .5, .4, .3, .15, 0, 0],
}
SHADE = {                          # 배럴 안쪽 그늘
    "shoulder": [0] * 17, "swell": [0] * 17,
    "steep": [0] * 7 + [.05, .12, .1] + [0] * 7,
    "pitch": [0] * 4 + [.06, .2, .34, .46, .5, .35, .1] + [0] * 6,
    "barrel": [0] * 3 + [.08, .3, .55, .72, .78, .74, .55, .2] + [0] * 6,
    "closed": [0] * 3 + [.2, .65, .88, .95, .95, .9, .7, .2] + [0] * 6,
    "foam": [0] * 17, "wash": [0] * 17,
}
KEY_Q = [("wash", -7.5), ("foam", -3.0), ("closed", -1.0), ("barrel", .05),
         ("pitch", 1.0), ("steep", 2.2), ("swell", 4.6), ("shoulder", 11.0)]

FACE_T0, FACE_T1 = 3.9, 9.2       # 서퍼가 탈 수 있는 면: 제어점 4(골) ~ 9(마루)


class WaveField:
    """파도 표면. (x, s) -> 3D 위치. 화면의 메쉬와 게임 로직이 같은 함수를 씁니다."""

    Q0, Q1, NQ = -14.0, 26.0, 1000

    def __init__(self):
        keys = np.array([np.column_stack([SHAPES[n], FOAM[n], GLOW[n], ROUGH[n], SHADE[n]]) for n, _ in KEY_Q], float)
        keys[..., 0] *= -1.0                                  # 해변 쪽 = -Y
        kq = np.array([q for _, q in KEY_Q])

        # q 방향: 3차 에르미트 보간 -> 표로 저장
        slope = np.gradient(keys, kq, axis=0)
        slope[0] = slope[-1] = 0.0
        q = np.linspace(self.Q0, self.Q1, self.NQ)
        qc = np.clip(q, kq[0], kq[-1])
        i = np.clip(np.searchsorted(kq, qc, side="right") - 1, 0, len(kq) - 2)
        d = (kq[i + 1] - kq[i])[:, None, None]
        t = ((qc - kq[i]))[:, None, None] / d
        t2, t3 = t * t, t * t * t
        ctrl = ((2 * t3 - 3 * t2 + 1) * keys[i] + (t3 - 2 * t2 + t) * d * slope[i]
                + (3 * t2 - 2 * t3) * keys[i + 1] + (t3 - t2) * d * slope[i + 1])
        ctrl[..., 2:] = np.clip(ctrl[..., 2:], 0.0, 1.0)

        # 단면 방향: 3차 B-스플라인. 파도 면과 립에 정점을 몰아줍니다.
        dens_t = [0, 2, 3, 4, 5, 8, 9, 11, 12, 14, 16]
        dens_w = [2, 3, 5, 8, 11, 12, 16, 16, 9, 4, 2]
        fine = np.linspace(0, 16, 2000)
        cum = np.cumsum(np.interp(fine, dens_t, dens_w))
        cum = (cum - cum[0]) / (cum[-1] - cum[0])
        self.ts = np.interp(np.linspace(0, 1, GRID_S), cum, fine)
        self.table = (self._basis(self.ts) @ ctrl).astype(np.float32)      # (NQ, GRID_S, 6)

        # 서퍼가 올라갈 수 있는 최대 높이: 면이 수직을 넘어 뒤집히는 곳까지
        s = np.linspace(0, 1, 120)
        pts = self.sample(q, np.zeros(1), 1.0, s_all=s)
        dy, dz = np.gradient(pts[..., 0], axis=1), np.gradient(pts[..., 1], axis=1)
        over = (dy < 0.10 * np.hypot(dy, dz)) & (s > 0.25)
        first = np.where(over.any(axis=1), s[over.argmax(axis=1)], 1.0)
        self.smax_table = np.convolve(np.pad(first, 12, mode="edge"), np.ones(25) / 25, "valid")

    @staticmethod
    def _basis(ts, m=17):
        ts = np.asarray(ts, float)
        i = np.clip(np.floor(ts).astype(int), 0, m - 2)
        f = ts - i
        w = np.stack([(1 - f) ** 3, 3 * f ** 3 - 6 * f ** 2 + 4,
                      -3 * f ** 3 + 3 * f ** 2 + 3 * f + 1, f ** 3], 1) / 6.0
        out = np.zeros((len(ts), m))
        for k in range(4):
            np.add.at(out, (np.arange(len(ts)), np.clip(i + k - 1, 0, m - 1)), w[:, k])
        return out

    def _qi(self, q):
        f = np.clip((np.asarray(q, float) - self.Q0) / (self.Q1 - self.Q0) * (self.NQ - 1), 0, self.NQ - 1.001)
        i = f.astype(int)
        return i, f - i

    def columns(self, q):
        """메쉬용: q 배열의 단면 전체를 한 번에. (len(q), GRID_S, 6)"""
        i, f = self._qi(q)
        f = f[:, None, None].astype(np.float32)
        return self.table[i] * (1 - f) + self.table[i + 1] * f

    def sample(self, q, s, height, s_all=None):
        """점 단위 평가. s: 0=골, 1=마루. (.., 6) y,z 는 미터."""
        q = np.atleast_1d(np.asarray(q, float))
        s = np.atleast_1d(np.asarray(s, float)) if s_all is None else s_all
        g = np.interp(FACE_T0 + (FACE_T1 - FACE_T0) * s, self.ts, np.arange(GRID_S))
        j = np.clip(g.astype(int), 0, GRID_S - 2)
        fj = (g - j)[..., None]
        i, fi = self._qi(q)
        if s_all is None:
            fi = fi[:, None]
            a = self.table[i, j] * (1 - fj) + self.table[i, j + 1] * fj
            b = self.table[i + 1, j] * (1 - fj) + self.table[i + 1, j + 1] * fj
        else:
            a = self.table[i][:, j] * (1 - fj) + self.table[i][:, j + 1] * fj
            b, fi = a, 0.0
        r = a * (1 - fi) + b * fi
        r[..., :2] *= height
        return r

    def smax(self, q):
        return float(np.interp(q, np.linspace(self.Q0, self.Q1, self.NQ), self.smax_table))

    @staticmethod
    def warp(q, x, height, t):
        """립 끝선이 일직선이 되지 않게 단면을 앞뒤로 살짝 밀어 줍니다."""
        ragged = .10 * np.sin(x * 3.1 / height + t * .7) + .06 * np.sin(x * 7.7 / height - t * 1.1)
        return q + ragged * np.exp(-((q - .8) / 1.6) ** 2)

    @staticmethod
    def displace(x, y, z, rough, height, t):
        """잔물결 + 거품의 울퉁불퉁한 덩어리. y, z 를 돌려줍니다."""
        a = 0.10 + 0.004 * height
        chop = a * (np.sin(x * .21 + y * .13 + t * 1.3) + .7 * np.sin(x * .37 - y * .29 - t * 1.7)
                    + .5 * np.sin(x * .09 + z * .33 + t * .9))
        k = 9.0 / height
        lump = (np.abs(np.sin(x * k + 1.7 * np.sin(z * k + t * 1.9) + t * .8))
                + .6 * np.abs(np.sin(x * k * 2.1 - y * k * 1.7 + t * 2.6))
                + .4 * np.abs(np.sin(z * k * 3.3 + x * k * 1.3 - t * 3.4))) - .8
        lump = lump * rough * height * .11
        return y + chop * .35 - lump * .6, z + chop * .6 + lump


# ======================================================================
#  2. 게임 규칙 (화면과 무관한 순수 로직)
# ======================================================================
class Thing:
    """코인 링 또는 장애물."""
    __slots__ = ("kind", "x", "s", "s0", "amp", "phase", "alive")

    def __init__(self, kind, x, s, amp=0.0):
        self.kind, self.x, self.s, self.s0 = kind, x, s, s
        self.amp, self.phase, self.alive = amp, random.random() * TAU, True


OBSTACLES = ("buoy", "log", "shark")
RADIUS = {"ring": 2.3, "buoy": 1.5, "log": 1.9, "shark": 2.0}


class Game:
    def __init__(self, field, best=0):
        self.field = field
        self.best = best
        self.mode = "title"           # title -> play -> wipeout -> over
        self.reset()

    # ---- 상태 ---------------------------------------------------------
    def reset(self):
        self.t = 0.0
        self.mode_t = 0.0
        self.level = 0
        self.height = float(WAVE_HEIGHTS[0])
        self.x = 0.0
        self.curl = -2.6 * self.height
        self.s, self.th, self.v = 0.62, 0.0, 1.05
        self.air, self.h, self.vh, self.spin = False, 0.0, 0.0, 0.0
        self.spin_rate = 0.0
        self.air_t = 0.0
        self.energy, self.hearts, self.inv = 0.6, START_HEARTS, 0.0
        self.score, self.rings, self.combo, self.combo_t = 0.0, 0, 0, 0.0
        self.tube, self.tube_t, self.tube_best = False, 0.0, 0.0
        self.rush_in, self.rush_t = 20.0, 0.0
        self.shake = 0.0
        self.things = []
        self.next_x = 90.0
        self.message, self.message_t = "", 0.0
        self.popups = []              # (글자, 남은 시간)
        self.events = []              # 소리 / 물보라용 이벤트
        self.record_broken = False
        self.new_best = False
        self.boosting = False
        self.cause = ""

    @property
    def q(self):
        return (self.x - self.curl) / self.height

    @property
    def curl_speed(self):
        v = 1.5 * math.sqrt(G * self.height) * (1.0 + 0.015 * self.level)
        return v * (1.17 if self.rush_t > 0 else 1.0)

    @property
    def scale(self):
        """파도가 커질수록 서퍼/아이템을 살짝 키워서 잘 보이게."""
        return 1.35 + self.height / 60.0

    @property
    def multiplier(self):
        q = self.q
        return 5 if self.tube else 3 if q < 2.0 else 2 if q < 3.6 else 1

    @property
    def speed_kmh(self):
        return self.v * self.curl_speed * 3.6

    def say(self, text, secs=2.2):
        self.message, self.message_t = text, secs

    def pop(self, text):
        self.popups.append([text, 1.4])
        del self.popups[:-4]

    # ---- 진행 ---------------------------------------------------------
    def start(self):
        self.reset()
        self.mode = "play"
        self.say("파도를 타라!  ↑ ↓ 로 오르내리며 속도를 만드세요", 3.5)

    def step(self, dt, keys, jump=False):
        self.t += dt
        self.mode_t += dt
        self.message_t = max(0.0, self.message_t - dt)
        for p in self.popups:
            p[1] -= dt
        self.popups = [p for p in self.popups if p[1] > 0]
        self.shake = max(0.0, self.shake - dt * 1.6)

        if self.mode == "title":
            keys, jump = autopilot(self)
            self._ride(dt, keys, jump)
            self.hearts = START_HEARTS
        elif self.mode == "play":
            self._ride(dt, keys, jump)
            self._progress(dt)
        else:
            self._tumble(dt)

    def _ride(self, dt, keys, jump):
        up, down = "up" in keys, "down" in keys
        fast, slow = "right" in keys, "left" in keys
        q, vc = self.q, self.curl_speed
        smax = self.field.smax(q)

        # 말리는 지점이 가까울수록(포켓) 파도의 힘이 셉니다
        pocket = float(np.interp(q, [-1, .2, 1.2, 3, 6, 10], [.86, .98, 1.1, 1.0, .74, .45]))
        zone = max(.35, 1.0 - ((self.s - .62) / .62) ** 2)
        self.boosting = False

        if not self.air:
            aim = .95 * (up - down)
            self.th += (aim - self.th) * damp(5.0, dt)
            steep = .35 + .65 * math.sin(math.pi * clamp(self.s * .85 + .08))
            pump = .72 + .80 * min(1.0, 1.6 * abs(math.sin(self.th)))         # 오르내려야 속도가 붙는다
            acc = (.58 - .006 * self.level) * pocket * zone * pump - .85 * steep * math.sin(self.th) - .56 * self.v ** 2
            if fast and self.energy > 0.02:
                acc += .62
                self.energy = max(0.0, self.energy - .34 * dt)
                self.boosting = True
            else:
                self.energy = min(1.0, self.energy + (.09 if self.tube else .03) * dt)
            if slow:
                acc -= .75
            self.v = clamp(self.v + acc * dt, .5, 1.75)
            self.s += (self.v * math.sin(self.th) * .62 + .02 * steep) * dt

            if self.s > smax - .015:
                if smax > .93 and self.th > .4 and self.v > .72:      # 립을 박차고 에어!
                    self._launch(11.5 + 5.0 * self.v, lip=True)
                else:
                    self.th = min(self.th, 0.0)
                self.s = min(self.s, smax - .015)
            if self.s < .03:
                self.s = .03
                self.th = max(self.th, 0.0)
            if jump and not self.air:
                self._launch(9.0 + 2.0 * self.v)
        else:
            self.air_t += dt
            turn = (1 if fast else 0) - (1 if slow else 0)
            if turn:
                self.spin_rate = 6.6 * turn
            else:                                                     # 손을 떼면 바른 자세로
                goal = round(self.spin / TAU) * TAU
                self.spin_rate = clamp((goal - self.spin) * 7.0, -7.0, 7.0)
            self.spin += self.spin_rate * dt
            self.vh -= G * 1.35 * dt
            self.h += self.vh * dt * self.scale / 1.6
            self.th += (.5 * (up - down) - self.th) * damp(2.0, dt)
            self.s += ((.6 - self.s) * .55 + .16 * math.sin(self.th)) * dt
            self.s = clamp(self.s, .06, smax - .02)
            if self.h <= 0.0 and self.vh < 0.0:
                self._land()

        self.x += self.v * vc * math.cos(self.th * .4) * dt
        self.curl += vc * dt
        # 어깨 너머로 너무 멀리 도망가면 파도가 따라붙습니다
        self.curl = max(self.curl, self.x - 9.0 * self.height)

        # 배럴(파도 터널) 판정
        q = self.q
        was = self.tube
        self.tube = (not self.air) and -.8 < q < 1.05 and self.s < .9
        if self.tube:
            self.tube_t += dt
            self.tube_best = max(self.tube_best, self.tube_t)
            if self.tube_t > .35 and self.tube_t - dt <= .35:
                self.say("배럴!!  점수 5배", 1.6)
                self.events.append("tube")
        elif was:
            if self.tube_t > 1.0 and self.mode == "play":
                bonus = int(self.tube_t * 400)
                self.score += bonus
                self.pop("배럴 탈출  +%d" % bonus)
            self.tube_t = 0.0

        self.shake = max(self.shake, clamp((1.6 - q) / 2.4) * .55)
        self._things(dt)

    def _launch(self, power, lip=False):
        self.air, self.air_t, self.spin, self.h = True, 0.0, 0.0, .05
        self.vh = power
        self.events.append("jump")
        if lip:
            self.say("에어!  ← → 로 스핀", 1.4)

    def _land(self):
        self.air, self.h, self.vh = False, 0.0, 0.0
        turns = round(self.spin / TAU)
        off = abs(self.spin - turns * TAU)
        self.spin = 0.0
        self.events.append("land")
        if off > 1.15:
            self.v = max(.55, self.v * .62)
            self.combo = 0
            self.shake = .8
            self.pop("착지 실패!")
            return
        self.v = min(1.6, self.v + .14 + .1 * abs(turns))
        pts = int(self.air_t * 150) + abs(turns) * 600
        if self.mode == "play" and (turns or self.air_t > 1.4):
            self.score += pts * self.multiplier
            name = "%d° 스핀" % (abs(turns) * 360) if turns else "에어"
            self.pop("%s  +%d" % (name, pts * self.multiplier))
            self.energy = min(1.0, self.energy + .2 * abs(turns))

    def _progress(self, dt):
        """점수, 단계 상승, 돌진 이벤트, 게임오버."""
        self.score += self.v * self.curl_speed * dt * self.multiplier
        self.inv = max(0.0, self.inv - dt)
        self.combo_t -= dt
        if self.combo_t <= 0:
            self.combo = 0

        level = min(int(self.x // LEVEL_DISTANCE), len(WAVE_HEIGHTS) - 1)
        if level > self.level:
            self.level = level
            self.say("%d단계 - 파도 %dm!" % (level + 1, WAVE_HEIGHTS[level]), 3.0)
            self.events.append("level")
            self.shake = 1.0
        target = WAVE_HEIGHTS[self.level]
        if self.height < target:
            q = self.q                                                # 커지는 동안 거리 비율 유지
            self.height = min(target, self.height + max(1.0, target * .09) * dt)
            self.curl = self.x - q * self.height
        if self.height > 26.21 and not self.record_broken:
            self.record_broken = True
            self.say("실제 세계 기록 26.2m 돌파!", 3.0)

        self.rush_t = max(0.0, self.rush_t - dt)
        before = self.rush_in
        self.rush_in -= dt
        if before > 2.0 >= self.rush_in:
            self.say("경고!  파도가 덮쳐온다 - 부스트!", 2.4)
            self.events.append("warn")
        if self.rush_in <= 0:
            self.rush_t, self.rush_in = 5.0, random.uniform(20, 28)
            self.shake = 1.0

        if self.q < -.8:
            self.wipeout("파도에 삼켜졌습니다")

    def _things(self, dt):
        """링과 장애물 생성, 이동, 충돌."""
        ahead = self.x + 8 * self.height + 160
        while self.next_x < ahead:
            self._spawn()
        k = self.scale / 1.6
        face = 1.35 * self.height
        keep = []
        for o in self.things:
            if o.amp:
                o.s = clamp(o.s0 + o.amp * math.sin(self.t * 1.1 + o.phase), .06, .92)
            if (o.x - self.curl) / self.height < -.6 or o.x < self.x - 60:
                continue
            keep.append(o)
            if not o.alive:
                continue
            r = RADIUS[o.kind] * k
            dx, ds = abs(o.x - self.x), abs(o.s - self.s) * face
            if dx > r + 1.0 or ds > r:
                continue
            if o.kind == "ring":
                if self.h < 4.5 * k:
                    o.alive = False
                    self._collect()
            elif self.h < 1.7 * k and self.inv <= 0 and self.mode == "play":
                o.alive = False
                self._hit(o)
        self.things = keep

    def _spawn(self):
        gap = self.curl_speed * lerp(1.55, .85, clamp(self.level / 7))
        x = self.next_x
        if random.random() < .46:                                     # 물결 모양 링 줄
            n = random.randint(5, 8)
            mid, amp = random.uniform(.35, .65), random.uniform(.12, .26)
            ph = random.random() * TAU
            step = self.curl_speed * .32
            for i in range(n):
                self.things.append(Thing("ring", x + i * step, clamp(mid + amp * math.sin(ph + i * .6), .1, .88)))
            self.next_x = x + n * step + gap * .6
        else:
            kind = random.choice(OBSTACLES)
            amp = random.uniform(.12, .28) if kind == "shark" else 0.0
            s = random.uniform(.12, .85)
            self.things.append(Thing(kind, x, s, amp))
            if random.random() < .12 * self.level:                    # 뒤로 갈수록 두 개씩
                self.things.append(Thing(random.choice(("buoy", "log")), x + 3, (s + random.uniform(.35, .6)) % .85 + .05))
            self.next_x = x + gap
        self.next_x += random.uniform(0, gap * .35)

    def _collect(self):
        if self.mode != "play":
            return
        self.rings += 1
        self.combo, self.combo_t = self.combo + 1, 2.2
        pts = 50 * min(self.combo, 10) * self.multiplier
        self.score += pts
        self.energy = min(1.0, self.energy + .07)
        self.events.append("ring")
        if self.combo % 5 == 0:
            self.pop("콤보 x%d  +%d" % (self.combo, pts))

    def _hit(self, o):
        self.hearts -= 1
        self.inv = 2.0
        self.v = max(.6, self.v * .72)
        self.combo = 0
        self.shake = 1.0
        self.events.append("hit")
        name = {"buoy": "부표", "log": "통나무", "shark": "상어"}[o.kind]
        self.pop("%s 충돌!" % name)
        if self.hearts <= 0:
            self.wipeout("%s에 부딪혀 넘어졌습니다" % name)

    def wipeout(self, cause):
        self.mode, self.mode_t, self.cause = "wipeout", 0.0, cause
        self.new_best = self.score > self.best
        self.best = max(self.best, int(self.score))
        self.shake = 1.5
        self.tube = False
        self.vh, self.air = 7.0, True
        self.events.append("wipeout")

    def _tumble(self, dt):
        """넘어진 뒤: 파도가 서퍼를 집어삼키는 슬로모션."""
        slow = .45
        d = dt * slow
        self.curl += self.curl_speed * d
        self.x += self.curl_speed * .55 * d * max(0.0, 1 - self.mode_t * .3)
        self.spin += 7 * d
        self.vh -= G * d
        self.h = max(-1.5, self.h + self.vh * d)
        self.s = max(.12, self.s - .1 * d)
        self.shake = max(self.shake, .5 * clamp(1 - self.mode_t / 3))
        if self.mode == "wipeout" and self.mode_t > 2.2:
            self.mode = "over"


def autopilot(g):
    """타이틀 화면 시연용 자동 플레이."""
    keys = set()
    goal = .55 + .27 * math.sin(g.t * 1.5)
    for o in g.things:
        if o.kind != "ring" and o.alive and 0 < o.x - g.x < g.curl_speed * 1.3 and abs(o.s - g.s) < .22:
            goal = o.s - .32 if o.s > .5 else o.s + .32
    if goal > g.s + .05:
        keys.add("up")
    elif goal < g.s - .05:
        keys.add("down")
    if g.q < 1.5:
        keys.add("right")
    if g.q > 3.4:
        keys.add("left")
    return keys, False


# ======================================================================
#  3. 씬 만들기 (메쉬, 재질, 조명)
# ======================================================================
def purge():
    """이전 실행에서 만든 게임 데이터만 삭제 (사용자 데이터는 그대로)."""
    for ob in [o for o in bpy.data.objects if o.name.startswith(PREFIX)]:
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.worlds):
        for d in [d for d in coll if d.name.startswith(PREFIX)]:
            coll.remove(d)


def upload(mesh, **attrs):
    """numpy 배열을 메쉬 속성으로 복사. float32 로 속성에 직접 쓰는 게 가장 빠릅니다."""
    for name, arr in attrs.items():
        key = "vector" if arr.shape[-1:] == (3,) else "value"
        mesh.attributes[name].data.foreach_set(key, np.ascontiguousarray(arr, np.float32).ravel())
    if "position" in attrs:                                           # 4.0 은 이걸 해야 경계 상자와 법선이 갱신됨
        mesh.vertices[0].co = attrs["position"].reshape(-1, 3)[0]
    mesh.update()


def new_object(scene, name, data):
    ob = bpy.data.objects.new(PREFIX + name, data)
    scene.collection.objects.link(ob)
    return ob


def make_mesh(name, verts, faces, mats=(), face_mats=None, smooth_shade=True):
    me = bpy.data.meshes.new(PREFIX + name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    for m in mats:
        me.materials.append(m)
    if face_mats is not None:
        me.polygons.foreach_set("material_index", np.asarray(face_mats, dtype=np.int32))
    me.polygons.foreach_set("use_smooth", np.full(len(me.polygons), smooth_shade, dtype=bool))
    me.update()
    return me


class Builder:
    """여러 기본 도형을 하나의 메쉬로 합치는 작은 도구."""

    def __init__(self):
        self.v, self.f, self.m = [], [], []

    def add(self, verts, faces, mat=0):
        o = len(self.v)
        self.v += [tuple(p) for p in verts]
        self.f += [tuple(i + o for i in f) for f in faces]
        self.m += [mat] * len(faces)

    def tube(self, path, radii, mat=0, n=12, squash=1.0):
        """점들을 따라가는 관 (양 끝이 막힌)."""
        path = [Vector(p) for p in path]
        verts, faces = [], []
        for i, p in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            a = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized()
            b = d.cross(a)
            for k in range(n):
                c = TAU * k / n
                verts.append(p + a * math.cos(c) * radii[i] * squash + b * math.sin(c) * radii[i])
        for i in range(len(path) - 1):
            for k in range(n):
                k2 = (k + 1) % n
                faces.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
        faces.append(tuple(range(n))[::-1])
        faces.append(tuple(range((len(path) - 1) * n, len(path) * n)))
        self.add(verts, faces, mat)

    def limb(self, a, b, ra, rb, mat=0):
        """둥근 끝을 가진 팔다리."""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        path, rad = [], []
        for t in (-.98, -.8, -.4, 0):
            path.append(a + d * ra * t)
            rad.append(ra * math.sqrt(1 - t * t))
        for t in (0, .4, .8, .98):
            path.append(b + d * rb * t)
            rad.append(rb * math.sqrt(1 - t * t))
        self.tube(path, rad, mat)

    def ball(self, c, r, mat=0, sz=1.0):
        c = Vector(c)
        ts = [math.pi * i / 10 for i in range(11)]
        self.tube([c + Vector((0, 0, -math.cos(t) * r * sz)) for t in ts], [max(.004, math.sin(t) * r) for t in ts], mat, 16)

    def mesh(self, name, mats, smooth_shade=True):
        return make_mesh(name, self.v, self.f, mats, self.m, smooth_shade)


# ---- 재질 -------------------------------------------------------------
class Nodes:
    """노드 연결을 짧게 쓰기 위한 도우미."""

    def __init__(self, tree):
        self.tree = tree
        tree.nodes.clear()

    def __call__(self, kind, inputs=None, **props):
        n = self.tree.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            if isinstance(v, bpy.types.NodeSocket):
                self.tree.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n

    def math(self, op, a, b=0.0, c=0.0):
        return self("ShaderNodeMath", {0: a, 1: b, 2: c}, operation=op).outputs[0]

    def ramp(self, v, lo, hi, a=0.0, b=1.0):
        return self("ShaderNodeMapRange", {"Value": v, "From Min": lo, "From Max": hi, "To Min": a, "To Max": b},
                    interpolation_type="SMOOTHSTEP").outputs[0]

    def mix(self, fac, a, b):
        n = self("ShaderNodeMix", data_type="RGBA")
        for idx, v in ((0, fac), (6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket):
                self.tree.links.new(v, n.inputs[idx])
            else:
                n.inputs[idx].default_value = v
        return n.outputs[2]

    def attr(self, name):
        return self("ShaderNodeAttribute", attribute_name=name)

    def noise(self, vec, scale, detail=3.0, rough=.55):
        return self("ShaderNodeTexNoise", {"Vector": vec, "Scale": scale, "Detail": detail, "Roughness": rough}).outputs[0]

    def out(self, shader, kind="ShaderNodeOutputMaterial"):
        self(kind, {"Surface": shader})


def new_material(name, alpha=False, shadow=True):
    m = bpy.data.materials.new(PREFIX + name)
    if m.node_tree is None:                                          # 5.0 부터는 처음부터 노드가 있음
        m.use_nodes = True
    if alpha:
        if hasattr(m, "surface_render_method"):
            m.surface_render_method = "BLENDED"
        elif hasattr(m, "blend_method"):
            m.blend_method = "BLEND"
    if not shadow and hasattr(m, "shadow_method"):                    # 4.0 / 4.1
        m.shadow_method = "NONE"
    return m, Nodes(m.node_tree)


def add_haze(n, shader, near, far, most):
    """카메라에서 멀수록 지평선 색으로 흐려지게."""
    dist = n("ShaderNodeCameraData").outputs["View Distance"]
    haze = n("ShaderNodeEmission", {"Color": HORIZON, "Strength": .82}).outputs[0]
    return n("ShaderNodeMixShader", {0: n.ramp(dist, near, far, 0, most), 1: shader, 2: haze}).outputs[0]


def flat_material(name, color, rough=.5, metal=0.0, glow=0.0, haze=False):
    m, n = new_material(name)
    shader = n("ShaderNodeBsdfPrincipled", {
        "Base Color": (*color, 1), "Roughness": rough, "Metallic": metal,
        "Emission Color": (*color, 1), "Emission Strength": glow}).outputs[0]
    n.out(add_haze(n, shader, 200, 4200, .85) if haze else shader)
    m.diffuse_color = (*color, 1)
    return m


HORIZON = (1.0, .54, .30, 1)      # 노을 지평선 색 = 안개 색
SUN_DIR = Vector((.90, -.20, .34)).normalized()   # 해가 떠 있는 방향 (파도 앞쪽 낮은 하늘)


def water_material():
    m, n = new_material("Water", shadow=False)
    flow = n.attr("flow").outputs["Vector"]                       # (x, 면을 따라간 거리, 0) 미터
    data = n("ShaderNodeSeparateXYZ", {0: n.attr("wdata").outputs["Vector"]})
    foam_v, glow_v, high = data.outputs[0], data.outputs[1], data.outputs[2]
    lit = n.math("SUBTRACT", 1.0, n.math("MULTIPLY", n.attr("shade").outputs["Fac"], .82))

    def stretched(sx, sy):
        return n("ShaderNodeVectorMath", {0: flow, 1: (sx, sy, 1)}, operation="MULTIPLY").outputs[0]

    streak = n.noise(stretched(.42, .055), 1.0, 5, .62)           # 면을 타고 오르는 물줄기
    lace = n.noise(stretched(.33, .24), 1.0, 7, .68)              # 레이스 같은 거품
    ripple = n.noise(stretched(.50, .22), 1.0, 3, .5)

    # 거품: 정점 값 + 노이즈로 가장자리를 뜯어냄
    pattern = n.math("ADD", n.math("MULTIPLY", lace, .75), n.math("MULTIPLY", streak, .25))
    edge = n.math("ADD", pattern, n.math("MULTIPLY", foam_v, .95))
    foam = n.ramp(edge, .74, 1.02)
    # 면 위에 남은 가느다란 거품 줄
    line = n.ramp(n.math("ABSOLUTE", n.math("SUBTRACT", lace, .5)), 0, .045, 1, 0)
    patch = n.ramp(n.noise(stretched(.045, .02), 1.0, 2), .46, .66)
    foam = n.math("MAXIMUM", foam, n.math("MULTIPLY", n.math("MULTIPLY", line, patch), .55))

    deep = n.mix(high, (.001, .013, .032, 1), (.003, .062, .090, 1))
    deep = n.mix(n.ramp(streak, .42, .70, 0, .5), deep, (.006, .105, .13, 1))
    body = n.mix(glow_v, deep, (.02, .46, .38, 1))
    color = n.mix(foam, body, (.86, .93, .95, 1))
    color = n("ShaderNodeVectorMath", {0: color, "Scale": lit}, operation="SCALE").outputs[0]

    bump = n("ShaderNodeBump", {"Height": n.math("ADD", ripple, n.math("MULTIPLY", foam, .5)),
                                "Strength": .5, "Distance": .8})
    shader = n("ShaderNodeBsdfPrincipled", {
        "Base Color": color, "Roughness": n.ramp(foam, 0, 1, .2, .85), "IOR": 1.33,
        "Normal": bump.outputs[0],
        "Emission Color": n.mix(foam, (.02, .55, .45, 1), (.7, .8, .85, 1)),
        "Emission Strength": n.math("MULTIPLY", lit, n.math("ADD", n.math("MULTIPLY", glow_v, .26), n.math("MULTIPLY", foam, .12)))})

    # 거리 안개로 바다와 하늘을 자연스럽게 연결
    n.out(add_haze(n, shader.outputs[0], 120, 1900, .97))
    return m


def soft_material(name, radial):
    """물보라(동그란 점) / 보드 자국용 반투명 흰색."""
    m, n = new_material(name, alpha=True, shadow=False)
    alpha = n.attr("fade").outputs["Fac"]
    if radial:
        uv = n("ShaderNodeSeparateXYZ", {0: n("ShaderNodeUVMap").outputs[0]})
        dx, dy = n.math("SUBTRACT", uv.outputs[0], .5), n.math("SUBTRACT", uv.outputs[1], .5)
        r = n.math("SQRT", n.math("ADD", n.math("MULTIPLY", dx, dx), n.math("MULTIPLY", dy, dy)))
        alpha = n.math("MULTIPLY", alpha, n.ramp(r, .08, .5, 1, 0))
    else:
        nz = n.noise(n.attr("flow").outputs["Vector"], .9, 5, .7)
        alpha = n.math("MULTIPLY", alpha, n.ramp(nz, .3, .62, .1, 1))
    white = n("ShaderNodeBsdfPrincipled", {"Base Color": (.9, .95, .97, 1), "Roughness": 1.0, "Alpha": alpha,
                                          "Emission Color": (1, .93, .87, 1), "Emission Strength": .38})
    n.out(white.outputs[0])
    return m


def make_world(scene):
    w = bpy.data.worlds.new(PREFIX + "Sky")
    if w.node_tree is None:                                          # 5.0 부터는 처음부터 노드가 있음
        w.use_nodes = True
    n = Nodes(w.node_tree)
    d = n("ShaderNodeTexCoord").outputs["Generated"]
    z = n("ShaderNodeSeparateXYZ", {0: d}).outputs[2]
    ramp = n("ShaderNodeValToRGB", {0: z})
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.0, HORIZON
    e[1].position, e[1].color = 1.0, (.03, .10, .30, 1)
    for pos, col in ((.07, (.95, .50, .30, 1)), (.2, (.50, .42, .50, 1)), (.45, (.10, .23, .48, 1))):
        k = e.new(pos)
        k.color = col
    cloud_v = n("ShaderNodeVectorMath", {0: d, 1: (1.6, 1.6, 9)}, operation="MULTIPLY").outputs[0]
    cloud = n.math("MULTIPLY", n.ramp(n.noise(cloud_v, 1.6, 6, .6), .5, .74, 0, .75), n.ramp(z, .02, .16))
    color = n.mix(cloud, ramp.outputs[0], (1.0, .74, .60, 1))
    facing = n("ShaderNodeVectorMath", {0: d, 1: SUN_DIR}, operation="DOT_PRODUCT").outputs["Value"]
    color = n.mix(n.math("MULTIPLY", n.math("POWER", n.math("MAXIMUM", facing, 0.0), 70.0), .85), color, (2.2, 1.15, .45, 1))     # 해무리
    color = n.mix(n.ramp(facing, .9993, .9997), color, (40, 28, 15, 1))                                  # 해
    n.out(n("ShaderNodeBackground", {"Color": color, "Strength": .95}).outputs[0], "ShaderNodeOutputWorld")
    scene.world = w


# ---- 모델 -------------------------------------------------------------
def surfer_mesh(mats):
    b = Builder()
    SUIT, VEST, SKIN, HAIR = range(4)
    hip, chest = (-.04, .06, .80), (.12, -.02, 1.24)
    b.limb((-.50, 0, .16), (-.36, -.24, .50), .075, .095, SUIT)      # 뒷다리
    b.limb((-.36, -.24, .50), hip, .10, .13, SUIT)
    b.limb((.48, 0, .16), (.42, -.24, .54), .075, .095, SUIT)        # 앞다리
    b.limb((.42, -.24, .54), hip, .10, .13, SUIT)
    b.limb((-.56, .02, .12), (-.44, -.16, .12), .06, .05, SKIN)
    b.limb((.42, .02, .12), (.54, -.16, .12), .06, .05, SKIN)
    b.limb(hip, chest, .155, .19, VEST)                               # 몸통
    b.limb((.30, -.02, 1.32), (.64, -.12, 1.20), .075, .06, SUIT)     # 앞팔
    b.limb((.64, -.12, 1.20), (.95, -.16, 1.30), .055, .045, SUIT)
    b.limb((-.06, .02, 1.34), (-.38, .10, 1.42), .075, .06, SUIT)     # 뒷팔
    b.limb((-.38, .10, 1.42), (-.68, .10, 1.62), .055, .045, SUIT)
    b.ball((1.0, -.16, 1.32), .06, SKIN)
    b.ball((-.73, .10, 1.65), .06, SKIN)
    b.limb((.15, -.02, 1.38), (.19, -.03, 1.50), .06, .06, SKIN)
    b.ball((.22, -.04, 1.62), .125, SKIN, 1.15)
    b.ball((.195, -.02, 1.665), .132, HAIR, 1.0)
    return b.mesh("SurferBody", mats)


def board_mesh(mats):
    b = Builder()
    n, half = 26, 1.45
    rows = []
    for i in range(n + 1):
        u = -1 + 2 * i / n
        w = .29 * max(0.0, 1 - abs(u) ** (2.3 if u > 0 else 3.2)) ** .62 + .012
        z = .20 * max(0, u) ** 3 + .05 * max(0, -u) ** 3
        x = u * half
        rows.append([(x, -w, z + .03), (x, -w * .32, z + .075), (x, w * .32, z + .075), (x, w, z + .03),
                     (x, w * .5, z), (x, -w * .5, z)])
    for i in range(n):
        for k in range(6):
            k2 = (k + 1) % 6
            b.add([rows[i][k], rows[i + 1][k], rows[i + 1][k2], rows[i][k2]], [(0, 1, 2, 3)], 1 if k == 1 else 0)
    for y in (-.14, 0, .14):
        b.add([(-1.25, y, .03), (-1.02, y, .02), (-1.28, y, -.22)], [(0, 1, 2), (2, 1, 0)], 1)
    return b.mesh("Board", mats, smooth_shade=False)


def ring_mesh(mat, r=1.0, tube=.17, n=28, m=10):
    v = [((r + tube * math.cos(TAU * j / m)) * 0 + tube * math.sin(TAU * j / m),
          (r + tube * math.cos(TAU * j / m)) * math.cos(TAU * i / n),
          (r + tube * math.cos(TAU * j / m)) * math.sin(TAU * i / n)) for i in range(n) for j in range(m)]
    f = [(i * m + j, i * m + (j + 1) % m, (i + 1) % n * m + (j + 1) % m, (i + 1) % n * m + j)
         for i in range(n) for j in range(m)]
    return make_mesh("Ring", v, f, [mat])


def buoy_mesh(mats):
    b = Builder()
    b.tube([(0, 0, -.5), (0, 0, -.1), (0, 0, .3), (0, 0, .42)], [.6, .95, .95, .7], 0, 20)
    b.tube([(0, 0, .42), (0, 0, 1.1)], [.55, .36], 1, 16)
    b.tube([(0, 0, 1.1), (0, 0, 1.75)], [.36, .16], 0, 16)
    b.ball((0, 0, 1.95), .22, 2)
    return b.mesh("Buoy", mats)


def log_mesh(mats):
    b = Builder()
    b.tube([(.1, -1.9, .1), (0, -1.85, .12), (0, 0, .2), (.05, 1.85, .12), (.05, 1.9, .1)], [.3, .42, .46, .4, .3], 0, 14)
    b.tube([(0, .7, .4), (.2, 1.0, 1.0)], [.14, .07], 0, 8)
    b.tube([(0, -.6, .4), (-.15, -.9, .85)], [.12, .06], 0, 8)
    return b.mesh("Log", mats)


def shark_mesh(mats):
    b = Builder()
    xs = [-2.0, -1.7, -1.0, -.2, .6, 1.2, 1.6, 1.78]
    rs = [.05, .16, .36, .5, .48, .34, .17, .03]
    b.tube([(x, 0, .05) for x in xs], rs, 0, 14, .8)

    def fin(pts, th=.05):
        k = len(pts)
        v = [(x, y - th, z) for x, y, z in pts] + [(x, y + th, z) for x, y, z in pts]
        f = [tuple(range(k)), tuple(range(k, 2 * k))[::-1]]
        f += [(i, (i + 1) % k + 0, (i + 1) % k + k, i + k) for i in range(k)]
        b.add(v, f, 0)
    fin([(.35, 0, .45), (-.55, 0, .45), (-.62, 0, 1.35), (-.35, 0, 1.4)])             # 등지느러미
    fin([(-1.8, 0, .1), (-2.1, 0, .05), (-2.6, 0, 1.0), (-2.4, 0, 1.0)])              # 꼬리
    b.ball((1.25, .24, .22), .05, 1)
    b.ball((1.25, -.24, .22), .05, 1)
    return b.mesh("Shark", mats)


def cliff_mesh(mats, seed):
    """멀리 보이는 절벽 섬."""
    rng = np.random.default_rng(seed)
    n, m = 40, 9
    v, f = [], []
    for j in range(m):
        h = j / (m - 1)
        for i in range(n):
            a = TAU * i / n
            r = (1 - .42 * h ** 2.2) * (1 + .16 * math.sin(3 * a + seed) + .09 * math.sin(7 * a + 2 * seed)) + rng.normal(0, .03)
            v.append((r * 1.9 * math.cos(a), r * math.sin(a), h * (.62 + .12 * math.sin(2 * a + seed)) + rng.normal(0, .012)))
    for j in range(m - 1):
        for i in range(n):
            i2 = (i + 1) % n
            f.append((j * n + i, j * n + i2, (j + 1) * n + i2, (j + 1) * n + i))
    f.append(tuple(range((m - 1) * n, m * n)))
    return make_mesh("Cliff%d" % seed, v, f, mats, [0] * (len(f) - 1) + [1], False)


# ======================================================================
#  4. 화면 갱신 - 게임 상태를 매 프레임 Blender 오브젝트로
# ======================================================================
class View:
    TRAIL = 70

    def __init__(self, field):
        self.field = field
        purge()
        sc = bpy.data.scenes.get(SCENE_NAME) or bpy.data.scenes.new(SCENE_NAME)
        self.scene = sc
        self._render_settings(sc)
        make_world(sc)

        cam = bpy.data.cameras.new(PREFIX + "Camera")
        cam.lens, cam.clip_start, cam.clip_end = 24, .3, 9000
        cam.show_passepartout = False
        self.cam = new_object(sc, "Camera", cam)
        sc.camera = self.cam

        sun = bpy.data.lights.new(PREFIX + "Sun", "SUN")
        sun.energy, sun.color, sun.angle = 5.0, (1, .76, .54), .03
        if hasattr(sun, "shadow_maximum_resolution"):                 # 4.2+: 넓은 바다에서 그림자 메모리 초과 방지
            sun.shadow_maximum_resolution = .015
        ob = new_object(sc, "Sun", sun)
        ob.rotation_euler = (-SUN_DIR).to_track_quat("-Z", "Y").to_euler()

        # --- 파도 ---
        # 열 간격: 컬과 서퍼 근처는 촘촘하게, 멀리는 듬성듬성
        u = np.linspace(-1, 1, GRID_X)
        self.q_cols = np.interp(u, [-1, -.62, .30, .62, 1], [-13, -3.4, 5.0, 10.0, 25.0])
        ker = np.ones(9) / 9
        self.q_cols[4:-4] = np.convolve(self.q_cols, ker, "valid")
        nx, ns = GRID_X, GRID_S
        idx = np.arange(nx * ns).reshape(nx, ns)
        faces = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
        water = water_material()
        me = make_mesh("Wave", np.zeros((nx * ns, 3)), faces, [water])
        for name in ("flow", "wdata"):
            me.attributes.new(name, "FLOAT_VECTOR", "POINT")
        me.attributes.new("shade", "FLOAT", "POINT")
        self.wave = new_object(sc, "Wave", me)
        self.buf = np.zeros((nx, ns, 3), np.float32)
        self.flow = np.zeros((nx, ns, 3), np.float32)
        self.wdata = np.zeros((nx, ns, 3), np.float32)
        self.flow_phase = 0.0

        # --- 수평선까지 이어지는 바다 ---
        R = 6000.0
        me = make_mesh("Ocean", [(-R, -R, 0), (R, -R, 0), (R, R, 0), (-R, R, 0)], [(0, 1, 2, 3)], [water])
        me.attributes.new("flow", "FLOAT_VECTOR", "POINT")
        me.attributes.new("wdata", "FLOAT_VECTOR", "POINT")
        self.ocean = new_object(sc, "Ocean", me)
        self.ocean_xy = np.array([(-R, -R, 0), (R, -R, 0), (R, R, 0), (-R, R, 0)], np.float32)

        # --- 서퍼 ---
        board_m = [flat_material("BoardWhite", (.92, .92, .88), .25), flat_material("BoardRed", (.85, .05, .03), .3)]
        body_m = [flat_material("Suit", (.012, .014, .02), .45), flat_material("Vest", (1.0, .26, .01), .5, glow=.25),
                  flat_material("Skin", (.62, .34, .21), .55), flat_material("Hair", (.03, .018, .012), .7)]
        self.board = new_object(sc, "Board", board_mesh(board_m))
        self.body = new_object(sc, "Surfer", surfer_mesh(body_m))
        self.body.parent = self.board
        self.lean = 0.0
        self.crouch = 1.0

        # --- 링 / 장애물 풀 ---
        gold = flat_material("Gold", (1.0, .52, .02), .3, .2, glow=.85)
        red, white = flat_material("BuoyRed", (.9, .04, .01), .4, glow=.35), flat_material("BuoyWhite", (.9, .9, .88), .5)
        lamp = flat_material("Lamp", (1, .85, .2), .3, glow=5)
        wood, grey = flat_material("Wood", (.50, .22, .08), .8, glow=.12), flat_material("Shark", (.10, .13, .16), .35)
        eye = flat_material("Eye", (0, 0, 0), .1)
        meshes = {"ring": (ring_mesh(gold), 50), "buoy": (buoy_mesh([red, white, lamp]), 12),
                  "log": (log_mesh([wood]), 12), "shark": (shark_mesh([grey, eye]), 12)}
        self.pool = {k: [new_object(sc, "%s%02d" % (k, i), me) for i in range(n)] for k, (me, n) in meshes.items()}

        # --- 멀리 보이는 섬들 ---
        rock = [flat_material("Rock", (.16, .11, .10), .95, haze=True), flat_material("Grass", (.08, .12, .06), .95, haze=True)]
        self.islands = []
        for i, (dx, dy, size) in enumerate(((2300, -900, 330), (2900, 650, 480), (1500, -1900, 260), (-2600, -1500, 420))):
            ob = new_object(sc, "Island%d" % i, cliff_mesh(rock, i + 1))
            ob.scale = (size, size, size)
            self.islands.append((ob, dx, dy))

        # --- 물보라 ---
        n = SPRAY_COUNT
        self.sp_pos, self.sp_vel = np.zeros((n, 3), np.float32), np.zeros((n, 3), np.float32)
        self.sp_life, self.sp_max, self.sp_size = np.zeros(n, np.float32), np.ones(n, np.float32), np.zeros(n, np.float32)
        self.sp_next = 0
        me = make_mesh("Spray", np.zeros((n * 4, 3)), np.arange(n * 4).reshape(n, 4), [soft_material("Spray", True)], smooth_shade=False)
        uv = me.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv", np.tile(np.array([0, 0, 1, 0, 1, 1, 0, 1], np.float32), n))
        me.attributes.new("fade", "FLOAT", "POINT")
        self.spray = new_object(sc, "Spray", me)

        # --- 보드가 지나간 자국 ---
        t = self.TRAIL
        idx = np.arange(t * 3).reshape(t, 3)
        f = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
        me = make_mesh("Trail", np.zeros((t * 3, 3)), f, [soft_material("Trail", False)])
        me.attributes.new("fade", "FLOAT", "POINT")
        me.attributes.new("flow", "FLOAT_VECTOR", "POINT")
        self.trail_ob = new_object(sc, "Trail", me)
        # 파도의 자체 그림자는 낮은 햇빛에서 면마다 끊겨 보이므로 끄고 SHADE 로 대신합니다
        for ob in (self.wave, self.ocean, self.spray, self.trail_ob):
            if hasattr(ob, "visible_shadow"):
                ob.visible_shadow = False
        self.reset()

    @staticmethod
    def _render_settings(sc):
        for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):        # 버전마다 이름이 다름
            try:
                sc.render.engine = engine
                break
            except TypeError:
                pass
        for k, v in (("use_bloom", True), ("bloom_intensity", .03), ("use_gtao", True), ("use_raytracing", False),
                     ("taa_samples", 8), ("shadow_ray_count", 1)):
            if hasattr(sc.eevee, k):
                setattr(sc.eevee, k, v)
        sc.view_settings.view_transform = "AgX"
        try:
            sc.view_settings.look = "AgX - Punchy"
        except TypeError:
            pass
        sc.view_settings.exposure = .25
        sc.render.resolution_x, sc.render.resolution_y = 1920, 1080

    def reset(self):
        self.trail = []
        self.cam_pos = None
        self.cam_mode = 0
        self.sp_life[:] = 0

    # ---- 표면 위의 점과 방향 -------------------------------------------
    def surface(self, g, x, s):
        """파도 표면의 위치. 화면 메쉬와 같은 변위를 적용."""
        q = self.field.warp((x - g.curl) / g.height, x, g.height, g.t)
        r = self.field.sample(q, s, g.height)
        y, z = self.field.displace(x, r[:, 0], r[:, 1], r[:, 4], g.height, g.t)
        return np.stack([x, y, z], 1)

    def frames_at(self, g, x, s, heading=0.0, probe=1.2):
        """여러 점의 (위치, 진행 방향, 법선)을 한 번에. heading: 0 = 옆으로, + = 위로."""
        x, s = np.asarray(x, float), np.asarray(s, float)
        n, ds = len(x), probe / (1.35 * g.height)
        p = self.surface(g, np.concatenate([x, x + probe, x - probe, x, x]),
                         np.concatenate([s, s, s, np.minimum(s + ds, 1.02), s - ds])).reshape(5, n, 3)
        tx, ts = p[1] - p[2], p[3] - p[4]
        tx /= np.linalg.norm(tx, axis=1, keepdims=True)
        ts /= np.linalg.norm(ts, axis=1, keepdims=True)
        nrm = np.cross(tx, ts)
        fwd = tx * math.cos(heading) + ts * math.sin(heading)
        return [(Vector(a), Vector(b).normalized(), Vector(c).normalized()) for a, b, c in zip(p[0], fwd, nrm)]

    @staticmethod
    def basis(pos, fwd, up, scale=1.0):
        side = up.cross(fwd).normalized()
        up = fwd.cross(side).normalized()
        m = Matrix((fwd, side, up)).transposed().to_4x4()
        return Matrix.Translation(pos) @ m @ Matrix.Diagonal((scale, scale, scale, 1))

    # ---- 매 프레임 ----------------------------------------------------
    def update(self, g, dt):
        # 오브젝트는 원점 근처에 두고 세상을 움직입니다 (먼 거리에서도 떨림 없음)
        self.origin = g.x
        self._wave(g, dt)
        self._surfer(g, dt)
        self._things(g)
        self._trail(g, dt)
        self._camera(g, dt)
        self._spray(g, dt)
        for ob in (self.wave, self.spray, self.trail_ob):
            # 메쉬만 바뀌고 위치가 한 번도 안 바뀐 오브젝트는 뷰포트에서 법선 행렬이
            # 비어 있는 채로 그려집니다(4.0). 같은 값이라도 넣어 주면 다시 계산됩니다.
            ob.location = (0, 0, 0)
        for ob, dx, dy in self.islands:                               # 아주 천천히 지나가는 원경
            ob.location = ((dx - g.x * .22 + 3000) % 6500 - 3000, dy, -12)

    def _wave(self, g, dt):
        H = g.height
        x = (g.curl + self.q_cols * H).astype(np.float32)
        c = self.field.columns(self.field.warp(self.q_cols, x, H, g.t))
        y, z = c[..., 0] * H, c[..., 1] * H
        arc = np.zeros_like(y)
        arc[:, 1:] = np.cumsum(np.hypot(np.diff(y, axis=1), np.diff(z, axis=1)), axis=1)
        xx = np.repeat(x[:, None], GRID_S, 1)
        y2, z2 = self.field.displace(xx, y, z, c[..., 4], H, g.t)

        self.flow_phase += .55 * math.sqrt(G * H) * dt
        self.buf[..., 0], self.buf[..., 1], self.buf[..., 2] = xx - self.origin, y2, z2
        self.flow[..., 0], self.flow[..., 1] = xx, arc - self.flow_phase
        self.wdata[..., 0], self.wdata[..., 1] = c[..., 2], c[..., 3]
        self.wdata[..., 2] = np.clip(c[..., 1], 0, 1)
        upload(self.wave.data, position=self.buf, flow=self.flow, wdata=self.wdata, shade=c[..., 5].ravel())

        f = self.ocean_xy.copy()
        f[:, 0] += g.x
        f[:, 1] -= self.flow_phase
        upload(self.ocean.data, flow=f)
        self.ocean.location = (0, 0, -.11 * H)

    def _surfer(self, g, dt):
        pos, fwd, nrm = self.frames_at(g, [g.x], [g.s], g.th)[0]
        k = g.scale
        down = g.mode in ("wipeout", "over")
        if g.air and not down:
            nrm = nrm.lerp(Vector((0, -.25, 1)).normalized(), clamp(g.air_t * 2.5) * .75).normalized()
        out = Vector((0, -.55, .85))
        self.pos = pos + nrm * .05 * k + out * g.h
        self.pos.x -= self.origin
        self.nrm, self.fwd = nrm, fwd
        stand = nrm.lerp(Vector((0, -.2, 1)).normalized(), .25)       # 가파른 벽에서도 살짝 일어선 자세
        m = self.basis(self.pos, fwd, stand, k)
        self.lean += (((-g.th * .35) if not g.air else 0.0) - self.lean) * damp(6, dt)
        want = .72 if (g.tube or g.boosting) else .84 if g.air else 1.0
        self.crouch += (want - self.crouch) * damp(7, dt)
        if down:
            m = m @ Matrix.Rotation(g.spin * 1.3, 4, "X") @ Matrix.Rotation(g.spin, 4, "Y")
        else:
            m = m @ Matrix.Rotation(g.spin, 4, "Z") @ Matrix.Rotation(self.lean, 4, "X")
        if g.inv > 0 and int(g.t * 12) % 2 and not down:              # 무적 시간 깜빡임
            m = m @ Matrix.Diagonal((.001, .001, .001, 1))
        self.board.matrix_world = m
        self.body.matrix_local = Matrix.Diagonal((1, 1, self.crouch, 1))

    def _things(self, g):
        used = dict.fromkeys(self.pool, 0)
        k = g.scale / 1.6
        shown = [o for o in g.things if o.alive]
        frames = self.frames_at(g, [o.x for o in shown], [o.s for o in shown])
        for o, (pos, fwd, nrm) in zip(shown, frames):
            i = used[o.kind]
            if i >= len(self.pool[o.kind]):
                continue
            used[o.kind] = i + 1
            pos.x -= self.origin
            up = nrm.lerp(Vector((0, 0, 1)), .35).normalized()
            if o.kind == "ring":
                m = self.basis(pos + nrm * 1.35 * k, fwd, up, 1.25 * k) @ Matrix.Rotation(g.t * 2.4 + o.x * .1, 4, "Z")
            elif o.kind == "shark":
                swing = .5 * math.cos(g.t * 1.1 + o.phase)
                m = self.basis(pos - nrm * .1, -fwd, up, 1.25 * k) @ Matrix.Rotation(swing, 4, "Z")
            else:
                m = self.basis(pos, fwd, up, 1.15 * k) @ Matrix.Rotation(.12 * math.sin(g.t * 2 + o.phase), 4, "X")
            self.pool[o.kind][i].matrix_world = m
        away = Matrix.Translation((0, 0, -4000))
        for kind, obs in self.pool.items():
            for ob in obs[used[kind]:]:
                ob.matrix_world = away

    def _trail(self, g, dt):
        for p in self.trail:
            p[2] += dt
            p[1] = min(p[1] + .012 * dt, .97)
        if not g.air and g.mode in ("play", "title"):
            if not self.trail or g.x - self.trail[-1][0] > .9:
                self.trail.append([g.x, g.s, 0.0])
        elif g.air:                                                   # 점프하면 자국이 끊김
            self.trail.clear()
        self.trail = [p for p in self.trail if p[2] < 1.9][-(self.TRAIL - 1):]
        n = self.TRAIL
        pts = np.array(self.trail + [[g.x, g.s, 0.0 if self.trail else 9.0]], float)
        pts = np.concatenate([np.repeat(pts[:1], n - len(pts), 0), pts])
        width = (.22 + .85 * np.clip(pts[:, 2], 0, 2)) * g.scale / 1.6
        ds = width / (1.35 * g.height)
        co = np.stack([self.surface(g, pts[:, 0], np.clip(pts[:, 1] + k * ds, 0, 1)) for k in (-1, 0, 1)], 1)
        fl = co.astype(np.float32)
        co[..., 0] -= self.origin
        co[..., 1] -= .10
        co[..., 2] += .10
        fade = np.clip(1 - pts[:, 2] / 1.8, 0, 1)
        fade[:n - len(self.trail) - 1] = 0
        fades = np.stack([fade * .25, fade, fade * .25], 1)
        upload(self.trail_ob.data, position=co, flow=fl, fade=fades.ravel())

    def _camera(self, g, dt):
        H, k = g.height, g.scale
        p = self.pos
        if g.mode == "title":
            a = g.mode_t * .1
            d = 1.05 * H + 8
            want = Vector((d * (.85 + .25 * math.sin(a)), -d * 1.05, .22 * H + 2))
            look = Vector((-.45 * H, 0, .45 * H))
        elif g.mode in ("wipeout", "over"):
            want = p + Vector((.9 * H + 8, -(1.15 * H + 8), .28 * H + 3))
            look = p + Vector((-.3 * H, 0, .32 * H))
        elif self.cam_mode == 1:                                      # 해변에서 본 전경
            d = .62 * H + 12
            want = p + Vector((.55 * d, -d, .10 * d))
            look = p + Vector((-.10 * H, 0, .16 * H))
        else:                                                         # 뒤에서 추적
            inside = float(smooth(1.9, .7, g.q)) if g.q < 1.9 else 0.0
            d = 7.5 * k + .10 * H
            chase = p + Vector((-.74 * d, -.98 * d, .12 * d))
            # 배럴 안에서는 터널 한가운데로 들어가 입구를 내다봅니다
            back = min(.5 * H, 9 + .12 * H, max(3.5 * k, (g.q + .85) * .75 * H))
            tube = Vector((p.x - back, lerp(p.y, -.62 * H, .55), max(p.z + 1.2 * k, .34 * H)))
            want = chase.lerp(tube, inside)
            look = (p + Vector((d * .95, .42 * d, .36 * d))).lerp(p + Vector((4 * k, -.03 * H, .09 * H)), inside)
        want.z = max(want.z, 1.6 + .02 * H)

        if self.cam_pos is None:
            self.cam_pos, self.cam_look = want.copy(), look.copy()
            self.cam_x = g.x
        self.cam_pos = self.cam_pos.lerp(want, damp(4.5, dt))
        self.cam_look = self.cam_look.lerp(look, damp(6.0, dt))
        pos = self.cam_pos.copy()
        sh = g.shake * (.05 + .004 * H)
        pos += Vector((math.sin(g.t * 37), math.sin(g.t * 43 + 1), math.sin(g.t * 51 + 2))) * sh
        rot = (self.cam_look - pos).to_track_quat("-Z", "Y")
        self.cam.matrix_world = Matrix.Translation(pos) @ rot.to_matrix().to_4x4()
        lens = 24 - 5 * clamp(g.v - 1.0) - (3 if g.boosting else 0)
        self.cam.data.lens += (lens - self.cam.data.lens) * damp(3, dt)
        self.cam_rot = rot

    # ---- 물보라 -------------------------------------------------------
    def emit(self, pos, vel, size, life):
        n = len(pos)
        if not n:
            return
        i = (self.sp_next + np.arange(n)) % SPRAY_COUNT
        self.sp_next = (self.sp_next + n) % SPRAY_COUNT
        self.sp_pos[i], self.sp_vel[i], self.sp_size[i] = pos, vel, size
        self.sp_life[i] = self.sp_max[i] = life

    def _spray(self, g, dt):
        rnd, H = np.random, g.height
        root = math.sqrt(G * H)
        rate = SPRAY_COUNT / 1400 * dt * 60

        def count(n):
            return int(n * rate + rnd.random())

        # 1) 립이 떨어져 폭발하는 곳
        n = count(9)
        q = rnd.uniform(-2.8, -.5, n)
        pos = np.stack([g.curl + q * H, -rnd.uniform(1.4, 2.9, n) * H, rnd.uniform(0, .25, n) * H], 1)
        vel = np.stack([rnd.normal(.35, .25, n), rnd.normal(-.25, .25, n), rnd.uniform(.25, 1.0, n)], 1) * root
        self.emit(pos, vel, rnd.uniform(.05, .17, n) * H, rnd.uniform(.9, 2.2, n))
        # 2) 바람에 날리는 마루의 물보라
        n = count(6)
        q = rnd.uniform(-.4, 5.5, n) * rnd.uniform(.4, 1, n)
        c = self.field.sample(q, np.full(n, 1.0), H) if n else np.zeros((0, 6))
        pos = np.stack([g.curl + q * H, c[:, 0] + .05 * H, c[:, 1] + .02 * H], 1)
        vel = np.stack([rnd.normal(0, .06, n), rnd.uniform(.15, .55, n), rnd.uniform(.05, .3, n)], 1) * root
        self.emit(pos, vel, rnd.uniform(.02, .07, n) * H, rnd.uniform(.7, 1.6, n))
        # 3) 보드가 튀기는 물
        if g.mode in ("play", "title"):
            burst = 60 if ("land" in g.events or "hit" in g.events) else 0
            n = burst or (0 if g.air else count(2 + 5 * abs(g.th) + (4 if g.boosting else 0)))
        else:
            n = count(10) if g.mode == "wipeout" else 0
        k = g.scale
        base = np.array(self.pos - self.fwd * 1.0 * k) + (g.x, 0, 0)
        side = np.array(self.nrm) * 3.2 + (0, 0, 1.2) - np.array(self.fwd) * 2 + np.array((0, 1.5, 2.5)) * g.th
        pos = base + rnd.normal(0, .22 * k, (n, 3))
        vel = side * rnd.uniform(.3, 1.5, (n, 1)) + rnd.normal(0, 1.4, (n, 3)) + (g.v * g.curl_speed * .55, 0, 0)
        self.emit(pos, vel, rnd.uniform(.1, .42, n) * k, rnd.uniform(.3, .85, n))

        # 이동
        self.sp_life = np.maximum(self.sp_life - dt, 0)
        self.sp_vel[:, 2] -= 6.5 * dt
        self.sp_vel *= 1 - .5 * dt
        self.sp_pos += self.sp_vel * dt
        # 카메라를 바라보는 사각형
        rot = np.array(self.cam_rot.to_matrix(), np.float32)
        right, up = rot[:, 0], rot[:, 1]
        age = self.sp_life / self.sp_max
        size = (self.sp_size * (1.7 - .9 * age) * (self.sp_life > 0))[:, None, None]
        corner = np.stack([-right - up, right - up, right + up, -right + up])[None] * .5
        co = self.sp_pos[:, None, :] - np.array((self.origin, 0, 0), np.float32) + corner * size
        near = np.linalg.norm(self.sp_pos - (self.origin, 0, 0) - np.array(self.cam_pos), axis=1)
        fade = np.clip(age * 1.4, 0, 1) * .62 * np.clip((near - self.sp_size) / 6 - .2, 0, 1)
        upload(self.spray.data, position=co, fade=np.repeat(fade, 4))


# ======================================================================
#  5. 소리 - 파도 소리와 효과음을 numpy 로 합성
# ======================================================================
class Audio:
    RATE = 44100

    def __init__(self):
        self.ok = False
        if not SOUND:
            return
        try:
            import aud
            self.aud = aud
            self.device = aud.Device()
            self.sounds = self._make()
            self.roar = self.device.play(self.sounds["roar"])
            self.roar.loop_count = -1
            self.roar.volume = 0.0
            self.ok = True
        except Exception as e:                                        # 소리 장치가 없어도 게임은 진행
            print("[GiantWave] 소리 없이 실행합니다:", e)

    def _noise(self, secs, cutoff, seed=0):
        """부드럽게 반복되는 저역 노이즈."""
        n = int(self.RATE * secs)
        rng = np.random.default_rng(seed)
        f = np.fft.rfftfreq(n, 1 / self.RATE)
        amp = 1 / (1 + (f / cutoff) ** 2) * (f > 25)
        w = np.fft.irfft(amp * np.exp(1j * rng.uniform(0, TAU, len(f))), n)
        return w / np.abs(w).max()

    def _make(self):
        r = self.RATE

        def tone(freqs, secs, vol):
            t = np.arange(int(r * secs)) / r
            part = len(t) // len(freqs)
            out = np.zeros(len(t))
            for i, f in enumerate(freqs):
                tt = t[: len(t) - i * part]
                out[i * part:] += np.sin(TAU * f * tt) * np.exp(-tt * 9)
            return out * vol

        def env(w, attack, decay):
            t = np.arange(len(w)) / r
            return w * np.clip(t / attack, 0, 1) * np.exp(-np.maximum(t - attack, 0) * decay) * np.clip((t[-1] - t) / .02, 0, 1)

        waves = {
            "roar": .75 * self._noise(6, 260, 1) + .25 * self._noise(6, 2200, 2),
            "ring": tone((1047, 1568), .35, .22),
            "jump": env(self._noise(.5, 1800, 3), .08, 7) * .5,
            "land": env(self._noise(.6, 1100, 4), .005, 7) * .7,
            "hit": env(self._noise(.5, 300, 5), .003, 9) + tone((110,), .5, .5),
            "tube": tone((392, 523, 659, 784), .9, .18),
            "level": tone((262, 330, 392, 523), 1.1, .22),
            "warn": tone((330, 294, 330, 294), 1.0, .22),
            "wipeout": env(self._noise(3.0, 420, 6), .05, 1.1),
        }
        out = {}
        for k, w in waves.items():
            data = np.clip(w, -1, 1).astype(np.float32).reshape(-1, 1)
            out[k] = self.aud.Sound.buffer(data, r)
        return out

    def update(self, g, paused):
        if not self.ok:
            return
        near = clamp((4.5 - g.q) / 5.0)
        self.roar.volume = 0.0 if paused else (.16 + .5 * near)
        self.roar.pitch = 1.05 - .3 * clamp(g.height / 90)
        if g.mode != "title":
            for e in g.events:
                if e in self.sounds:
                    h = self.device.play(self.sounds[e])
                    h.volume = .55

    def stop(self):
        if self.ok:
            self.device.stopAll()
            self.ok = False


# ======================================================================
#  6. HUD
# ======================================================================
class Hud:
    def __init__(self):
        import blf
        import gpu
        from gpu_extras.batch import batch_for_shader
        self.blf, self.gpu, self.batch = blf, gpu, batch_for_shader
        self.shader = gpu.shader.from_builtin("UNIFORM_COLOR")

    def poly(self, pts, color):
        self.shader.bind()
        self.shader.uniform_float("color", color)
        tris = [(0, i, i + 1) for i in range(1, len(pts) - 1)]
        self.batch(self.shader, "TRIS", {"pos": pts}, indices=tris).draw(self.shader)

    def rect(self, x, y, w, h, color):
        if w > 0 and h > 0:
            self.poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], color)

    def text(self, s, x, y, size, color=(1, 1, 1, 1), align="left"):
        b = self.blf
        b.size(0, size)
        w, _ = b.dimensions(0, s)
        x -= {"left": 0, "center": w / 2, "right": w}[align]
        off = max(1.0, size * .06)
        for dx, dy, c in ((off, -off, (0, 0, 0, .6 * color[3])), (0, 0, color)):
            b.color(0, *c)
            b.position(0, x + dx, y + dy, 0)
            b.draw(0, s)
        return w

    def heart(self, cx, cy, r, color):
        pts = []
        for i in range(28):
            a = TAU * i / 28
            pts.append((cx + r * math.sin(a) ** 3,
                        cy + r / 16 * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a))))
        self.poly([(cx, cy)] + pts + pts[:1], color)

    def draw(self, g, w, h, paused, fps):
        self.gpu.state.blend_set("ALPHA")
        u = min(w / 1600, h / 900)
        cx = w / 2
        gold, white, red = (1, .82, .25, 1), (1, 1, 1, 1), (1, .28, .2, 1)

        if g.mode == "title":
            self.rect(0, 0, w, h, (0, .02, .05, .28))
            self.text("거대한 파도", cx, h * .66, 110 * u, white, "center")
            self.text("GIANT WAVE", cx, h * .60, 34 * u, gold, "center")
            if int(g.mode_t * 1.6) % 3:
                self.text("SPACE 를 눌러 시작", cx, h * .44, 40 * u, white, "center")
            lines = ("↑ ↓  오르내리기     → 부스트     ← 감속     SPACE 점프 (공중에서 ← → 스핀)",
                     "뒤에서 무너지는 파도에 삼켜지지 마세요.  가까이 붙을수록 점수가 커집니다!",
                     "C 카메라     P 일시정지     R 다시 시작     ESC 종료")
            for i, s in enumerate(lines):
                self.text(s, cx, h * .27 - i * 36 * u, 23 * u, (1, 1, 1, .92), "center")
        else:
            m = 34 * u
            # 점수
            self.text("{:,}".format(int(g.score)), m, h - m - 46 * u, 58 * u, white)
            self.text("최고 {:,}".format(max(g.best, int(g.score))), m, h - m - 78 * u, 21 * u, (1, 1, 1, .8))
            self.text("x%d" % g.multiplier, m, h - m - 128 * u, 42 * u, gold if g.multiplier > 1 else (1, 1, 1, .6))
            # 하트
            for i in range(START_HEARTS):
                c = red if i < g.hearts else (0, 0, 0, .4)
                self.heart(m + 16 * u + i * 42 * u, h - m - 160 * u, 15 * u, c)
            # 파도 높이
            self.text("파도 %.0fm" % g.height, w - m, h - m - 46 * u, 58 * u, white, "right")
            self.text("%d단계   %s m" % (g.level + 1, "{:,}".format(int(g.x))), w - m, h - m - 78 * u, 21 * u, (1, 1, 1, .8), "right")
            # 속도 + 에너지 (밝은 반사광 위에서도 읽히게 어두운 받침)
            self.rect(w - m - 350 * u, m - 14 * u, 350 * u + m, 112 * u, (0, .03, .05, .38))
            self.rect(cx - 230 * u, m - 14 * u, 460 * u, 78 * u, (0, .03, .05, .38))
            self.text("%d" % g.speed_kmh, w - m - 62 * u, m + 38 * u, 58 * u, white, "right")
            self.text("km/h", w - m, m + 38 * u, 22 * u, (1, 1, 1, .8), "right")
            bw = 250 * u
            self.rect(w - m - bw, m, bw, 16 * u, (0, 0, 0, .45))
            self.rect(w - m - bw, m, bw * g.energy, 16 * u, gold if g.boosting else (.2, .85, 1, 1))
            self.text("부스트 →", w - m - bw - 12 * u, m, 19 * u, (1, 1, 1, .85), "right")
            # 파도와의 거리
            bw, x0, y0 = 420 * u, cx - 210 * u, m
            danger = clamp((g.q + .8) / 6.8)
            hot = g.q < 1.2 or g.rush_t > 0
            self.rect(x0, y0, bw, 12 * u, (0, 0, 0, .45))
            self.rect(x0, y0, bw * .27, 12 * u, (1, .25, .15, .75))
            px = x0 + bw * danger
            self.poly([(px, y0 - 6 * u), (px + 12 * u, y0 + 24 * u), (px - 12 * u, y0 + 24 * u)], white)
            self.text("파도와의 거리  %dm" % max(0, (g.q + .8) * g.height), cx, y0 + 34 * u, 21 * u,
                      red if hot and int(g.t * 6) % 2 else white, "center")
            # 메시지
            if g.message_t > 0 and g.mode == "play":
                a = clamp(g.message_t * 2)
                warn = g.message.startswith("경고")
                self.text(g.message, cx, h * .74, 44 * u, (*(red if warn else white)[:3], a), "center")
            for i, (s, left) in enumerate(reversed(g.popups)):
                self.text(s, cx, h * .66 - i * 38 * u, 30 * u, (*gold[:3], clamp(left * 2)), "center")
            if g.rush_t > 0:                                          # 붉은 경고 테두리
                a = .25 + .15 * math.sin(g.t * 9)
                for r in ((0, 0, w, 10 * u), (0, h - 10 * u, w, 10 * u), (0, 0, 10 * u, h), (w - 10 * u, 0, 10 * u, h)):
                    self.rect(*r, (1, .1, .05, a))

            if g.mode == "over":
                self.rect(0, 0, w, h, (0, .02, .05, .45))
                self.text("와이프아웃!", cx, h * .66, 88 * u, white, "center")
                self.text(g.cause, cx, h * .60, 28 * u, (1, 1, 1, .85), "center")
                self.text("{:,} 점".format(int(g.score)), cx, h * .48, 64 * u, gold, "center")
                if g.new_best:
                    self.text("신기록!", cx, h * .43, 30 * u, red, "center")
                self.text("거리 {:,}m     파도 {:.0f}m     링 {}개     최장 배럴 {:.1f}초".format(
                    int(g.x), g.height, g.rings, g.tube_best), cx, h * .37, 26 * u, white, "center")
                self.text("SPACE 다시 도전     ESC 종료", cx, h * .26, 32 * u, white, "center")
        if paused:
            self.rect(0, 0, w, h, (0, 0, 0, .5))
            self.text("일시정지", cx, h * .52, 72 * u, white, "center")
            self.text("P 계속하기     ESC 종료", cx, h * .44, 28 * u, white, "center")
        if fps and fps < 24:
            self.text("%d fps - 느리면 스크립트 위쪽의 QUALITY 를 LOW 로" % fps, cx, 8 * u, 16 * u, (1, 1, 1, .6), "center")
        self.gpu.state.blend_set("NONE")


# ======================================================================
#  7. Blender 연결 (모달 오퍼레이터, 패널)
# ======================================================================
KEYMAP = {"UP_ARROW": "up", "W": "up", "DOWN_ARROW": "down", "S": "down",
          "LEFT_ARROW": "left", "A": "left", "RIGHT_ARROW": "right", "D": "right"}


class GIANTWAVE_OT_play(bpy.types.Operator):
    """거대한 파도 게임 시작"""
    bl_idname = "giantwave.play"
    bl_label = "거대한 파도 시작"

    running = None

    @classmethod
    def poll(cls, context):
        return context.area is not None and context.area.type == "VIEW_3D"

    def invoke(self, context, event):
        cls = GIANTWAVE_OT_play
        if cls.running:
            return {"CANCELLED"}
        context.window_manager.progress_begin(0, 1)
        field = WaveField()
        self.view = View(field)
        context.window_manager.progress_end()
        self.game = Game(field, self.view.scene.get("giant_wave_best", 0))
        self.area, self.space, self.window = context.area, context.space_data, context.window
        self.window.scene = self.view.scene
        self._setup_viewport()

        self.keys, self.jump, self.paused = set(), False, False
        self.fps, self.last = 0.0, time.perf_counter()
        self.view.update(self.game, 1 / 60)
        self.hud, self.audio = Hud(), Audio()
        self.handler = bpy.types.SpaceView3D.draw_handler_add(self._draw, (), "WINDOW", "POST_PIXEL")
        self.timer = context.window_manager.event_timer_add(1 / 60, window=self.window)
        context.window_manager.modal_handler_add(self)
        cls.running = self
        return {"RUNNING_MODAL"}

    def _setup_viewport(self):
        sp, r3d = self.space, self.space.region_3d
        self.saved = [(o, k, getattr(o, k)) for o, k in (
            (sp.shading, "type"), (sp.overlay, "show_overlays"), (sp, "show_gizmo"), (r3d, "view_perspective"),
            (sp, "show_region_ui"), (sp, "show_region_toolbar"), (sp, "show_region_header"))]
        for o, k, v in ((sp.shading, "type", "RENDERED"), (sp.overlay, "show_overlays", False), (sp, "show_gizmo", False),
                        (sp, "show_region_ui", False), (sp, "show_region_toolbar", False), (sp, "show_region_header", False)):
            setattr(o, k, v)
        r3d.view_perspective = "CAMERA"
        r3d.view_camera_offset = (0, 0)
        r3d.view_camera_zoom = (2 - math.sqrt(2)) * 50                # 카메라 화면이 뷰포트를 꽉 채우는 배율

    def _draw(self):
        ctx = bpy.context
        if ctx.space_data != self.space:
            return
        self.hud.draw(self.game, ctx.region.width, ctx.region.height, self.paused, self.fps)

    def modal(self, context, event):
        try:
            return self._modal(event)
        except Exception:
            self.finish()                                             # 오류가 나도 화면은 원래대로
            raise

    def _modal(self, event):
        if event.type == "WINDOW_DEACTIVATE":
            self.keys.clear()
            return {"PASS_THROUGH"}
        if event.type == "TIMER":
            self._tick()
            return {"RUNNING_MODAL"}
        key, press = event.type, event.value == "PRESS"
        if key in KEYMAP:
            (self.keys.add if press else self.keys.discard)(KEYMAP[key])
        elif press and not event.is_repeat:
            if key == "ESC":
                self.finish()
                return {"FINISHED"}
            if key in {"SPACE", "RET"}:
                if self.paused:
                    self.paused = False
                elif self.game.mode in ("title", "over"):
                    self._start()
                else:
                    self.jump = True
            elif key == "R" and self.game.mode != "title":
                self._start()
            elif key == "P" and self.game.mode == "play":
                self.paused = not self.paused
            elif key == "C":
                self.view.cam_mode ^= 1
        return {"RUNNING_MODAL"}

    def _start(self):
        mode, pos = self.view.cam_mode, self.view.cam_pos
        self.game.start()
        self.view.reset()
        self.view.cam_mode, self.view.cam_pos = mode, pos             # 타이틀 시점에서 부드럽게 이동
        self.paused = False

    def _tick(self):
        now = time.perf_counter()
        raw, self.last = now - self.last, now
        self.fps = lerp(self.fps or 1 / max(raw, 1e-3), 1 / max(raw, 1e-3), .05)
        g = self.game
        if not self.paused:
            dt = min(raw, 1 / 15)                                     # 느린 컴퓨터에서는 슬로모션
            g.events.clear()
            n = max(1, math.ceil(dt * 60))
            for i in range(n):
                g.step(dt / n, self.keys, self.jump and i == 0)
            self.jump = False
            self.view.update(g, dt)
            if g.mode == "wipeout":
                self.view.scene["giant_wave_best"] = g.best
        self.audio.update(g, self.paused)
        if self.paused:
            g.events.clear()
        self.area.tag_redraw()

    def finish(self):
        cls = GIANTWAVE_OT_play
        if cls.running is None:
            return
        cls.running = None
        bpy.context.window_manager.event_timer_remove(self.timer)
        bpy.types.SpaceView3D.draw_handler_remove(self.handler, "WINDOW")
        self.audio.stop()
        for o, k, v in self.saved:
            try:
                setattr(o, k, v)
            except (ReferenceError, TypeError, AttributeError):
                pass
        if is_maximized(self.window):
            bpy.app.timers.register(leave_fullscreen, first_interval=.05)

    def cancel(self, context):
        self.finish()


def biggest_view3d(window):
    areas = [a for a in window.screen.areas if a.type == "VIEW_3D"]
    return max(areas, key=lambda a: a.width * a.height, default=None)


def in_view3d(window, area, func):
    region = next(r for r in area.regions if r.type == "WINDOW")
    with bpy.context.temp_override(window=window, screen=window.screen, area=area, region=region):
        return func()


def is_maximized(window):
    # 패널을 숨긴 전체 화면은 show_fullscreen 이 False 라서 임시 화면 이름으로 확인
    return len(window.screen.areas) == 1 and "nonnormal" in window.screen.name


def leave_fullscreen():
    win = bpy.context.window_manager.windows[0]
    area = biggest_view3d(win)
    if area and is_maximized(win):
        in_view3d(win, area, lambda: bpy.ops.screen.screen_full_area(use_hide_panels=True))


def launch():
    """3D 뷰를 전체 화면으로 키우고 게임 시작."""
    win = bpy.context.window_manager.windows[0]
    area = biggest_view3d(win)
    if area is None:                                                  # 3D 뷰가 없으면 가장 큰 영역을 전환
        area = max(win.screen.areas, key=lambda a: a.width * a.height)
        area.type = "VIEW_3D"
    if not is_maximized(win):
        in_view3d(win, area, lambda: bpy.ops.screen.screen_full_area(use_hide_panels=True))

    def go():
        w = bpy.context.window_manager.windows[0]
        in_view3d(w, biggest_view3d(w), lambda: bpy.ops.giantwave.play("INVOKE_DEFAULT"))
    bpy.app.timers.register(go, first_interval=.2)


class GIANTWAVE_OT_launch(bpy.types.Operator):
    """전체 화면으로 게임을 시작합니다"""
    bl_idname = "giantwave.launch"
    bl_label = "게임 시작"

    def execute(self, context):
        bpy.app.timers.register(launch, first_interval=.05)
        return {"FINISHED"}


class GIANTWAVE_PT_panel(bpy.types.Panel):
    bl_label = "거대한 파도"
    bl_idname = "GIANTWAVE_PT_panel"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "파도 게임"

    def draw(self, context):
        col = self.layout.column()
        col.scale_y = 1.6
        col.operator("giantwave.launch", icon="PLAY")
        sc = bpy.data.scenes.get(SCENE_NAME)
        if sc and sc.get("giant_wave_best"):
            self.layout.label(text="최고 점수  {:,}".format(sc["giant_wave_best"]))


CLASSES = (GIANTWAVE_OT_play, GIANTWAVE_OT_launch, GIANTWAVE_PT_panel)


def register():
    for c in CLASSES:
        old = getattr(bpy.types, c.__name__, None)                    # 스크립트를 다시 실행해도 안전하게
        if old:
            bpy.utils.unregister_class(old)
        bpy.utils.register_class(c)


def unregister():
    if GIANTWAVE_OT_play.running:
        GIANTWAVE_OT_play.running.finish()
    for c in reversed(CLASSES):
        bpy.utils.unregister_class(c)


if __name__ == "__main__":
    register()
    if not bpy.app.background:
        # 'blender --python' 으로 켜면 시작 스플래시가 뜬 채 전체 화면으로 바뀌다가
        # Blender 가 죽으므로, 게임이 뜰 때까지만 스플래시를 꺼 둡니다.
        prefs_view = bpy.context.preferences.view
        splash = prefs_view.show_splash
        prefs_view.show_splash = False

        def first_launch():
            prefs_view.show_splash = splash
            launch()
        bpy.app.timers.register(first_launch, first_interval=.3)
