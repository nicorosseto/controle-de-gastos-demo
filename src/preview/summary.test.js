import { describe, it, expect } from "vitest";
import { fixtures, PERIOD, shiftMonth, loadPreview } from "./fixtures.js";
import { summarize } from "./summary.js";
describe("Resumo fictício da prévia", () => {
  it("reproduz todos os números do cenário RF05 em centavos", () => {
    expect(summarize(fixtures, PERIOD)).toMatchObject({
      salary: 300000,
      reserve: 40000,
      pending: 75000,
      realized: 190000,
      realizedReserve: 220000,
      without: 115000,
      withReserve: 155000,
    });
  });
  it("representa falta com valor negativo nos dois cenários", async () => {
    expect(summarize(await loadPreview("falta"), PERIOD)).toMatchObject({
      without: -85000,
      withReserve: -45000,
    });
  });
  it("pagamento muda realizado e a pagar sem alterar projeção", () => {
    const items = fixtures.map((item) =>
      item.id === "5" ? { ...item, status: "Pago" } : item,
    );
    const before = summarize(fixtures, PERIOD),
      after = summarize(items, PERIOD);
    expect(after.pending).toBe(before.pending - 70000);
    expect(after.realized).toBe(before.realized - 70000);
    expect(after.withReserve).toBe(before.withReserve);
  });
  it("não acumula outro mês nem itens informativos, excluídos ou sem valor", () => {
    expect(summarize(fixtures, "2026-12").expenses).toBe(0);
    const extra = [
      { ...fixtures[4], include: false },
      { ...fixtures[4], deleted: true },
      { ...fixtures[4], cents: null },
    ];
    expect(summarize([...fixtures, ...extra], PERIOD)).toEqual(
      summarize(fixtures, PERIOD),
    );
  });
  it("navega entre anos", () => {
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
});
