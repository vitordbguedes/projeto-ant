import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene as Room,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { clamp } from "../../core/num.ts";
import { type Brick, Bricks } from "./bricks.ts";
import { bitsOf, type Scene } from "./model.ts";

export type Floor = "align" | "nest" | "trust";
export const FLOORS: readonly Floor[] = ["align", "nest", "trust"];

/** Textos gravados no chão. As etiquetas que precisam ser lidas ficam em HTML, por cima da cena. */
export interface Words {
  rows: Record<"align" | "nest", readonly string[]>;
  date(day: number): string;
  monday(day: number): boolean;
}
export type Anchor = Floor | "today" | "launch" | "late";

const color = (hex: string) => new Color(hex);
const INK = {
  slab: color("#2b4038"),
  plan: color("#4c6157"),
  done: color("#7d9286"),
  next: color("#41574c"),
  critical: color("#e8482a"),
  past: color("#a3402c"),
  paper: color("#e6eee8"),
  dark: color("#26362f"),
  wire: color("#6d8378"),
};
/** Do frio ao quente. A posição na escala é dado: quanto do limite o índice do dia ocupa. */
const HEAT: readonly (readonly [number, Color])[] = [
  [0, color("#17505a")],
  [0.35, color("#2f8584")],
  [0.62, color("#d8c08c")],
  [0.82, color("#ee8f3f")],
  [1, color("#e03a1e")],
];

export function heat(share: number): Color {
  const at = clamp(share, 0, 1);
  const upper = HEAT.findIndex(([stop]) => stop >= at);
  const [high, warm] = HEAT[Math.max(1, upper)] ?? [1, INK.critical];
  const [low, cold] = HEAT[Math.max(1, upper) - 1] ?? [0, INK.critical];
  return cold.clone().lerp(warm, (at - low) / (high - low));
}

/** Pontos do índice por unidade de altura. */
const POINTS = 13;
const LIFT = 0.27;
/** Dias entre uma onda do atraso e a próxima, em segundos de cena. */
const WAVE = 0.34;
const PARTICLES = 120;
/** Largura, em pixels, da coluna com os nomes dos andares. */
const LABELS = { wide: 176, compact: 48 };

interface Size {
  width: number;
  depth: number;
  gap: number;
  margin: number;
  compact: boolean;
}
const WIDE: Size = { width: 19, depth: 5, gap: 4.7, margin: 3.1, compact: false };
const SMALL: Size = { width: 14, depth: 4.2, gap: 3.5, margin: 0.4, compact: true };

interface Route {
  points: Vector3[];
  color: Color;
  /** Voltas por segundo. */
  pace: number;
  weight: number;
}

export interface Engine {
  update(scene: Scene, words: Words): void;
  focus(floor: Floor | undefined): void;
  play(on: boolean): void;
  aim(x: number, y: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

export function createEngine(canvas: HTMLCanvasElement, anchors: Partial<Record<Anchor, HTMLElement>>): Engine {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0, 0);

  const room = new Room();
  const camera = new PerspectiveCamera(24, 1, 1, 200);
  room.add(new AmbientLight("#9fb8ad", 0.55), new HemisphereLight("#dfeee6", "#2a130c", 1.1));
  // A luz vem de trás e de lado: a sombra de um andar cai na frente do andar de baixo, nunca em cima dele.
  const sun = new DirectionalLight("#fff0dd", 3.1);
  sun.position.set(-9, 17, -19);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 60 });
  const fill = new DirectionalLight("#ffb58a", 0.9);
  fill.position.set(12, 6, 18);
  room.add(sun, fill);

  const bricks: Record<Floor, Bricks> = {
    align: new Bricks(120, { segments: 2 }),
    nest: new Bricks(620, { radius: 0.03 }),
    trust: new Bricks(220, { radius: 0.08, roughness: 0.5, segments: 2 }),
  };
  /** Os bits dos hashes: centenas de peças pequenas, sem sombra própria. */
  const engraving = new Bricks(6000, { radius: 0.02, shadow: false });
  const flow = new Bricks(PARTICLES, { radius: 0.25, shadow: false });
  const slabs = {} as Record<Floor, { group: Group; face: MeshStandardMaterial; body: MeshStandardMaterial }>;
  for (const floor of FLOORS) {
    const body = new MeshStandardMaterial({ color: INK.slab, roughness: 0.8, metalness: 0.1 });
    const face = new MeshStandardMaterial({ roughness: 0.86, metalness: 0 });
    const group = new Group();
    const block = new Mesh(new BoxGeometry(1, 1, 1), [body, body, face, body, body, body]);
    block.receiveShadow = true;
    group.add(block, bricks[floor].mesh);
    if (floor === "trust") group.add(engraving.mesh);
    slabs[floor] = { group, face, body };
    room.add(group);
  }
  room.add(flow.mesh);
  // O dia de hoje é um plano de luz que atravessa os três andares.
  const nowPlane = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      map: fadeTexture(),
      color: INK.critical,
      transparent: true,
      opacity: 0.34,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  nowPlane.rotation.y = Math.PI / 2;
  room.add(nowPlane);

  let size = WIDE;
  let shown: { scene: Scene; words: Words } | undefined;
  let printed = "";
  let routes: Route[] = [];
  let box = { width: 1, height: 1 };
  let playing = true;
  let attention: Floor | undefined;
  let request = 0;
  let last = 0;
  let clock = 0;
  let todayX = 0;
  const pointer = { x: 0, y: 0, aimX: 0, aimY: 0 };
  const spots = new Map<Anchor, Vector3>();
  const quality = { ratio: Math.min(2, devicePixelRatio || 1), slow: 0, ambient: true };

  const x = (day: number) => {
    const { from = 0, to = 1 } = shown?.scene ?? {};
    return size.margin + ((clamp(day, from, to + 1) - from) / (to + 1 - from)) * size.width;
  };
  const step = () => x(1 + (shown?.scene.from ?? 0)) - x(shown?.scene.from ?? 0);
  const level = (floor: Floor) => (2 - FLOORS.indexOf(floor)) * size.gap;
  const lane = (row: number, rows: number) => ((row + 0.5) / rows) * size.depth;

  function buildAlign(scene: Scene): Map<string, Brick> {
    const items = new Map<string, Brick>();
    const rows = scene.teams.length;
    const depth = (size.depth / rows) * 0.62;
    const put = (key: string, start: number, end: number, row: number, rest: Partial<Brick> & { color: Color }) => {
      if (end <= scene.from || start > scene.to) return;
      const left = x(start) + 0.03;
      const width = Math.max(0.06, x(end) - 0.03 - left);
      items.set(key, { x: left + width / 2, y: 0, z: lane(row, rows), width, height: 0.3, depth, ...rest });
    };
    const heights = new Map<string, number>();
    for (const task of scene.tasks) {
      const { id, row, plan, forecast, late, critical, state, wave } = task;
      const height = 0.32 + late * LIFT;
      const wait = wave * WAVE;
      heights.set(id, height);
      put(`${id}:plano`, plan[0], plan[1], row, { color: INK.plan, height: 0.05, depth: depth * 1.32 });
      const split = state === "done" ? forecast[1] : state === "doing" ? scene.today : forecast[0];
      const doneInk = critical ? INK.past : INK.done;
      const nextInk = critical ? INK.critical : INK.next;
      put(`${id}:feito`, forecast[0], split, row, { color: doneInk, height: state === "done" ? 0.32 : height, wait });
      put(`${id}:falta`, split, forecast[1], row, {
        color: nextInk,
        height,
        wait,
        glow: critical ? 0.12 + Math.min(0.5, late * 0.1) : 0,
      });
      // Cada dia de atraso é um risco no topo do bloco.
      for (let i = 0; i < Math.min(late, 9) && state !== "done"; i++) {
        put(`${id}:risco${i}`, forecast[1] - i - 0.62, forecast[1] - i - 0.38, row, {
          color: INK.paper,
          y: height - 0.02,
          height: 0.05,
          depth: depth * 0.7,
          wait,
          glow: 0.25,
        });
      }
    }
    for (const link of scene.links) {
      const from = scene.tasks.find((task) => task.id === link.from);
      const to = scene.tasks.find((task) => task.id === link.to);
      if (!from || !to || from.row === to.row) continue;
      const a = lane(from.row, rows);
      const b = lane(to.row, rows);
      const at = x(from.forecast[1]);
      items.set(`${link.from}>${link.to}`, {
        x: at,
        y: 0.12,
        z: (a + b) / 2,
        width: 0.055,
        height: 0.055,
        depth: Math.abs(b - a),
        color: INK.critical,
        glow: 0.9,
        wait: to.wave * WAVE,
      });
      routes.push({
        points: [
          at3(from.forecast[1] - 0.6, (heights.get(link.from) ?? 0.3) + 0.12, a, "align"),
          at3(from.forecast[1], 0.24, a, "align"),
          at3(from.forecast[1], 0.24, b, "align"),
          at3(to.forecast[1] - 0.4, (heights.get(link.to) ?? 0.3) + 0.14, b, "align"),
        ],
        color: INK.critical,
        pace: 0.32,
        weight: 6,
      });
    }
    // A data combinada é um portão: quem passa dele chega depois do anúncio.
    for (const [i, z] of [0, size.depth].entries()) {
      items.set(`portao${i}`, { x: x(scene.launch), y: 0, z, width: 0.09, height: 1.9, depth: 0.09, color: INK.paper });
    }
    const lit = scene.aired === undefined ? 0.1 : 0.85;
    const beam = { width: 0.09, height: 0.09, depth: size.depth, color: INK.paper, glow: lit };
    items.set("portao", { x: x(scene.launch), y: 1.9, z: size.depth / 2, ...beam });
    return items;
  }

  function buildNest(scene: Scene): Map<string, Brick> {
    const items = new Map<string, Brick>();
    const wide = step() * 0.86;
    const front = size.depth - 0.52;
    const rows = 7;
    const zOf = (row: number) => ((row + 0.5) / rows) * (size.depth - 1.3);
    for (const { day, value, upper, out, causes } of scene.days) {
      const at = x(day + 0.5);
      const limit = upper ?? 40;
      const share = clamp((value / limit - 0.45) / 0.75, 0, 1);
      items.set(`dia${day}`, {
        x: at,
        y: 0,
        z: front,
        width: wide,
        height: value / POINTS,
        depth: 0.78,
        color: heat(share),
        glow: out ? 0.4 : 0.1,
      });
      items.set(`limite${day}`, {
        x: at,
        y: limit / POINTS,
        z: front + 0.42,
        width: step(),
        height: 0.045,
        depth: 0.045,
        color: INK.paper,
        glow: 0.35,
      });
      causes.forEach(({ cause, points }, row) => {
        items.set(`${cause}${day}`, {
          x: at,
          y: 0,
          z: zOf(row),
          width: wide,
          height: Math.max(0.04, points / POINTS),
          depth: ((size.depth - 1.3) / rows) * 0.84,
          color: heat(points / 15),
          glow: points > 9 ? 0.3 : 0.05,
          wait: row * 0.03,
        });
      });
    }
    for (const { day, value } of scene.ahead) {
      const at = x(day + 0.5);
      const ghost = { x: at, z: front, width: wide, depth: 0.78, color: INK.wire };
      items.set(`previsto${day}`, { ...ghost, y: value / POINTS, height: 0.06, glow: 0.35, wait: (day - scene.today) * 0.05 });
      items.set(`haste${day}`, { ...ghost, y: 0, height: value / POINTS, width: 0.04, depth: 0.04 });
    }
    // As menções do dia caem na coluna de hoje.
    const now = scene.days.at(-1);
    now?.causes.forEach(({ points }, row) => {
      const top = at3(now.day + 0.5, 3.1, zOf(row), "nest");
      const end = at3(now.day + 0.5, points / POINTS + 0.08, zOf(row), "nest");
      routes.push({ points: [top, end], color: heat(points / 15), pace: 0.5 + row * 0.04, weight: 1 + points / 5 });
    });
    if (scene.aired !== undefined && scene.today - scene.aired < 12) {
      const late = scene.tasks.find((task) => task.state !== "done" || task.forecast[1] > (scene.aired ?? 0));
      if (late) {
        routes.push({
          points: [
            at3(scene.launch, 0.2, size.depth, "align"),
            at3(scene.launch, 0.2, size.depth + 0.3, "align"),
            at3(scene.launch, 2, size.depth + 0.3, "nest"),
            at3(scene.launch + 0.5, 1.2, front, "nest"),
          ],
          color: INK.critical,
          pace: 0.4,
          weight: 5,
        });
      }
    }
    return items;
  }

  function buildTrust(scene: Scene): { items: Map<string, Brick>; bits: Map<string, Brick> } {
    const items = new Map<string, Brick>();
    const bits = new Map<string, Brick>();
    const z = size.depth * 0.5;
    const drawer = Math.min(scene.archived, 90);
    const left = size.compact ? 0.35 : 0.5;
    const room = (size.compact ? 1.5 : size.margin - 0.7) / 90;
    // Os registros antigos ficam arquivados em pé, um por placa.
    for (let i = 0; i < drawer; i++) {
      items.set(`arquivo${i}`, {
        x: left + i * room,
        y: 0,
        z,
        width: room * 0.62,
        height: 0.95 + (((i * 37) % 11) / 11) * 0.22,
        depth: size.depth * 0.5,
        color: i % 9 === 0 ? INK.wire : INK.dark,
      });
    }
    let before = at3(scene.from, 0.18, z, "trust");
    before.x = left + drawer * room;
    const perDay = new Map<number, number>();
    const plate = size.compact ? 0.92 : 1.12;
    scene.records.forEach((record) => {
      const nth = perDay.get(record.day) ?? 0;
      perDay.set(record.day, nth + 1);
      const at = x(record.day + 0.5);
      const spot = z + (nth % 2 === 0 ? -1 : 1) * Math.ceil(nth / 2) * (plate + 0.2);
      const tall = record.kind === "measured" ? 0.85 : record.kind === "decided" ? 0.6 : 0.36;
      const missed = record.hit === false;
      const ink = missed ? INK.critical : record.hit || record.kind === "decided" ? INK.paper : INK.done;
      const plateOf = { x: at, z: spot, width: plate, depth: plate, color: ink };
      items.set(`placa${record.seq}`, { ...plateOf, y: 0, height: tall, glow: record.kind === "decided" ? 0.22 : 0.06 });
      // O hash do registro, bit a bit, gravado na tampa.
      const cell = (plate * 0.82) / 16;
      bitsOf(record.hash).forEach((bit, i) => {
        if (!bit) return;
        bits.set(`${record.seq}:${i}`, {
          x: at + ((i % 16) - 7.5) * cell,
          y: tall - 0.02,
          z: spot + (Math.floor(i / 16) - 7.5) * cell,
          width: cell * 0.8,
          height: 0.065,
          depth: cell * 0.8,
          color: INK.dark,
          wait: 0.25 + (i / 256) * 0.7,
        });
      });
      // O trilho liga o registro ao anterior, como o hash liga.
      const end = at3(record.day + 0.5, 0.18, spot, "trust");
      const length = Math.max(0.05, end.x - before.x);
      const rail = { x: before.x + length / 2, y: 0.08, height: 0.06, depth: 0.06, color: INK.paper, glow: 0.3 };
      items.set(`trilho${record.seq}`, { ...rail, z: before.z, width: length });
      if (end.z !== before.z) {
        const turn = Math.abs(end.z - before.z);
        items.set(`curva${record.seq}`, { ...rail, x: end.x, z: (end.z + before.z) / 2, width: 0.06, depth: turn });
      }
      const corner = end.clone().setZ(before.z);
      routes.push({ points: [before, corner, end], color: INK.paper, pace: 0.22, weight: 2 });
      // Cabo do andar que gerou o registro até a placa.
      if (record.day >= scene.today - 1 || record.kind === "decided") {
        const edge = size.depth + 0.12;
        routes.push({
          points: [
            at3(record.day + 0.5, 0.3, edge, record.floor),
            at3(record.day + 0.5, tall + 0.4, edge, "trust"),
            at3(record.day + 0.5, tall + 0.1, spot, "trust"),
          ],
          color: record.kind === "opened" ? INK.critical : INK.paper,
          pace: 0.36,
          weight: 5,
        });
      }
      before = end;
    });
    return { items, bits };
  }

  const at3 = (day: number, y: number, z: number, floor: Floor) => new Vector3(x(day), level(floor) + y, z);

  /** Papel de registrador escuro: um dia por coluna, a semana mais forte e o nome de cada faixa na margem. */
  function print(scene: Scene, words: Words): void {
    const names = [...words.rows.align, ...words.rows.nest].join();
    const stamp = [scene.from, scene.to, size.compact, names, words.date(scene.from)].join("|");
    if (stamp === printed) return;
    printed = stamp;
    const total = size.margin + size.width + 0.3;
    const scale = 2048 / total;
    for (const floor of FLOORS) {
      const sheet = document.createElement("canvas");
      sheet.width = 2048;
      sheet.height = Math.round(size.depth * scale);
      const pen = sheet.getContext("2d");
      if (!pen) continue;
      pen.fillStyle = "#30463d";
      pen.fillRect(0, 0, sheet.width, sheet.height);
      const image = pen.getImageData(0, 0, sheet.width, sheet.height);
      for (let i = 0; i < image.data.length; i += 4) {
        const noise = (Math.random() - 0.5) * 15;
        for (let c = 0; c < 3; c++) image.data[i + c] = (image.data[i + c] ?? 0) + noise;
      }
      pen.putImageData(image, 0, 0);
      for (let day = scene.from; day <= scene.to + 1; day++) {
        const monday = words.monday(day);
        pen.fillStyle = monday ? "rgba(190,214,200,.42)" : "rgba(160,190,174,.13)";
        pen.fillRect(x(day) * scale - 1, 0, monday ? 3 : 2, sheet.height);
      }
      const rows = floor === "align" ? words.rows.align : floor === "nest" ? words.rows.nest : [];
      const usable = floor === "nest" ? size.depth - 1.3 : size.depth;
      pen.textBaseline = "middle";
      pen.textAlign = "right";
      rows.forEach((name, row) => {
        const y = ((row + 0.5) / rows.length) * usable * scale;
        pen.fillStyle = "rgba(160,190,174,.16)";
        pen.fillRect(0, ((row + 1) / rows.length) * usable * scale, sheet.width, 2);
        if (size.compact) return;
        const tall = Math.min(46, (usable / rows.length) * scale * 0.66);
        pen.font = `500 ${tall}px "IBM Plex Sans Variable", sans-serif`;
        pen.fillStyle = "#c3d3c9";
        pen.fillText(name, (size.margin - 0.22) * scale, y, (size.margin - 0.4) * scale);
      });
      const { face } = slabs[floor];
      face.map?.dispose();
      const map = new CanvasTexture(sheet);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      face.map = map;
      face.needsUpdate = true;
    }
  }

  function place(scene: Scene): void {
    const total = size.margin + size.width + 0.3;
    for (const floor of FLOORS) {
      const { group } = slabs[floor];
      group.position.y = level(floor);
      const block = group.children[0];
      block?.scale.set(total, 0.22, size.depth + 0.24);
      block?.position.set(total / 2, -0.11, size.depth / 2);
    }
    const middle = new Vector3(total / 2, size.gap, size.depth / 2);
    sun.position.set(middle.x - 9, middle.y + 17, middle.z - 19);
    sun.target.position.copy(middle);
    sun.target.updateMatrixWorld();
    fill.target = sun.target;

    for (const floor of FLOORS) spots.set(floor, new Vector3(0, level(floor) - 0.22, size.depth / 2));
    const late = scene.tasks.filter((task) => task.late > 0 && task.state !== "done").sort((a, b) => a.wave - b.wave)[0];
    if (late) {
      const top = 0.32 + late.late * LIFT + 0.15;
      const z = lane(late.row, scene.teams.length);
      spots.set("late", at3((scene.today + late.forecast[1]) / 2, top, z, "align"));
    } else spots.delete("late");
    spots.set("launch", at3(scene.launch, 2.05, 0, "align"));
  }

  /** Encaixa a caixa que envolve os três andares na área livre, deixando espaço para as etiquetas. */
  function settle(target: Vector3, direction: Vector3, total: number, tall: number): void {
    const corners = [0, total].flatMap((cx) =>
      [-0.4, tall].flatMap((cy) => [0, size.depth].map((cz) => new Vector3(cx, cy, cz))),
    );
    const upper = 1 - 2 * (30 / box.height);
    const lower = -1 + 2 * (34 / box.height);
    const start = -1 + 2 * ((size.compact ? LABELS.compact : LABELS.wide) / box.width);
    const slope = Math.tan((camera.fov * Math.PI) / 360);
    const right = new Vector3();
    const up = new Vector3();
    let distance = 50;
    for (let i = 0; i < 6; i++) {
      camera.position.copy(target).addScaledVector(direction, distance);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      const spots = corners.map((corner) => corner.clone().project(camera));
      const xs = spots.map((spot) => spot.x);
      const ys = spots.map((spot) => spot.y);
      const [left, most, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      camera.matrixWorld.extractBasis(right, up, new Vector3());
      target.addScaledVector(right, ((left + most) / 2 - (start + 0.98) / 2) * distance * slope * camera.aspect);
      target.addScaledVector(up, ((low + high) / 2 - (upper + lower) / 2) * distance * slope);
      distance *= Math.max((most - left) / (0.98 - start), (high - low) / (upper - lower));
    }
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.updateMatrixWorld();
  }

  function frame(): void {
    const { width, height } = box;
    const total = size.margin + size.width + 0.3;
    const tall = level("align") + 2.2;
    const focusY = attention === "align" ? 0.35 : attention === "trust" ? -0.35 : 0;
    const sway = playing && quality.ambient ? Math.sin(clock * 0.21) * 0.035 : 0;
    const yaw = -0.3 + sway + pointer.x * 0.16;
    const pitch = (size.compact ? 0.42 : 0.5) + pointer.y * -0.09;
    const target = new Vector3(total / 2, tall / 2 + focusY, size.depth / 2);
    const direction = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    settle(target, direction, total, tall);

    const bottom = -0.2;
    nowPlane.position.set(todayX, (tall + bottom) / 2, size.depth / 2);
    nowPlane.scale.set(size.depth + 0.5, tall - bottom, 1);
    spots.set("today", new Vector3(todayX, bottom, size.depth + 0.25));

    const spot = new Vector3();
    for (const [name, element] of Object.entries(anchors) as [Anchor, HTMLElement][]) {
      const at = spots.get(name);
      element.hidden = at === undefined;
      if (!at) continue;
      spot.copy(at).project(camera);
      // Os nomes dos andares formam uma coluna à esquerda da cena.
      const floor = FLOORS.includes(name as Floor);
      // A etiqueta de atraso é centrada no bloco e nunca sai da tela.
      const room = width - element.offsetWidth - 8;
      const middle = ((spot.x + 1) / 2) * width - (name === "late" ? element.offsetWidth / 2 : 0);
      const left = floor ? 0 : clamp(middle, 8, room);
      const top = ((1 - spot.y) / 2) * height;
      element.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    }
  }

  function stream(): void {
    const items = new Map<string, Brick>();
    const weight = routes.reduce((sum, route) => sum + route.weight, 0);
    let i = 0;
    for (const route of routes) {
      const count = Math.max(1, Math.floor((route.weight / weight) * (PARTICLES - routes.length)));
      const lengths = route.points.map((point, k) => (k === 0 ? 0 : point.distanceTo(route.points[k - 1] ?? point)));
      const whole = lengths.reduce((sum, length) => sum + length, 0);
      for (let k = 0; k < count && i < PARTICLES; k++, i++) {
        const phase = (clock * route.pace + k / count) % 1;
        let left = phase * whole;
        let leg = 1;
        while (leg < lengths.length - 1 && left > (lengths[leg] ?? 0)) left -= lengths[leg++] ?? 0;
        const a = route.points[leg - 1];
        const b = route.points[leg];
        if (!a || !b) continue;
        const spot = a.clone().lerp(b, clamp(left / (lengths[leg] || 1), 0, 1));
        const side = 0.13 * Math.sin(Math.PI * phase) ** 0.5;
        items.set(String(i), {
          x: spot.x,
          y: spot.y - side / 2,
          z: spot.z,
          width: side,
          height: side,
          depth: side,
          color: route.color,
          glow: 1.6,
        });
      }
    }
    flow.set(items, true);
  }

  function draw(now: number): void {
    request = 0;
    const seconds = last === 0 ? 0.016 : Math.min(0.1, (now - last) / 1000);
    adapt(last === 0 ? 0 : now - last);
    last = now;
    const ambient = playing && quality.ambient;
    if (ambient) clock += seconds;
    let moving = false;
    for (const floor of FLOORS) {
      moving = bricks[floor].step(playing ? seconds : 10) || moving;
      const goal = attention === undefined || attention === floor ? 1 : 0.62;
      const { dim } = bricks[floor];
      dim.value += (goal - dim.value) * (playing ? Math.min(1, seconds * 3) : 1);
      slabs[floor].face.color.setScalar(0.35 + 0.65 * dim.value);
      if (Math.abs(goal - dim.value) > 0.005) moving = true;
    }
    moving = engraving.step(playing ? seconds : 10) || moving;
    engraving.dim.value = bricks.trust.dim.value;
    const goalX = shown ? x(shown.scene.today + 0.5) : 0;
    todayX = playing ? todayX + (goalX - todayX) * Math.min(1, seconds * 7) : goalX;
    if (Math.abs(goalX - todayX) > 0.005) moving = true;
    pointer.x += (pointer.aimX - pointer.x) * 0.06;
    pointer.y += (pointer.aimY - pointer.y) * 0.06;
    if (ambient) stream();
    frame();
    renderer.shadowMap.autoUpdate = moving;
    renderer.render(room, camera);
    if (ambient || (playing && moving)) wake();
    else last = 0;
  }

  /** Num aparelho lento a cena perde definição e, se não bastar, só se mexe quando a operação muda. */
  function adapt(elapsed: number): void {
    if (elapsed === 0) return;
    quality.slow = elapsed > 42 ? quality.slow + Math.min(7, elapsed / 42) : Math.max(0, quality.slow - 1);
    if (quality.slow < 14) return;
    quality.slow = 0;
    if (quality.ratio > 1) quality.ratio = 1;
    else if (quality.ratio > 0.75) quality.ratio = 0.75;
    else {
      quality.ambient = false;
      flow.set(new Map(), true);
    }
    renderer.setPixelRatio(quality.ratio);
    renderer.setSize(box.width, box.height, false);
  }

  const wake = () => {
    if (request === 0) request = requestAnimationFrame(draw);
  };

  function refresh(): void {
    if (!shown) return;
    const { scene, words } = shown;
    routes = [];
    print(scene, words);
    place(scene);
    bricks.align.set(buildAlign(scene), !playing);
    bricks.nest.set(buildNest(scene), !playing);
    const { items, bits } = buildTrust(scene);
    bricks.trust.set(items, !playing);
    engraving.set(bits, !playing);
    renderer.shadowMap.needsUpdate = true;
    wake();
  }

  return {
    update(scene, words) {
      const first = shown === undefined;
      shown = { scene, words };
      if (first) todayX = x(scene.today + 0.5);
      refresh();
    },
    focus(floor) {
      attention = floor;
      wake();
    },
    play(on) {
      playing = on;
      if (!on) flow.set(new Map(), true);
      last = 0;
      wake();
    },
    aim(aimX, aimY) {
      pointer.aimX = aimX;
      pointer.aimY = aimY;
      if (playing) wake();
    },
    resize(width, height) {
      if (width === 0 || height === 0) return;
      box = { width, height };
      const next = width < 620 ? SMALL : WIDE;
      const changed = next !== size;
      size = next;
      renderer.setPixelRatio(quality.ratio);
      renderer.setSize(width, height, false);
      if (changed) {
        printed = "";
        refresh();
      }
      wake();
    },
    dispose() {
      cancelAnimationFrame(request);
      for (const floor of FLOORS) {
        bricks[floor].dispose();
        slabs[floor].face.map?.dispose();
      }
      flow.dispose();
      engraving.dispose();
      renderer.dispose();
    },
  };
}

function fadeTexture(): CanvasTexture {
  const sheet = document.createElement("canvas");
  sheet.width = 64;
  sheet.height = 64;
  const pen = sheet.getContext("2d");
  if (pen) {
    const fade = pen.createLinearGradient(0, 0, 0, 64);
    fade.addColorStop(0, "rgba(255,255,255,0)");
    fade.addColorStop(0.25, "rgba(255,255,255,.55)");
    fade.addColorStop(0.8, "rgba(255,255,255,.9)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(sheet);
}
