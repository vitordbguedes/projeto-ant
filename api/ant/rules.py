"""Pesos e limites saem de spec/rules.json, o mesmo arquivo que o site lê."""

import json
import os
from pathlib import Path
from typing import Any

SPEC = Path(os.environ.get("ANT_SPEC", Path(__file__).resolve().parents[2] / "spec"))
RULES: dict[str, Any] = json.loads((SPEC / "rules.json").read_text(encoding="utf-8"))
CAUSES: tuple[str, ...] = tuple(RULES["nest"]["causes"])
MEDIA: tuple[str, ...] = tuple(RULES["align"]["channel"])
