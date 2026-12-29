"""Livro de auditoria: cada registro leva o hash do anterior. Espelho de web/src/core/ledger.ts."""

import hashlib
import json
from collections.abc import Sequence
from dataclasses import asdict, dataclass
from typing import Any

GENESIS = "0" * 64
LARGEST = 2**53 - 1


@dataclass(frozen=True)
class Entry:
    seq: int
    day: int
    actor: str
    kind: str
    data: dict[str, Any]
    prev: str
    hash: str


def _check(value: Any) -> None:
    if isinstance(value, bool) or value is None or isinstance(value, str):
        return
    if isinstance(value, int) and abs(value) <= LARGEST:
        return
    if isinstance(value, list):
        for item in value:
            _check(item)
        return
    if isinstance(value, dict):
        for item in value.values():
            _check(item)
        return
    raise ValueError(f"valor que não cabe no livro: {value!r}. Decimal entra como texto")


def canonical(value: Any) -> str:
    """JSON com chaves em ordem e sem espaços. O mesmo conteúdo dá o mesmo texto aqui e no navegador."""
    _check(value)
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def hash_of(seq: int, day: int, actor: str, kind: str, data: dict[str, Any], prev: str) -> str:
    content = {"seq": seq, "day": day, "actor": actor, "kind": kind, "data": data, "prev": prev}
    return hashlib.sha256(canonical(content).encode()).hexdigest()


def next_entry(last: Entry | None, day: int, actor: str, kind: str, data: dict[str, Any]) -> Entry:
    seq = last.seq + 1 if last else 1
    prev = last.hash if last else GENESIS
    return Entry(seq, day, actor, kind, data, prev, hash_of(seq, day, actor, kind, data, prev))


def broken_at(entries: Sequence[Entry]) -> int | None:
    """Número do primeiro registro alterado, removido ou trocado de lugar. Nulo se o livro está inteiro."""
    prev = GENESIS
    for position, entry in enumerate(entries, start=1):
        content = {key: value for key, value in asdict(entry).items() if key != "hash"}
        if entry.seq != position or entry.prev != prev or hash_of(**content) != entry.hash:
            return entry.seq
        prev = entry.hash
    return None
