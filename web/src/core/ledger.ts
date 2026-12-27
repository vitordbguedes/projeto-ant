import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

export type Value = string | number | boolean | null | Value[] | { [key: string]: Value };
export type Actor = "system" | "team" | "visitor";
export type Kind = "opened" | "decided" | "measured" | "aired" | "read";

export interface Entry {
  seq: number;
  day: number;
  actor: Actor;
  kind: Kind;
  data: Record<string, Value>;
  /** Hash do registro anterior. É o que prende um registro ao outro. */
  prev: string;
  hash: string;
}

export const GENESIS = "0".repeat(64);

/** Decimal vira texto antes de entrar no livro, para o hash não depender de como cada linguagem imprime um número. */
export const decimal = (value: number, digits = 1): string => value.toFixed(digits);

/** JSON com chaves em ordem e sem espaços. O mesmo conteúdo dá sempre o mesmo texto, em TypeScript e em Python. */
export function canonical(value: Value): string {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error(`número com casas decimais no livro: ${value}`);
    return String(value);
  }
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const fields = Object.keys(value).sort();
  return `{${fields.map((key) => `${JSON.stringify(key)}:${canonical(value[key] ?? null)}`).join(",")}}`;
}

export function hashOf(entry: Omit<Entry, "hash">): string {
  const { seq, day, actor, kind, data, prev } = entry;
  return bytesToHex(sha256(utf8ToBytes(canonical({ seq, day, actor, kind, data, prev }))));
}

export function append(ledger: readonly Entry[], input: Pick<Entry, "day" | "actor" | "kind" | "data">): Entry[] {
  const entry = { seq: ledger.length + 1, ...input, prev: ledger.at(-1)?.hash ?? GENESIS };
  return [...ledger, { ...entry, hash: hashOf(entry) }];
}

export type Check = { ok: true } | { ok: false; seq: number; reason: "content" | "link" };

/** Refaz os hashes do primeiro ao último. Qualquer registro alterado, removido ou trocado de lugar aparece aqui. */
export function verify(ledger: readonly Entry[]): Check {
  let prev = GENESIS;
  for (const [i, entry] of ledger.entries()) {
    if (entry.seq !== i + 1 || entry.prev !== prev) return { ok: false, seq: entry.seq, reason: "link" };
    if (hashOf(entry) !== entry.hash) return { ok: false, seq: entry.seq, reason: "content" };
    prev = entry.hash;
  }
  return { ok: true };
}
