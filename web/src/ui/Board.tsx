import { type KeyboardEvent, type PointerEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { type Campaign, schedule } from "../core/align.ts";
import { NONE } from "../core/desk.ts";
import { type DailyPoint, daily, detect, type Limit, rate } from "../core/nest.ts";
import { clamp } from "../core/num.ts";
import { CAUSES } from "../core/rules.ts";
import type { Case, Snapshot } from "../core/snapshot.ts";
import { lower, useLanguage } from "../i18n/index.tsx";

interface Props {
  snapshot: Snapshot;
  campaign: string;
  line: string;
  from: number;
  to: number;
  /** A mesma operação sem a decisão do visitante. Só existe porque é simulação. */
  twin?: readonly DailyPoint[] | undefined;
}

/** Largura real em pixels: o texto do gráfico tem o mesmo tamanho em qualquer tela. */
export function useWidth<T extends Element>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const watch = new ResizeObserver(([entry]) => entry && setWidth(Math.round(entry.contentRect.width)));
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

const TOP = 50;
const path = (points: readonly (readonly [number, number])[]) =>
  points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

export function campaignName(campaign: Campaign, t: ReturnType<typeof useLanguage>["t"]): string {
  const kind = t.names.campaigns[campaign.name];
  return kind ? t.unit.named(kind, lower(t.names.lines[campaign.line] ?? campaign.line)) : campaign.name;
}

export function Board({ snapshot, campaign: campaignId, line, from, to, twin }: Props) {
  const { t, fmt } = useLanguage();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number>();
  const hatch = useId();
  const compact = width < 720;
  const { today } = snapshot;

  const gutter = compact ? 32 : 158;
  const right = 10;
  const step = Math.max(1, (width - gutter - right) / (to - from + 1));
  const x = (day: number) => gutter + (day - from) * step;
  const mid = (day: number) => x(day + 0.5);
  const clip = (day: number) => clamp(day, from, to + 1);

  const { points, limits } = useMemo(() => {
    const all = daily(snapshot.mentions, 0, today, { line });
    return { points: all, limits: detect(all).limits };
  }, [snapshot, line, today]);

  const campaign = snapshot.campaigns.find((item) => item.id === campaignId);
  const plan = campaign && schedule(campaign, today);

  const axis = 26;
  const header = compact ? 24 : 28;
  const row = compact ? 16 : 22;
  const alignTop = axis + 6;
  const rowsTop = alignTop + header;
  const nestTop = rowsTop + (plan?.slots.length ?? 0) * row + 10;
  const plotTop = nestTop + header + 4;
  const plot = compact ? 104 : 176;
  const plotBottom = plotTop + plot;
  const trustTop = plotBottom + 20;
  const y = (value: number) => plotBottom - (clamp(value, 0, TOP) / TOP) * plot;

  const ends: number[] = [];
  const size = compact ? 5.6 : 6.1;
  const decisions = snapshot.cases
    .filter((item) => item.decision && item.decision.day >= from && item.decision.day <= to)
    .map((item) => {
      const { decision, result } = item;
      const name = item.module === "nest" ? (t.names.lines[item.line] ?? item.line) : nameOf(item, snapshot, t);
      const start = decision?.day ?? 0;
      const end = result?.day ?? Math.min(today, start);
      const amount = (value: number) => (item.module === "nest" ? fmt.points(value) : fmt.whole(value));
      const promised =
        item.module === "nest"
          ? t.unit.points(decision?.estimate ?? 0, amount(decision?.estimate ?? 0))
          : t.unit.days(decision?.estimate ?? 0);
      const text =
        decision?.option === NONE
          ? t.names.plays.none
          : result
            ? t.board.got(amount(result.effect), promised)
            : (t.names.plays[decision?.option ?? ""] ?? "");
      const label = compact ? `${text}` : `${name}: ${text}`;
      const long = label.length * size;
      const before = mid(end) + 14 + long > width - right;
      const span = before ? [mid(start) - 14 - long, mid(end) + 10] : [mid(start) - 8, mid(end) + 14 + long];
      let lane = ends.findIndex((edge) => edge < (span[0] ?? 0));
      if (lane < 0) lane = ends.length;
      ends[lane] = span[1] ?? 0;
      return { item, start, end, label, before, lane };
    });

  const lanes = Math.max(compact ? 1 : 3, ...decisions.map((item) => item.lane + 1));
  const height = trustTop + header + lanes * (compact ? 18 : 21) + 6;

  const shown = points.filter((point) => point.day >= from && point.day <= to);
  const limitAt = (day: number): Limit | undefined => limits[day];
  const last = limitAt(today);
  const values = shown.flatMap((point) => {
    const value = rate(point);
    const limit = limitAt(point.day);
    return value === null
      ? []
      : [{ day: point.day, value, out: limit?.out ?? false, alert: Boolean(limit?.out && limit.alert) }];
  });
  const ghost = (twin ?? []).flatMap((point) => {
    const value = rate(point);
    return value === null || point.day < from || point.day > today ? [] : [[mid(point.day), y(value)] as const];
  });
  const open = snapshot.cases.findLast(
    (item) => item.module === "nest" && item.line === line && item.decision?.by === "visitor" && item.decision.day >= from,
  );
  const projection = (open?.decision?.projection ?? []).map(
    (value, i) => [mid((open?.decision?.day ?? 0) + 1 + i), y(value)] as const,
  );

  /** O nome da campanha sai de cena quando a data de estreia precisa do mesmo espaço. */
  const caption = campaign ? t.board.align(campaignName(campaign, t)) : "";
  const airs = campaign ? t.board.launch(t.names.media[campaign.media], fmt.date(campaign.launch)) : "";
  const launchAt = campaign && campaign.launch >= from && campaign.launch <= to ? x(campaign.launch) : undefined;
  const airsStart = launchAt === undefined ? width : launchAt - 6 - airs.length * 6.2;
  const airsAfter = airsStart < gutter;
  const captionFits = gutter + caption.length * 5.9 < (airsAfter ? (launchAt ?? width) : airsStart);

  const mondays = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((day) => fmt.isMonday(day));
  const everyOther = step * 7 < 54;

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const day = Math.floor((event.clientX - box.left - gutter) / step) + from;
    setHover(day >= from && day <= Math.min(today, to) ? day : undefined);
  };
  const walk = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (move) {
      event.preventDefault();
      setHover((day) => clamp((day ?? today) + move, from, Math.min(today, to)));
    }
    if (event.key === "Escape") setHover(undefined);
  };
  const inspected = hover === undefined ? undefined : points[hover];

  if (width === 0) return <div ref={ref} className="board" />;

  return (
    <div ref={ref} className="board">
      <svg
        width={width}
        height={height}
        role="img"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: as setas percorrem os dias e mostram os números de cada um
        tabIndex={0}
        aria-label={t.board.label(
          fmt.date(today),
          fmt.percent(rate(points[today] ?? points[0] ?? emptyPoint) ?? 0),
          fmt.percent(last?.upper ?? 0),
        )}
        // O dedo toca sem mover e some ao sair: o dia tocado fica aberto até outro toque.
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={(event) => event.pointerType === "mouse" && setHover(undefined)}
        onKeyDown={walk}
        onBlur={() => setHover(undefined)}
      >
        <defs>
          <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" className="hatch" />
          </pattern>
        </defs>

        {/* papel: uma linha por dia, mais forte na segunda-feira */}
        <rect x={mid(today)} y={axis} width={Math.max(0, x(to + 1) - mid(today))} height={height - axis} className="ahead" />
        {Array.from({ length: to - from + 2 }, (_, i) => from + i).map((day) => (
          <line key={day} x1={x(day)} x2={x(day)} y1={axis} y2={height} className={fmt.isMonday(day) ? "week" : "grid"} />
        ))}
        {mondays.map((day, i) =>
          (everyOther && i % 2) || x(day) + 40 > width || (x(day) > mid(today) - 66 && x(day) < mid(today) + 24) ? null : (
            <text key={day} x={x(day) + 3} y={17} className="tick">
              {fmt.date(day)}
            </text>
          ),
        )}
        {[alignTop, nestTop, trustTop].map((top) => (
          <line key={top} x1={0} x2={width} y1={top} y2={top} className="rule" />
        ))}

        {launchAt !== undefined && (
          <line x1={launchAt} x2={launchAt} y1={alignTop + header - 4} y2={plotBottom} className="launch" />
        )}
        {today >= from && today <= to && <line x1={mid(today)} x2={mid(today)} y1={axis - 4} y2={height} className="pen" />}

        <LaneTitle name="Align" text={captionFits ? caption : ""} y={alignTop + 18} gutter={gutter} compact={compact} />
        <LaneTitle
          name="Nest"
          text={t.board.nest(t.names.lines[line] ?? line)}
          y={nestTop + 18}
          gutter={gutter}
          compact={compact}
        />
        <LaneTitle name="Trust" text={t.board.trust} y={trustTop + 18} gutter={gutter} compact={compact} />

        {/* Align */}
        {campaign && plan && (
          <g>
            {plan.path.slice(1).map((id, i) => {
              const a = plan.slots.findIndex((slot) => slot.id === plan.path[i]);
              const b = plan.slots.findIndex((slot) => slot.id === id);
              const end = plan.slots[a]?.forecast[1] ?? 0;
              if (end <= from || end > to) return null;
              return (
                <line
                  key={id}
                  x1={x(end)}
                  x2={x(end)}
                  y1={rowsTop + a * row + row / 2}
                  y2={rowsTop + b * row + row / 2}
                  className="link"
                />
              );
            })}
            {plan.slots.map((slot, i) => {
              const top = rowsTop + i * row;
              const [start, finish] = slot.forecast;
              const left = x(clip(start));
              const wide = Math.max(0, x(clip(finish)) - left - 1.5);
              const name = t.names.tasks[slot.id] ?? slot.id;
              const after = x(clip(finish)) + 6;
              const flip = compact && after + name.length * 5.4 > width - right;
              return (
                <g key={slot.id}>
                  {!compact && (
                    <text
                      x={gutter - 12}
                      y={top + row / 2 + 4}
                      textAnchor="end"
                      className={slot.critical ? "task strong" : "task"}
                    >
                      {name}
                    </text>
                  )}
                  <line
                    x1={x(clip(slot.plan[0]))}
                    x2={x(clip(slot.plan[1]))}
                    y1={top + row - 3}
                    y2={top + row - 3}
                    className="plan"
                  />
                  {wide > 0 && (
                    <rect
                      x={left + 0.75}
                      y={top + (compact ? 3 : 5)}
                      width={wide}
                      height={compact ? 8 : 10}
                      className={`bar${slot.state === "done" ? " done" : ""}${slot.critical ? " critical" : ""}`}
                    />
                  )}
                  {slot.state === "doing" && (
                    <rect
                      x={left + 0.75}
                      y={top + (compact ? 3 : 5)}
                      width={Math.max(0, mid(today) - left)}
                      height={compact ? 8 : 10}
                      className={`bar done${slot.critical ? " critical" : ""}`}
                    />
                  )}
                  {compact && (
                    <text
                      x={flip ? left - 5 : after}
                      y={top + 11}
                      textAnchor={flip ? "end" : "start"}
                      className={slot.critical ? "task strong" : "task"}
                    >
                      {name}
                    </text>
                  )}
                  {!compact && slot.critical && slot.forecast[1] === plan.end && plan.delay > 0 && (
                    <text x={after} y={top + row / 2 + 4} className="task strong">
                      {t.board.late(plan.delay)}
                    </text>
                  )}
                </g>
              );
            })}
            {launchAt !== undefined && (
              <text
                x={launchAt + (airsAfter ? 6 : -6)}
                y={alignTop + 18}
                textAnchor={airsAfter ? "start" : "end"}
                className="mark strong"
              >
                {airs}
              </text>
            )}
          </g>
        )}

        {/* Nest */}
        {[0, 20, 40].map((value) => (
          <g key={value}>
            <line x1={gutter} x2={x(to + 1)} y1={y(value)} y2={y(value)} className={value ? "level" : "base"} />
            <text x={gutter - (compact ? 5 : 12)} y={y(value) + 4} textAnchor="end" className="tick">
              {fmt.percent(value)}
            </text>
          </g>
        ))}
        {snapshot.campaigns
          .filter(
            (item) => item.line === line && item.aired !== undefined && item.aired <= to && item.aired + item.flight > from,
          )
          .map((item) => {
            const start = x(clip(item.aired ?? 0));
            const wide = x(clip(Math.min(today + 1, (item.aired ?? 0) + item.flight))) - start;
            const cut = (item.aired ?? 0) < from;
            return (
              <g key={item.id}>
                <rect x={start} y={plotBottom + 3} width={Math.max(0, wide)} height={7} fill={`url(#${hatch})`} />
                {wide > 60 && (
                  <text
                    x={cut ? start + wide + 5 : start - 5}
                    y={plotBottom + 11}
                    textAnchor={cut ? "start" : "end"}
                    className="tick"
                  >
                    {t.board.onAir(t.names.media[item.media])}
                  </text>
                )}
              </g>
            );
          })}
        <path
          d={path(
            limits.flatMap(({ day, upper }) =>
              upper !== null && day >= from && day <= to ? [[mid(day), y(upper)] as const] : [],
            ),
          )}
          className="limit"
        />
        {last && last.upper !== null && today < to && (
          <>
            <line x1={mid(today)} x2={x(to + 1)} y1={y(last.upper)} y2={y(last.upper)} className="limit next" />
            <text x={x(to + 1) - 4} y={y(last.upper) - 5} textAnchor="end" className="tick">
              {t.board.limit} {fmt.percent(last.upper)}
            </text>
          </>
        )}
        {ghost.length > 1 && <path d={path(ghost)} className="twin" />}
        {projection.length > 1 && <path d={path(projection)} className="projection" />}
        <path d={path(values.map(({ day, value }) => [mid(day), y(value)] as const))} className="line" />
        {values.map(({ day, value, alert }, i) => {
          const before = values[i - 1];
          return alert && before?.out ? (
            <line key={day} x1={mid(before.day)} y1={y(before.value)} x2={mid(day)} y2={y(value)} className="line hot" />
          ) : null;
        })}
        {values.map(({ day, value, out, alert }) =>
          out ? <circle key={day} cx={mid(day)} cy={y(value)} r={4} className={alert ? "out" : "out alone"} /> : null,
        )}
        <GhostLabel
          points={ghost.length > 1 ? ghost : projection}
          text={ghost.length > 1 ? t.board.twin : t.board.projection}
          width={width}
        />

        {/* Trust */}
        {decisions.map(({ item, start, end, label, before, lane }) => {
          const cy = trustTop + header + lane * (compact ? 18 : 21) + 8;
          const mine = item.decision?.by === "visitor";
          const good = item.result?.hit;
          return (
            <g key={item.id}>
              <line x1={mid(start)} x2={mid(end)} y1={cy} y2={cy} className="wait" />
              <rect x={mid(start) - 4.5} y={cy - 4.5} width={9} height={9} className={mine ? "choice mine" : "choice"} />
              {item.result && <circle cx={mid(end)} cy={cy} r={4.5} className={good ? "result hit" : "result"} />}
              <text
                x={before ? mid(start) - 10 : mid(end) + 10}
                y={cy + 4}
                textAnchor={before ? "end" : "start"}
                className="task"
              >
                {label}
              </text>
            </g>
          );
        })}

        {/* a pena: o dia de hoje */}
        {today >= from && today <= to && (
          <g>
            <rect x={mid(today) - 24} y={3} width={48} height={19} className="pen-tag" />
            <text x={mid(today)} y={17} textAnchor="middle" className="pen-text">
              {fmt.date(today)}
            </text>
          </g>
        )}
        {hover !== undefined && <line x1={mid(hover)} x2={mid(hover)} y1={plotTop - 4} y2={plotBottom} className="cursor" />}
      </svg>

      {hover !== undefined && inspected && (
        <div className="tip" style={{ left: clamp(mid(hover), 92, width - 92), top: plotTop - 8 }} role="status">
          <strong>
            {fmt.weekday(hover)}, {fmt.date(hover)}
          </strong>
          <span>
            {t.board.index} {fmt.percent(rate(inspected) ?? 0)}, {t.board.limit} {fmt.percent(limits[hover]?.upper ?? 0)}
          </span>
          <span>
            {fmt.whole(inspected.total)} {t.board.mentions}
          </span>
          <span>
            {t.board.main}: {lower(t.names.causes[topCause(inspected)])}
          </span>
        </div>
      )}
    </div>
  );
}

const emptyPoint: DailyPoint = { day: 0, total: 0, positive: 0, negative: 0, causes: {} as DailyPoint["causes"] };
const topCause = (point: DailyPoint) => [...CAUSES].sort((a, b) => point.causes[b] - point.causes[a])[0] ?? "price";

function nameOf(item: Case, snapshot: Snapshot, t: ReturnType<typeof useLanguage>["t"]): string {
  const campaign = item.module === "align" ? snapshot.campaigns.find(({ id }) => id === item.campaign) : undefined;
  return campaign ? campaignName(campaign, t) : (t.names.lines[item.line] ?? item.line);
}

function LaneTitle({
  name,
  text,
  y,
  gutter,
  compact,
}: {
  name: string;
  text: string;
  y: number;
  gutter: number;
  compact: boolean;
}) {
  return (
    <>
      <text x={compact ? 6 : 0} y={y} className="lane">
        {name}
      </text>
      {!compact && (
        <text x={gutter + 4} y={y} className="caption">
          {text}
        </text>
      )}
    </>
  );
}

function GhostLabel({ points, text, width }: { points: readonly (readonly [number, number])[]; text: string; width: number }) {
  const highest = [...points].sort((a, b) => a[1] - b[1])[0];
  if (points.length < 2 || !highest) return null;
  const end = highest[0] + text.length * 6 > width - 12;
  return (
    <text x={highest[0]} y={highest[1] - 9} textAnchor={end ? "end" : "middle"} className="ghost-label">
      {text}
    </text>
  );
}
