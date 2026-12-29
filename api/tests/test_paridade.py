"""O motor em Python dá o mesmo resultado do motor em TypeScript, caso a caso."""

from typing import Any

import pytest

from ant.align import Campaign, Task, exposed, risk, schedule
from ant.ledger import Entry, broken_at
from ant.nest import Point, cause_of, detect
from ant.rules import CAUSES

from .conftest import vectors

SAME = {"rel": 1e-9, "abs": 1e-9}


def campaign_of(raw: dict[str, Any]) -> Campaign:
    keys = ("id", "team", "days", "started", "finished", "remaining")
    tasks = tuple(Task(**{key: task.get(key) for key in keys}, after=tuple(task["after"])) for task in raw["tasks"])
    fields = ("id", "media", "line", "start", "launch", "flight", "booked")
    return Campaign(**{key: raw[key] for key in fields}, tasks=tasks)


def test_align() -> None:
    cases = vectors("align")
    assert len(cases) > 50
    for case in cases:
        campaign, today, expected = campaign_of(case["campaign"]), case["today"], case["plan"]
        plan = schedule(campaign, today)
        assert (plan.end, plan.delay, list(plan.path)) == (
            expected["end"],
            expected["delay"],
            expected["path"],
        )
        for slot, other in zip(plan.slots, expected["slots"], strict=True):
            same = {**vars(slot), "plan": list(slot.plan), "forecast": list(slot.forecast)}
            assert same == other
        assert exposed(campaign, plan.delay) == case["exposed"]
        assert risk(plan.delay, campaign.media, campaign.launch - today) == case["score"]


@pytest.mark.parametrize("case", vectors("nest"), ids=lambda case: f"{case['company']}-{case['line']}")
def test_nest(case: dict[str, Any]) -> None:
    points = [Point(day, row[0], dict(zip(CAUSES, row[1:], strict=True))) for day, row in enumerate(case["points"])]
    found = detect(points)
    for limit, (value, center, upper, out, alert) in zip(found.limits, case["limits"], strict=True):
        assert (limit.out, limit.alert) == (out, alert)
        for ours, theirs in ((limit.value, value), (limit.center, center), (limit.upper, upper)):
            assert ours is None if theirs is None else ours == pytest.approx(theirs, **SAME)
    assert len(found.alerts) == len(case["alerts"])
    for alert, other in zip(found.alerts, case["alerts"], strict=True):
        assert (alert.start, alert.opened, alert.end) == (other["start"], other["opened"], other.get("end"))
        assert alert.baseline == other["baseline"]
        causes = cause_of(points, alert)
        assert [cause for cause, _ in causes] == [cause for cause, _ in other["causes"]]
        assert [value for _, value in causes] == pytest.approx([value for _, value in other["causes"]], **SAME)


def test_livro() -> None:
    entries = [Entry(**raw) for raw in vectors("livro")]
    assert len(entries) > 60
    assert broken_at(entries) is None
    changed = [*entries]
    changed[9] = Entry(**{**vars(entries[9]), "data": {**entries[9].data, "cost": 1}})
    assert broken_at(changed) == 10
    assert broken_at([*entries[:4], *entries[5:]]) == 6
