"""Lê as planilhas de menções e de tarefas. Ou entra tudo, ou nada entra e cada erro diz a linha."""

import csv
import io
import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import date
from typing import Any

from .align import Task as Step
from .align import order
from .rules import CAUSES, MEDIA

CAUSE_COLUMNS: Mapping[str, str] = dict(
    zip(
        ("preco", "atendimento", "qualidade", "falta_de_produto", "entrega", "app_e_site", "mensagem"),
        CAUSES,
        strict=True,
    )
)
MENTIONS = ("data", "linha", "canal", "total", "positivas", *CAUSE_COLUMNS)
TASKS = (
    *("campanha", "midia", "linha", "inicio", "entrada_no_ar", "dias_no_ar", "verba"),
    *("tarefa", "time", "duracao", "depende_de", "iniciada", "terminada", "faltam"),
)
LIMIT = 200


class SheetError(ValueError):
    def __init__(self, problems: list[str]) -> None:
        super().__init__(problems[0])
        self.problems = problems


@dataclass(frozen=True)
class MentionRow:
    day: date
    line: str
    channel: str
    total: int
    positive: int
    causes: dict[str, int]


@dataclass(frozen=True)
class TaskRow:
    campaign: str
    media: str
    line: str
    start: date
    launch: date
    flight: int
    booked: int
    task: str
    team: str
    days: int
    after: tuple[str, ...]
    started: date | None
    finished: date | None
    remaining: int | None


def _day(text: str) -> date:
    brazilian = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", text)
    try:
        if brazilian:
            day, month, year = map(int, brazilian.groups())
            return date(year, month, day)
        return date.fromisoformat(text)
    except ValueError:
        raise ValueError(f"data inválida: {text!r}. Use 2026-12-29 ou 29/12/2026") from None


def _count(text: str) -> int:
    if not re.fullmatch(r"\d{1,9}", text):
        raise ValueError(f"número inteiro esperado, veio {text!r}")
    return int(text)


def _positive(text: str) -> int:
    value = _count(text)
    if value == 0:
        raise ValueError("o valor precisa ser maior que zero")
    return value


def _name(text: str) -> str:
    if not text:
        raise ValueError("campo vazio")
    return text


def _rows[T](text: str, columns: tuple[str, ...], build: Callable[[dict[str, str]], T]) -> list[T]:
    text = text.removeprefix("\ufeff")
    header = text.partition("\n")[0]
    # O Excel em português separa por ponto e vírgula.
    reader = csv.DictReader(io.StringIO(text), delimiter=";" if ";" in header else ",")
    missing = [column for column in columns if column not in (reader.fieldnames or [])]
    if missing:
        raise SheetError([f"faltam colunas: {', '.join(missing)}"])
    rows: list[T] = []
    problems: list[str] = []
    for raw in reader:
        try:
            rows.append(build({column: (raw[column] or "").strip() for column in columns}))
        except ValueError as error:
            problems.append(f"linha {reader.line_num}: {error}")
            if len(problems) >= LIMIT:
                break
    if not rows and not problems:
        problems.append("a planilha não tem nenhuma linha de dados")
    if problems:
        raise SheetError(problems)
    return rows


def read_mentions(text: str) -> list[MentionRow]:
    seen: set[tuple[Any, ...]] = set()

    def build(raw: dict[str, str]) -> MentionRow:
        causes = {cause: _count(raw[column] or "0") for column, cause in CAUSE_COLUMNS.items()}
        row = MentionRow(
            _day(raw["data"]),
            _name(raw["linha"]),
            _name(raw["canal"]),
            _count(raw["total"]),
            _count(raw["positivas"] or "0"),
            causes,
        )
        if row.positive + sum(causes.values()) > row.total:
            raise ValueError("positivas e negativas somam mais que o total")
        key = (row.day, row.line, row.channel)
        if key in seen:
            raise ValueError("dia, linha e canal repetidos")
        seen.add(key)
        return row

    return _rows(text, MENTIONS, build)


def read_tasks(text: str) -> list[TaskRow]:
    def build(raw: dict[str, str]) -> TaskRow:
        if raw["midia"] not in MEDIA:
            raise ValueError(f"mídia desconhecida: {raw['midia']!r}. Use uma destas: {', '.join(MEDIA)}")
        row = TaskRow(
            campaign=_name(raw["campanha"]),
            media=raw["midia"],
            line=_name(raw["linha"]),
            start=_day(raw["inicio"]),
            launch=_day(raw["entrada_no_ar"]),
            flight=_positive(raw["dias_no_ar"]),
            booked=_count(raw["verba"]),
            task=_name(raw["tarefa"]),
            team=_name(raw["time"]),
            days=_positive(raw["duracao"]),
            after=tuple(part.strip() for part in raw["depende_de"].split("|") if part.strip()),
            started=_day(raw["iniciada"]) if raw["iniciada"] else None,
            finished=_day(raw["terminada"]) if raw["terminada"] else None,
            remaining=_positive(raw["faltam"]) if raw["faltam"] else None,
        )
        if row.finished and (row.started is None or row.finished < row.started):
            raise ValueError("tarefa terminada sem início ou antes do início")
        return row

    rows = _rows(text, TASKS, build)
    problems: list[str] = []
    for campaign in dict.fromkeys(row.campaign for row in rows):
        own = [row for row in rows if row.campaign == campaign]
        if len({(row.media, row.line, row.start, row.launch, row.flight, row.booked) for row in own}) > 1:
            problems.append(f"campanha {campaign}: mídia, linha, datas e verba precisam ser iguais em todas as linhas")
        if len({row.task for row in own}) < len(own):
            problems.append(f"campanha {campaign}: tarefa repetida")
            continue
        try:
            order([Step(row.task, row.team, row.days, row.after) for row in own])
        except ValueError as error:
            problems.append(f"campanha {campaign}: {error}")
    if problems:
        raise SheetError(problems)
    return rows
