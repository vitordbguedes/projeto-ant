import { type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { type Campaign, schedule } from "../core/align.ts";
import { clamp } from "../core/num.ts";
import { useLanguage } from "../i18n/index.tsx";
import { buildModel, type Moment, momentAt, place, project, STILL, sheetOf } from "./relief.ts";
import { drawModel, type Palette, readPalette, type Words } from "./reliefCanvas.ts";

/** Abaixo disto a folha começa no início da tarefa que atrasou, como o quadro encurta o tempo no celular. */
const NARROW = 560;
/** Espaço acima da maquete para as etiquetas do atraso. */
const FLAGS = 36;
const TURN_REACH = (6 * Math.PI) / 180;
const TILT_REACH = 0.14;
/** Quanto do caminho até o ponteiro a maquete anda a cada quadro. */
const FOLLOW = 0.06;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** O cronograma do lançamento como maquete: o atraso de uma área empurra e ergue quem depende dela. */
export function ScaleModel({ campaign, today }: { campaign: Campaign; today: number }) {
  const { t, fmt } = useLanguage();
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const palette = useRef<Palette | null>(null);
  const plan = useMemo(() => schedule(campaign, today), [campaign, today]);
  const model = useMemo(() => buildModel(campaign, plan, today), [campaign, plan, today]);
  const shown = useRef<{ moment: Moment; pointer: { x: number; y: number }; aim: { x: number; y: number } }>({
    moment: calm() ? STILL : momentAt(0),
    pointer: { x: 0, y: 0 },
    aim: { x: 0, y: 0 },
  });

  /** Desenha o que está em `shown`. Refeita a cada render para enxergar a língua atual. */
  const paint = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    paint.current = () => {
      const box = frame.current;
      const surface = canvas.current;
      const context = surface?.getContext("2d");
      if (!box || !surface || !context || box.clientWidth === 0) return;
      palette.current ??= readPalette(box);
      const { clientWidth: width, clientHeight: height } = box;
      fitCanvas(surface, context, width, height);

      const compact = width < NARROW;
      const cause = model.blocks.find((block) => block.task === model.cause);
      const sheet = sheetOf(model, compact && cause ? cause.forecast[0] - 1 : undefined);
      const { moment, pointer } = shown.current;
      const lean = { tilt: -pointer.y * TILT_REACH, turn: pointer.x * TURN_REACH };
      const tilt = clamp(moment.tilt + lean.tilt, 0, 1);
      const projection = project(sheet, {
        tilt: moment.tilt,
        width,
        height,
        top: FLAGS,
        flatten: compact ? 0.68 : undefined,
        lean,
      });
      const words: Words = {
        team: (row) => {
          const team = model.teams[row];
          return team ? t.names.teams[team] : "";
        },
        tag: (task, days) => `${t.names.tasks[task] ?? task} ${t.board.late(days)}`,
        today: fmt.date(today),
        launch: t.board.launch(t.names.media[campaign.media], fmt.date(campaign.launch)),
        monday: (day) => (fmt.isMonday(day) ? fmt.date(day) : undefined),
      };
      const placed = place(model, sheet, moment.share);
      drawModel(context, { model, sheet, placed, projection, tilt, compact, width }, palette.current, words);
    };
    paint.current();
  });

  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let request = 0;
    let last = 0;
    let clock = 0;

    const step = (now: number) => {
      clock += last === 0 ? 0 : Math.min(100, now - last);
      last = now;
      const state = shown.current;
      state.pointer = {
        x: state.pointer.x + (state.aim.x - state.pointer.x) * FOLLOW,
        y: state.pointer.y + (state.aim.y - state.pointer.y) * FOLLOW,
      };
      state.moment = momentAt(clock);
      paint.current();
      request = requestAnimationFrame(step);
    };
    /** Só anda quando alguém pode ver: na tela, com a aba aberta e sem pedido de menos movimento. */
    const sync = () => {
      const run = visible && !document.hidden && !motion.matches;
      if (run && request === 0) {
        last = 0;
        request = requestAnimationFrame(step);
      } else if (!run && request !== 0) {
        cancelAnimationFrame(request);
        request = 0;
      }
      if (motion.matches) {
        shown.current = { moment: STILL, pointer: { x: 0, y: 0 }, aim: { x: 0, y: 0 } };
        paint.current();
      }
    };

    const seen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      sync();
    });
    seen.observe(box);
    const sized = new ResizeObserver(() => paint.current());
    sized.observe(box);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    document.fonts.ready.then(() => paint.current());
    return () => {
      cancelAnimationFrame(request);
      seen.disconnect();
      sized.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  /** Com mouse ou caneta, a maquete gira e inclina um pouco na direção do ponteiro. No toque, a rolagem manda. */
  const aim = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const box = event.currentTarget.getBoundingClientRect();
    shown.current.aim = {
      x: clamp((event.clientX - box.left) / box.width - 0.5, -0.5, 0.5),
      y: clamp((event.clientY - box.top) / box.height - 0.5, -0.5, 0.5),
    };
  };

  const cause = plan.slots.find((slot) => slot.id === model.cause);
  return (
    <figure className="model">
      <div
        ref={frame}
        className="stage"
        role="img"
        aria-label={t.model.label}
        onPointerMove={aim}
        onPointerLeave={() => {
          shown.current.aim = { x: 0, y: 0 };
        }}
      >
        <canvas ref={canvas} />
      </div>
      <figcaption>{t.model.caption(cause?.late ?? 0, fmt.date(campaign.launch), fmt.date(plan.end))}</figcaption>
    </figure>
  );
}

function fitCanvas(surface: HTMLCanvasElement, context: CanvasRenderingContext2D, width: number, height: number): void {
  const density = Math.min(2, window.devicePixelRatio || 1);
  const pixelWidth = Math.round(width * density);
  const pixelHeight = Math.round(height * density);
  if (surface.width !== pixelWidth || surface.height !== pixelHeight) {
    surface.width = pixelWidth;
    surface.height = pixelHeight;
  }
  context.setTransform(density, 0, 0, density, 0, 0);
  context.clearRect(0, 0, width, height);
}
