import { useState } from "react";
import { type Campaign, disagreements, impact, risk, schedule } from "../core/align.ts";
import { rules } from "../core/rules.ts";
import { lower, useLanguage } from "../i18n/index.tsx";
import { Network } from "../ui/Network.tsx";

/** Atrase uma tarefa e veja até onde o atraso anda: quem é atingido, quanto dinheiro fica exposto e como o risco muda. */
export function AlignSection({ campaign, today, heading = true }: { campaign: Campaign; today: number; heading?: boolean }) {
  const { t, fmt } = useLanguage();
  const before = schedule(campaign, today);
  const open = before.slots.filter((slot) => slot.state !== "done");
  const [picked, setTask] = useState<string>();
  const task = open.find((slot) => slot.id === picked)?.id ?? open.find((slot) => slot.critical)?.id ?? open[0]?.id ?? "";
  const [more, setMore] = useState(3);
  const after = schedule(campaign, today, { [task]: more });
  const result = impact(campaign, today, task, more);
  const score = risk({ delay: after.delay, media: campaign.media, daysToLaunch: campaign.launch - today });
  const { weights } = rules.align;
  const parts = [score.delay * weights.delay, score.channel * weights.channel, score.deadline * weights.deadline];
  const raw = [score.delay, score.channel, score.deadline];
  const factors = [weights.delay, weights.channel, weights.deadline];
  const twoDigits = (value: number) => value.toLocaleString(document.documentElement.lang, { minimumFractionDigits: 2 });
  const gaps = disagreements(campaign, today).slice(0, 1);

  return (
    <section className="module" id="align">
      {heading && (
        <div className="intro">
          <h2>{t.align.title}</h2>
          <p>{t.align.text}</p>
        </div>
      )}
      <div className="split">
        <div>
          <div className="controls">
            <label>
              {t.align.task}
              <select value={task} onChange={(event) => setTask(event.target.value)}>
                {open.map((slot) => (
                  <option key={slot.id} value={slot.id}>
                    {t.names.tasks[slot.id] ?? slot.id} ({t.align.slack(slot.slack)})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>
                {t.align.more}: <output>{more}</output>
              </span>
              <input type="range" min={0} max={9} value={more} onChange={(event) => setMore(Number(event.target.value))} />
            </label>
          </div>
          <Network
            campaign={campaign}
            today={today}
            before={before}
            after={after}
            chosen={task}
            onChoose={(id) => open.some((slot) => slot.id === id) && setTask(id)}
          />
        </div>
        <div className="reading" aria-live="polite">
          <dl className="figures">
            <div>
              <dt>{t.align.airs}</dt>
              <dd>
                {fmt.date(after.end)}
                {after.delay > 0 && <small> {t.board.late(after.delay)}</small>}
              </dd>
            </div>
            <div>
              <dt>{t.align.exposed}</dt>
              <dd>{fmt.money(result.exposed)}</dd>
            </div>
            <div>
              <dt>{t.align.risk}</dt>
              <dd>
                {score.score}
                <small> {t.names.levels[score.level]}</small>
              </dd>
            </div>
          </dl>
          <h3>{t.align.hit}</h3>
          {result.moved.length > 0 ? (
            <ul className="lines">
              {result.moved.map((item) => (
                <li key={item.id}>
                  {t.align.moved(t.names.teams[item.team] ?? item.team, lower(t.names.tasks[item.id] ?? item.id), item.days)}
                </li>
              ))}
            </ul>
          ) : (
            <p>{t.align.nobody}</p>
          )}
          <h3>{t.align.how}</h3>
          <table className="sum">
            <tbody>
              {t.align.parts.map((name, i) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td className="num">
                    {fmt.points(raw[i] ?? 0)} × {twoDigits(factors[i] ?? 0)}
                  </td>
                  <td className="num">{fmt.points(parts[i] ?? 0)}</td>
                </tr>
              ))}
              <tr className="total">
                <th scope="row">{t.align.risk}</th>
                <td />
                <td className="num">{score.score}</td>
              </tr>
            </tbody>
          </table>
          {gaps.map((gap) => (
            <p key={gap.downstream} className="note">
              <strong>{t.align.gap}.</strong> {t.align.gapText(teamOf(gap.upstream), teamOf(gap.downstream), gap.days)}
            </p>
          ))}
        </div>
      </div>
    </section>
  );

  function teamOf(id: string): string {
    const found = campaign.tasks.find((item) => item.id === id);
    return found ? (t.names.teams[found.team] ?? found.team) : id;
  }
}
