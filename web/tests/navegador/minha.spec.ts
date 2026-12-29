import { readFileSync } from "node:fs";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const file = (name: string, text: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
const open = async (page: Page) => {
  await page.goto("?lang=pt");
  await page.getByRole("link", { name: "Montar com os meus dados" }).click();
  await expect(page.getByRole("heading", { name: "Minha operação" })).toBeVisible();
};
const task = (page: Page, name: string) => page.locator(".tasks > li").filter({ has: page.locator(`input[value="${name}"]`) });
const figure = (page: Page, i: number) => page.locator(".result dd").nth(i);

test("montar a própria campanha, decidir e conferir o que foi entregue", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Montar a minha campanha" }).click();
  await page.getByLabel("Nome da campanha").fill("Dia das Mães");
  await page.getByLabel("Mídia comprada (R$)").fill("140000");
  await page.getByLabel("Verba para agir (R$)").fill("10000");
  await expect(figure(page, 0)).toContainText("a tempo da estreia");
  await expect(page.getByText("Nada esperando decisão")).toBeVisible();

  const legal = task(page, "Revisão jurídica");
  await legal.getByLabel("Dias").fill("12");
  await expect(figure(page, 0)).toContainText("3 dias depois da estreia");
  await expect(figure(page, 1)).toContainText("30.000");

  await page.getByRole("radio", { name: "Outra saída, minha" }).check();
  await page.getByLabel("O que vai ser feito").fill("Texto pré-aprovado");
  await page.getByLabel("Tarefa que encurta").selectOption({ label: "Revisão jurídica" });
  await page.getByLabel("Dias que promete recuperar").fill("3");
  await page.getByLabel("Custo (R$)").fill("500");
  await page.getByRole("button", { name: "Registrar decisão" }).click();
  await expect(figure(page, 0)).toContainText("a tempo da estreia");
  await expect(page.locator(".bar-top dd").nth(1)).toContainText("9.500");

  // Nada disso pode se perder ao recarregar.
  await page.reload();
  await expect(page.getByLabel("Nome da campanha")).toHaveValue("Dia das Mães");
  await task(page, "Revisão jurídica").getByLabel("Situação").selectOption("done");
  await expect(page.getByText(/Prometeu 3 dias, entregou/)).toBeVisible();
  await page.getByRole("button", { name: "Registrar o resultado" }).click();
  await page.getByRole("link", { name: "Livro" }).click();
  await expect(page.getByText("Decisão: texto pré-aprovado, R$ 500").first()).toBeVisible();
  await expect(page.locator(".book tbody tr")).toHaveCount(3);
});

test("a tarefa e o time aceitam qualquer nome, e nome repetido é recusado", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Montar a minha campanha" }).click();
  const name = page.locator(".tasks > li").nth(3).getByLabel("Tarefa");
  await name.fill("Compliance");
  await name.press("Tab");
  await expect(task(page, "Estoque nas lojas").locator("summary")).toContainText("Compliance");
  await page.locator(".tasks > li").nth(3).getByLabel("Time").fill("Diretoria");
  await page.keyboard.press("Tab");
  await expect(page.locator(".what-if")).toContainText("Compliance");
  await name.fill("Briefing");
  await name.press("Tab");
  await expect(page.getByText("Já existe uma tarefa chamada Briefing")).toBeVisible();
  await expect(name).toHaveValue("Compliance");
});

test("o modelo baixado importa de volta, e planilha errada diz a linha", async ({ page }) => {
  await open(page);
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar modelo de tarefas" }).click();
  const model = readFileSync(await (await saved).path(), "utf8");
  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles(file("tarefas.csv", model.replace(";tv;", ";rádio;")));
  await expect(page.getByText('Linha 2: o canal "rádio" não existe')).toBeVisible();
  await input.setInputFiles(file("tarefas.csv", model));
  await expect(page.getByText("1 campanha importada.")).toBeVisible();
  await expect(page.locator(".tasks > li")).toHaveCount(7);

  await page.getByRole("link", { name: /Reclamações/ }).click();
  const mentions = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar modelo de menções" }).click();
  const sheet = readFileSync(await (await mentions).path(), "utf8");
  await page.locator("main .own-bar input[type=file]").setInputFiles(file("mencoes.csv", sheet));
  await expect(page.getByText(/linhas de menções importadas/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Café gelado: índice acima do limite" })).toBeVisible();
});

test("o arquivo salvo reabre em outro navegador, e arquivo mexido é recusado", async ({ page, browser }) => {
  await open(page);
  await page.getByRole("button", { name: "Testar com um exemplo" }).click();
  await page.getByRole("button", { name: "Registrar decisão" }).click();
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar arquivo" }).click();
  const text = readFileSync(await (await saved).path(), "utf8");

  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto(new URL("?lang=pt#minha", page.url()).href);
  const input = other.locator('input[accept*="json"]');
  await input.setInputFiles(file("a.json", text.replace('"actor":"visitor"', '"actor":"team"')));
  await expect(other.getByText(/Este arquivo não abriu/)).toBeVisible();
  await input.setInputFiles(file("a.json", text));
  await expect(other.getByLabel("Empresa ou marca")).toHaveValue("Marca de exemplo");
  await other.getByRole("button", { name: "Apagar tudo" }).click();
  await other.getByRole("button", { name: "Apagar mesmo" }).click();
  await expect(other.getByRole("heading", { name: "Por onde começar" })).toBeVisible();
  await context.close();
});

test("nada do que se escreve sai do navegador", async ({ page }) => {
  await open(page);
  const sent: string[] = [];
  // O ícone da aba é um arquivo do próprio site.
  const own = (url: string) => url.startsWith("blob:") || url.endsWith("/marca.svg");
  page.on("request", (request) => own(request.url()) || sent.push(`${request.method()} ${request.url()}`));
  await page.getByRole("button", { name: "Testar com um exemplo" }).click();
  await page.getByRole("button", { name: "Registrar decisão" }).click();
  await page.getByRole("link", { name: /Reclamações/ }).click();
  await expect(page.locator(".board svg").first()).toBeVisible();
  expect(sent).toEqual([]);
  await page.locator("summary").first().click();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter(({ impact }) => impact === "serious" || impact === "critical").map(({ id }) => id)).toEqual([]);
});
