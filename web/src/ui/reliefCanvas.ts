import { type Model, type Placed, type Projection, paintOrder, rowY, type Sheet, SIZE, toScreen } from "./relief.ts";

type Rgb = readonly [number, number, number];

export interface Palette {
  paper: Rgb;
  board: Rgb;
  grid: Rgb;
  week: Rgb;
  ink: Rgb;
  ink2: Rgb;
  ink3: Rgb;
  accent: Rgb;
}

/** As cores moram na folha de estilo. O canvas as lê de lá para não haver duas versões. */
export function readPalette(element: Element): Palette {
  const style = getComputedStyle(element);
  const read = (name: string, fallback: Rgb): Rgb => {
    const hex = style
      .getPropertyValue(name)
      .trim()
      .match(/^#([0-9a-f]{6})$/i)?.[1];
    if (!hex) return fallback;
    return [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb;
  };
  return {
    paper: read("--paper", [230, 238, 232]),
    board: read("--board", [240, 246, 241]),
    grid: read("--grid", [219, 229, 221]),
    week: read("--week", [183, 200, 187]),
    ink: read("--ink", [22, 33, 27]),
    ink2: read("--ink-2", [70, 83, 75]),
    ink3: read("--ink-3", [107, 122, 112]),
    accent: read("--accent", [196, 50, 26]),
  };
}

const blend = (from: Rgb, to: Rgb, share: number): Rgb =>
  from.map((value, i) => Math.round(value + ((to[i] ?? value) - value) * share)) as unknown as Rgb;
const css = ([r, g, b]: Rgb, alpha = 1) => (alpha === 1 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${alpha})`);

/** Luz vinda do fundo à esquerda, no chão. As sombras caem para a frente e para a direita. */
const LIGHT = { x: -0.55, y: -0.45 };
const SHADOW = 0.85;

export interface Words {
  team(row: number): string;
  tag(task: string, days: number): string;
  today: string;
  launch: string;
  monday(day: number): string | undefined;
}

export function drawModel(
  context: CanvasRenderingContext2D,
  view: LabelView & { projection: Projection; tilt: number },
  colors: Palette,
  words: Words,
): void {
  const { model, sheet, placed, projection, tilt } = view;
  const at = (x: number, y: number, z = 0) => toScreen(projection, x, y, z);
  const x = (day: number) => SIZE.left + day - sheet.from;

  drawSlab(context, at, sheet, projection, colors);
  printSheet(context, at, model, sheet, colors, x, (day) => words.monday(day) !== undefined);

  if (tilt > 0.02) {
    context.beginPath();
    for (const item of placed) shadow(context, at, item);
    context.fillStyle = css(colors.ink, 0.11 * tilt);
    context.fill();
  }

  // Onde cada tarefa estava no plano: o contorno que o atraso deixou para trás.
  context.beginPath();
  for (const item of placed) {
    if (item.reach < 0.05 || item.block.late === 0 || item.block.plan[1] <= item.block.plan[0]) continue;
    const y0 = item.y0;
    const y1 = item.y1;
    outline(context, [
      at(x(item.block.plan[0]), y0),
      at(x(item.block.plan[1]), y0),
      at(x(item.block.plan[1]), y1),
      at(x(item.block.plan[0]), y1),
    ]);
  }
  context.setLineDash([3, 3]);
  context.lineWidth = 1;
  context.strokeStyle = css(colors.ink3);
  context.stroke();
  context.setLineDash([]);

  for (const item of paintOrder(placed, projection)) drawBlock(context, at, item, projection, colors);

  drawLabels(context, at, view, colors, words);
}

type At = (x: number, y: number, z?: number) => [number, number];

function outline(context: CanvasRenderingContext2D, points: readonly (readonly [number, number])[]): void {
  points.forEach(([px, py], index) => {
    if (index === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  });
  context.closePath();
}

function drawSlab(context: CanvasRenderingContext2D, at: At, sheet: Sheet, projection: Projection, colors: Palette): void {
  const { width, depth } = sheet;
  const thick = -SIZE.slab;
  if (projection.rise > 0.3) {
    context.beginPath();
    outline(context, [at(0, depth), at(width, depth), at(width, depth, thick), at(0, depth, thick)]);
    context.fillStyle = css(blend(colors.board, colors.ink, 0.3));
    context.fill();
    const side = projection.sin < 0 ? 0 : width;
    context.beginPath();
    outline(context, [at(side, 0), at(side, depth), at(side, depth, thick), at(side, 0, thick)]);
    context.fillStyle = css(blend(colors.board, colors.ink, 0.16));
    context.fill();
  }
  context.beginPath();
  outline(context, [at(0, 0), at(width, 0), at(width, depth), at(0, depth)]);
  context.fillStyle = css(colors.board);
  context.fill();
}

/** O que vai impresso na folha: dias, semanas, faixas dos times, o dia de hoje e a entrada no ar. */
function printSheet(
  context: CanvasRenderingContext2D,
  at: At,
  model: Model,
  sheet: Sheet,
  colors: Palette,
  x: (day: number) => number,
  monday: (day: number) => boolean,
): void {
  const top = SIZE.back * 0.5;
  const bottom = sheet.depth - SIZE.front * 0.8;
  const right = x(sheet.to);

  // Daqui para a frente é previsão: a folha fica da cor do papel, como no quadro logo abaixo.
  context.beginPath();
  outline(context, [at(x(model.today), top), at(right, top), at(right, bottom), at(x(model.today), bottom)]);
  context.fillStyle = css(colors.paper);
  context.fill();

  const lines = (days: number[], color: Rgb, width: number) => {
    context.beginPath();
    for (const day of days) {
      context.moveTo(...at(x(day), top));
      context.lineTo(...at(x(day), bottom));
    }
    context.strokeStyle = css(color);
    context.lineWidth = width;
    context.stroke();
  };
  // Uma faixa sim, outra não, levemente marcada: cada time anda na sua raia.
  context.beginPath();
  for (let row = 1; row < model.teams.length; row += 2) {
    outline(context, [at(0, rowY(row)), at(right, rowY(row)), at(right, rowY(row + 1)), at(0, rowY(row + 1))]);
  }
  context.fillStyle = css(colors.grid, 0.42);
  context.fill();

  const days = Array.from({ length: sheet.to - sheet.from + 1 }, (_, i) => sheet.from + i);
  lines(days, colors.grid, 0.8);

  context.beginPath();
  for (let row = 0; row <= model.teams.length; row++) {
    context.moveTo(...at(x(sheet.from), rowY(row)));
    context.lineTo(...at(right, rowY(row)));
  }
  context.strokeStyle = css(colors.grid);
  context.lineWidth = 0.8;
  context.stroke();

  lines(
    days.filter((day) => monday(day)),
    colors.week,
    1,
  );
  lines([model.today, model.launch], colors.ink, 1.5);
}

function shadow(context: CanvasRenderingContext2D, at: At, { x0, x1, y0, y1, height }: Placed): void {
  const dx = -LIGHT.x * height * SHADOW;
  const dy = -LIGHT.y * height * SHADOW;
  outline(context, [at(x0, y0), at(x1, y0), at(x1 + dx, y0 + dy), at(x1 + dx, y1 + dy), at(x0 + dx, y1 + dy), at(x0, y1)]);
}

function topColor({ done, critical }: Placed["block"], colors: Palette): Rgb {
  if (done) return critical ? colors.accent : colors.ink3;
  return critical ? blend(colors.accent, colors.board, 0.62) : blend(colors.ink3, colors.board, 0.78);
}

function drawBlock(context: CanvasRenderingContext2D, at: At, item: Placed, projection: Projection, colors: Palette): void {
  const { x0, x1, y0, y1, height } = item;
  const top = topColor(item.block, colors);
  const edge = css(blend(top, colors.ink, 0.5));
  const wall = (points: [number, number][], normal: { x: number; y: number }) => {
    const lit = (normal.x * LIGHT.x + normal.y * LIGHT.y + 1) / 2;
    context.beginPath();
    outline(context, points);
    context.fillStyle = css(blend(top, colors.ink, 0.36 - lit * 0.3));
    context.fill();
    context.lineWidth = 0.7;
    context.strokeStyle = edge;
    context.stroke();
  };
  if (projection.rise * height > 0.4) {
    if (projection.sin < 0) wall([at(x0, y0), at(x0, y1), at(x0, y1, height), at(x0, y0, height)], { x: -1, y: 0 });
    if (projection.sin > 0) wall([at(x1, y0), at(x1, y1), at(x1, y1, height), at(x1, y0, height)], { x: 1, y: 0 });
    wall([at(x0, y1), at(x1, y1), at(x1, y1, height), at(x0, y1, height)], { x: 0, y: 1 });
  }
  context.beginPath();
  outline(context, [at(x0, y0, height), at(x1, y0, height), at(x1, y1, height), at(x0, y1, height)]);
  context.fillStyle = css(top);
  context.fill();
  context.lineWidth = 0.9;
  context.strokeStyle = edge;
  context.stroke();
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function drawLabels(
  context: CanvasRenderingContext2D,
  at: At,
  { model, sheet, placed, compact, width }: LabelView,
  colors: Palette,
  words: Words,
): void {
  const x = (day: number) => SIZE.left + day - sheet.from;
  const size = compact ? 11 : 12.5;
  const font = (weight: number, px = size) => {
    context.font = `${weight} ${px}px "IBM Plex Sans Variable", "Helvetica Neue", Arial, sans-serif`;
    if ("fontStretch" in context) context.fontStretch = "semi-condensed";
  };
  context.textBaseline = "middle";

  font(500);
  context.textAlign = "right";
  context.fillStyle = css(colors.ink2);
  model.teams.forEach((_, row) => {
    const [px, py] = at(SIZE.left - 0.45, rowY(row) + SIZE.row / 2);
    context.fillText(words.team(row), px, py);
  });

  // O eixo do tempo fica na borda da frente, onde nenhum bloco cobre: hoje, a entrada no ar e as segundas-feiras.
  const axis = sheet.depth - SIZE.front * 0.42;
  const tall = size + 7;
  const taken: Box[] = [];
  const label = (text: string, day: number, after?: Box): Box => {
    const [px, py] = at(x(day), axis);
    const wide = context.measureText(text).width + 12;
    const left = Math.max(px - wide / 2, after ? after.right + 4 : -Infinity);
    return { left, top: py - tall / 2, right: left + wide, bottom: py + tall / 2 };
  };
  font(600);
  context.textAlign = "center";
  const today = label(words.today, model.today);
  context.fillStyle = css(colors.ink);
  context.fillRect(Math.round(today.left), Math.round(today.top), Math.round(today.right - today.left), Math.round(tall));
  context.fillStyle = css(colors.paper);
  context.fillText(words.today, (today.left + today.right) / 2, (today.top + today.bottom) / 2 + 0.5);
  const launch = label(words.launch, model.launch, today);
  context.fillStyle = css(colors.ink);
  context.fillText(words.launch, (launch.left + launch.right) / 2, (launch.top + launch.bottom) / 2 + 0.5);
  taken.push(today, launch);

  font(400, size - 1);
  context.fillStyle = css(colors.ink3);
  for (let day = sheet.from + 1; day < sheet.to; day++) {
    const name = words.monday(day);
    if (!name) continue;
    const box = label(name, day);
    if (taken.some((other) => overlaps(box, other))) continue;
    taken.push(box);
    context.fillText(name, (box.left + box.right) / 2, (box.top + box.bottom) / 2 + 0.5);
  }

  // Etiquetas do atraso, como bandeirinhas fincadas no topo: a tarefa que atrasou e a última a terminar.
  font(600);
  context.textAlign = "left";
  const flags: Box[] = [];
  const tagged = [model.last, model.cause].flatMap((task) => {
    const item = placed.filter((other) => other.block.task === task && !other.block.done).at(-1);
    return item && item.reach > 0.55 ? [item] : [];
  });
  for (const item of tagged) {
    const [px, py] = at(item.x1 - 0.2, item.y0 + SIZE.block * 0.3, item.height);
    const text = words.tag(item.block.task, item.block.late);
    const wide = context.measureText(text).width + 10;
    const left = Math.max(3, Math.min(px - 1, width - 3 - wide));
    let stem = 14;
    const box = (): Box => ({ left, top: py - stem - tall, right: left + wide, bottom: py - stem });
    while (flags.some((other) => overlaps(box(), other)) && box().top > 4) stem += 3;
    const flag = box();
    flags.push(flag);
    context.globalAlpha = Math.min(1, (item.reach - 0.55) / 0.35);
    context.beginPath();
    context.moveTo(Math.round(px) + 0.5, py);
    context.lineTo(Math.round(px) + 0.5, flag.bottom);
    context.lineWidth = 1;
    context.strokeStyle = css(colors.ink);
    context.stroke();
    context.fillStyle = css(colors.board, 0.94);
    context.fillRect(Math.round(flag.left), Math.round(flag.top), Math.round(wide), Math.round(tall));
    context.strokeRect(Math.round(flag.left) + 0.5, Math.round(flag.top) + 0.5, Math.round(wide) - 1, Math.round(tall) - 1);
    context.fillStyle = css(colors.ink);
    context.fillText(text, flag.left + 5, (flag.top + flag.bottom) / 2 + 0.5);
    context.globalAlpha = 1;
  }
}

interface LabelView {
  model: Model;
  sheet: Sheet;
  placed: readonly Placed[];
  compact: boolean;
  width: number;
}

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
