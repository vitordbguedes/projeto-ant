"""Tudo o que fala com o PostgreSQL. O motor recebe e devolve dados simples e não sabe que há um banco."""

from collections.abc import Sequence
from dataclasses import astuple
from datetime import date
from pathlib import Path
from typing import Any

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .align import Campaign, Task
from .importer import MentionRow, TaskRow
from .ledger import Entry, next_entry
from .nest import Point

type Connection = psycopg.Connection[dict[str, Any]]


def connect(url: str) -> Connection:
    return psycopg.connect(url, row_factory=dict_row)


def migrate(db: Connection) -> None:
    db.execute((Path(__file__).parent / "schema.sql").read_bytes())


def save_company(db: Connection, slug: str, name: str) -> None:
    db.execute(
        "insert into company (slug, name) values (%s, %s) on conflict (slug) do update set name = excluded.name",
        (slug, name),
    )


def company_id(db: Connection, slug: str) -> int | None:
    row = db.execute("select id from company where slug = %s", (slug,)).fetchone()
    return row["id"] if row else None


def save_mentions(db: Connection, company: int, rows: Sequence[MentionRow]) -> None:
    """Importar de novo o mesmo dia corrige o dia, em vez de somar."""
    with db.cursor() as cursor:
        cursor.executemany(
            """insert into mention (company, day, line, channel, total, positive, causes)
               values (%s, %s, %s, %s, %s, %s, %s)
               on conflict (company, line, day, channel)
               do update set total = excluded.total, positive = excluded.positive, causes = excluded.causes""",
            [(company, *astuple(row)[:5], Jsonb(row.causes)) for row in rows],
        )


def save_tasks(db: Connection, company: int, rows: Sequence[TaskRow]) -> None:
    """A planilha é a versão inteira de cada campanha que ela cita."""
    campaigns = {row.campaign: row for row in rows}
    db.execute("delete from campaign where company = %s and id = any(%s)", (company, list(campaigns)))
    with db.cursor() as cursor:
        cursor.executemany(
            """insert into campaign (company, id, media, line, start, launch, flight, booked)
               values (%s, %s, %s, %s, %s, %s, %s, %s)""",
            [
                (company, row.campaign, row.media, row.line, row.start, row.launch, row.flight, row.booked)
                for row in campaigns.values()
            ],
        )
        cursor.executemany(
            """insert into task (company, campaign, position, id, team, days, after, started, finished, remaining)
               values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            [
                (
                    *(company, row.campaign, position, row.task, row.team, row.days, list(row.after)),
                    *(row.started, row.finished, row.remaining),
                )
                for position, row in enumerate(rows)
            ],
        )


def campaigns(db: Connection, company: int) -> list[Campaign]:
    """Datas viram dias inteiros aqui. O motor só faz conta com dias."""
    tasks: dict[str, list[Task]] = {}
    for row in db.execute("select * from task where company = %s order by position", (company,)):
        started, finished = row["started"], row["finished"]
        task = Task(
            id=row["id"],
            team=row["team"],
            days=row["days"],
            after=tuple(row["after"]),
            started=started.toordinal() if started else None,
            finished=finished.toordinal() if finished else None,
            remaining=row["remaining"],
        )
        tasks.setdefault(row["campaign"], []).append(task)
    return [
        Campaign(
            id=row["id"],
            media=row["media"],
            line=row["line"],
            start=row["start"].toordinal(),
            launch=row["launch"].toordinal(),
            flight=row["flight"],
            booked=row["booked"],
            tasks=tuple(tasks.get(row["id"], ())),
        )
        for row in db.execute("select * from campaign where company = %s order by launch, id", (company,))
    ]


def points(db: Connection, company: int, line: str, until: date) -> tuple[list[Point], float | None]:
    """A série de uma linha e o índice de 7 dias do último dia."""
    rows = db.execute(
        "select day, total, causes, index_7d from daily where company = %s and line = %s and day <= %s order by day",
        (company, line, until),
    ).fetchall()
    series = [Point(row["day"].toordinal(), row["total"], row["causes"]) for row in rows]
    return series, float(rows[-1]["index_7d"]) if rows and rows[-1]["index_7d"] is not None else None


def ledger(db: Connection, company: int) -> list[Entry]:
    rows = db.execute(
        "select seq, day, actor, kind, data, prev, hash from ledger where company = %s order by seq",
        (company,),
    )
    return [Entry(**row) for row in rows]


def write(db: Connection, company: int, day: int, actor: str, kind: str, data: dict[str, Any]) -> Entry:
    """Um registro por vez: a trava impede que dois pedidos apontem para o mesmo anterior."""
    db.execute("select id from company where id = %s for update", (company,))
    row = db.execute(
        "select seq, day, actor, kind, data, prev, hash from ledger where company = %s order by seq desc limit 1",
        (company,),
    ).fetchone()
    entry = next_entry(Entry(**row) if row else None, day, actor, kind, data)
    db.execute(
        "insert into ledger (company, seq, day, actor, kind, data, prev, hash) values (%s, %s, %s, %s, %s, %s, %s, %s)",
        (company, entry.seq, day, actor, kind, Jsonb(data), entry.prev, entry.hash),
    )
    return entry
