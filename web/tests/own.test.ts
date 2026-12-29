import { describe, expect, it } from "vitest";
import { schedule } from "../src/core/align.ts";
import { verify } from "../src/core/ledger.ts";
import {
  addCampaigns,
  addMentions,
  blank,
  dayOf,
  decide,
  isoOf,
  measure,
  type Own,
  parse,
  reaches,
  read,
  renameTask,
} from "../src/core/own.ts";
import { cells, readMentions, readTasks, writeMentions, writeTasks } from "../src/core/sheet.ts";
import { example, template } from "../src/own/example.ts";

const DATE = "2027-03-10";
const own = example(DATE, "Exemplo", "Lançamento");
const today = dayOf(DATE, own.day0);

function real<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("faltou o que o teste esperava encontrar");
  return value;
}

/** Muda uma tarefa da primeira campanha, como a tela faz. */
const edit = (from: Own, id: string, change: object): Own => ({
  ...from,
  campaigns: from.campaigns.map((campaign) => ({
    ...campaign,
    tasks: campaign.tasks.map((task) => (task.id === id ? { ...task, ...change } : task)),
  })),
});

describe("operação com os dados de quem usa", () => {
  it("o exemplo abre com um atraso e um alerta esperando decisão", () => {
    const { pending, snapshot } = read(own, today);
    expect(pending.map(({ module }) => module)).toEqual(["align", "nest"]);
    expect(snapshot.origin).toBe("imported");
    expect(pending[0]).toMatchObject({ task: "legal", delay: 4 });
  });

  it("a data prevista continua certa no dia seguinte, sem ninguém editar", () => {
    const end = (day: number) => schedule(real(read(own, day).snapshot.campaigns[0]), day).end;
    expect(end(today + 1)).toBe(end(today));
    // Passou da previsão e ninguém terminou: o fim anda junto com o dia.
    expect(end(today + 6)).toBe(end(today) + 3);
  });

  it("a decisão encurta o cronograma, vai para o livro e é conferida com o que aconteceu", () => {
    const item = real(read(own, today).pending[0]);
    const choice = {
      option: "Reunião de uma hora com o jurídico",
      source: "schedule",
      cost: 1000,
      estimate: 3,
      target: "legal",
    } as const;
    const after = decide(own, item, choice, today);
    const next = read(after, today);
    expect(next.snapshot.contingency.left).toBe(59_000);
    expect(next.pending.some(({ module }) => module === "align")).toBe(false);
    expect(schedule(real(next.snapshot.campaigns[0]), today).delay).toBe(1);
    expect(next.due).toEqual([]);

    const done = edit(after, "legal", { finished: today + 2 });
    const [due] = read(done, today + 2).due;
    expect(due?.result).toMatchObject({ expected: 8, observed: 6, effect: 2, hit: false });
    const closed = measure(done, real(due).item.id, real(due).result, today + 2);
    expect(closed.ledger.map(({ kind }) => kind)).toEqual(["opened", "decided", "measured"]);
    expect(verify(closed.ledger)).toEqual({ ok: true });
    expect(measure(closed, real(due).item.id, real(due).result, today + 2)).toBe(closed);
  });

  it("não agir também é registrado e não mexe no cronograma", () => {
    const after = decide(own, real(read(own, today).pending[0]), null, today);
    expect(after.campaigns).toEqual(own.campaigns);
    expect(after.ledger.at(-1)?.data["option"]).toBe("none");
  });

  it("decidir de novo no mesmo dia, depois de medir, não apaga a decisão anterior", () => {
    const item = real(read(own, today).pending[0]);
    const once = decide(own, item, { option: "a", source: "desk", cost: 0, estimate: 1, target: "legal" }, today);
    const done = edit(once, "legal", { finished: today, due: undefined });
    const late = edit(measure(done, item.id, real(read(done, today).due[0]).result, today), "stock", { days: 20 });
    const second = real(read(late, today).pending.find(({ module }) => module === "align"));
    expect(second.id).not.toBe(item.id);
    expect(decide(late, second, null, today).cases).toHaveLength(2);
  });

  it("a queixa é conferida com sete dias novos de planilha, e não antes", () => {
    const item = read(own, today).pending[1];
    if (!item) throw new Error("o exemplo perdeu o alerta");
    const after = decide(own, item, { option: "stock_notice", source: "listening", cost: 0, estimate: 5 }, today);
    const more = (days: number) =>
      addMentions(
        after,
        Array.from({ length: days }, (_, i) => ({
          ...{ day: today + i, line: item.line, channel: "x", total: 200, positive: 50 },
          causes: { price: 20 },
        })),
      );
    expect(read(more(6), today + 20).due).toEqual([]);
    const [due] = read(more(7), today + 20).due;
    expect(due?.result).toMatchObject({ observed: 10, hit: true });
  });

  it("trocar o nome de uma tarefa leva junto dependências e decisões", () => {
    const decided = decide(
      own,
      real(read(own, today).pending[0]),
      { option: "a", source: "desk", cost: 0, estimate: 1, target: "legal" },
      today,
    );
    const next = renameTask(decided, "c1", "legal", "Compliance");
    expect(next.campaigns[0]?.tasks.find(({ id }) => id === "stock")?.after).toEqual(["Compliance"]);
    expect(read(edit(next, "Compliance", { finished: today + 1 }), today + 1).due).toHaveLength(1);
  });

  it("não deixa uma tarefa depender dela mesma por tabela", () => {
    const { tasks } = real(own.campaigns[0]);
    expect(reaches(tasks, "stock", "brief")).toBe(true);
    expect(reaches(tasks, "brief", "stock")).toBe(false);
  });

  it("só reabre arquivo inteiro e com o livro intacto", () => {
    const saved = decide(own, real(read(own, today).pending[0]), null, today);
    expect(parse(JSON.stringify(saved))).toEqual(saved);
    expect(parse(JSON.stringify(saved).replace('"option":"none","source"', '"option":"outra","source"'))).toBeUndefined();
    expect(parse(JSON.stringify({ ...saved, campaigns: [{ id: "c1" }] }))).toBeUndefined();
    expect(parse("{")).toBeUndefined();
    expect(parse("null")).toBeUndefined();
  });
});

describe("planilhas", () => {
  it("o que sai em CSV volta igual", () => {
    const tasks = readTasks(writeTasks(own, today), own.day0, today);
    expect(tasks.ok && addCampaigns(blank(DATE), tasks.rows).campaigns).toEqual(own.campaigns);
    const mentions = readMentions(writeMentions(own), own.day0);
    expect(mentions.ok && mentions.rows.length).toBe(own.mentions.length);
    expect(mentions.ok && read(addMentions(blank(DATE), mentions.rows), today).pending[0]?.line).toBe("iced");
  });

  it("aceita data brasileira, vírgula, aspas e linha em branco", () => {
    expect(cells('a,b\r\n"x, y","diz ""oi"""\n\n1,2')).toEqual([
      { line: 1, values: ["a", "b"] },
      { line: 2, values: ["x, y", 'diz "oi"'] },
      { line: 4, values: ["1", "2"] },
    ]);
    const head = "data,linha,canal,total,positivas,preco,atendimento,qualidade,falta_de_produto,entrega,app_e_site,mensagem";
    const result = readMentions(`${head}\n01/03/2027,Loja,X,100,,1,0,0,0,0,0,0`, own.day0);
    expect(result.ok && isoOf(real(result.rows[0]).day, own.day0)).toBe("2027-03-01");
  });

  it("diz a linha e o motivo de cada erro, e não importa pela metade", () => {
    const head = "data;linha;canal;total;positivas;preco;atendimento;qualidade;falta_de_produto;entrega;app_e_site;mensagem";
    const result = readMentions(
      [
        head,
        "31/02/2027;A;X;9;0;0;0;0;0;0;0;0",
        "2027-03-01;A;X;5;3;3;0;0;0;0;0;0",
        "2027-03-01;;X;5;;;;;;;;",
        "2020-01-01;A;X;5;;;;;;;;",
      ].join("\n"),
      own.day0,
    );
    expect(!result.ok && result.problems.map(({ line, kind }) => [line, kind])).toEqual([
      [2, "date"],
      [3, "sum"],
      [4, "blank"],
      [5, "old"],
    ]);
    expect(readMentions("a;b\n1;2", own.day0)).toMatchObject({ ok: false, problems: [{ kind: "columns" }] });
  });

  it("recusa tarefa em círculo e campanha com dados diferentes", () => {
    const sheet = writeTasks(own, today);
    const circle = readTasks(sheet.replace(";brief;marketing;3;;", ";brief;marketing;3;stock;"), own.day0, today);
    expect(!circle.ok && circle.problems[0]?.kind).toBe("chain");
    const differs = readTasks(sheet.replace("200000", "1"), own.day0, today);
    expect(!differs.ok && differs.problems[0]?.kind).toBe("differs");
  });

  it("a mesma campanha importada de novo é atualizada, e não repetida", () => {
    const rows = [{ ...template(today, "Lançamento", "app"), booked: 7 }];
    const next = addCampaigns(own, rows);
    expect(next.campaigns).toHaveLength(1);
    expect(next.campaigns[0]).toMatchObject({ id: "c1", booked: 7 });
  });
});
