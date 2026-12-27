import { NONE } from "../web/src/core/desk.ts";
import { type DailyPoint, daily, detect, excessSince, pool, project, rate, typicalCurve } from "../web/src/core/nest.ts";
import type { NestCase } from "../web/src/core/snapshot.ts";
import { delivered } from "../web/src/core/trust.ts";
import type { Operation } from "../web/src/sim/operation.ts";
import { pick, stream } from "../web/src/sim/rng.ts";
import { DAYS, mean, scenarios, share, simulate, spread, tidy } from "./comum.ts";

const COUNT = 400;

interface Reading {
  acted: boolean;
  promised: number;
  /** Diferença entre a operação com a ação e a mesma operação sem ela. Só o simulador consegue ver isto. */
  real: number;
  methods: { antes_e_depois: number; semana_seguinte: number; projecao: number };
}

const after = (points: readonly DailyPoint[], day: number) => rate(pool(points.slice(day + 1, day + 8))) ?? 0;

function read(world: Operation, twin: Operation, target: NestCase, promised: number, acted: boolean): Reading | undefined {
  const item = world.cases.find((other) => other.id === target.id);
  if (!item?.decision || !item.result) return undefined;
  const { day, projection } = item.decision;
  const own = daily(world.view().mentions, 0, DAYS, { line: target.line });
  const without = daily(twin.view().mentions, 0, DAYS, { line: target.line });
  const at = (offset: number) => rate(own[day + offset] ?? own[day] ?? pool([])) ?? 0;
  return {
    acted,
    promised,
    real: after(without, day) - after(own, day),
    methods: {
      antes_e_depois: Math.max(at(0), at(1), at(2)) - mean([at(6), at(7)]),
      semana_seguinte: at(0) - at(7),
      projecao: mean(projection) - after(own, day),
    },
  };
}

/** Falta de produto causada por campanha: o mesmo caso projetado com e sem a data que o cronograma conhece. */
function shortage(world: Operation): { com: number; sem: number }[] {
  const { mentions, lines } = world.view();
  return world.cases.flatMap((item) => {
    if (item.module !== "nest" || !item.decision || !item.result || item.cause !== "availability") return [];
    const late = world.truth.events.find((event) => event.campaign && event.line === item.line && Math.abs(event.start - item.opened) <= 3);
    if (!late) return [];
    const seen = lines.map((line) => ({ line, detection: detect(daily(mentions, 0, item.opened, { line })) }));
    const own = seen.find((other) => other.line === item.line)?.detection;
    const start = own?.alerts.at(-1)?.start;
    const center = own?.limits.at(-1)?.center;
    if (!own || start === undefined || center === null || center === undefined) return [];
    const { curve } = typicalCurve(seen.map((other) => other.detection));
    const blind = mean(project(center, excessSince(own, start), curve));
    const observed = after(daily(mentions, 0, DAYS, { line: item.line }), item.opened);
    return [{ com: mean(item.decision.projection) - observed, sem: blind - observed }];
  });
}

/** E3. Comparar antes e depois diz se a ação funcionou? */
export function efeito() {
  const readings: Reading[] = [];
  const links: { com: number; sem: number }[] = [];
  for (const scenario of scenarios("efeito", COUNT)) {
    const twin = simulate(scenario);
    links.push(...shortage(twin));
    const cases = twin.cases.filter((item): item is NestCase => item.module === "nest" && item.opened >= 60 && item.opened < DAYS - 8);
    if (cases.length === 0) continue;
    const random = stream(scenario.seed, "escolha");
    const target = pick(random, cases);
    const option = pick(random, target.options);
    const world = simulate(scenario, (item) => (item.id === target.id ? option.id : NONE));
    for (const reading of [read(world, twin, target, option.estimate, true), read(twin, twin, target, option.estimate, false)]) {
      if (reading) readings.push(reading);
    }
  }
  const judge = (group: readonly Reading[], method: keyof Reading["methods"]) => ({
    erro_medio: tidy(mean(group.map((item) => item.methods[method] - item.real))),
    erro_tipico: tidy(spread(group.map((item) => item.methods[method] - item.real))),
    diz_que_funcionou: share(group.filter((item) => delivered(item.promised, item.methods[method])).length, group.length),
  });
  const methods = ["antes_e_depois", "semana_seguinte", "projecao"] as const;
  const summary = (acted: boolean) => {
    const group = readings.filter((item) => item.acted === acted);
    return {
      casos: group.length,
      efeito_real: tidy(mean(group.map((item) => item.real))),
      funcionou_de_verdade: share(group.filter((item) => delivered(item.promised, item.real)).length, group.length),
      ...Object.fromEntries(methods.map((method) => [method, judge(group, method)])),
    };
  };
  return {
    operacoes: COUNT,
    com_acao: summary(true),
    sem_acao: summary(false),
    falta_de_produto: {
      casos: links.length,
      erro_com_cronograma: tidy(mean(links.map((item) => item.com))),
      erro_sem_cronograma: tidy(mean(links.map((item) => item.sem))),
      distancia_com_cronograma: tidy(mean(links.map((item) => Math.abs(item.com)))),
      distancia_sem_cronograma: tidy(mean(links.map((item) => Math.abs(item.sem)))),
    },
  };
}
