import narratives from "../../../spec/narratives.json" with { type: "json" };
import { exposed, schedule } from "./align.ts";
import type { Draft, Fact, Lang } from "./guard.ts";
import { daily, decompose, pool, rate } from "./nest.ts";
import { round } from "./num.ts";
import { type Cause, rules } from "./rules.ts";
import type { Snapshot } from "./snapshot.ts";

/** Os números da semana, todos calculados aqui. Nenhum texto recebe mais do que isto. */
export interface Week {
  line: string;
  now: number;
  /** Variação do índice de 7 dias em pontos, com sinal. */
  change: number;
  /** A causa que mais puxou o índice para o lado em que ele foi. */
  cause: Cause;
  points: number;
  delay: number;
  exposed: number;
}

export function weekOf(snapshot: Snapshot): Week | undefined {
  const { today } = snapshot;
  const { window } = rules.nest;
  const lines = snapshot.lines.flatMap((line) => {
    const points = daily(snapshot.mentions, today - 2 * window + 1, today, { line });
    const before = pool(points.slice(0, window));
    const now = pool(points.slice(window));
    const [a, b] = [rate(before), rate(now)];
    const parts = decompose(before, now);
    const top = (rate(now) ?? 0) >= (rate(before) ?? 0) ? parts[0] : parts.at(-1);
    if (a === null || b === null || !top) return [];
    return [{ line, now: round(b), change: round(b - a, 1), cause: top.cause, points: round(top.points, 1) }];
  });
  const [main] = lines.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  if (!main) return undefined;
  const late = snapshot.campaigns
    .filter((campaign) => campaign.aired === undefined && today >= campaign.start)
    .map((campaign) => {
      const { delay } = schedule(campaign, today);
      return { delay, exposed: exposed(campaign, delay) };
    })
    .sort((a, b) => b.exposed - a.exposed)[0];
  return { ...main, delay: late?.delay ?? 0, exposed: late?.exposed ?? 0 };
}

const LOCALE: Record<Lang, string> = { pt: "pt-BR", en: "en-GB", es: "es-ES", it: "it-IT", fr: "fr-FR" };
/** Em português e francês o plural só começa no 2: "1,5 ponto". Nas outras línguas, só o 1 é singular. */
export const isOne = (lang: Lang, value: number): boolean => (lang === "pt" || lang === "fr" ? value < 2 : value === 1);
const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? `{${key}}`);

/**
 * Resumo da semana escrito por código. É o texto que entra quando não há modelo ligado ou quando
 * o modelo erra duas vezes, e as regras da conferência valem para ele também.
 */
export function narrate(week: Week, lang: Lang, lineName: string): Draft {
  const words = narratives[lang];
  const plain = (value: number, digits = 0) =>
    value.toLocaleString(LOCALE[lang], {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      useGrouping: "always" as unknown as boolean,
    });
  const count = ([one, many]: string[], value: number, digits = 0) =>
    fill((isOne(lang, value) ? one : many) ?? "", { n: plain(value, digits) });
  const change = Math.abs(week.change);
  const points = Math.abs(week.points);
  const values = {
    line: lineName,
    now: `${plain(week.now)}%`,
    change: count(words.points, change, Number.isInteger(change) ? 0 : 1),
    cause: words.causes[week.cause],
    points: count(words.points, points, Number.isInteger(points) ? 0 : 1),
    delay: count(words.days, week.delay),
    exposed: `R$\u00a0${plain(week.exposed)}`,
  };
  const facts: Fact[] = [
    { value: week.now, unit: "pct" },
    { value: week.change, unit: "pts", signed: true },
    { value: points, unit: "pts" },
  ];
  const parts = [week.change === 0 ? words.flat : week.change > 0 ? words.up : words.down, words.cause];
  if (week.delay > 0) {
    parts.push(words.campaign);
    facts.push({ value: week.delay, unit: "days" }, { value: week.exposed, unit: "brl" });
  }
  return { text: parts.map((part) => fill(part, values)).join(" "), lang, facts, mention: [values.cause], maxWords: 70 };
}
