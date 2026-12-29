import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const LANGS = ["pt", "en", "es", "it", "fr"];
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
  "#minha/livro",
];
const WIDTHS = [1440, 768, 390, 320];

for (const lang of LANGS) {
  test(`${lang}: nenhuma tela dá erro, passa da largura ou falha em acessibilidade`, async ({ page }) => {
    test.setTimeout(300_000);
    const problems: string[] = [];
    page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
    page.on("pageerror", (error) => problems.push(String(error)));
    page.on("response", (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));

    for (const hash of PAGES) {
      await page.goto("about:blank");
      await page.goto(`?lang=${lang}${hash}`);
      // A primeira tela de "minha" é a vazia. As outras três usam o exemplo, que fica salvo no navegador.
      if (hash === "#minha/campanha") await page.locator(".start li button").last().click();
      await expect(page.locator("h1")).toBeAttached();
      // Uma decisão registrada enche o livro, que é a última tela.
      if (hash === "#minha/queixas") await page.locator(".decide .solid").click();
      expect(await page.evaluate(() => document.documentElement.lang)).toMatch(new RegExp(`^${lang}`));
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        // O gráfico se redesenha um quadro depois da mudança de largura.
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), {
            message: `${hash || "inicio"} em ${width}px`,
            // Sem placa de vídeo, a cena 3D segura o redesenho por alguns segundos.
            timeout: 20_000,
          })
          .toBeLessThanOrEqual(0);
        if (width === 1440 || width === 390) {
          const { violations } = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .analyze();
          expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target}`)).toEqual([]);
        }
      }
    }
    expect(problems).toEqual([]);
  });
}
