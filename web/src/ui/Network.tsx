import type { Campaign, Schedule } from "../core/align.ts";
import { useLanguage } from "../i18n/index.tsx";
import { useWidth } from "./Board.tsx";

interface Props {
  campaign: Campaign;
  today: number;
  before: Schedule;
  after: Schedule;
  chosen: string;
  onChoose(task: string): void;
}

/** A rede da campanha antes e depois de um atraso. O contorno mostra onde cada tarefa estava. */
export function Network({ campaign, today, before, after, chosen, onChoose }: Props) {
  const { t, fmt } = useLanguage();
  const [ref, width] = useWidth<HTMLDivElement>();
  const compact = width < 560;
  const gutter = compact ? 118 : 158;
  const row = 30;
  const top = 28;
  const from = campaign.start;
  const to = Math.max(before.end, campaign.launch) + 9;
  const step = Math.max(1, (width - gutter - 8) / (to - from));
  const x = (day: number) => gutter + (Math.min(day, to) - from) * step;
  const height = top + after.slots.length * row + 8;

  return (
    <div ref={ref} className="board network">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={t.align.title}>
          {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((day) => (
            <line key={day} x1={x(day)} x2={x(day)} y1={top - 6} y2={height} className={fmt.isMonday(day) ? "week" : "grid"} />
          ))}
          <line x1={x(today)} x2={x(today)} y1={top - 10} y2={height} className="pen" />
          <text x={x(today) - 4} y={14} textAnchor="end" className="tick">
            {fmt.date(today)}
          </text>
          <line x1={x(campaign.launch)} x2={x(campaign.launch)} y1={top - 10} y2={height} className="launch" />
          <text x={x(campaign.launch)} y={14} textAnchor="middle" className="tick strong">
            {compact ? fmt.date(campaign.launch) : t.board.launch(t.names.media[campaign.media], fmt.date(campaign.launch))}
          </text>
          {after.slots.map((slot, i) => {
            const old = before.slots[i]?.forecast ?? slot.forecast;
            const y = top + i * row;
            const moved = slot.forecast[1] !== old[1];
            const name = t.names.tasks[slot.id] ?? slot.id;
            return (
              // biome-ignore lint/a11y/useSemanticElements: SVG não tem botão nativo, e a mesma escolha existe na lista ao lado, por teclado
              <g
                key={slot.id}
                role="button"
                aria-label={moved ? `${name} ${t.board.late(slot.forecast[1] - old[1])}` : name}
                onClick={() => onChoose(slot.id)}
                className="pickable"
              >
                <rect x={0} y={y} width={width} height={row} className={slot.id === chosen ? "row chosen" : "row"} />
                <text x={gutter - 10} y={y + 19} textAnchor="end" className={slot.critical ? "task strong" : "task"}>
                  {name}
                </text>
                <rect
                  x={x(slot.forecast[0]) + 1}
                  y={y + 9}
                  width={Math.max(0, x(slot.forecast[1]) - x(slot.forecast[0]) - 2)}
                  height={12}
                  className={`bar${slot.state === "done" ? " done" : ""}${slot.critical ? " critical" : ""}`}
                />
                {moved && <line x1={x(old[1])} x2={x(slot.forecast[1])} y1={y + 25} y2={y + 25} className="shift" />}
                {moved && x(slot.forecast[1]) + 60 < width && (
                  <text x={x(slot.forecast[1]) + 6} y={y + 19} className="task strong">
                    {t.board.late(slot.forecast[1] - old[1])}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
