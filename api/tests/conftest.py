import json
import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
TOKEN = "token-so-para-os-testes"


def vectors(name: str) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = json.loads((ROOT / "spec" / "vetores" / f"{name}.json").read_text("utf-8"))
    return result


@pytest.fixture(scope="session")
def client() -> Iterator[Any]:
    """Precisa de um PostgreSQL vazio em DATABASE_URL. No CI isso é obrigatório."""
    if "DATABASE_URL" not in os.environ:
        if os.environ.get("CI"):
            pytest.fail("DATABASE_URL não definida")
        pytest.skip("sem DATABASE_URL")
    os.environ["ANT_TOKEN"] = TOKEN
    from fastapi.testclient import TestClient

    from ant.app import app

    with TestClient(app, headers={"Authorization": f"Bearer {TOKEN}"}) as opened:
        yield opened
