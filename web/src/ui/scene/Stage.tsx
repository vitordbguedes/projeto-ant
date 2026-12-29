import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { CAUSES } from "../../core/rules.ts";
import type { Snapshot } from "../../core/snapshot.ts";
import { useLanguage } from "../../i18n/index.tsx";
import type { Anchor, Engine, Floor } from "./engine.ts";
import { sceneOf, type View } from "./model.ts";

interface Props extends View {
  snapshot: Snapshot;
  /** Andar que pede atenção agora. */
  focus: Floor | undefined;
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A operação em três andares sobre a mesma linha do tempo. O 3D é baixado depois do texto e, sem WebGL, some. */
export function Stage({ snapshot, focus, campaign, line, from, to, ahead }: Props) {
  const { t, fmt } = useLanguage();
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const anchors = useRef<Partial<Record<Anchor, HTMLElement>>>({});
  const [engine, setEngine] = useState<Engine>();
  const [missing, setMissing] = useState(false);
  const [playing, setPlaying] = useState(() => !calm());
  const scene = useMemo(
    () => sceneOf(snapshot, { campaign, line, from, to, ahead }),
    [snapshot, campaign, line, from, to, ahead],
  );
  const cause = scene.tasks.filter((task) => task.late > 0 && task.state !== "done").sort((a, b) => a.wave - b.wave)[0];

  useEffect(() => {
    let alive = true;
    let made: Engine | undefined;
    Promise.all([import("./engine.ts"), document.fonts.ready])
      .then(([{ createEngine }]) => {
        if (!alive || !canvas.current) return;
        made = createEngine(canvas.current, anchors.current);
        setEngine(made);
      })
      .catch(() => alive && setMissing(true));
    return () => {
      alive = false;
      made?.dispose();
    };
  }, []);

  useEffect(() => {
    const box = frame.current;
    if (!engine || !box) return;
    const sized = new ResizeObserver(() => engine.resize(box.clientWidth, box.clientHeight));
    sized.observe(box);
    return () => sized.disconnect();
  }, [engine]);

  /** Só anda quando alguém pode ver: na tela, com a aba aberta e sem pausa. */
  useEffect(() => {
    const box = frame.current;
    if (!engine || !box) return;
    let visible = true;
    const sync = () => engine.play(playing && visible && !document.hidden);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      sync();
    });
    seen.observe(box);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      seen.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [engine, playing]);

  useEffect(() => {
    engine?.update(scene, {
      rows: { align: scene.teams.map((team) => t.names.teams[team] ?? team), nest: CAUSES.map((item) => t.names.causes[item]) },
      date: fmt.date,
      monday: fmt.isMonday,
    });
  }, [engine, scene, t, fmt]);
  useEffect(() => engine?.focus(focus), [engine, focus]);

  if (missing) return null;

  /** Com mouse ou caneta a cena gira um pouco na direção do ponteiro. No toque, a rolagem manda. */
  const aim = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const box = event.currentTarget.getBoundingClientRect();
    engine?.aim((event.clientX - box.left) / box.width - 0.5, (event.clientY - box.top) / box.height - 0.5);
  };
  const anchor = (name: Anchor) => (element: HTMLElement | null) => {
    if (element) anchors.current[name] = element;
    else delete anchors.current[name];
  };
  const floors: Floor[] = ["align", "nest", "trust"];

  return (
    <figure className="stage" data-ready={engine !== undefined}>
      <div
        ref={frame}
        className="scene"
        role="img"
        aria-label={t.model.label}
        onPointerMove={aim}
        onPointerLeave={() => engine?.aim(0, 0)}
      >
        <canvas ref={canvas} />
        {floors.map((floor) => (
          <p key={floor} ref={anchor(floor)} className="floor" data-on={focus === undefined || focus === floor}>
            <strong>{t.model.floors[floor][0]}</strong> <span>{t.model.floors[floor][1]}</span>
          </p>
        ))}
        <p ref={anchor("today")} className="flag now">
          {fmt.date(snapshot.today)}
        </p>
        <p ref={anchor("launch")} className="flag">
          {t.model.launch(fmt.date(scene.launch))}
        </p>
        <p ref={anchor("late")} className="flag late">
          {cause && `${t.names.tasks[cause.id] ?? cause.id} ${t.board.late(cause.late)}`}
        </p>
      </div>
      <figcaption>
        <span>{t.model.caption}</span>
        <button type="button" onClick={() => setPlaying(!playing)}>
          {playing ? t.model.pause : t.model.play}
        </button>
      </figcaption>
    </figure>
  );
}
