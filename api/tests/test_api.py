"""O caminho inteiro num PostgreSQL de verdade: planilha, contas e livro."""

from typing import Any

import psycopg
import pytest

from .conftest import ROOT

EXAMPLES = ROOT / "api" / "exemplos"
TODAY = "2026-12-07"


@pytest.fixture(scope="module")
def cafe(client: Any) -> Any:
    assert client.put("/companies/cafe-serra", json={"name": "Café Serra"}).status_code == 204
    for kind, name in (("mentions", "mencoes"), ("tasks", "tarefas")):
        sent = client.post(f"/companies/cafe-serra/{kind}", content=(EXAMPLES / f"{name}.csv").read_bytes())
        assert sent.status_code == 200, sent.text
    return client


def test_sem_token_nao_entra(client: Any) -> None:
    assert client.get("/companies/cafe-serra/ledger", headers={"Authorization": "Bearer errado"}).status_code == 401
    assert client.get("/health").status_code == 200


def test_fila_traz_o_mesmo_caso_da_primeira_tela(cafe: Any) -> None:
    [first, *_] = cafe.get("/companies/cafe-serra/queue", params={"today": TODAY}).json()
    assert (first["campaign"], first["delay"], first["exposed"], first["risk"]) == ("gelado", 4, 148000, 76)
    assert first["holding"] == {"task": "legal", "team": "legal", "late": 4}
    assert (first["launch"], first["forecast"]) == ("2026-12-16", "2026-12-20")


def test_indice_da_semana_em_sql_bate_com_as_contagens(cafe: Any) -> None:
    line = cafe.get("/companies/cafe-serra/lines/iced", params={"until": TODAY}).json()
    rows = [row.split(";") for row in (EXAMPLES / "mencoes.csv").read_text("utf-8").splitlines()[1:]]
    week = [row for row in rows if row[1] == "iced" and "2026-12-01" <= row[0] <= TODAY]
    total = sum(int(row[3]) for row in week)
    negative = sum(int(value) for row in week for value in row[5:])
    assert line["week"] == pytest.approx(negative / total * 100)
    assert line["day"] == TODAY
    assert line["value"] < line["upper"]


def test_importar_de_novo_corrige_e_nao_soma(cafe: Any) -> None:
    before = cafe.get("/companies/cafe-serra/lines/iced", params={"until": TODAY}).json()
    cafe.post("/companies/cafe-serra/mentions", content=(EXAMPLES / "mencoes.csv").read_bytes())
    assert cafe.get("/companies/cafe-serra/lines/iced", params={"until": TODAY}).json() == before


def test_planilha_com_erro_nao_entra_pela_metade(cafe: Any) -> None:
    text = (EXAMPLES / "mencoes.csv").read_text("utf-8").splitlines()
    broken = "\n".join([text[0], text[1].replace("beans", "nova"), text[2].replace("tiktok", "")])
    sent = cafe.post("/companies/cafe-serra/mentions", content=broken.encode())
    assert sent.status_code == 422
    assert sent.json()["problems"] == ["linha 3: campo vazio"]
    assert cafe.get("/companies/cafe-serra/lines/nova", params={"until": TODAY}).status_code == 404


def test_livro_encadeia_e_o_banco_recusa_alteracao(cafe: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    import os

    path = "/companies/cafe-serra/ledger"
    for kind, data in (
        ("opened", {"case": "align:gelado:182", "delay": 4}),
        ("decided", {"option": "fasttrack"}),
    ):
        sent = cafe.post(path, json={"day": 182, "actor": "visitor", "kind": kind, "data": data})
        assert sent.status_code == 201, sent.text
    book = cafe.get(path).json()
    assert book["broken_at"] is None
    assert book["entries"][-1]["prev"] == book["entries"][-2]["hash"]

    decimal = {"day": 182, "actor": "visitor", "kind": "read", "data": {"index": 26.5}}
    assert cafe.post(path, json=decimal).status_code == 422

    with psycopg.connect(os.environ["DATABASE_URL"]) as db, pytest.raises(psycopg.errors.RaiseException):
        db.execute("update ledger set data = '{}' where seq = 1")


def test_empresa_que_nao_existe(client: Any) -> None:
    assert client.get("/companies/nenhuma/queue", params={"today": TODAY}).status_code == 404
