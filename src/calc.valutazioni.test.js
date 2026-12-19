import { describe, it, expect } from "vitest";
import { valutazioniPerChiavi, VALUTAZIONI, eSpesaDesiderio, valutazioneDaSalvare, riepilogoValutazioni, valutazioniPerMese, chiaviAnno, anniDisponibili, serieAnno } from "./calc.js";

const des = (data, importo, valutazione, sottocategoria = "🍕 Ristoranti & Bar") => ({ data, importo, valutazione, categorie: { macrocategoria: "Desiderio", sottocategoria } });
const TX = [
  des("2026-12-18", -286, "programmata", "🛫 Voli Vacanza"),
  des("2026-12-16", -32.5, "ponderata"),
  des("2026-12-14", -59.9, "impulsiva", "💻 Informatica & Tech"),
  des("2026-12-12", -24.99, null, "🎮 Gaming & Svago"),
  des("2026-12-09", -39, "rimpianta", "👔 Abbigliamento"),
  des("2026-11-20", -20, "impulsiva"),
  { data: "2026-12-01", importo: 1320, categorie: { macrocategoria: "Entrate" } },
  { data: "2026-12-02", importo: -60, valutazione: "impulsiva", categorie: { macrocategoria: "Bisogno" } },
  { data: "2025-05-10", importo: -15, categorie: { macrocategoria: "Desiderio" } },
];

describe("valutazione delle spese", () => {
  it("quattro giudizi", () => {
    expect(VALUTAZIONI.map((v) => v.chiave)).toEqual(["programmata", "ponderata", "impulsiva", "rimpianta"]);
  });
  it("si valutano solo le uscite dei Desideri", () => {
    expect(eSpesaDesiderio(TX[0])).toBe(true);
    expect(eSpesaDesiderio(TX[6])).toBe(false);
    expect(eSpesaDesiderio(TX[7])).toBe(false);
    expect(eSpesaDesiderio({ data: "2026-01-01", importo: 10, categorie: { macrocategoria: "Desiderio" } })).toBe(false);
  });
  it("salva la valutazione solo per i Desideri e solo se valida", () => {
    expect(valutazioneDaSalvare("impulsiva", "Desiderio")).toBe("impulsiva");
    expect(valutazioneDaSalvare("impulsiva", "Bisogno")).toBe(null);
    expect(valutazioneDaSalvare("boh", "Desiderio")).toBe(null);
    expect(valutazioneDaSalvare("", "Desiderio")).toBe(null);
  });
  it("riepilogo del mese: le spese da valutare restano a parte", () => {
    const r = riepilogoValutazioni(TX, { mese: "2026-12" });
    expect(r.per).toEqual({ programmata: 286, ponderata: 32.5, impulsiva: 59.9, rimpianta: 39, daValutare: 24.99 });
    expect(r.totale).toBe(442.39);
    expect(r.valutato).toBe(417.4);
    expect(r.malSpeso).toBe(98.9);
    expect(r.percentualeMalSpeso).toBe(24); // 98,9 / 417,4
    expect(r.numero).toBe(5);
    expect(r.numeroValutate).toBe(4);
  });
  it("categorie ordinate per spesa d'impulso o rimpianta", () => {
    const r = riepilogoValutazioni(TX, { mese: "2026-12" });
    expect(r.categorie.map((c) => c.nome)).toEqual(["💻 Informatica & Tech", "👔 Abbigliamento"]);
  });
  it("riepilogo dell'anno e mese per mese", () => {
    expect(riepilogoValutazioni(TX, { anno: 2026 }).malSpeso).toBe(118.9);
    const mesi = valutazioniPerMese(TX, 2026);
    expect(mesi).toHaveLength(12);
    expect(mesi[10].impulsiva).toBe(20);
    expect(mesi[0].programmata).toBe(0);
  });
  it("nessuna spesa: percentuale a zero", () => {
    expect(riepilogoValutazioni([], { anno: 2026 }).percentualeMalSpeso).toBe(0);
  });
});

describe("entrate e uscite per anno", () => {
  it("12 chiavi da gennaio a dicembre", () => {
    expect(chiaviAnno(2027)[0]).toBe("2027-01");
    expect(chiaviAnno(2027)[11]).toBe("2027-12");
  });
  it("anni con transazioni più quello in corso", () => {
    expect(anniDisponibili(TX, new Date(2026, 11, 19))).toEqual([2026, 2025]);
    expect(anniDisponibili([], new Date(2027, 0, 3))).toEqual([2027]);
  });
  it("i mesi futuri non hanno il messo da parte e non entrano nei totali", () => {
    const s = serieAnno(TX, 2026, new Date(2026, 10, 25)); // 25 novembre
    expect(s.mesi[11].futuro).toBe(true);
    expect(s.mesi[11].netto).toBe(null);
    expect(s.mesi[10].netto).toBe(-20);
    expect(s.totali.uscite).toBe(20);
    expect(s.totali.entrate).toBe(0);
    expect(s.totali.tassoRisparmio).toBe(null);
  });
  it("anno passato: tutti i mesi contano", () => {
    const s = serieAnno(TX, 2026, new Date(2027, 1, 1));
    expect(s.mesi.every((r) => !r.futuro)).toBe(true);
    expect(s.totali.entrate).toBe(1320);
    expect(s.totali.mesiConDati).toBe(2);
  });
});

describe("valutazioni su un elenco di mesi (ultimi 12 mesi)", () => {
  it("riepilogo e mesi su chiavi a cavallo di due anni", () => {
    const chiavi = ["2025-05", "2026-11", "2026-12"];
    const r = riepilogoValutazioni(TX, { chiavi });
    expect(r.per.daValutare).toBe(39.99); // 24,99 di dicembre + 15 del 2025
    expect(r.malSpeso).toBe(118.9);
    const mesi = valutazioniPerChiavi(TX, chiavi);
    expect(mesi.map((m) => m.chiave)).toEqual(chiavi);
    expect(mesi[0].daValutare).toBe(15);
  });
});
