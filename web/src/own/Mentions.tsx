import { useState } from "react";
import type { Own, Reading } from "../core/own.ts";
import { rules } from "../core/rules.ts";
import { NestSection } from "../home/NestSection.tsx";
import { useLanguage } from "../i18n/index.tsx";
import { Board, useWidth } from "../ui/Board.tsx";
import { DayTable } from "../ui/DayTable.tsx";

/** As menções importadas na mesma linha do tempo do cronograma, com o limite de cada dia. */
export function Mentions({ reading, own, wanted }: { reading: Reading; own: Own; wanted: string | undefined }) {
  const { t, fmt } = useLanguage();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<string>();
  const { snapshot, last, alerts } = reading;
  const lines = [...last.keys()];
  const line = [picked, wanted, lines[0]].find((item) => item !== undefined && last.has(item)) ?? "";
  const end = last.get(line) ?? snapshot.today;
  const read = new Set(own.mentions.filter((row) => row.line === line && row.day <= end).map(({ day }) => day)).size;
  const campaign = snapshot.campaigns.findLast((item) => item.line === line);
  const back = width < 560 ? 12 : 35;
  const from = Math.max(0, Math.min(snapshot.today, end + 14) - back);

  return (
    <div ref={ref}>
      <div className="module controls">
        <label>
          {t.own.line}
          <select value={line} onChange={(event) => setPicked(event.target.value)}>
            {lines.map((item) => (
              <option key={item} value={item}>
                {t.names.lines[item] ?? item}
              </option>
            ))}
          </select>
        </label>
        <p>
          {t.own.mentions.until(fmt.date(end))}
          {read < rules.nest.minBaseline && ` ${t.own.mentions.few(read)}`}
        </p>
      </div>
      <Board
        snapshot={snapshot}
        campaign={campaign?.id ?? ""}
        line={line}
        from={from}
        to={from + back + (width < 560 ? 6 : 17)}
      />
      <DayTable snapshot={snapshot} line={line} from={from} />
      {alerts.length > 0 && (
        <>
          <div className="module">
            <h2>{t.own.mentions.causes}</h2>
          </div>
          <NestSection snapshot={{ ...snapshot, cases: alerts }} heading={false} />
        </>
      )}
    </div>
  );
}
