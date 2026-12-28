import lexicon from "../../../spec/guard.json" with { type: "json" };
import { round } from "./num.ts";

export type Lang = "pt" | "en" | "es" | "it" | "fr";
export type Unit = "pct" | "pts" | "days" | "brl" | "count";

/** Um número que o código calculou e que o texto pode citar. */
export interface Fact {
  value: number;
  unit: Unit;
  /** Variação com sinal: o texto precisa dizer se subiu ou caiu do jeito certo. */
  signed?: boolean;
}

export type Issue =
  | { kind: "number" | "unit" | "direction" | "math"; text: string; at: number }
  | { kind: "missing" | "length"; text: string; at: -1 };

export interface Draft {
  text: string;
  lang: Lang;
  facts: readonly Fact[];
  /** Palavras que precisam aparecer, como a causa que o código apontou. */
  mention?: readonly string[];
  maxWords?: number;
}

interface Found {
  text: string;
  at: number;
  value: number;
  digits: number;
  scale: number;
  unit?: Unit;
}

const LETTER = /[\p{L}\p{N}]/u;
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Acha palavras inteiras, sem confundir "mil" com "milho". */
function* wordsIn(text: string, words: readonly string[]): Generator<{ word: string; at: number }> {
  const lower = text.toLowerCase();
  for (const word of words) {
    for (let at = lower.indexOf(word); at >= 0; at = lower.indexOf(word, at + word.length)) {
      if (!LETTER.test(lower[at - 1] ?? " ") && !LETTER.test(lower[at + word.length] ?? " ")) yield { word, at };
    }
  }
}

const UNIT_WORDS = (["pct", "pts", "days"] as const).flatMap((unit) => lexicon.units[unit].map((word) => ({ unit, word })));
UNIT_WORDS.sort((a, b) => b.word.length - a.word.length);
const SCALE_WORDS = Object.entries(lexicon.scale).sort((a, b) => b[0].length - a[0].length);

/** O que vem logo depois do número: escala ("mil") e unidade ("%", "pontos", "dias"). */
function suffix(rest: string): { scale: number; unit?: Unit; length: number } {
  let tail = rest.toLowerCase();
  let length = 0;
  let scale = 1;
  const eat = (word: string): boolean => {
    const gap = /^[\s-]*/.exec(tail)?.[0].length ?? 0;
    const after = tail.slice(gap);
    if (!after.startsWith(word) || (LETTER.test(word) && LETTER.test(after[word.length] ?? " "))) return false;
    length += gap + word.length;
    tail = after.slice(word.length);
    return true;
  };
  for (const [word, factor] of SCALE_WORDS) {
    if (eat(word)) {
      scale = factor;
      break;
    }
  }
  for (const { unit, word } of UNIT_WORDS) if (eat(word)) return { scale, unit, length };
  return { scale, length };
}

export function numbersIn(text: string, lang: Lang): Found[] {
  const point = lexicon.decimal[lang];
  const group = point === "," ? "[.\\u0020\\u00a0\\u202f]" : ",";
  const pattern = new RegExp(`\\d{1,3}(?:${group}\\d{3})+(?:${literal(point)}\\d+)?|\\d+(?:${literal(point)}\\d+)?`, "g");
  const found: Found[] = [];
  for (const match of text.matchAll(pattern)) {
    const at = match.index;
    const [whole = "", decimals = ""] = match[0].split(point);
    const value = Number(`${whole.replace(/\D/g, "")}.${decimals || "0"}`);
    const before = text.slice(0, at).trimEnd();
    const { scale, unit, length } = suffix(text.slice(at + match[0].length));
    const money = lexicon.currency.some((symbol) => before.endsWith(symbol));
    found.push({
      text: text.slice(at, at + match[0].length + length),
      at,
      value,
      digits: decimals.length,
      scale,
      ...(money ? { unit: "brl" as const } : unit ? { unit } : {}),
    });
  }
  const words = lexicon.words[lang] as Record<string, number>;
  for (const { word, at } of wordsIn(text, Object.keys(words))) {
    const { unit, length } = suffix(text.slice(at + word.length));
    const written = text.slice(at, at + word.length + length);
    found.push({ text: written, at, value: words[word] ?? 0, digits: 0, scale: 1, ...(unit ? { unit } : {}) });
  }
  return found.sort((a, b) => a.at - b.at);
}

const matches = (found: Found, fact: Fact) =>
  round(Math.abs(fact.value) / found.scale, found.digits) === round(found.value, found.digits);

/** Começo e fim da frase em volta de uma posição. Vírgula decimal e ponto de milhar não encerram frase. */
function sentenceAt(text: string, at: number): [start: number, end: number] {
  const ends = [...text.matchAll(/[.;!?](?=\s|$)/g)].map((match) => match.index);
  return [(ends.filter((end) => end < at).at(-1) ?? -1) + 1, ends.find((end) => end >= at) ?? text.length];
}

/** Para que lado a frase diz que o número foi: vale a palavra de direção mais perto dele. Zero quando não há nenhuma. */
function directionAt(text: string, lang: Lang, found: Found): number {
  const [start, end] = sentenceAt(text, found.at);
  const near = ([sign, words]: [number, readonly string[]]) =>
    [...wordsIn(text, words)].flatMap(({ word, at }) => {
      if (at < start || at >= end) return [];
      return [{ sign, distance: at < found.at ? found.at - at - word.length : at - found.at - found.text.length }];
    });
  const words: [number, readonly string[]][] = [
    [1, lexicon.up[lang]],
    [-1, lexicon.down[lang]],
  ];
  return words.flatMap(near).sort((a, b) => a.distance - b.distance)[0]?.sign ?? 0;
}

/**
 * Confere um texto contra os números que o código calculou. O modelo escreve, o código decide se publica:
 * número que não está na lista, unidade trocada ou ausente, direção invertida e conta escondida em palavra
 * reprovam o texto. Na dúvida, reprova: uma variação sem palavra de direção conhecida também não passa.
 */
export function check(draft: Draft): Issue[] {
  const { text, lang, facts } = draft;
  const issues: Issue[] = [];

  for (const found of numbersIn(text, lang)) {
    const same = facts.filter((fact) => matches(found, fact));
    if (same.length === 0) {
      issues.push({ kind: "number", text: found.text, at: found.at });
      continue;
    }
    const right = same.filter((fact) => fact.unit === (found.unit ?? "count"));
    if (right.length === 0) {
      issues.push({ kind: "unit", text: found.text, at: found.at });
      continue;
    }
    const signed = right.filter((fact) => fact.signed && fact.value !== 0);
    if (signed.length === 0) continue;
    const told = directionAt(text, lang, found);
    const agrees = signed.some((fact) => Math.sign(fact.value) === told);
    if (!agrees && (told !== 0 || signed.length === right.length))
      issues.push({ kind: "direction", text: found.text, at: found.at });
  }
  for (const { word, at } of wordsIn(text, lexicon.math[lang])) {
    issues.push({ kind: "math", text: text.slice(at, at + word.length), at });
  }
  for (const word of draft.mention ?? []) {
    if (!text.toLowerCase().includes(word.toLowerCase())) issues.push({ kind: "missing", text: word, at: -1 });
  }
  const words = text.trim().split(/\s+/).length;
  if (draft.maxWords !== undefined && words > draft.maxWords) issues.push({ kind: "length", text: String(words), at: -1 });

  return issues.sort((a, b) => a.at - b.at);
}
