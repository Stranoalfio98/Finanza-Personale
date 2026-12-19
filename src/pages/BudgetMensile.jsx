import React, { useEffect, useState } from "react";
import { PALETTE, MACRO, COLORI_VALUTAZIONE } from "../theme.js";
import { tabellaBudgetMensile, aggregaTransazioniPerMese, splitValido, speseDesiderioPeriodo, riepilogoValutazioni, meseChiave, etichettaMese, VALUTAZIONI } from "../calc.js";
import { listaTransazioniPerBudget, getImpostazioni, aggiornaValutazione } from "../lib/api.js";
import SceltaValutazione from "../components/SceltaValutazione.jsx";

export default function BudgetMensile({ theme = "light" }) {
  const c = PALETTE[theme];

  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState(null);
  const [righe, setRighe] = useState([]);
  const [ratio, setRatio] = useState(null);
  const [transazioni, setTransazioni] = useState([]);

  useEffect(() => {
    carica();
  }, []);

  async function carica() {
    setCaricamento(true);
    setErrore(null);
    try {
      const [transazioni, impostazioni] = await Promise.all([listaTransazioniPerBudget(), getImpostazioni()]);
      const ratioCorrente = {
        Risparmio: Number(impostazioni.split_risparmio),
        Bisogno: Number(impostazioni.split_bisogno),
        Desiderio: Number(impostazioni.split_desiderio),
      };
      const mesi = aggregaTransazioniPerMese(transazioni);
      setRighe(tabellaBudgetMensile(mesi, ratioCorrente));
      setRatio(ratioCorrente);
      setTransazioni(transazioni);
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a caricare il budget mensile.");
    } finally {
      setCaricamento(false);
    }
  }

  if (caricamento) {
    return <div style={{ color: c.inkSoft, fontSize: 13 }}>Caricamento…</div>;
  }

  if (errore) {
    return (
      <div style={{ fontSize: 13, color: "#A6403A", background: "#A6403A15", border: "1px solid #A6403A40", borderRadius: 8, padding: "10px 14px" }}>
        {errore}
      </div>
    );
  }

  const CellMacro = ({ target, reale }) => {
    const sopra = reale > target;
    return (
      <td style={{ padding: "10px 14px", textAlign: "right" }}>
        <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 13, color: sopra ? MACRO.Desiderio[theme] : c.ink }}>€{reale.toFixed(0)}</div>
        <div style={{ fontSize: 11, color: c.inkSoft }}>su €{target.toFixed(0)}</div>
      </td>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {ratio && (
        <div style={{ fontSize: 12, color: c.inkSoft }}>
          Split {ratio.Risparmio}% 🟢 Risparmio · {ratio.Bisogno}% 🟣 Bisogno · {ratio.Desiderio}% 🔴 Desiderio, applicato all'entrata di ogni mese.
          {!splitValido(ratio) && (
            <span style={{ color: "#A6403A", marginLeft: 6 }}>⚠ le percentuali non sommano a 100 — controllalo nelle Impostazioni.</span>
          )}
        </div>
      )}

      <RevisioneDesideri theme={theme} transazioni={transazioni} setTransazioni={setTransazioni} />

      {righe.length === 0 ? (
        <div style={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 16, padding: 24, textAlign: "center", color: c.inkSoft, fontSize: 13 }}>
          Non ci sono ancora transazioni da raggruppare per mese. Aggiungine qualcuna nella pagina Transazioni.
        </div>
      ) : (
        <div style={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 16, overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 760 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${c.line}` }}>
                {["Mese", "Entrata", "🟢 Risparmio", "🟣 Bisogno", "🔴 Desiderio", "Non allocato", "Cumulativo"].map((h, i) => (
                  <th key={h} style={{ textAlign: i === 0 ? "left" : "right", padding: "10px 14px", color: c.inkSoft, fontWeight: 500, fontSize: 11, letterSpacing: 0.4, whiteSpace: "nowrap" }}>
                    {h.toUpperCase()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {righe.map((r) => (
                <tr key={r.chiave} style={{ borderBottom: `1px solid ${c.line}` }}>
                  <td style={{ padding: "10px 14px", fontWeight: 500 }}>{r.mese}</td>
                  <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "'IBM Plex Mono', monospace" }}>€{r.entrata.toFixed(0)}</td>
                  <CellMacro target={r.risT} reale={r.risReale} />
                  <CellMacro target={r.bisT} reale={r.bisReale} />
                  <CellMacro target={r.desT} reale={r.desReale} />
                  <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "'IBM Plex Mono', monospace", color: r.nonAllocato >= 0 ? MACRO.Risparmio[theme] : MACRO.Desiderio[theme] }}>
                    {r.nonAllocato >= 0 ? "+" : ""}€{r.nonAllocato.toFixed(0)}
                  </td>
                  <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "'IBM Plex Mono', monospace", fontWeight: 500, color: r.cumulativo >= 0 ? c.gold : MACRO.Desiderio[theme] }}>
                    €{r.cumulativo.toFixed(0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------
   Revisione dei desideri del mese: dare (o cambiare) il giudizio
   alle spese dei Desideri, con un po' di distanza dall'acquisto.
----------------------------------------------------------------*/
function RevisioneDesideri({ theme, transazioni, setTransazioni }) {
  const c = PALETTE[theme];
  const oggi = new Date();
  const chiaveOggi = `${oggi.getFullYear()}-${String(oggi.getMonth() + 1).padStart(2, "0")}`;
  const mesiConDesideri = [...new Set(speseDesiderioPeriodo(transazioni).map((t) => meseChiave(t.data)))].sort().reverse();
  const [mese, setMese] = useState(null);
  const [soloDaValutare, setSoloDaValutare] = useState(false);
  const [inCorso, setInCorso] = useState(null);
  const [errore, setErrore] = useState(null);

  const meseScelto = mese && mesiConDesideri.includes(mese) ? mese : mesiConDesideri.includes(chiaveOggi) ? chiaveOggi : mesiConDesideri[0];
  if (!meseScelto) return null;

  const spese = speseDesiderioPeriodo(transazioni, { mese: meseScelto }).sort((a, b) => b.data.localeCompare(a.data) || String(b.created_at || "").localeCompare(String(a.created_at || "")));
  const r = riepilogoValutazioni(transazioni, { mese: meseScelto });
  const visibili = soloDaValutare ? spese.filter((t) => !t.valutazione) : spese;
  const nomeMese = etichettaMese(meseScelto).split(" ")[0].toLowerCase();

  async function cambia(t, valutazione) {
    const prima = t.valutazione || null;
    setErrore(null);
    setInCorso(t.id);
    setTransazioni((lista) => lista.map((x) => (x.id === t.id ? { ...x, valutazione: valutazione || null } : x)));
    try {
      await aggiornaValutazione(t.id, valutazione);
    } catch (err) {
      setTransazioni((lista) => lista.map((x) => (x.id === t.id ? { ...x, valutazione: prima } : x)));
      setErrore(err.message || "Non sono riuscito a salvare il giudizio.");
    } finally {
      setInCorso(null);
    }
  }

  const vars = { "--bm-surface": c.surface, "--bm-raised": c.surfaceRaised, "--bm-line": c.line, "--bm-ink": c.ink, "--bm-soft": c.inkSoft, "--bm-gold": c.gold, "--bm-des": MACRO.Desiderio[theme] };
  const euro = (v) => `€${Number(v).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" })}`;

  return (
    <section className="bm-rev" style={vars}>
      <style>{CSS_BM}</style>
      <div className="bm-head">
        <div>
          <h2>Rivedi i desideri di {nomeMese}</h2>
          <p>Con un po' di distanza è più facile capire cosa rifaresti. Tocca un giudizio per darlo o cambiarlo, toccalo di nuovo per toglierlo.</p>
        </div>
        <label className="bm-f">
          Mese
          <select value={meseScelto} onChange={(e) => setMese(e.target.value)}>
            {mesiConDesideri.map((k) => (
              <option key={k} value={k}>
                {etichettaMese(k)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="bm-sum">
        <div className="bm-prog">
          <span>
            <b>{r.numeroValutate}</b> di {r.numero} valutate
          </span>
          <span className="bar">
            <span style={{ width: `${r.numero ? (r.numeroValutate / r.numero) * 100 : 0}%` }} />
          </span>
        </div>
        <div className="bm-stack" aria-hidden="true">
          {VALUTAZIONI.map((v) => (r.per[v.chiave] > 0 ? <span key={v.chiave} style={{ width: `${(r.per[v.chiave] / r.totale) * 100}%`, background: COLORI_VALUTAZIONE[v.chiave][theme] }} /> : null))}
          {r.per.daValutare > 0 && <span style={{ width: `${(r.per.daValutare / r.totale) * 100}%`, background: c.line }} />}
        </div>
        <span className="bm-mal">
          Impulsive o rimpiante: <b>{euro(r.malSpeso)}</b>
          {r.valutato > 0 ? ` · ${r.percentualeMalSpeso}% dei desideri valutati` : ""}
        </span>
        {r.numeroValutate < r.numero && (
          <label className="bm-only">
            <input type="checkbox" checked={soloDaValutare} onChange={(e) => setSoloDaValutare(e.target.checked)} />
            Solo da valutare
          </label>
        )}
      </div>

      {errore && <div className="bm-err" role="alert">{errore}</div>}

      <div className="bm-list">
        {visibili.length === 0 && <div className="bm-empty">Hai valutato tutti i desideri di {nomeMese}.</div>}
        {visibili.map((t) => (
          <div key={t.id} className="bm-item">
            <div>
              <div className="t">
                {t.descrizione}
                {!t.valutazione && <span className="todo"> · da valutare</span>}
              </div>
              <div className="s">
                {new Date(t.data).toLocaleDateString("it-IT", { day: "numeric", month: "short" })} · {t.categorie?.sottocategoria}
              </div>
            </div>
            <span className="a">−{euro(Math.abs(Number(t.importo)))}</span>
            <div className="ch">
              <SceltaValutazione variante="chip" theme={theme} valore={t.valutazione || ""} disabilitato={inCorso === t.id} onChange={(v) => cambia(t, v)} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const CSS_BM = `
.bm-rev { background: var(--bm-surface); border: 1px solid var(--bm-line); border-radius: 16px; padding: 20px; display: grid; gap: 14px; color: var(--bm-ink); min-width: 0; }
.bm-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 14px; flex-wrap: wrap; }
.bm-head h2 { font-family: 'Fraunces', serif; font-weight: 500; font-size: 19px; margin: 0; }
.bm-head p { margin: 4px 0 0; font-size: 13px; color: var(--bm-soft); max-width: 62ch; line-height: 1.5; }
.bm-f { display: grid; gap: 4px; font-size: 12px; color: var(--bm-soft); font-weight: 500; }
.bm-f select { min-height: 40px; padding: 6px 10px; border-radius: 10px; border: 1px solid var(--bm-line); background: var(--bm-raised); color: var(--bm-ink); font-size: 14px; }
.bm-sum { display: flex; align-items: center; gap: 10px 20px; flex-wrap: wrap; font-size: 13px; color: var(--bm-soft); }
.bm-prog { display: flex; align-items: center; gap: 10px; }
.bm-prog .bar { width: 120px; height: 6px; border-radius: 3px; background: var(--bm-line); overflow: hidden; }
.bm-prog .bar span { display: block; height: 100%; background: var(--bm-gold); border-radius: 3px; }
.bm-prog b, .bm-mal b { color: var(--bm-ink); font-weight: 600; }
.bm-stack { display: flex; flex: 1 1 140px; max-width: 260px; height: 10px; border-radius: 5px; overflow: hidden; gap: 2px; background: var(--bm-line); }
.bm-stack span { display: block; height: 100%; }
.bm-only { display: flex; align-items: center; gap: 6px; cursor: pointer; }
.bm-err { font-size: 13px; color: var(--bm-des); }
.bm-list { display: grid; }
.bm-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 16px; align-items: center; padding: 12px 0; border-top: 1px solid var(--bm-line); }
.bm-item .t { font-weight: 500; font-size: 14px; }
.bm-item .todo { font-size: 12px; font-weight: 600; color: var(--bm-gold); }
.bm-item .s { font-size: 12.5px; color: var(--bm-soft); }
.bm-item .a { font-weight: 600; white-space: nowrap; font-family: 'IBM Plex Mono', monospace; font-size: 13px; }
.bm-item .ch { grid-column: 1 / -1; }
.bm-empty { padding: 14px 0; font-size: 13px; color: var(--bm-soft); border-top: 1px solid var(--bm-line); }
`;
