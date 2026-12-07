import { expect, test } from "@playwright/test";

test("o build executa os fluxos principais sem pedir rede externa", async ({ context, page, baseURL }) => {
  const external = [];
  const origin = new URL(baseURL).origin;
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (["http:", "https:"].includes(url.protocol) && url.origin !== origin) external.push(url.href);
  });
  await context.route("**/*", (route) => (
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
  ));
  await page.goto("/");
  const row = page.locator("li[data-ordered-row]").filter({ hasText: "Internet residencial" });
  await row.getByRole("button", { name: /^Pendente.*mudar para Pago/ }).click();
  await expect(row.getByRole("button", { name: /^Pago: mudar para Pendente/ })).toBeVisible();
  await page.getByRole("button", { name: "Evolução mensal" }).click();
  await expect(page.getByRole("heading", { name: "Evolução mensal" })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar CSV" }).click();
  expect((await download).suggestedFilename()).toBe("lancamentos-ficticios.csv");
  await page.getByRole("button", { name: "Reiniciar demonstração" }).click();
  await page.getByRole("button", { name: "Reiniciar", exact: true }).click();
  await expect(row.getByRole("button", { name: /^Pendente.*mudar para Pago/ })).toBeVisible();
  expect(external).toEqual([]);
});

for (const width of [360, 412]) {
  test(`o seletor mensal fica legível e funcional em ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 915 });
    await page.goto("/");
    const selector = page.getByLabel("Mês de pagamento");
    await expect(selector).toHaveValue("2026-12");
    expect(await selector.evaluate((select) => {
      const style = getComputedStyle(select);
      const canvas = document.createElement("canvas").getContext("2d");
      canvas.font = style.font;
      const text = canvas.measureText(select.selectedOptions[0].text).width;
      return select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - text;
    })).toBeGreaterThan(24); // Reserva espaço para a seta do controle nativo.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.getByRole("button", { name: "Mês anterior", exact: true }).click();
    await expect(selector).toHaveValue("2026-11");
    await page.getByRole("button", { name: "Próximo mês", exact: true }).click();
    await expect(selector).toHaveValue("2026-12");
    await selector.selectOption("2026-10");
    await expect(page.getByRole("heading", { name: /outubro de 2026/i })).toBeVisible();
  });
}
