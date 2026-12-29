"""Caminho crítico com o que já aconteceu, atraso, mídia exposta e risco. Espelho de web/src/core/align.ts."""

from collections.abc import Sequence
from dataclasses import dataclass, field

from .num import clamp, half_up
from .rules import RULES


@dataclass(frozen=True)
class Task:
    id: str
    team: str
    days: int
    after: tuple[str, ...] = ()
    started: int | None = None
    finished: int | None = None
    remaining: int | None = None


@dataclass(frozen=True)
class Campaign:
    id: str
    media: str
    line: str
    start: int
    launch: int
    flight: int
    booked: int
    tasks: tuple[Task, ...] = field(default=())


@dataclass(frozen=True)
class Slot:
    id: str
    team: str
    state: str
    plan: tuple[int, int]
    forecast: tuple[int, int]
    slack: int
    late: int
    critical: bool


@dataclass(frozen=True)
class Schedule:
    slots: tuple[Slot, ...]
    end: int
    delay: int
    path: tuple[str, ...]


def order(tasks: Sequence[Task]) -> list[Task]:
    """Ordem em que as tarefas podem acontecer. Falha se falta uma dependência ou se há um ciclo."""
    known = {task.id for task in tasks}
    for task in tasks:
        for dep in task.after:
            if dep not in known:
                raise ValueError(f"dependência inexistente: {task.id} depende de {dep}")
    waiting = {task.id: set(task.after) for task in tasks}
    ordered: list[Task] = []
    while waiting:
        ready = [task for task in tasks if task.id in waiting and not waiting[task.id]]
        if not ready:
            raise ValueError("dependência circular no cronograma")
        for task in ready:
            ordered.append(task)
            del waiting[task.id]
            for pending in waiting.values():
                pending.discard(task.id)
    return ordered


def schedule(campaign: Campaign, today: int) -> Schedule:
    tasks = order(campaign.tasks)
    if not tasks:
        raise ValueError(f"campanha sem tarefa: {campaign.id}")
    plan: dict[str, tuple[int, int]] = {}
    forecast: dict[str, tuple[int, int]] = {}
    for task in tasks:
        begin = max([campaign.start, *(plan[dep][1] for dep in task.after)])
        plan[task.id] = (begin, begin + task.days)
        if task.started is not None and task.finished is not None:
            forecast[task.id] = (task.started, task.finished)
        elif task.started is not None:
            left = task.days - (today - task.started) if task.remaining is None else task.remaining
            forecast[task.id] = (task.started, today + max(1, left))
        else:
            begin = max([today, campaign.start, *(forecast[dep][1] for dep in task.after)])
            length = task.days if task.remaining is None else task.remaining
            forecast[task.id] = (begin, begin + max(1, length))

    end = max(finish for _, finish in forecast.values())
    latest: dict[str, int] = {}
    for task in reversed(tasks):
        following = [other for other in tasks if task.id in other.after]
        limits = [latest[other.id] - (forecast[other.id][1] - forecast[other.id][0]) for other in following]
        latest[task.id] = min(limits, default=end)

    path: list[str] = []
    step: Task | None = [task for task in tasks if forecast[task.id][1] == end][-1]
    while step is not None:
        path.insert(0, step.id)
        previous = [task for task in tasks if task.id in step.after]
        step = min(previous, key=lambda task: (-forecast[task.id][1], -task.days), default=None)

    slots = []
    for task in campaign.tasks:
        state = "done" if task.finished is not None else "doing" if task.started is not None else "next"
        finish = forecast[task.id][1]
        slots.append(
            Slot(
                id=task.id,
                team=task.team,
                state=state,
                plan=plan[task.id],
                forecast=forecast[task.id],
                slack=0 if state == "done" else max(0, latest[task.id] - finish),
                late=max(0, finish - plan[task.id][1]),
                critical=task.id in path,
            )
        )
    return Schedule(tuple(slots), end, max(0, end - campaign.launch), tuple(path))


def exposed(campaign: Campaign, delay: int) -> int:
    """Mídia que vai ao ar sem a campanha pronta, em reais."""
    days = min(max(0, delay), campaign.flight)
    return int(half_up(days * campaign.booked / campaign.flight))


def risk(delay: int, media: str, days_to_launch: int) -> int:
    """Atraso × 0,40 + criticidade do canal × 0,35 + proximidade do prazo × 0,25."""
    align = RULES["align"]
    weights = align["weights"]
    late = clamp(delay / align["fullDelayDays"] * 100, 0, 100)
    deadline = clamp(100 - days_to_launch / align["horizonDays"] * 100, 0, 100)
    score = late * weights["delay"] + align["channel"][media] * weights["channel"] + deadline * weights["deadline"]
    return int(half_up(score))
