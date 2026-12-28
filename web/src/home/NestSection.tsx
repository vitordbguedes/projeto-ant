import { useMemo, useState } from "react";
import { daily, decompose, detect, emptyPool, type Pool, pool, shift } from "../core/nest.ts";
import { sum } from "../core/num.ts";
import type { NestCase, Snapshot } from "../core/snapshot.ts";
import { useLanguage } from "../i18n/index.tsx";
import { WideTable } from "../ui/WideTable.tsx";

/** De onde veio a alta de um alerta: a divisão por causa, que fecha sem sobra, e a divisão por canal. */
export function NestSection({ snapshot, heading = true }: { snapshot: Snapshot; heading?: boolean }) {
  const { t, fmt } = useLanguage();
  const alerts = snapshot.cases.filter((item): item is NestCase => item.module === "nest").reverse();
  const strongest = [...alerts].sort((a, b) => b.points - a.points)[0];
  const [picked, setPicked] = useState<string>();
  const item = alerts.find((other) => other.id === picked) ?? strongest;

  const reading = useMemo(() => {
    if (!item) return undefined;
    const points = daily(snapshot.mentions, 0, snapshot.today, { line: item.line });
    const alert = detect(points.slice(0, item.opened + 1)).alerts.at(-1);
    if (!alert) return undefined;
    const base = new Set(alert.baseline);
    const crisis = (day: number) => day >= alert.start && day <= item.opened;
    const before = pool(points.filter((point) => base.has(point.day)));
    const now = pool(points.filter((point) => crisis(point.day)));
    const byChannel = (keep: (day: number) => boolean) =>
      Object.fromEntries(
        snapshot.channels.map((channel): [string, Pool] => {
          const own = daily(snapshot.mentions, 0, snapshot.today, { line: item.line, channel }).filter((point) =>
            keep(point.day),
          );
          return [channel, own.length > 0 ? pool(own) : emptyPool()];
        }),
      );
    return {
      causes: decompose(before, now),
      channels: shift(
        byChannel((day) => base.has(day)),
        byChannel(crisis),
      ).sort((a, b) => b.rate + b.mix - (a.rate + a.mix)),
    };
  }, [item, snapshot]);

  if (!item || !reading) return null;
  const widest = Math.max(...reading.causes.map((part) => Math.abs(part.points)), 1);
  const total = sum(reading.causes, (part) => part.points);
  const signed = (value: number) => `${value >= 0.05 ? "+" : value <= -0.05 ? "−" : ""}${fmt.points(Math.abs(value))}`;

  return (
    <section className="module" id="nest">
      {heading && (
        <div className="intro">
          <h2>{t.nest.title}</h2>
          <p>{t.nest.text}</p>
        </div>
      )}
      <div className="controls">
        <label>
          {t.nest.pick}
          <select value={item.id} onChange={(event) => setPicked(event.target.value)}>
            {alerts.map((other) => (
              <option key={other.id} value={other.id}>
                {t.nest.alert(t.names.lines[other.line] ?? other.line, fmt.date(other.opened))}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="split even">
        <figure>
          <figcaption>{t.nest.points}</figcaption>
          <table className="bars">
            <tbody>
              {reading.causes.map((part, i) => (
                <tr key={part.cause}>
                  <th scope="row">{t.names.causes[part.cause]}</th>
                  <td>
                    <span
                      className={i === 0 ? "fill main" : part.points < 0 ? "fill less" : "fill"}
                      style={{ width: `${(Math.abs(part.points) / widest) * 100}%` }}
                    />
                  </td>
                  <td className="num">{signed(part.points)}</td>
                </tr>
              ))}
              <tr className="total">
                <th scope="row">{t.nest.total}</th>
                <td />
                <td className="num">{signed(total)}</td>
              </tr>
            </tbody>
          </table>
        </figure>
        <div>
          <h3>{t.nest.channels}</h3>
          <p>{t.nest.channelsText}</p>
          <WideTable label={t.nest.channels}>
            <table>
              <thead>
                <tr>
                  <th scope="col">{t.nest.channel}</th>
                  <th scope="col" className="num">
                    {t.nest.worse}
                  </th>
                  <th scope="col" className="num">
                    {t.nest.louder}
                  </th>
                </tr>
              </thead>
              <tbody>
                {reading.channels.map((part) => (
                  <tr key={part.group}>
                    <th scope="row">{t.names.channels[part.group] ?? part.group}</th>
                    <td className="num">{signed(part.rate)}</td>
                    <td className="num">{signed(part.mix)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </WideTable>
        </div>
      </div>
    </section>
  );
}
