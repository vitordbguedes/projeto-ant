import { SOURCES, type Source } from "../web/src/core/rules.ts";
import { type Measured, ranking } from "../web/src/core/trust.ts";
import { between, chance, pick, stream } from "../web/src/sim/rng.ts";
import { mean, share, tidy } from "./comum.ts";

const COUNT = 4000;
const STEPS = [5, 10, 20, 40, 80];
/** Dez pontos de taxa de acerto: abaixo disso, trocar de fonte quase não muda o resultado. */
const CLOSE = 0.1;
const HIT: Omit<Measured, "source"> = { estimate: 10, actual: 10 };
const MISS: Omit<Measured, "source"> = { estimate: 10, actual: 0 };

/** Quem tem a maior taxa simples de acerto. É o que uma planilha faria. */
function simple(history: readonly Measured[]): Source {
  const rate = (source: Source) => {
    const own = history.filter((item) => item.source === source);
    return own.length > 0 ? own.filter((item) => item.actual > 0).length / own.length : -1;
  };
  return [...SOURCES].sort((a, b) => rate(b) - rate(a))[0] ?? "schedule";
}

/**
 * E4. Com quantas medições dá para confiar no primeiro lugar?
 * Cada fonte tem uma taxa de acerto escondida e as medições caem em fontes diferentes, algumas bem mais do que outras.
 */
export function fontes() {
  const luck: number[] = [];
  const rounds = Array.from({ length: COUNT }, (_, i) => {
    const random = stream("fontes", i);
    const real = Object.fromEntries(SOURCES.map((source) => [source, between(random, 0.35, 0.9)])) as Record<Source, number>;
    const often = SOURCES.flatMap((source) => Array.from({ length: Math.ceil(between(random, 0, 5)) }, () => source));
    const history = Array.from({ length: Math.max(...STEPS) }, (): Measured => {
      const source = pick(random, often);
      return { source, ...(chance(random, real[source]) ? HIT : MISS) };
    });
    const best = Math.max(...often.map((source) => real[source]));
    /** Chance de cair numa fonte boa escolhendo ao acaso. */
    luck.push(SOURCES.filter((source) => often.includes(source) && best - real[source] <= CLOSE).length / new Set(often).size);
    return STEPS.map((step) => {
      const seen = history.slice(0, step);
      const first = { simples: simple(seen), intervalo: ranking(seen)[0]?.source ?? "schedule" };
      const few = (source: Source) => seen.filter((item) => item.source === source).length < 3;
      return {
        simples: { gap: best - real[first.simples], few: few(first.simples) },
        intervalo: { gap: best - real[first.intervalo], few: few(first.intervalo) },
      };
    });
  });
  const line = (step: number, method: "simples" | "intervalo") => {
    const own = rounds.flatMap((round) => round[step]?.[method] ?? []);
    return {
      /** O primeiro lugar está a no máximo 10 pontos da melhor fonte de verdade. */
      acerta_o_primeiro: share(own.filter((item) => item.gap <= CLOSE).length, own.length),
      /** Quanto se perde de taxa de acerto por confiar no primeiro lugar. */
      perda_media: tidy(mean(own.map((item) => item.gap)) * 100),
      primeiro_com_menos_de_3: share(own.filter((item) => item.few).length, own.length),
    };
  };
  return {
    rodadas: COUNT,
    ao_acaso: tidy(mean(luck) * 100),
    medicoes: STEPS.map((total, i) => ({ total, simples: line(i, "simples"), intervalo: line(i, "intervalo") })),
  };
}
