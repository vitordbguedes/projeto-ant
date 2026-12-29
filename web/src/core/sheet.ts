import { order } from "./align.ts";
import type { MentionRow } from "./nest.ts";
import { dayOf, isoOf, type Own, type OwnCampaign, type OwnTask } from "./own.ts";
import { type Cause, MEDIA, type Media } from "./rules.ts";

/** As mesmas colunas que a API lê (api/ant/importer.py): a planilha que abre num lugar abre no outro. */
const CAUSE_COLUMNS: Readonly<Record<string, Cause>> = {
  preco: "price",
  atendimento: "service",
  qualidade: "quality",
  falta_de_produto: "availability",
  entrega: "delivery",
  app_e_site: "digital",
  mensagem: "message",
};
export const MENTION_COLUMNS = ["data", "linha", "canal", "total", "positivas", ...Object.keys(CAUSE_COLUMNS)];
export const TASK_COLUMNS = [
  ...["campanha", "midia", "linha", "inicio", "entrada_no_ar", "dias_no_ar", "verba"],
  ...["tarefa", "time", "duracao", "depende_de", "iniciada", "terminada", "faltam"],
];

/** O que está errado, sem texto: a tela escreve na língua de quem lê. */
export interface Problem {
  line?: number;
  kind:
    | "columns"
    | "empty"
    | "blank"
    | "date"
    | "old"
    | "count"
    | "zero"
    | "media"
    | "sum"
    | "again"
    | "finish"
    | "differs"
    | "chain";
  value: string;
}
export type Read<T> = { ok: true; rows: T[] } | { ok: false; problems: Problem[] };

class Bad extends Error {
  readonly kind: Problem["kind"];
  readonly value: string;
  constructor(kind: Problem["kind"], value = "") {
    super(kind);
    this.kind = kind;
    this.value = value;
  }
}

/** Planilha do Excel em português costuma vir em cp1252, e não em UTF-8. */
export function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Linhas de um CSV, com o número da linha no arquivo. Aceita aspas com quebra de linha dentro. */
export function cells(source: string): { line: number; values: string[] }[] {
  const text = source.replace(/^\uFEFF/, "");
  const comma = (text.split("\n", 1)[0] ?? "").includes(";") ? ";" : ",";
  const rows: { line: number; values: string[] }[] = [];
  let values: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let started = 1;
  const close = () => {
    values.push(cell.trim());
    if (values.some(Boolean)) rows.push({ line: started, values });
    values = [];
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const letter = text[i] ?? "";
    if (letter === "\n") line++;
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (text[i + 1] === '"') cell += text[i++];
      else quoted = false;
    } else if (letter === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (letter === comma) {
      values.push(cell.trim());
      cell = "";
    } else if (letter === "\n") {
      close();
      started = line;
    } else if (letter !== "\r") cell += letter;
  }
  close();
  return rows;
}

type Raw = (column: string) => string;

function rowsOf<T>(source: string, columns: readonly string[], build: (raw: Raw) => T): Read<{ line: number; value: T }> {
  const [head, ...body] = cells(source);
  const names = head?.values.map((name) => name.toLowerCase()) ?? [];
  const missing = columns.filter((column) => !names.includes(column));
  if (missing.length > 0) return { ok: false, problems: [{ kind: "columns", value: missing.join(", ") }] };
  if (body.length === 0) return { ok: false, problems: [{ kind: "empty", value: "" }] };
  const rows: { line: number; value: T }[] = [];
  const problems: Problem[] = [];
  for (const { line, values } of body) {
    try {
      rows.push({ line, value: build((column) => values[names.indexOf(column)] ?? "") });
    } catch (error) {
      if (!(error instanceof Bad)) throw error;
      problems.push({ line, kind: error.kind, value: error.value });
    }
  }
  return problems.length > 0 ? { ok: false, problems } : { ok: true, rows };
}

function toDay(text: string, day0: string): number {
  const brazilian = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const iso = brazilian ? `${brazilian[3]}-${brazilian[2]?.padStart(2, "0")}-${brazilian[1]?.padStart(2, "0")}` : text;
  // 31/02 vira 3 de março no JavaScript. Só vale a data que volta igual.
  const valid = /^\d{4}-\d\d-\d\d$/.test(iso) && !Number.isNaN(Date.parse(iso));
  if (!valid || isoOf(dayOf(iso, day0), day0) !== iso) throw new Bad("date", text);
  const day = dayOf(iso, day0);
  if (day < 0) throw new Bad("old", text);
  return day;
}
function toCount(text: string): number {
  if (!/^\d{1,9}$/.test(text)) throw new Bad("count", text);
  return Number(text);
}
function toPositive(text: string): number {
  const value = toCount(text);
  if (value === 0) throw new Bad("zero", text);
  return value;
}
function toName(text: string, column: string): string {
  if (!text) throw new Bad("blank", column);
  return text.slice(0, 80);
}

export function readMentions(source: string, day0: string): Read<MentionRow> {
  const seen = new Set<string>();
  const read = rowsOf(source, MENTION_COLUMNS, (raw): MentionRow => {
    const causes = Object.fromEntries(
      Object.entries(CAUSE_COLUMNS).map(([column, cause]) => [cause, toCount(raw(column) || "0")]),
    ) as Record<Cause, number>;
    const row: MentionRow = {
      day: toDay(raw("data"), day0),
      line: toName(raw("linha"), "linha"),
      channel: toName(raw("canal"), "canal"),
      total: toCount(raw("total")),
      positive: toCount(raw("positivas") || "0"),
      causes,
    };
    const counted = row.positive + Object.values(causes).reduce((total, value) => total + value, 0);
    if (counted > row.total) throw new Bad("sum", `${counted} > ${row.total}`);
    const key = JSON.stringify([row.day, row.line, row.channel]);
    if (seen.has(key)) throw new Bad("again", `${raw("data")}, ${row.line}, ${row.channel}`);
    seen.add(key);
    return row;
  });
  return read.ok ? { ok: true, rows: read.rows.map(({ value }) => value) } : read;
}

/** `media` traduz o que está escrito ("Mídia digital", "digital") para a chave das regras. */
export function readTasks(
  source: string,
  day0: string,
  today: number,
  media: (text: string) => Media | undefined = (text) => MEDIA.find((id) => id === text),
): Read<Omit<OwnCampaign, "id">> {
  const read = rowsOf(source, TASK_COLUMNS, (raw) => {
    const kind = media(raw("midia"));
    if (!kind) throw new Bad("media", raw("midia"));
    const optional = (column: string) => (raw(column) ? toDay(raw(column), day0) : undefined);
    const started = optional("iniciada");
    const finished = optional("terminada");
    if (finished !== undefined && (started === undefined || finished < started)) throw new Bad("finish", raw("tarefa"));
    const left = raw("faltam") ? toPositive(raw("faltam")) : undefined;
    const days = toPositive(raw("duracao"));
    const task: OwnTask = {
      id: toName(raw("tarefa"), "tarefa"),
      team: toName(raw("time"), "time"),
      days,
      after: raw("depende_de")
        .split("|")
        .map((part) => part.trim())
        .filter(Boolean),
      ...(started === undefined ? {} : { started }),
      ...(finished === undefined ? {} : { finished }),
      ...(left === undefined || finished !== undefined
        ? {}
        : started === undefined
          ? { cut: days - left }
          : { due: today + left }),
    };
    const campaign = {
      name: toName(raw("campanha"), "campanha"),
      media: kind,
      line: toName(raw("linha"), "linha"),
      start: toDay(raw("inicio"), day0),
      launch: toDay(raw("entrada_no_ar"), day0),
      flight: toPositive(raw("dias_no_ar")),
      booked: toCount(raw("verba")),
    };
    return { campaign, task };
  });
  if (!read.ok) return read;

  const campaigns: Omit<OwnCampaign, "id">[] = [];
  const problems: Problem[] = [];
  for (const { line, value } of read.rows) {
    const { campaign, task } = value;
    const known = campaigns.find(({ name }) => name === campaign.name);
    if (!known) {
      campaigns.push({ ...campaign, tasks: [task] });
      continue;
    }
    const { tasks, ...fields } = known;
    if (JSON.stringify(fields) !== JSON.stringify(campaign)) problems.push({ line, kind: "differs", value: campaign.name });
    else if (tasks.some(({ id }) => id === task.id)) problems.push({ line, kind: "again", value: task.id });
    else tasks.push(task);
  }
  if (problems.length === 0) {
    for (const { name, tasks } of campaigns) {
      try {
        order(tasks);
      } catch {
        problems.push({ kind: "chain", value: name });
      }
    }
  }
  return problems.length > 0 ? { ok: false, problems } : { ok: true, rows: campaigns };
}

/** Um campo de texto que começa com = + - @ vira fórmula no Excel. O apóstrofo impede. */
function field(value: string | number): string {
  const text = typeof value === "string" && /^[=+\-@]/.test(value) ? `'${value}` : String(value);
  return /[;"\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
const csv = (columns: readonly string[], rows: readonly (string | number)[][]) =>
  // O sinal no começo faz o Excel ler os acentos.
  `\uFEFF${[columns, ...rows].map((row) => row.map(field).join(";")).join("\r\n")}\r\n`;

export function writeTasks({ campaigns, day0 }: Pick<Own, "campaigns" | "day0">, today: number): string {
  const date = (day: number | undefined) => (day === undefined ? "" : isoOf(day, day0));
  return csv(
    TASK_COLUMNS,
    campaigns.flatMap((campaign) =>
      campaign.tasks.map((task) => {
        const end = task.due ?? (task.started === undefined ? undefined : task.started + task.days - (task.cut ?? 0));
        const left =
          task.finished !== undefined
            ? ""
            : end !== undefined
              ? Math.max(1, end - today)
              : task.cut
                ? Math.max(1, task.days - task.cut)
                : "";
        return [
          ...[campaign.name, campaign.media, campaign.line, date(campaign.start), date(campaign.launch)],
          ...[campaign.flight, campaign.booked, task.id, task.team, task.days, task.after.join("|")],
          ...[date(task.started), date(task.finished), left],
        ];
      }),
    ),
  );
}

export const writeMentions = ({ mentions, day0 }: Pick<Own, "mentions" | "day0">): string =>
  csv(
    MENTION_COLUMNS,
    mentions.map(({ day, line, channel, total, positive, causes }) => [
      ...[isoOf(day, day0), line, channel, total, positive],
      ...Object.values(CAUSE_COLUMNS).map((cause) => causes[cause] ?? 0),
    ]),
  );
