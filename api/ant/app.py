"""API do Projeto ANT. Recebe as planilhas, faz as contas e guarda o livro. Nunca decide."""

import os
import secrets
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from datetime import date
from typing import Annotated, Any, Literal

from fastapi import Body, Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import store
from .align import exposed, risk, schedule
from .importer import SheetError, read_mentions, read_tasks
from .ledger import Entry, broken_at
from .nest import cause_of, detect
from .num import half_up

LARGEST_SHEET = 5_000_000


def _url() -> str:
    return os.environ["DATABASE_URL"]


@asynccontextmanager
async def _start(_: FastAPI) -> AsyncIterator[None]:
    if len(os.environ.get("ANT_TOKEN", "")) < 16:
        raise RuntimeError("defina ANT_TOKEN com pelo menos 16 caracteres")
    with store.connect(_url()) as db:
        store.migrate(db)
    yield


def allowed(authorization: Annotated[str, Header()] = "") -> None:
    expected = f"Bearer {os.environ['ANT_TOKEN']}"
    if not secrets.compare_digest(authorization.encode(), expected.encode()):
        raise HTTPException(401, "token ausente ou errado")


def database() -> Iterator[store.Connection]:
    """Uma transação por pedido: se algo falha no meio, nada fica gravado."""
    with store.connect(_url()) as db:
        yield db


Db = Annotated[store.Connection, Depends(database)]


def company(slug: str, db: Db) -> int:
    found = store.company_id(db, slug)
    if found is None:
        raise HTTPException(404, f"empresa inexistente: {slug}")
    return found


Company = Annotated[int, Depends(company)]


async def sheet(request: Request) -> str:
    content = b""
    async for chunk in request.stream():
        content += chunk
        if len(content) > LARGEST_SHEET:
            raise HTTPException(413, "a planilha passa de 5 MB")
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError:
        # O Excel em português ainda salva CSV em Windows-1252.
        return content.decode("cp1252", errors="replace")


Sheet = Annotated[str, Depends(sheet)]
app = FastAPI(title="Projeto ANT", version="1.2.0", lifespan=_start)
private = [Depends(allowed)]


@app.exception_handler(SheetError)
async def _bad_sheet(_: Request, error: SheetError) -> JSONResponse:
    return JSONResponse({"detail": "a planilha não entrou", "problems": error.problems}, 422)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.put("/companies/{slug}", dependencies=private, status_code=204)
def put_company(
    slug: Annotated[str, Field(pattern=r"^[a-z0-9-]{2,40}$")],
    name: Annotated[str, Body(embed=True, min_length=1, max_length=80)],
    db: Db,
) -> None:
    store.save_company(db, slug, name)


@app.post("/companies/{slug}/mentions", dependencies=private)
def post_mentions(owner: Company, text: Sheet, db: Db) -> dict[str, Any]:
    rows = read_mentions(text)
    store.save_mentions(db, owner, rows)
    days = [row.day for row in rows]
    return {
        "rows": len(rows),
        "from": min(days),
        "to": max(days),
        "lines": sorted({row.line for row in rows}),
    }


@app.post("/companies/{slug}/tasks", dependencies=private)
def post_tasks(owner: Company, text: Sheet, db: Db) -> dict[str, Any]:
    rows = read_tasks(text)
    store.save_tasks(db, owner, rows)
    return {"rows": len(rows), "campaigns": sorted({row.campaign for row in rows})}


@app.get("/companies/{slug}/queue", dependencies=private)
def get_queue(owner: Company, today: date, db: Db) -> list[dict[str, Any]]:
    """Campanhas atrasadas, da maior mídia exposta para a menor, com quem segura cada uma."""
    now = today.toordinal()
    queue = []
    for item in store.campaigns(db, owner):
        plan = schedule(item, now)
        holding = next((slot for slot in plan.slots if slot.id in plan.path and slot.state != "done"), None)
        if plan.delay == 0 or holding is None:
            continue
        queue.append(
            {
                "campaign": item.id,
                "delay": plan.delay,
                "launch": date.fromordinal(item.launch),
                "forecast": date.fromordinal(plan.end),
                "holding": {"task": holding.id, "team": holding.team, "late": holding.late},
                "path": plan.path,
                "exposed": exposed(item, plan.delay),
                "risk": risk(plan.delay, item.media, item.launch - now),
            }
        )
    return sorted(queue, key=lambda row: (-row["exposed"], -row["risk"], row["campaign"]))


@app.get("/companies/{slug}/lines/{line}", dependencies=private)
def get_line(owner: Company, line: str, until: date, db: Db) -> dict[str, Any]:
    """Índice do dia, limite, alertas e quanto cada causa pesou em cada um."""
    series, week = store.points(db, owner, line, until)
    if not series:
        raise HTTPException(404, f"linha sem menções até {until}: {line}")
    found = detect(series)
    last = found.limits[-1]
    alerts = [
        {
            "start": date.fromordinal(alert.start),
            "opened": date.fromordinal(alert.opened),
            "end": date.fromordinal(alert.end) if alert.end else None,
            "causes": [{"cause": cause, "points": half_up(value, 1)} for cause, value in cause_of(series, alert)],
        }
        for alert in found.alerts
    ]
    return {
        "day": date.fromordinal(last.day),
        "value": last.value,
        "center": last.center,
        "upper": last.upper,
        "out": last.out,
        "week": week,
        "alerts": alerts,
    }


class NewEntry(BaseModel):
    day: int = Field(ge=0, le=100_000)
    actor: Literal["system", "team", "visitor"]
    kind: Literal["opened", "decided", "measured", "aired", "read"]
    data: dict[str, Any]


@app.post("/companies/{slug}/ledger", dependencies=private, status_code=201)
def post_entry(owner: Company, entry: NewEntry, db: Db) -> Entry:
    try:
        return store.write(db, owner, entry.day, entry.actor, entry.kind, entry.data)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error


@app.get("/companies/{slug}/ledger", dependencies=private)
def get_ledger(owner: Company, db: Db) -> dict[str, Any]:
    entries = store.ledger(db, owner)
    return {"broken_at": broken_at(entries), "entries": entries}
