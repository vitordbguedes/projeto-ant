import { expect, test } from "@playwright/test";

test("decidir na primeira página leva à medição e à operação completa", async ({ page }) => {
  await page.goto("?lang=pt");
  await page.getByRole("button", { name: /Revisar com urgência/ }).click();
  await expect(page.getByText("A decisão recuperou 3 dias, como prometido.")).toBeVisible();
  await expect(page.getByText(/seriam 7 dias acima do limite/)).toBeVisible();
  await page.getByRole("link", { name: "Abrir a operação completa" }).click();
  await expect(page).toHaveURL(/#operacao\/sala\?empresa=cafe-serra&dia=199&decisoes=/);
});

test("trocar de língua não perde o que já foi decidido", async ({ page }) => {
  await page.goto("?lang=pt");
  await page.getByRole("button", { name: /Revisar com urgência/ }).click();
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.getByText("The decision recovered 3 days, as promised.")).toBeVisible();
  await expect(page).toHaveURL(/lang=en/);
});

test("o link reabre a mesma operação, com as mesmas decisões", async ({ page, context }) => {
  await page.goto("?lang=pt#operacao/sala");
  const options = page.locator(".side .case .options button");
  for (let i = 0; i < 6; i++) {
    if (await options.count()) await options.first().click();
    else await page.getByRole("button", { name: "Até o próximo caso" }).click();
  }
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.locator(".desk")).toHaveText((await page.locator(".desk").textContent()) ?? "");
});

test("link estragado abre a operação do começo, sem erro", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  for (const hash of [
    "#operacao/sala?empresa=x&dia=99999&decisoes=a~b~c",
    "#operacao/zzz?dia=-5",
    "#operacao?empresa=%E0%A4%A",
  ]) {
    await page.goto("about:blank");
    await page.goto(`?lang=pt${hash}`);
    await expect(page.locator(".bar-top")).toBeVisible();
  }
  expect(problems).toEqual([]);
});

test("mudar um registro do livro quebra a sequência de hashes", async ({ page }) => {
  await page.goto("?lang=pt");
  await expect(page.getByText(/registros conferidos, nenhum alterado/)).toBeVisible();
  await page.getByRole("button", { name: /Mudar o custo no registro/ }).click();
  await expect(page.locator(".verdict.bad")).toBeVisible();
});

test("a cena 3D aparece e pode ser pausada", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("?lang=pt");
  // Máquina sem placa de vídeo pode não dar WebGL ao Firefox. A página tem de seguir inteira sem a cena.
  if (!(await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2")))) {
    await expect(page.locator(".stage")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Revisar com urgência/ })).toBeVisible();
    test.skip(true, "este navegador não tem WebGL");
  }
  await expect(page.locator('.stage[data-ready="true"]')).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Pausar" }).click();
  await expect(page.getByRole("button", { name: "Animar" })).toBeVisible();
});

test("sem WebGL a página continua inteira", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : Reflect.apply(original, this, [kind, ...rest]);
    } as typeof original;
  });
  await page.goto("?lang=pt");
  await expect(page.locator(".stage")).toHaveCount(0, { timeout: 20_000 });
  await page.getByRole("button", { name: /Revisar com urgência/ }).click();
  await expect(page.getByText("A decisão recuperou 3 dias, como prometido.")).toBeVisible({ timeout: 15_000 });
});
