import { describe, it, expect } from "vitest";
import { saldoConto, saldiConti, totaleConti, disponibileSpendibile, movimentiConto, validaTrasferimento, validaSaldoIniziale } from "./calc.js";

const PP = { id: "pp", nome: "PostePay", saldo_iniziale: "1850.00", data_saldo_iniziale: "2026-12-01", spendibile: true };
const RV = { id: "rv", nome: "Revolut", saldo_iniziale: 120, data_saldo_iniziale: "2026-12-01", spendibile: true };
const PK = { id: "pk", nome: "Revolut Pocket", saldo_iniziale: 500, data_saldo_iniziale: "2026-12-01", spendibile: false };

const tx = [
  { id: "a", data: "2026-12-10", conto_id: "pp", importo: 1320 },
  { id: "b", data: "2026-12-12", conto_id: "pp", importo: "-45.10" },
  { id: "c", data: "2026-12-11", conto_id: "rv", importo: -24.5 },
  { id: "old", data: "2026-11-20", conto_id: "pp", importo: -999 }, // prima del saldo iniziale: già compresa
];
const tr = [
  { id: "t1", data: "2026-12-11", da_conto_id: "pp", a_conto_id: "rv", importo: "300.00" },
  { id: "t2", data: "2026-12-31", da_conto_id: "rv", a_conto_id: "pk", importo: 200 },
  { id: "t0", data: "2026-11-30", da_conto_id: "pp", a_conto_id: "rv", importo: 50 }, // prima: ignorato
];

describe("saldoConto", () => {
  it("saldo iniziale + transazioni ± trasferimenti, dalla data del saldo iniziale", () => {
    expect(saldoConto(PP, tx, tr)).toBeCloseTo(1850 + 1320 - 45.1 - 300);
    expect(saldoConto(RV, tx, tr)).toBeCloseTo(120 - 24.5 + 300 - 200);
    expect(saldoConto(PK, tx, tr)).toBeCloseTo(700);
  });

  it("senza data del saldo iniziale conta tutti i movimenti", () => {
    expect(saldoConto({ id: "pp", saldo_iniziale: 0 }, tx, [])).toBeCloseTo(1320 - 45.1 - 999);
  });

  it("senza saldo iniziale né movimenti vale zero", () => {
    expect(saldoConto({ id: "x" })).toBe(0);
  });

  it("i trasferimenti non cambiano il totale dei conti", () => {
    const senza = totaleConti(saldiConti([PP, RV, PK], tx, []));
    const con = totaleConti(saldiConti([PP, RV, PK], tx, tr.filter((t) => t.id !== "t0")));
    expect(con).toBeCloseTo(senza);
  });
});

describe("disponibileSpendibile", () => {
  it("esclude i conti non spendibili (es. il pocket)", () => {
    const saldi = saldiConti([PP, RV, PK], tx, tr);
    expect(disponibileSpendibile(saldi)).toBeCloseTo(totaleConti(saldi) - 700);
  });

  it("un conto senza il campo spendibile conta come spendibile", () => {
    expect(disponibileSpendibile([{ saldo: 10 }, { saldo: 5, spendibile: false }])).toBe(10);
  });
});

describe("movimentiConto", () => {
  it("elenca transazioni e trasferimenti del conto, dal più recente, con l'effetto sul conto", () => {
    const { movimenti } = movimentiConto(RV, tx, tr);
    expect(movimenti.map((m) => [m.id, m.effetto])).toEqual([["t2", -200], ["c", -24.5], ["t1", 300]]);
  });

  it("riepiloga entrate, uscite e trasferimenti", () => {
    expect(movimentiConto(PP, tx, tr).riepilogo).toEqual({ entrate: 1320, uscite: 45.1, trasferimentiIn: 0, trasferimentiOut: 300 });
  });
});

describe("validaTrasferimento", () => {
  const ok = { data: "2026-12-18", da_conto_id: "pp", a_conto_id: "rv", importo: "200" };
  it("nessun errore con dati validi", () => expect(validaTrasferimento(ok)).toEqual({}));
  it("i due conti devono essere diversi", () => expect(validaTrasferimento({ ...ok, a_conto_id: "pp" }).a_conto_id).toBeDefined());
  it("importo maggiore di zero", () => {
    expect(validaTrasferimento({ ...ok, importo: "0" }).importo).toBeDefined();
    expect(validaTrasferimento({ ...ok, importo: "" }).importo).toBeDefined();
  });
  it("servono data e conti", () => {
    const e = validaTrasferimento({ importo: "5" });
    expect(e.data && e.da_conto_id && e.a_conto_id).toBeTruthy();
  });
});

describe("validaSaldoIniziale", () => {
  it("un saldo diverso da zero vuole una data", () => {
    expect(validaSaldoIniziale({ saldo_iniziale: "100", data_saldo_iniziale: "" }).data_saldo_iniziale).toBeDefined();
    expect(validaSaldoIniziale({ saldo_iniziale: "100", data_saldo_iniziale: "2026-12-18" })).toEqual({});
  });
  it("zero o vuoto va bene anche senza data", () => {
    expect(validaSaldoIniziale({ saldo_iniziale: "0" })).toEqual({});
    expect(validaSaldoIniziale({ saldo_iniziale: "" })).toEqual({});
  });
  it("rifiuta un valore che non è un numero", () => {
    expect(validaSaldoIniziale({ saldo_iniziale: "abc", data_saldo_iniziale: "2026-12-18" }).saldo_iniziale).toBeDefined();
  });
});
