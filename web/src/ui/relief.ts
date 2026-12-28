import type { Campaign, Schedule, Team } from "../core/align.ts";
import { clamp } from "../core/num.ts";

/**
 * Maquete do cronograma: cada time é uma faixa, cada tarefa é um bloco ao longo dos dias e a
 * altura do bloco é o atraso em dias. O plano é a folha lisa; a previsão é o relevo.
 */
export interface Block {
  /** Uma tarefa em andamento vira dois blocos: o que já foi feito e o que falta. */
  key: string;
  task: string;
  row: number;
  plan: readonly [number, number];
  forecast: readonly [number, number];
  late: number;
  /** Ordem em que o atraso chega: 0 na tarefa que atrasou, 1 em quem depende dela e assim por diante. */
  wave: number;
  done: boolean;
  critical: boolean;
}

export interface Model {
  teams: readonly Team[];
  blocks: readonly Block[];
  start: number;
  end: number;
  today: number;
  launch: number;
  waves: number;
  /** A tarefa que atrasou e a última a terminar: as duas ganham etiqueta. */
  cause: string | undefined;
  last: string | undefined;
}

export function buildModel(campaign: Campaign, plan: Schedule, today: number): Model {
  const teams = [...new Set(campaign.tasks.map((task) => task.team))];
  const afterOf = new Map(campaign.tasks.map((task) => [task.id, task.after]));
  const lateOf = new Map(plan.slots.map((slot) => [slot.id, slot.late]));
  const waveOf = new Map<string, number>();
  const wave = (id: string): number => {
    const known = waveOf.get(id);
    if (known !== undefined) return known;
    const upstream = (afterOf.get(id) ?? []).filter((dep) => (lateOf.get(dep) ?? 0) > 0);
    const value = upstream.length === 0 ? 0 : 1 + Math.max(...upstream.map(wave));
    waveOf.set(id, value);
    return value;
  };

  const blocks = plan.slots.flatMap((slot): Block[] => {
    const base = {
      task: slot.id,
      row: teams.indexOf(slot.team),
      late: slot.late,
      wave: wave(slot.id),
      critical: slot.critical,
    };
    const [planStart, planEnd] = slot.plan;
    const [start, end] = slot.forecast;
    if (slot.state !== "doing" || start >= today || end <= today) {
      return [{ ...base, key: slot.id, plan: slot.plan, forecast: slot.forecast, done: slot.state === "done" }];
    }
    const split = clamp(today, planStart, planEnd);
    return [
      { ...base, key: `${slot.id}:feito`, plan: [planStart, split], forecast: [start, today], done: true },
      { ...base, key: slot.id, plan: [split, split], forecast: [today, end], done: false },
    ];
  });

  const moved = plan.slots.filter((slot) => slot.late > 0);
  return {
    teams,
    blocks,
    start: Math.min(...plan.slots.map((slot) => Math.min(slot.plan[0], slot.forecast[0]))),
    end: Math.max(plan.end, ...plan.slots.map((slot) => slot.plan[1])),
    today,
    launch: campaign.launch,
    waves: 1 + Math.max(0, ...blocks.map((block) => block.wave)),
    cause: moved.find((slot) => waveOf.get(slot.id) === 0)?.id,
    last: moved.sort((a, b) => b.forecast[1] - a.forecast[1])[0]?.id,
  };
}

/** Medidas da maquete, em unidades da folha. Um dia vale uma unidade. */
export const SIZE = {
  /** Margem à esquerda, onde ficam os nomes dos times. */
  left: 5.5,
  back: 0.4,
  front: 2,
  row: 2.1,
  block: 1.3,
  base: 0.45,
  /** Quanto cada dia de atraso ergue o bloco. */
  lift: 0.3,
  slab: 0.35,
};

export interface Sheet {
  from: number;
  to: number;
  width: number;
  depth: number;
  /** Altura do bloco mais alto quando o atraso está inteiro. */
  peak: number;
}

export function sheetOf(model: Model, from = model.start - 1): Sheet {
  const to = model.end + 2;
  const maxLate = Math.max(0, ...model.blocks.map((block) => block.late));
  return {
    from,
    to,
    width: SIZE.left + (to - from) + 0.5,
    depth: SIZE.back + model.teams.length * SIZE.row + SIZE.front,
    peak: SIZE.base + SIZE.lift * maxLate,
  };
}

export const dayX = (sheet: Sheet, day: number): number => SIZE.left + clamp(day, sheet.from, sheet.to) - sheet.from;
export const rowY = (row: number): number => SIZE.back + row * SIZE.row;

const ease = (share: number) => (share < 0.5 ? 4 * share ** 3 : 1 - (-2 * share + 2) ** 3 / 2);
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** Parte de cada onda que a próxima espera antes de começar a se mexer. */
const LAG = 0.55;

/** Quanto do atraso já chegou a um bloco, dado quanto do atraso chegou à tarefa que atrasou primeiro. */
export function reach(share: number, wave: number, waves: number): number {
  const span = 1 / (1 + LAG * (waves - 1));
  return ease(clamp((share - wave * LAG * span) / span, 0, 1));
}

export interface Placed {
  block: Block;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  height: number;
  reach: number;
}

/** Onde cada bloco está quando `share` do atraso já foi aplicado. Fora da folha, some. */
export function place(model: Model, sheet: Sheet, share: number): Placed[] {
  return model.blocks.flatMap((block) => {
    const moved = reach(share, block.wave, model.waves);
    const start = mix(block.plan[0], block.forecast[0], moved);
    const end = mix(block.plan[1], block.forecast[1], moved);
    if (end <= sheet.from || end - start < 0.02) return [];
    const y0 = rowY(block.row) + (SIZE.row - SIZE.block) / 2;
    return [
      {
        block,
        x0: dayX(sheet, start),
        x1: dayX(sheet, end),
        y0,
        y1: y0 + SIZE.block,
        height: SIZE.base + SIZE.lift * block.late * moved,
        reach: moved,
      },
    ];
  });
}

/** De onde se olha a maquete: 0 é a planta, vista de cima; 1 é a maquete, vista de lado. */
export interface Camera {
  tilt: number;
  width: number;
  height: number;
  /** Pixels livres acima da maquete, para as etiquetas do atraso. */
  top: number;
  /** Quanto a folha achata vista de lado. Numa tela estreita ela achata menos, para as faixas não se colarem. */
  flatten?: number;
  /**
   * Inclinação e giro extras, em radianos, vindos do ponteiro. Não entram no encaixe: a maquete
   * gira em torno do próprio centro sem mudar de tamanho.
   */
  lean?: { tilt: number; turn: number };
}

export interface Projection {
  /** Transformação do plano, na ordem do canvas: a, b, c, d, e, f. */
  plane: readonly [number, number, number, number, number, number];
  /** Quantos pixels sobe uma unidade de altura. */
  rise: number;
  /** Componentes da direção de quem olha, no chão: diz quais paredes aparecem e em que ordem pintar. */
  sin: number;
  cos: number;
}

const TURN = (-12 * Math.PI) / 180;
const FLATTEN = 0.54;
const RISE = 0.85;
/** Folga do encaixe. Cobre o que o giro do ponteiro empurra para fora. */
const PAD = 0.06;

function pose(sheet: Sheet, tilt: number, turn: number, flatten: number) {
  const angle = TURN * tilt + turn;
  const squash = mix(1, flatten, tilt);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const place = (x: number, y: number) => [x * cos - y * sin, (x * sin + y * cos) * squash] as const;
  const corners = [place(0, 0), place(sheet.width, 0), place(sheet.width, sheet.depth), place(0, sheet.depth)];
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return {
    tilt,
    cos,
    sin,
    squash,
    center: place(sheet.width / 2, sheet.depth / 2),
    left: Math.min(...xs),
    top: Math.min(...ys),
    spanX: Math.max(...xs) - Math.min(...xs),
    spanY: Math.max(...ys) - Math.min(...ys),
    headroom: sheet.peak * RISE * tilt,
    slab: SIZE.slab * tilt,
  };
}

export function project(sheet: Sheet, camera: Camera): Projection {
  const { width, top: room, flatten = FLATTEN, lean = { tilt: 0, turn: 0 } } = camera;
  const height = camera.height - room;
  const base = pose(sheet, camera.tilt, 0, flatten);
  const tall = base.spanY + base.headroom + base.slab;
  const scale = Math.min(width / base.spanX, height / tall) * (1 - PAD);
  const centerX = (width - base.spanX * scale) / 2 + (base.center[0] - base.left) * scale;
  const centerY = room + (height - tall * scale) / 2 + (base.headroom + base.center[1] - base.top) * scale;
  const { cos, sin, squash, tilt, center } = pose(sheet, clamp(camera.tilt + lean.tilt, 0, 1), lean.turn, flatten);
  return {
    plane: [
      cos * scale,
      sin * squash * scale,
      -sin * scale,
      cos * squash * scale,
      centerX - center[0] * scale,
      centerY - center[1] * scale,
    ],
    rise: RISE * scale * tilt,
    sin,
    cos,
  };
}

export function toScreen({ plane, rise }: Projection, x: number, y: number, z = 0): [number, number] {
  return [plane[0] * x + plane[2] * y + plane[4], plane[1] * x + plane[3] * y + plane[5] - z * rise];
}

/**
 * Ordem de pintura, do fundo para a frente. As faixas não se cruzam em y, então a de trás vem
 * antes; dentro da faixa, quem está mais longe de quem olha vem antes.
 */
export function paintOrder(placed: readonly Placed[], { sin }: Projection): Placed[] {
  return [...placed].sort((a, b) => a.block.row - b.block.row || (sin < 0 ? b.x0 - a.x0 : a.x0 - b.x0));
}

/** Uma volta da animação, em milissegundos: a planta vira maquete, o atraso chega, fica, volta e a maquete deita. */
const PHASES = [
  { ms: 2600, tilt: [0, 1], share: [0, 0] },
  { ms: 900, tilt: [1, 1], share: [0, 0] },
  { ms: 3600, tilt: [1, 1], share: [0, 1] },
  { ms: 4400, tilt: [1, 1], share: [1, 1] },
  { ms: 2400, tilt: [1, 1], share: [1, 0] },
  { ms: 700, tilt: [1, 1], share: [0, 0] },
  { ms: 2200, tilt: [1, 0], share: [0, 0] },
  { ms: 1400, tilt: [0, 0], share: [0, 0] },
] as const;

export const LOOP = PHASES.reduce((total, phase) => total + phase.ms, 0);

export interface Moment {
  tilt: number;
  share: number;
}

/** O que a maquete mostra num instante da volta. O atraso tem a sua própria curva em `reach`, então aqui ele anda reto. */
export function momentAt(clock: number): Moment {
  let left = ((clock % LOOP) + LOOP) % LOOP;
  for (const phase of PHASES) {
    if (left <= phase.ms) {
      const part = left / phase.ms;
      return { tilt: mix(phase.tilt[0], phase.tilt[1], ease(part)), share: mix(phase.share[0], phase.share[1], part) };
    }
    left -= phase.ms;
  }
  return { tilt: 0, share: 0 };
}

/** Quadro parado para quem pede menos movimento: a maquete de lado, com o atraso inteiro. */
export const STILL: Moment = { tilt: 1, share: 1 };
