import { describe, it, expect } from "vitest";
import { crescitaConto, primoAnnoConto } from "./calc.js";

const PP = { id: "pp", saldo_iniziale: 420, data_saldo_iniziale: "2025-09-15" };
const tx = (data, importo, conto_id = "pp") => ({ id: data + importo, data, importo, conto_id });
const TX = [
  tx("2025-09-10", 999), // prima del saldo iniziale: non conta
  tx("2025-10-01", 1344.63),
  tx("2025-10-05", -300), // PAC
  tx("2025-11-01", 1344.63),
  tx("2025-11-20", -50),
  tx("2026-01-01", 1344.63),
  tx("2026-01-03", -300),
  tx("2026-02-01", 1344.63),
  tx("2026-02-02", -1, "altro"),
];
const TR = [
  { id: 1, data: "2025-10-02", importo: 900, da_conto_id: "pp", a_conto_id: "rv" },
  { id: 2, data: "2025-11-02", importo: 900, da_conto_id: "pp", a_conto_id: "rv" },
  { id: 3, data: "2026-01-02", importo: 900, da_conto_id: "pp", a_conto_id: "rv" },
  { id: 4, data: "2026-02-10", importo: 100, da_conto_id: "rv", a_conto_id: "pp" },
];
const OGGI = new Date(2026, 1, 20); // 20 febbraio 2026

describe("quanto è cresciuto un conto", () => {
  it("il primo anno è quello del saldo iniziale", () => {
    expect(primoAnnoConto(PP, TX, TR, OGGI)).toBe(2025);
    expect(primoAnnoConto({ id: "pp", saldo_iniziale: 0 }, TX, TR, OGGI)).toBe(2025);
    expect(primoAnnoConto({ id: "x" }, [], [], OGGI)).toBe(2026);
  });
  it("anno del saldo iniziale: parte da quel giorno", () => {
    const r = crescitaConto(PP, TX, TR, 2025, OGGI);
    expect(r.parteDa).toBe("2025-09-15");
    expect(r.partenza).toBe(420);
    expect(r.entrate).toBeCloseTo(2689.26);
    expect(r.uscite).toBe(350);
    expect(r.trasferimentiOut).toBe(1800);
    expect(r.netto).toBeCloseTo(539.26);
    expect(r.arrivo).toBeCloseTo(959.26);
    expect(r.mesi[7].primaDelSaldo).toBe(true); // agosto
    expect(r.mesi[8].conta).toBe(true); // settembre
    expect(r.mediaMensile).toBeCloseTo(539.26 / 4); // set–dic
  });
  it("anno in corso: parte dal saldo al 1° gennaio e si ferma a oggi", () => {
    const r = crescitaConto(PP, TX, TR, 2026, OGGI);
    expect(r.parteDa).toBe(null);
    expect(r.partenza).toBeCloseTo(959.26);
    expect(r.netto).toBeCloseTo(1344.63 - 300 - 900 + 1344.63 + 100);
    expect(r.trasferimentiIn).toBe(100);
    expect(r.mesi[2].futuro).toBe(true);
    expect(r.mediaMensile).toBeCloseTo(r.netto / 2);
    expect(r.arrivo).toBeCloseTo(r.partenza + r.netto);
    expect(r.inCorso).toBe(true);
  });
  it("prima del saldo iniziale o nel futuro: non disponibile", () => {
    expect(crescitaConto(PP, TX, TR, 2024, OGGI).disponibile).toBe(false);
    expect(crescitaConto(PP, TX, TR, 2027, OGGI).disponibile).toBe(false);
    expect(crescitaConto(PP, TX, TR, 2025, OGGI).disponibile).toBe(true);
  });
});
