import { useId, useState } from "react";
import { type Campaign, exposed, risk, schedule } from "../core/align.ts";
import { type Own, type OwnCampaign, type OwnTask, reaches, renameTask } from "../core/own.ts";
import { MEDIA, type Media } from "../core/rules.ts";
import { AlignSection } from "../home/AlignSection.tsx";
import { useLanguage } from "../i18n/index.tsx";
import { DateField, NumberField, TextField } from "./fields.tsx";
import { SureButton } from "./SureButton.tsx";

type Names = Readonly<Record<string, string>>;

/** Quem escreve "Agência" recebe a chave do time, que muda de língua e casa com as saídas do catálogo. */
export function keyOf(names: Names, text: string): string {
  const typed = text.toLowerCase();
  return Object.keys(names).find((id) => names[id]?.toLowerCase() === typed) ?? text;
}

interface Props {
  own: Own;
  today: number;
  campaign: OwnCampaign;
  /** A mesma campanha com as datas viradas em dias que faltam. */
  resolved: Campaign;
  lines: readonly string[];
  set(own: Own): void;
  onRemove(): void;
}

/** Tira o campo em vez de guardar `undefined`: é assim que o arquivo salvo e o contrato entendem "sem data". */
function patchTask(task: OwnTask, change: { [K in keyof OwnTask]?: OwnTask[K] | undefined }): OwnTask {
  return Object.fromEntries(
    Object.entries({ ...task, ...change }).filter(([, value]) => value !== undefined),
  ) as unknown as OwnTask;
}

/** A campanha de quem usa: dados, tarefas e o cronograma que sai deles, refeito a cada mudança. */
export function Plan({ own, today, campaign, resolved, lines, set, onRemove }: Props) {
  const { t, fmt } = useLanguage();
  const text = t.own;
  const id = useId();
  const [taken, setTaken] = useState("");
  const plan = schedule(resolved, today);
  const score = risk({ delay: plan.delay, media: campaign.media, daysToLaunch: campaign.launch - today });
  const { day0 } = own;

  const update = (change: Partial<OwnCampaign>, base = own) =>
    set({
      ...base,
      campaigns: base.campaigns.map((other) => (other.id === campaign.id ? { ...other, ...change } : other)),
    });
  const setTask = (name: string, change: Parameters<typeof patchTask>[1]) =>
    update({ tasks: campaign.tasks.map((task) => (task.id === name ? patchTask(task, change) : task)) });

  const rename = (from: string, typed: string) => {
    const to = keyOf(t.names.tasks, typed);
    if (!to || to === from) return;
    const exists = campaign.tasks.some((task) => task.id === to);
    setTaken(exists ? typed : "");
    if (!exists) set(renameTask(own, campaign.id, from, to));
  };
  const add = () => {
    const names = new Set(campaign.tasks.flatMap((task) => [task.id, t.names.tasks[task.id]]));
    let name: string = text.newTask;
    for (let n = 2; names.has(name); n++) name = `${text.newTask} ${n}`;
    const last = campaign.tasks.at(-1);
    update({ tasks: [...campaign.tasks, { id: name, team: "marketing", days: 3, after: last ? [last.id] : [] }] });
  };
  const remove = (name: string) =>
    update({
      tasks: campaign.tasks
        .filter((task) => task.id !== name)
        .map((task) => ({ ...task, after: task.after.filter((other) => other !== name) })),
    });
  const move = (task: OwnTask, state: string) => {
    const begin = Math.min(today, task.started ?? today);
    if (state === "next") return setTask(task.id, { started: undefined, finished: undefined, due: undefined });
    if (state === "doing") return setTask(task.id, { started: begin, finished: undefined });
    const started = task.started ?? Math.max(0, today - task.days);
    setTask(task.id, { started, finished: Math.max(started, today), due: undefined });
  };

  return (
    <div className="plan-form">
      <dl className="figures result" aria-live="polite">
        <div>
          <dt>{text.ready}</dt>
          <dd>
            {fmt.date(plan.end)}
            <small className={plan.delay > 0 ? "due" : undefined}>{plan.delay > 0 ? text.late(plan.delay) : text.onTime}</small>
          </dd>
        </div>
        <div>
          <dt>{text.exposed}</dt>
          <dd>{fmt.money(exposed(resolved, plan.delay))}</dd>
        </div>
        <div>
          <dt>{t.align.risk}</dt>
          <dd>
            {score.score}
            <small>{t.names.levels[score.level]}</small>
          </dd>
        </div>
      </dl>

      <div className="fields campaign-fields">
        <TextField label={text.name} value={campaign.name} onCommit={(name) => name && update({ name })} />
        <TextField
          label={text.line}
          value={t.names.lines[campaign.line] ?? campaign.line}
          list={`${id}lines`}
          onCommit={(line) => line && update({ line: lines.includes(line) ? line : keyOf(t.names.lines, line) })}
        />
        <datalist id={`${id}lines`}>
          {lines.map((line) => (
            <option key={line} value={t.names.lines[line] ?? line} />
          ))}
        </datalist>
        <label className="field">
          <span>{text.media}</span>
          <select value={campaign.media} onChange={(event) => update({ media: event.target.value as Media })}>
            {MEDIA.map((media) => (
              <option key={media} value={media}>
                {t.names.media[media]}
              </option>
            ))}
          </select>
        </label>
        <DateField
          label={text.starts}
          day0={day0}
          required
          value={campaign.start}
          onCommit={(start) => start !== undefined && update({ start })}
        />
        <DateField
          label={text.launch}
          day0={day0}
          required
          value={campaign.launch}
          onCommit={(launch) => launch !== undefined && update({ launch })}
        />
        <NumberField label={text.flight} value={campaign.flight} min={1} max={730} onCommit={(flight) => update({ flight })} />
        <NumberField label={text.booked} value={campaign.booked} onCommit={(booked) => update({ booked })} />
        <DateField
          label={text.aired}
          day0={day0}
          value={campaign.aired}
          max={today}
          onCommit={(aired) => {
            const { aired: _, ...rest } = campaign;
            const next = aired === undefined ? rest : { ...rest, aired };
            set({ ...own, campaigns: own.campaigns.map((other) => (other.id === campaign.id ? next : other)) });
          }}
        />
      </div>

      <h2>{text.tasks}</h2>
      <p className="small">{text.tasksText}</p>
      <p role="status" className="due">
        {taken && text.taken(taken)}
      </p>
      <datalist id={`${id}teams`}>
        {[...new Set([...Object.values(t.names.teams), ...campaign.tasks.map(({ team }) => t.names.teams[team] ?? team)])].map(
          (team) => (
            <option key={team} value={team} />
          ),
        )}
      </datalist>
      <ol className="tasks">
        {campaign.tasks.map((task, i) => {
          const name = t.names.tasks[task.id] ?? task.id;
          const slot = plan.slots[i];
          const state = slot?.state ?? "next";
          const others = campaign.tasks.filter((other) => other.id !== task.id && !reaches(campaign.tasks, other.id, task.id));
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: o nome é a identidade da tarefa e muda enquanto se edita
            <li key={i} className={slot?.critical && plan.delay > 0 && state !== "done" ? "critical" : undefined}>
              <TextField label={text.task} value={name} onCommit={(typed) => rename(task.id, typed)} />
              <TextField
                label={text.team}
                value={t.names.teams[task.team] ?? task.team}
                list={`${id}teams`}
                onCommit={(team) => team && setTask(task.id, { team: keyOf(t.names.teams, team) })}
              />
              <NumberField
                label={text.length}
                value={task.days}
                min={1}
                max={365}
                onCommit={(days) => setTask(task.id, { days, cut: undefined })}
              />
              <label className="field">
                <span>{text.status}</span>
                <select value={state} onChange={(event) => move(task, event.target.value)}>
                  {(["next", "doing", "done"] as const).map((item) => (
                    <option key={item} value={item}>
                      {text.states[item]}
                    </option>
                  ))}
                </select>
              </label>
              {task.started !== undefined && (
                <DateField
                  label={text.started}
                  day0={day0}
                  required
                  value={task.started}
                  max={task.finished ?? today}
                  onCommit={(started) => started !== undefined && setTask(task.id, { started })}
                />
              )}
              {state === "doing" && (
                <DateField
                  label={text.expected}
                  day0={day0}
                  required
                  value={slot?.forecast[1]}
                  min={today + 1}
                  onCommit={(due) => due !== undefined && setTask(task.id, { due })}
                />
              )}
              {task.finished !== undefined && (
                <DateField
                  label={text.finished}
                  day0={day0}
                  required
                  value={task.finished}
                  min={task.started ?? 0}
                  max={today}
                  onCommit={(finished) => finished !== undefined && setTask(task.id, { finished })}
                />
              )}
              <details className="after">
                <summary>
                  {text.after}:{" "}
                  <strong>{task.after.map((other) => t.names.tasks[other] ?? other).join(", ") || text.afterNone}</strong>
                </summary>
                {others.map((other) => (
                  <label key={other.id} className="check">
                    <input
                      type="checkbox"
                      checked={task.after.includes(other.id)}
                      onChange={(event) =>
                        setTask(task.id, {
                          after: event.target.checked
                            ? [...task.after, other.id]
                            : task.after.filter((item) => item !== other.id),
                        })
                      }
                    />
                    {t.names.tasks[other.id] ?? other.id}
                  </label>
                ))}
              </details>
              {campaign.tasks.length > 1 && (
                <button type="button" className="remove" aria-label={text.removeTask(name)} onClick={() => remove(task.id)}>
                  ×
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <p className="actions">
        <button type="button" className="line-button" onClick={add}>
          {text.addTask}
        </button>
        <SureButton sure={text.removeSure} onSure={onRemove}>
          {text.removeCampaign}
        </SureButton>
      </p>
    </div>
  );
}

/** O teste de atraso em cima do cronograma de quem usa. */
export function WhatIf({ campaign, today }: { campaign: Campaign; today: number }) {
  const { t } = useLanguage();
  const open = campaign.tasks.some((task) => task.finished === undefined);
  return (
    <section className="what-if">
      <div className="module">
        <h2>{t.own.whatIf}</h2>
        <p className="small">{open ? t.own.whatIfText : t.own.allDone}</p>
      </div>
      {open && <AlignSection key={campaign.id} campaign={campaign} today={today} heading={false} />}
    </section>
  );
}
