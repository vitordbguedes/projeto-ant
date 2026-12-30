import { expect, type Page, test } from "@playwright/test";

/** Todas as páginas, no tamanho, no toque e no motor de cada aparelho de `playwright.config.ts`. */
const PAGES = [
  "",
  "#operacao/sala",
  "#operacao/align",
  "#operacao/nest",
  "#operacao/trust",
  "#operacao/livro",
  "#minha",
  "#minha/campanha",
  "#minha/queixas",
];

const go = async (page: Page, hash: string) => {
  await page.goto("about:blank");
  await page.goto(`?lang=pt${hash}`);
  await expect(page.locator("h1").first()).toBeAttached();
};

/** O que sobra para fora da tela, o que é difícil de tocar e o campo que faz o iPhone dar zoom sozinho. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > width)
      found.push(`página mais larga que a tela: ${document.documentElement.scrollWidth}`);
    const touch = matchMedia("(pointer: coarse)").matches;
    for (const item of document.querySelectorAll<HTMLElement>("a, button, select, input, textarea, summary")) {
      const box = item.getBoundingClientRect();
      if (!box.width || !box.height || item.closest(".skip, [hidden]") || item.matches('[type="file"]')) continue;
      const name = `${item.tagName} ${(item.textContent || item.getAttribute("aria-label") || "").trim().slice(0, 30)}`;
      if (box.right > width + 1 || box.left < -1) found.push(`fora da tela: ${name}`);
      if (!touch) continue;
      if (item.matches("select, textarea, input") && Number.parseFloat(getComputedStyle(item).fontSize) < 16)
        found.push(`dá zoom: ${name}`);
      const target = item.matches('[type="radio"], [type="checkbox"]') ? (item.closest("label") ?? item) : item;
      if (target.getBoundingClientRect().height < 32) found.push(`baixo para o dedo: ${name}`);
    }
    return found;
  });

test("nada sobra, nada fica pequeno para o dedo e nenhum campo dá zoom, nas duas posições", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const size = page.viewportSize() ?? { width: 390, height: 664 };
  await go(page, "#minha");
  await page.getByRole("button", { name: "Testar com um exemplo" }).click();
  for (const viewport of [size, { width: size.height, height: size.width }]) {
    await page.setViewportSize(viewport);
    for (const hash of PAGES) {
      await go(page, hash);
      expect(await problems(page), `${hash || "início"} em ${viewport.width}×${viewport.height}`).toEqual([]);
    }
  }
  expect(errors).toEqual([]);
});

test("virar o aparelho no meio da operação não perde a decisão nem o que foi escrito", async ({ page }) => {
  const size = page.viewportSize() ?? { width: 390, height: 664 };
  await go(page, "");
  await page.getByRole("button", { name: /Revisar com urgência/ }).click();
  await page.setViewportSize({ width: size.height, height: size.width });
  await expect(page.getByText("A decisão recuperou 3 dias, como prometido.")).toBeVisible();
  const chart = page.locator(".board svg").first();
  await expect.poll(async () => ((await chart.boundingBox())?.width ?? 9999) <= size.height).toBe(true);

  await go(page, "#minha");
  await page.getByRole("button", { name: "Montar a minha campanha" }).click();
  await page.getByLabel("Nome da campanha").fill("Dia das Mães");
  await page.setViewportSize(size);
  await expect(page.getByLabel("Nome da campanha")).toHaveValue("Dia das Mães");
  // O gráfico é redesenhado no quadro seguinte à rotação.
  await expect.poll(() => problems(page)).toEqual([]);
});

test("tocar no quadro mostra o dia, e ele continua aberto depois que o dedo sai", async ({ page, hasTouch }) => {
  test.skip(!hasTouch, "só com toque");
  await go(page, "#operacao/sala");
  const chart = page.locator(".board svg").first();
  await chart.scrollIntoViewIfNeeded();
  const before = await page.locator(".board").first().innerHTML();
  const box = await chart.boundingBox();
  if (!box) throw new Error("quadro sem tamanho");
  await chart.tap({ position: { x: box.width * 0.4, y: box.height * 0.55 } });
  await expect.poll(async () => (await page.locator(".board").first().innerHTML()) !== before).toBe(true);
});

test("deitado, a cena e a decisão ficam lado a lado", async ({ page }) => {
  await page.setViewportSize({ width: 750, height: 342 });
  await go(page, "");
  const scene = await page.locator(".stage").boundingBox();
  const side = await page.locator(".hero .side").boundingBox();
  expect(side?.x).toBeGreaterThanOrEqual((scene?.x ?? 0) + (scene?.width ?? 0));
});

test("nenhuma largura entre o celular pequeno e o tablet deixa algo de fora, nas línguas mais longas", async ({ page }) => {
  // Cada largura redesenha a cena 3D, e a máquina dos testes não tem placa de vídeo.
  test.setTimeout(150_000);
  for (const lang of ["pt", "fr", "es"]) {
    for (const hash of ["", "#operacao/sala", "#minha"]) {
      await page.goto("about:blank");
      await page.goto(`?lang=${lang}${hash}`);
      await expect(page.locator("h1").first()).toBeAttached();
      for (let width = 320; width <= 1000; width += 40) {
        await page.setViewportSize({ width, height: 700 });
        await expect.poll(() => problems(page), { message: `${lang} ${hash} em ${width}` }).toEqual([]);
      }
    }
  }
});
