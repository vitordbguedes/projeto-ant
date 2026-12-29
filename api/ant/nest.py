"""Índice de detração, carta de controle p′ e causa raiz. Espelho de web/src/core/nest.ts."""

import math
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field

from .num import total
from .rules import CAUSES, RULES


@dataclass(frozen=True)
class Point:
    """Contagens de um dia, já somadas entre os canais."""

    day: int
    total: int
    causes: Mapping[str, int]

    @property
    def negative(self) -> int:
        return sum(self.causes.values())

    @property
    def rate(self) -> float | None:
        return self.negative / self.total * 100 if self.total > 0 else None


@dataclass(frozen=True)
class Limit:
    day: int
    value: float | None
    center: float | None
    upper: float | None
    out: bool
    alert: bool


@dataclass
class Alert:
    start: int
    opened: int
    baseline: list[int]
    end: int | None = None


@dataclass
class Detection:
    limits: list[Limit] = field(default_factory=list)
    alerts: list[Alert] = field(default_factory=list)


def baseline_of(points: Iterable[Point]) -> tuple[float, float] | None:
    """Proporção normal de negativas e quantas vezes o dia a dia varia mais do que o acaso explicaria."""
    used = [point for point in points if point.total > 0]
    if len(used) < RULES["nest"]["minBaseline"]:
        return None
    center = sum(point.negative for point in used) / sum(point.total for point in used)
    if center in (0, 1):
        return center, 1.0
    scores = [
        (point.negative / point.total - center) / math.sqrt((center * (1 - center)) / point.total) for point in used
    ]
    mean = total(scores) / len(scores)
    spread = math.sqrt(total((score - mean) ** 2 for score in scores) / (len(scores) - 1))
    return center, max(1.0, spread)


def detect(points: Sequence[Point]) -> Detection:
    """O alerta abre com dois dias seguidos acima do limite. Dias de alerta ficam fora da base."""
    rules = RULES["nest"]
    wave = rules["wave"]
    found = Detection()
    normal: list[Point] = []
    doubt: Point | None = None
    current: Alert | None = None
    frozen: tuple[float, float] | None = None
    calm = 0
    peak = low = 0.0

    def settle(point: Point) -> None:
        normal.append(point)
        del normal[: -rules["baseline"]]

    for point in points:
        base = frozen if current else baseline_of(normal)
        value = point.rate
        if base is None or value is None:
            if value is not None:
                settle(point)
            found.limits.append(Limit(point.day, value, None, None, False, False))
            continue
        share, spread = base
        noise = spread * math.sqrt((share * (1 - share)) / point.total) * 100
        center = share * 100
        upper = min(100.0, center + rules["sigmas"] * noise)
        out = point.total >= rules["minMentions"] and value > upper
        height = (value - center) / noise if noise > 0 else 0.0

        if current:
            fell = low < peak * (1 - wave["fall"])
            if out and fell and point.day - current.opened >= wave["after"] and height - low > wave["sigmas"]:
                current.end = point.day
                current = Alert(point.day, point.day, [point.day - 2, point.day - 1])
                found.alerts.append(current)
                calm, peak, low = 0, height, height
            low = height if height > peak else min(low, height)
            peak = max(peak, height)
            calm = calm + 1 if value <= center + noise else 0
            if calm >= rules["closeAfter"]:
                current.end = point.day - rules["closeAfter"] + 1
                current = None
                settle(point)
        elif out and doubt:
            frozen = base
            current = Alert(doubt.day, point.day, [item.day for item in normal])
            found.alerts.append(current)
            calm, peak, low = 0, height, height
            doubt = None
        else:
            if doubt:
                settle(doubt)
            doubt = point if out else None
            if not out:
                settle(point)
        found.limits.append(Limit(point.day, value, center, upper, out, current is not None))
    return found


def decompose(before: Sequence[Point], now: Sequence[Point]) -> list[tuple[str, float]]:
    """Quantos pontos da variação do índice vêm de cada causa, da maior para a menor. A conta fecha sem sobra."""
    total_before = sum(point.total for point in before)
    total_now = sum(point.total for point in now)
    if total_before == 0 or total_now == 0:
        return []

    def share(points: Sequence[Point], cause: str, whole: int) -> float:
        return sum(point.causes.get(cause, 0) for point in points) / whole * 100

    parts = [(cause, share(now, cause, total_now) - share(before, cause, total_before)) for cause in CAUSES]
    return sorted(parts, key=lambda part: -part[1])


def cause_of(points: Sequence[Point], alert: Alert) -> list[tuple[str, float]]:
    """Compara os dias do alerta com os dias normais que vieram antes dele."""
    base = set(alert.baseline)
    last = alert.end - 1 if alert.end is not None else math.inf
    return decompose(
        [point for point in points if point.day in base],
        [point for point in points if alert.start <= point.day <= last],
    )
