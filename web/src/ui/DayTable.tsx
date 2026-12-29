import { daily, detect } from "../core/nest.ts";
import { CAUSES } from "../core/rules.ts";
import type { Snapshot } from "../core/snapshot.ts";
import { useLanguage } from "../i18n/index.tsx";

/** Os mesmos números do gráfico, para quem prefere ler em tabela ou usa leitor de tela. */
export function DayTable({ snapshot, line, from }: { snapshot: Snapshot; line: string; from: number }) {
  const { t, fmt } = useLanguage();
  const points = daily(snapshot.mentions, 0, snapshot.today, { line });
  const { limits } = detect(points);
  const days = points.slice(Math.max(0, from)).reverse();
  return (
    <details className="numbers">
      <summary>{t.board.table}</summary>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: quem usa teclado precisa do foco para rolar a tabela */}
      <section className="scroll" tabIndex={0} aria-label={t.board.table}>
        <table>
          <thead>
            <tr>
              <th scope="col">{t.board.date}</th>
              <th scope="col" className="num">
                {t.board.index}
              </th>
              <th scope="col" className="num">
                {t.board.limit}
              </th>
              <th scope="col" className="num">
                {t.board.mentions}
              </th>
              <th scope="col">{t.board.main}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((point) => {
              const limit = limits[point.day];
              const top = [...CAUSES].sort((a, b) => point.causes[b] - point.causes[a])[0] ?? "price";
              return (
                <tr key={point.day} className={limit?.out ? "over" : undefined}>
                  <th scope="row">{fmt.date(point.day)}</th>
                  <td className="num">{fmt.percent(limit?.value ?? 0)}</td>
                  <td className="num">{limit?.upper ? fmt.percent(limit.upper) : ""}</td>
                  <td className="num">{fmt.whole(point.total)}</td>
                  <td>{t.names.causes[top]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </details>
  );
}
