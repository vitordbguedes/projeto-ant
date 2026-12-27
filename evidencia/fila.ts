import { type Campaign, exposed, risk, schedule } from "../web/src/core/align.ts";
import { sum } from "../web/src/core/num.ts";
import { rules } from "../web/src/core/rules.ts";
import { operation } from "../web/src/sim/operation.ts";
import { stream } from "../web/src/sim/rng.ts";
import { DAYS, mean, scenarios, share, tidy } from "./comum.ts";

const COUNT = 600;
const QUEUE = 12;
const TOP = 3;

interface Item {
  campaign: Campaign;
  day: number;
  /** Dinheiro de mídia que ela perdeu de verdade, sabido só depois. */
  lost: number;
}

/** Uma campanha em andamento por operação, vista no meio do caminho, com o prejuízo que ela teria sem ninguém agir. */
function items(): Item[] {
  return scenarios("fila", COUNT).flatMap((scenario) => {
    const world = operation(scenario);
    const day = 60 + Math.floor(stream(scenario.seed, "dia")() * 60);
    while (world.day < day) world.step();
    const now = world.view().campaigns.filter((campaign) => day >= campaign.start + 3 && day < campaign.launch);
    const [picked] = now;
    if (!picked) return [];
    while (world.day < DAYS) world.step();
    const end = world.view().campaigns.find((campaign) => campaign.id === picked.id);
    if (!end || end.tasks.some((task) => task.finished === undefined)) return [];
    const ready = Math.max(...end.tasks.map((task) => task.finished ?? 0));
    return [{ campaign: picked, day, lost: exposed(end, ready - end.launch) }];
  });
}

type Order = (item: Item) => number;
const { weights } = rules.align;
const scoreWith =
  (own: typeof weights): Order =>
  ({ campaign, day }) => {
    const { delay } = schedule(campaign, day);
    const part = risk({ delay, media: campaign.media, daysToLaunch: campaign.launch - day });
    const total = own.delay + own.channel + own.deadline;
    return (part.delay * own.delay + part.channel * own.channel + part.deadline * own.deadline) / total;
  };
const ORDERS: Record<string, Order> = {
  /** O que a tela usa: a mídia que o atraso previsto deixa exposta. */
  exposta: ({ campaign, day }) => exposed(campaign, schedule(campaign, day).delay),
  risco: scoreWith(weights),
  prazo: ({ campaign, day }) => -(campaign.launch - day),
  verba: ({ campaign }) => campaign.booked,
  quem_reclama: ({ campaign }) => campaign.tasks.filter((task) => task.report === "late").length,
  /** Quem soubesse o futuro. É o teto: parte dos atrasos nenhum time avisou ainda. */
  perfeita: ({ lost }) => lost,
  sem_ordem: ({ campaign }) => stream(campaign.id, campaign.booked, "acaso")(),
};
const top = (queue: readonly Item[], order: Order) => [...queue].sort((a, b) => order(b) - order(a)).slice(0, TOP);

/** E2. Quem só tem tempo para três campanhas hoje: que ordem de fila protege mais dinheiro? */
export function fila() {
  const all = items();
  const queues = Array.from({ length: Math.floor(all.length / QUEUE) }, (_, i) => all.slice(i * QUEUE, (i + 1) * QUEUE));
  const total = sum(all.slice(0, queues.length * QUEUE), (item) => item.lost);
  const protects = (order: Order) => share(sum(queues.flatMap((queue) => top(queue, order)), (item) => item.lost), total);

  const base = scoreWith(weights);
  const moved = (Object.keys(weights) as (keyof typeof weights)[]).flatMap((key) =>
    [0.8, 1.2].map((factor) => {
      const other = scoreWith({ ...weights, [key]: weights[key] * factor });
      const same = queues.map((queue) => {
        const kept = new Set(top(queue, base));
        return top(queue, other).filter((item) => kept.has(item)).length / TOP;
      });
      return { peso: key, fator: factor, fila_igual: tidy(mean(same) * 100), protege: protects(other) };
    }),
  );
  return {
    filas: queues.length,
    campanhas_por_fila: QUEUE,
    escolhidas: TOP,
    protege: Object.fromEntries(Object.entries(ORDERS).map(([name, order]) => [name, protects(order)])),
    pesos: moved,
  };
}
