import { describe, it, expect } from "vitest";
import { csvMovimenti, conSaldiConti, accumulatoObiettivo, totaleObiettivi, tappePatrimonio, aVersamenti, validaObiettivo, progressoObiettivo, conPatrimonio } from "./calc.js";

describe("csvMovimenti", () => {
  const conti = [{ id: "pp", nome: "PostePay" }, { id: "pk", nome: "Revolut Pocket" }];
  const tx = [{ data: "2026-12-10", conto_id: "pp", descrizione: 'Spesa "Conad"; via Roma', importo: -45.1, categorie: { sottocategoria: "🛒 Spesa Alimentare", macrocategoria: "Desiderio" } }];
  const tr = [{ data: "2026-12-31", da_conto_id: "pp", a_conto_id: "pk", importo: "200.00", nota: "Avanzo" }];
  const csv = csvMovimenti(tx, tr, conti).split("\r\n");

  it("ha l'intestazione e una riga per movimento, dal più recente", () => {
    expect(csv[0]).toBe("Data;Tipo;Conto;Verso conto;Descrizione;Categoria;Macrocategoria;Importo");
    expect(csv).toHaveLength(3);
    expect(csv[1]).toBe("2026-12-31;Trasferimento;PostePay;Revolut Pocket;Avanzo;;;200,00");
  });

  it("usa la virgola decimale e mette tra virgolette i testi con ; o \"", () => {
    expect(csv[2]).toBe('2026-12-10;Transazione;PostePay;;"Spesa ""Conad""; via Roma";🛒 Spesa Alimentare;Desiderio;-45,10');
  });
});

describe("obiettivi che seguono il saldo di un conto", () => {
  const saldi = [{ id: "pk", saldo: 850 }, { id: "pp", saldo: 20650 }];
  const ob = [
    { id: 1, target: 6000, stato: "Attivo", misura: "conto", conto_id: "pk", storico: [] },
    { id: 2, target: 60000, stato: "Attivo", misura: "versamenti", storico: [{ importo: -600 }] },
    { id: 3, target: 50000, stato: "Attivo", misura: "patrimonio", storico: [] },
  ];

  it("vale quanto il saldo del conto scelto", () => {
    const [c] = conSaldiConti(ob, saldi);
    expect(accumulatoObiettivo(c)).toBe(850);
    expect(progressoObiettivo(c)).toBeCloseTo(14.17, 1);
  });

  it("un conto eliminato o non trovato vale zero", () => {
    expect(accumulatoObiettivo(conSaldiConti([{ ...ob[0], conto_id: "x" }], saldi)[0])).toBe(0);
  });

  it("non si somma al patrimonio: i soldi sono già nel conto", () => {
    expect(totaleObiettivi(conSaldiConti(ob, saldi))).toBe(600);
  });

  it("aVersamenti riconosce gli obiettivi classici (anche senza misura)", () => {
    expect(ob.filter(aVersamenti).map((o) => o.id)).toEqual([2]);
    expect(aVersamenti({})).toBe(true);
  });

  it("validaObiettivo: serve il conto quando si misura con un conto", () => {
    expect(validaObiettivo({ nome: "Risparmio 2027", target: "6000", misura: "conto" }).conto_id).toBeDefined();
    expect(validaObiettivo({ nome: "Risparmio 2027", target: "6000", misura: "conto", conto_id: "pk" })).toEqual({});
  });
});

describe("tappePatrimonio", () => {
  const t = [
    { id: "b", misura: "patrimonio", target: 100000 },
    { id: "a", misura: "patrimonio", target: "50000" },
    { id: "v", misura: "versamenti", target: 10 },
  ];
  it("ordina le tappe e trova la prossima con quanto manca", () => {
    const r = tappePatrimonio(conPatrimonio(t, 22100), 22100);
    expect(r.tappe.map((x) => x.id)).toEqual(["a", "b"]);
    expect(r.prossima.id).toBe("a");
    expect(r.mancante).toBe(27900);
  });
  it("tutte raggiunte: nessuna prossima", () => {
    expect(tappePatrimonio(t, 200000).prossima).toBeNull();
  });
});
