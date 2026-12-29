import math
from collections.abc import Iterable


def clamp(value: float, low: float, high: float) -> float:
    return min(high, max(low, value))


def half_up(value: float, digits: int = 0) -> float:
    """Arredonda meio para cima, como o site. O round() do Python arredonda para o par."""
    scale = 10.0**digits
    return math.floor(value * scale + 0.5) / scale


def total(values: Iterable[float]) -> float:
    """Soma simples, na ordem. O sum() do Python compensa o erro de ponto flutuante e daria outro resultado."""
    result = 0.0
    for value in values:
        result += value
    return result
