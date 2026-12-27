import { type DailyPoint, daily, detect, index } from "../web/src/core/nest.ts";
import { DAYS, median, scenarios, share, simulate, tidy } from "./comum.ts";

const COUNT = 300;
/** Janela em que um alerta conta como aviso daquele evento, e prazo para o aviso ainda servir. */
const MATCH = 10;
const USEFUL = 3;
const START = 28;

interface Alarm {
  /** Todos os dias em que o alerta acendeu. */
  lit: number[];
  /** Alertas que alguém teve de abrir: acender de novo em menos de três dias conta como o mesmo. */
  raised: number[];
}

/** Cada regra na sua melhor versão: avisa em qualquer acendida, mas só conta alerta falso uma vez por episódio. */
function read(on: readonly boolean[]): Alarm {
  const after = (calm: number) =>
    on.flatMap((flag, day) => (flag && day >= START && !on.slice(Math.max(0, day - calm), day).some(Boolean) ? [day] : []));
  return { lit: after(1), raised: after(3) };
}

const RULES: Record<string, (points: DailyPoint[]) => Alarm> = {
  /** O alerta mais comum em painel: índice acima de um número redondo. */
  fixo: (points) => read(index(points).map((value) => value !== null && value > 30)),
  /** A outra versão comum: subiu 30% em relação à semana anterior. */
  semana: (points) => {
    const week = index(points);
    return read(week.map((value, day) => value !== null && value > (week[day - 7] ?? Infinity) * 1.3));
  },
  /** Um único dia acima do limite de dois desvios. */
  um_dia: (points) => read(detect(points).limits.map((limit) => limit.out)),
  /** A regra do ANT: dois dias seguidos acima do mesmo limite. */
  ant: (points) => {
    const opened = detect(points).alerts.map((alert) => alert.opened).filter((day) => day >= START);
    return { lit: opened, raised: opened };
  },
};

/** E1. Que regra de alarme avisa cedo sem gritar à toa? */
export function alarme() {
  const totals = Object.fromEntries(
    Object.keys(RULES).map((name) => [name, { caught: 0, delays: [] as number[], alarms: 0, wrong: 0 }]),
  );
  let events = 0;
  let days = 0;
  for (const scenario of scenarios("alarme", COUNT)) {
    const world = simulate(scenario);
    const { mentions, lines } = world.view();
    for (const line of lines) {
      const points = daily(mentions, 0, DAYS, { line });
      const real = world.truth.events.filter((event) => event.line === line && event.start >= START && event.start <= DAYS - USEFUL);
      events += real.length;
      days += DAYS - START;
      for (const [name, rule] of Object.entries(RULES)) {
        const total = totals[name];
        if (!total) continue;
        const { lit, raised } = rule(points);
        total.alarms += raised.length;
        total.wrong += raised.filter(
          (day) => !world.truth.events.some((event) => event.line === line && day >= event.start && day <= event.start + MATCH),
        ).length;
        for (const event of real) {
          const first = lit.find((day) => day >= event.start && day <= event.start + MATCH);
          if (first === undefined) continue;
          total.delays.push(first - event.start);
          if (first - event.start <= USEFUL) total.caught += 1;
        }
      }
    }
  }
  return {
    operacoes: COUNT,
    crises: events,
    regras: Object.fromEntries(
      Object.entries(totals).map(([name, { caught, delays, alarms, wrong }]) => [
        name,
        {
          pegas_em_3_dias: share(caught, events),
          dias_ate_avisar: median(delays),
          falsos_por_100_dias: tidy((wrong / days) * 100, 2),
          alertas_certos: share(alarms - wrong, alarms),
        },
      ]),
    ),
  };
}
