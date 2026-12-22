import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ComposedChart, AreaChart, Area, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine, LabelList } from "recharts";
import { PALETTE, MACRO, COLORI_VALUTAZIONE } from "../theme.js";
import {
  aggregaTransazioniPerMese,
  raggruppaAbbonamenti,
  totaleAbbonamentiAttivi,
  mensileEquivalente,
  etichettaMese,
  chiaviUltimiMesi,
  serieEntrateUscite,
  saldoFineMese,
  speseDelMesePerCategoria,
  budgetDelMese,
  collegaVersamentiAObiettivi,
  accumulatoObiettivo,
  statoVisibileObiettivo,
  progressoObiettivo,
  progressoVoce,
  totaleObiettivi,
  conPatrimonio,
  conSaldiConti,
  aVersamenti,
  saldiConti,
  totaleConti,
  disponibileSpendibile,
  movimentiConto,
  serieAnno,
  anniDisponibili,
  riepilogoValutazioni,
  valutazioniPerChiavi,
  chiaviAnno,
  crescitaConto,
  VALUTAZIONI,
} from "../calc.js";
import { coloreConto } from "../theme.js";
import { listaTransazioniDashboard, getImpostazioni, listaTransazioniRicorrenti, listaObiettivi, listaVersamentiObiettivi, listaBuoni, listaConti, listaTrasferimenti } from "../lib/api.js";

/* ---------------------------------------------------------------
   Formattazione
----------------------------------------------------------------*/
const euro = (v, decimali = 2) => {
  const n = Number(v) || 0;
  return (n < 0 ? "−" : "") + "€" + Math.abs(n).toLocaleString("it-IT", { minimumFractionDigits: decimali, maximumFractionDigits: decimali, useGrouping: "always" });
};
const conSegno = (v, decimali = 2) => (v >= 0 ? "+" : "") + euro(v, decimali);
const percento = (parte, tot) => (tot > 0 ? Math.round((parte / tot) * 100) : 0);

// Le sottocategorie iniziano con un'emoji (es. "🛒 Spesa Alimentare"):
// la separiamo dal nome per usarla come icona.
function separaEmoji(testo = "") {
  const m = testo.match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
  return m ? { emoji: m[1], nome: m[2] } : { emoji: "•", nome: testo };
}

// Colori in più rispetto a theme.js, solo per la Dashboard.
const EXTRA = {
  light: { inkMute: "#8A919C", lineSoft: "#E8E2D0", shadow: "0 1px 0 #DAD3BE, 0 12px 32px -22px rgba(28,42,58,0.4)" },
  dark: { inkMute: "#6F7888", lineSoft: "#253040", shadow: "0 1px 0 #2C3646, 0 12px 32px -22px rgba(0,0,0,0.65)" },
};

export default function Dashboard({ theme = "light" }) {
  const c = PALETTE[theme];
  const x = EXTRA[theme];
  const col = {
    ris: MACRO.Risparmio[theme],
    bis: MACRO.Bisogno[theme],
    des: MACRO.Desiderio[theme],
    ent: MACRO.Entrate[theme],
  };

  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState(null);
  const [dati, setDati] = useState(null);
  const [vistaGrafico, setVistaGrafico] = useState("anno"); // "anno" | "12"
  const [annoGrafico, setAnnoGrafico] = useState(new Date().getFullYear());
  const [vistaVal, setVistaVal] = useState("anno"); // "anno" | "12"
  const [annoVal, setAnnoVal] = useState(new Date().getFullYear());
  const [meseVal, setMeseVal] = useState(null); // un mese scelto toccando la sua barra
  const [mostraConti, setMostraConti] = useState(false);
  const [contoAperto, setContoAperto] = useState(null);

  useEffect(() => {
    carica();
  }, []);

  async function carica() {
    setCaricamento(true);
    setErrore(null);
    try {
      const [transazioni, impostazioni, ricorrenti, obiettivi, versamenti, voci, conti, trasferimenti] = await Promise.all([
        listaTransazioniDashboard(),
        getImpostazioni(),
        listaTransazioniRicorrenti(),
        listaObiettivi(),
        listaVersamentiObiettivi(),
        listaBuoni(),
        listaConti(),
        listaTrasferimenti(),
      ]);
      setDati({ transazioni, impostazioni, ricorrenti, obiettivi, versamenti, voci, conti, trasferimenti });
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a caricare la dashboard.");
    } finally {
      setCaricamento(false);
    }
  }

  if (caricamento) {
    return <div style={{ color: c.inkSoft, fontSize: 13 }}>Caricamento…</div>;
  }
  if (errore || !dati) {
    return (
      <div style={{ fontSize: 13, color: col.des, background: `${col.des}15`, border: `1px solid ${col.des}40`, borderRadius: 8, padding: "10px 14px" }}>
        {errore || "Nessun dato da mostrare."}
      </div>
    );
  }

  /* ---------------- calcoli ---------------- */
  const oggi = new Date();
  const chiaveOggi = chiaviUltimiMesi(1, oggi)[0]; // ora locale, non UTC
  const giorno = oggi.getDate();
  const giorniMese = new Date(oggi.getFullYear(), oggi.getMonth() + 1, 0).getDate();
  const nomeMese = etichettaMese(chiaveOggi).split(" ")[0];
  const nomeMeseMin = nomeMese.toLowerCase();

  const { transazioni, impostazioni, ricorrenti, obiettivi, versamenti, voci, conti, trasferimenti } = dati;
  const ratio = {
    Risparmio: Number(impostazioni.split_risparmio),
    Bisogno: Number(impostazioni.split_bisogno),
    Desiderio: Number(impostazioni.split_desiderio),
  };

  // Conti: saldo iniziale + transazioni ± trasferimenti. "Disponibile" = solo i conti spendibili.
  const saldi = saldiConti(conti, transazioni, trasferimenti).map((cn, i) => ({ ...cn, colore: coloreConto(cn, i) }));
  const inConti = totaleConti(saldi);
  const disponibile = disponibileSpendibile(saldi);
  const obiettiviCollegati = collegaVersamentiAObiettivi(obiettivi, versamenti);
  const inObiettivi = totaleObiettivi(obiettiviCollegati);
  const inVoci = voci.reduce((s, v) => s + (Number(v.importo) || 0), 0);
  const patrimonio = inConti + inObiettivi + inVoci;

  const chiavi12 = chiaviUltimiMesi(12, oggi);
  const serie12 = serieEntrateUscite(transazioni, chiavi12);
  const meseCorrente = serie12[serie12.length - 1];
  // Grafico entrate e uscite: un anno solare (gennaio–dicembre, si può
  // tornare agli anni passati) oppure gli ultimi 12 mesi.
  const anni = anniDisponibili(transazioni, oggi);
  const annoMin = anni[anni.length - 1];
  const datiAnno = serieAnno(transazioni, annoGrafico, oggi);
  const serieGrafico = (vistaGrafico === "anno" ? datiAnno.mesi : serie12.map((r) => ({ ...r, futuro: false }))).map((r) => ({
    ...r,
    corto: vistaGrafico === "anno" ? r.mese.slice(0, 3) : `${r.mese.slice(0, 3)}${r.chiave.endsWith("-01") ? ` ’${r.chiave.slice(2, 4)}` : ""}`,
  }));
  const conDati = serieGrafico.filter((r) => !r.futuro);
  const totGrafico = {
    entrate: conDati.reduce((a, r) => a + r.entrate, 0),
    uscite: conDati.reduce((a, r) => a + r.uscite, 0),
  };
  totGrafico.netto = totGrafico.entrate - totGrafico.uscite;
  const ultimoConDati = serieGrafico.reduce((u, r, i) => (r.futuro ? u : i), 0);
  // tacche "tonde" sull'asse verticale (ogni 500 € o 1.000 €)
  const valoriAsse = serieGrafico.flatMap((r) => [r.entrate, r.uscite, r.netto]).filter((v) => v != null);
  const maxAsse = Math.max(0, ...valoriAsse), minAsse = Math.min(0, ...valoriAsse);
  const passo = maxAsse - minAsse > 4000 ? 1000 : 500;
  const tacche = [];
  for (let v = Math.floor(minAsse / passo) * passo; v <= Math.ceil(maxAsse / passo) * passo || tacche.length < 2; v += passo) tacche.push(v);

  const rigaMese = aggregaTransazioniPerMese(transazioni).find((r) => r.chiave === chiaveOggi) || null;
  const budget = budgetDelMese(rigaMese, ratio, giorno, giorniMese);
  const categorie = speseDelMesePerCategoria(transazioni, chiaveOggi);
  const maxCategoria = Math.max(0, ...categorie.flatMap((g) => g.voci.map((v) => v.importo)));

  const gruppiAbb = raggruppaAbbonamenti(ricorrenti);
  const abbAttivi = gruppiAbb.filter((g) => g.stato === "Attivo");
  const totAbb = totaleAbbonamentiAttivi(gruppiAbb);

  const traguardi = [
    ...conSaldiConti(conPatrimonio(obiettiviCollegati, patrimonio), saldi)
      .filter((o) => statoVisibileObiettivo(o) !== "Archiviato")
      .map((o) => ({ id: o.id, nome: o.nome, accumulato: accumulatoObiettivo(o), target: Number(o.target), pct: progressoObiettivo(o), pausa: o.stato === "In pausa" })),
    ...voci
      .filter((v) => progressoVoce(v))
      .map((v) => {
        const p = progressoVoce(v);
        return { id: `voce-${v.id}`, nome: v.nome, accumulato: Number(v.importo), target: Number(v.target), pct: p.percentuale, pausa: false };
      }),
  ];

  const ultime = transazioni.slice(0, 5);

  // Valutazione delle spese nei Desideri: stesso periodo del grafico
  // entrate e uscite (un anno solare o gli ultimi 12 mesi); toccando una
  // barra si guarda solo quel mese.
  const annoOggi = oggi.getFullYear();
  const chiaviVal = vistaVal === "anno" ? chiaviAnno(annoVal) : chiavi12;
  const valMesi = valutazioniPerChiavi(transazioni, chiaviVal).map((m) => ({ ...m, futuro: m.chiave > chiaveOggi }));
  const meseValido = meseVal && chiaviVal.includes(meseVal) ? meseVal : null;
  const val = riepilogoValutazioni(transazioni, meseValido ? { mese: meseValido } : { chiavi: chiaviVal.filter((k) => k <= chiaveOggi) });
  const nomePeriodoVal = meseValido
    ? `a ${etichettaMese(meseValido).toLowerCase()}`
    : vistaVal === "anno"
    ? `nel ${annoVal}`
    : "negli ultimi 12 mesi";
  const colVal = Object.fromEntries(VALUTAZIONI.map((v) => [v.chiave, COLORI_VALUTAZIONE[v.chiave][theme]]));

  const vars = {
    "--bg": c.bg,
    "--surface": c.surface,
    "--raised": c.surfaceRaised,
    "--ink": c.ink,
    "--ink-soft": c.inkSoft,
    "--ink-mute": x.inkMute,
    "--line": c.line,
    "--line-soft": x.lineSoft,
    "--gold": c.gold,
    "--gold-soft": `${c.gold}1F`,
    "--ris": col.ris,
    "--bis": col.bis,
    "--des": col.des,
    "--ent": col.ent,
    "--shadow": x.shadow,
  };
  const colMacro = { Risparmio: "var(--ris)", Bisogno: "var(--bis)", Desiderio: "var(--des)" };

  const contoScelto = saldi.find((cn) => cn.id === contoAperto);
  if (contoScelto) {
    return (
      <div className="db" style={vars}>
        <style>{CSS}</style>
        <DettaglioConto conto={contoScelto} conti={saldi} transazioni={transazioni} trasferimenti={trasferimenti} onIndietro={() => setContoAperto(null)} />
      </div>
    );
  }

  return (
    <div className="db" style={vars}>
      <style>{CSS}</style>

      <div className="db-greet">
        <div>
          <h1>{etichettaMese(chiaveOggi)}</h1>
          <p>
            Giorno {giorno} di {giorniMese}
          </p>
        </div>
      </div>

      <div className="db-grid">
        {/* PATRIMONIO E CONTI */}
        <section className={`db-card db-patr${mostraConti ? " open" : ""}`}>
          <div className="db-patr-top">
            <CartaPatrimonio totale={patrimonio} />
            <div className="db-comp-box">
              <div className="db-comp" aria-hidden="true">
                {patrimonio > 0 &&
                  [
                    [inConti, "var(--ent)"],
                    [inObiettivi, "var(--ris)"],
                    [inVoci, "var(--gold)"],
                  ].map(([v, colr], i) => (v > 0 ? <span key={i} style={{ width: `${(v / patrimonio) * 100}%`, background: colr }} /> : null))}
              </div>
              <div className="db-comp-leg">
                {[
                  ["Conti", inConti, "var(--ent)"],
                  ["Obiettivi", inObiettivi, "var(--ris)"],
                  ["Libretto, buoni e trading", inVoci, "var(--gold)"],
                ].map(([n, v, colr]) => (
                  <div key={n}>
                    <span className="k">
                      <i style={{ background: colr }} />
                      {n} · {percento(v, patrimonio)}%
                    </span>
                    <span className="v">{euro(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="db-spend">
            <div>
              <div className="db-label">Disponibile sui conti</div>
              <div className="db-small">Il massimo che puoi spendere o mettere da parte{inConti !== disponibile ? " · esclusi i conti non spendibili" : ""}</div>
            </div>
            <NumeroAdattivo valore={disponibile} max={26} min={16} colore={disponibile < 0 ? col.des : c.ink} destra />
          </div>

          {meseCorrente.entrate > 0 || meseCorrente.uscite > 0 ? (
            <div className="db-row-wrap">
              <span className={`db-pill ${meseCorrente.netto < 0 ? "down" : "up"}`}>
                {meseCorrente.netto < 0 ? "↓ " : "↑ "}
                {conSegno(meseCorrente.netto)} questo mese
              </span>
              <span className="db-small">entrate − uscite di {nomeMeseMin}</span>
            </div>
          ) : null}

          <button type="button" className="db-toggle" aria-expanded={mostraConti} onClick={() => setMostraConti(!mostraConti)}>
            {mostraConti ? "Nascondi i conti" : "Vedi tutti i conti"} <span className="chev">▾</span>
          </button>

          {mostraConti && (
            <div className="db-accts">
              <div style={{ gridColumn: "1 / -1" }}>
                <div className="db-grp" style={{ "--gc": "var(--ent)" }}>
                  <h3>
                    Conti <small>{euro(inConti)}</small>
                  </h3>
                </div>
                {saldi.length === 0 ? (
                  <div className="db-small" style={{ marginTop: 10 }}>Nessun conto. Aggiungine uno in Impostazioni.</div>
                ) : (
                  <>
                    <div className="db-acards">
                      {saldi.map((cn) => (
                        <CartaConto key={cn.id} conto={cn} onClick={() => setContoAperto(cn.id)} />
                      ))}
                    </div>
                    <div className="db-small">Tocca una carta per vedere i movimenti del conto.</div>
                  </>
                )}
              </div>
              <div className="db-grp" style={{ "--gc": "var(--ris)" }}>
                <h3>
                  Obiettivi <small>{euro(inObiettivi)}</small>
                </h3>
                {obiettiviCollegati.filter(aVersamenti).length === 0 && <div className="db-row db-small">Nessun obiettivo a versamenti.</div>}
                {obiettiviCollegati.filter(aVersamenti).map((o) => (
                  <div key={o.id} className="db-row">
                    <span>{o.nome}</span>
                    <span className="num">{euro(accumulatoObiettivo(o))}</span>
                  </div>
                ))}
              </div>
              <div className="db-grp" style={{ "--gc": "var(--gold)" }}>
                <h3>
                  Non spendibile <small>{euro(inVoci)}</small>
                </h3>
                {voci.length === 0 && <div className="db-row db-small">Nessuna voce in Patrimonio.</div>}
                {voci.map((v) => (
                  <div key={v.id} className="db-row">
                    <span>{v.nome}</span>
                    <span className="num">{euro(v.importo)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* KPI */}
        <div className="db-kpis">
          <section className="db-card db-kpi">
            <div className="db-label">
              <i className="db-dot" style={{ background: "var(--ent)" }} />
              Entrate di {nomeMeseMin}
            </div>
            <div className="db-kpi-v">{euro(meseCorrente.entrate)}</div>
            <div className="db-small">media ultimi 6 mesi {euro(media(serie12.slice(-7, -1).map((r) => r.entrate)), 0)}</div>
            <MiniBarre valori={serie12.slice(-6).map((r) => r.entrate)} colore="var(--ent)" etichette={[serie12[6].mese.slice(0, 3), serie12[11].mese.slice(0, 3)]} />
          </section>

          <section className="db-card db-kpi">
            <div className="db-label">
              <i className="db-dot" style={{ background: "var(--des)" }} />
              Uscite di {nomeMeseMin}
            </div>
            <div className="db-kpi-v">{euro(meseCorrente.uscite)}</div>
            {meseCorrente.uscite > 0 && (
              <div className="db-stack" aria-hidden="true">
                {categorie.map((g) => (g.totale > 0 ? <span key={g.macro} style={{ width: `${(g.totale / meseCorrente.uscite) * 100}%`, background: colMacro[g.macro] }} /> : null))}
              </div>
            )}
            <div className="db-small">{meseCorrente.entrate > 0 ? `${percento(meseCorrente.uscite, meseCorrente.entrate)}% delle entrate · mese in corso` : "mese in corso"}</div>
            <MiniBarre valori={serie12.slice(-6).map((r) => r.uscite)} colore="var(--des)" etichette={[serie12[6].mese.slice(0, 3), serie12[11].mese.slice(0, 3)]} />
          </section>

        </div>

        {/* BUDGET DEL MESE */}
        <section className="db-card db-budget">
          <div className="db-h">
            <h2>Budget di {nomeMeseMin}</h2>
            <span className="db-legend-pace">
              <i />
              dove dovresti essere oggi
            </span>
          </div>
          {budget.entrata > 0 ? (
            <div className="db-left-big">
              <span className="amt" style={{ color: budget.resta < 0 ? col.des : c.ink }}>
                {euro(budget.resta)}
              </span>
              <span className="txt">
                {budget.resta >= 0
                  ? `ti restano da spendere o risparmiare fino al ${giorniMese} ${nomeMeseMin}, circa ${euro(budget.alGiorno, 0)} al giorno`
                  : `hai già superato le entrate di ${nomeMeseMin}`}
              </span>
            </div>
          ) : (
            <div className="db-small">Non hai ancora entrate registrate a {nomeMeseMin}: il budget si calcola appena aggiungi lo stipendio o un'altra entrata.</div>
          )}
          <div className="db-meters">
            {budget.macro.map((m) => {
              const nota =
                budget.entrata <= 0
                  ? ""
                  : m.macro === "Risparmio"
                  ? m.avanzamento < budget.ritmo
                    ? "Sei un po' indietro sul risparmio di questo mese."
                    : "Risparmio in linea con il mese."
                  : m.resta < 0
                  ? "Budget superato."
                  : m.avanzamento > budget.ritmo
                  ? "Stai spendendo più in fretta del previsto."
                  : "Nei limiti per questo punto del mese.";
              return (
                <div key={m.macro}>
                  <div className="db-meter-h">
                    <span className="who">
                      <i style={{ background: colMacro[m.macro] }} />
                      {m.macro} <span className="perc">{m.percentuale}%</span>
                    </span>
                    <span className="vals">
                      <b>{euro(m.speso)}</b> di {euro(m.budget)}
                    </span>
                  </div>
                  <div className="db-track">
                    <div className="db-fill" style={{ width: `${m.avanzamento}%`, background: colMacro[m.macro] }} />
                    <div className="db-pace" style={{ left: `calc(${budget.ritmo}% - 1px)` }} />
                  </div>
                  <div className="db-meter-f">
                    {m.resta >= 0 ? "Restano " : "Sforato di "}
                    <b>{euro(Math.abs(m.resta))}</b>
                    {nota ? ` · ${nota}` : ""}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* OBIETTIVI */}
        <section className="db-card db-goal">
          <div className="db-h">
            <h2>Obiettivi</h2>
            <span className="db-small">da Patrimonio</span>
          </div>
          {traguardi.length === 0 ? (
            <div className="db-small">Nessun obiettivo attivo. Puoi crearne uno in Patrimonio.</div>
          ) : (
            <div className="db-goals">
              {traguardi.map((g) => (
                <div key={g.id} style={{ opacity: g.pausa ? 0.6 : 1 }}>
                  <div className="db-goal-h">
                    <span>
                      {g.nome}
                      {g.pausa ? " · in pausa" : ""}
                    </span>
                    <span>
                      {euro(g.accumulato, 0)} / {euro(g.target, 0)}
                    </span>
                  </div>
                  <div className="db-track" style={{ height: 8 }}>
                    <div className="db-fill" style={{ width: `${g.pct}%`, background: "var(--gold)" }} />
                  </div>
                  <div className="db-meter-f">
                    {g.pct.toFixed(0)}% · mancano {euro(Math.max(0, g.target - g.accumulato), 0)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* DOVE VANNO I SOLDI */}
        <section className="db-card db-cat">
          <div className="db-h">
            <h2>Dove vanno i soldi</h2>
            <span className="db-small">
              {nomeMeseMin} · tutte le uscite · {euro(meseCorrente.uscite)}
            </span>
          </div>
          {meseCorrente.uscite === 0 ? (
            <div className="db-small">Nessuna uscita ancora a {nomeMeseMin}.</div>
          ) : (
            <div className="db-macro-cols">
              {categorie.map((g) => (
                <div key={g.macro} className="db-mcol" style={{ "--mc": colMacro[g.macro] }}>
                  <div className="db-mcol-h">
                    <span className="n">
                      <i />
                      {g.macro}
                    </span>
                    <span className="t">
                      {euro(g.totale)}
                      <small>{percento(g.totale, meseCorrente.uscite)}%</small>
                    </span>
                  </div>
                  {g.voci.length === 0 && <div className="db-small">Nessuna uscita.</div>}
                  {g.voci.map((v) => (
                    <div key={v.nome} className="db-catrow">
                      <span className="name">{v.nome}</span>
                      <span className="amt">
                        {euro(v.importo)}
                        <span className="pct">{percento(v.importo, meseCorrente.uscite)}%</span>
                      </span>
                      <div className="bar">
                        <span style={{ width: `${maxCategoria > 0 ? (v.importo / maxCategoria) * 100 : 0}%`, background: colMacro[g.macro] }} />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* COME HAI SPESO NEI DESIDERI */}
        <section className="db-card db-val">
          <div className="db-h">
            <div>
              <h2>Come hai speso nei Desideri</h2>
              <div className="db-small">Non quanto, ma come: quanto era voluto e quanto d'impulso o rimpianto.</div>
            </div>
            <SceltaPeriodo
              vista={vistaVal}
              setVista={(v) => {
                setVistaVal(v);
                setMeseVal(null);
              }}
              anno={annoVal}
              setAnno={(a) => {
                setAnnoVal(a);
                setMeseVal(null);
              }}
              annoMin={annoMin}
              annoMax={annoOggi}
            />
          </div>
          {meseValido && (
            <div className="db-row-wrap">
              <span className="db-val-focus">
                {etichettaMese(meseValido)}
                <button type="button" aria-label="Torna a tutto il periodo" onClick={() => setMeseVal(null)}>
                  ×
                </button>
              </span>
              <span className="db-small">tocca di nuovo la barra, o la ×, per tornare {vistaVal === "anno" ? `a tutto il ${annoVal}` : "agli ultimi 12 mesi"}</span>
            </div>
          )}
          {val.numero === 0 && valMesi.every((m) => VALUTAZIONI.every((v) => m[v.chiave] === 0) && m.daValutare === 0) ? (
            <div className="db-small">Nessuna spesa nei Desideri {nomePeriodoVal}.</div>
          ) : (
            <>
              <div className="db-val-hero">
                <div>
                  {val.valutato > 0 ? (
                    <>
                      <div className="db-val-big">{euro(val.malSpeso)}</div>
                      <div className="db-val-lead">
                        spesi d'impulso o per cose rimpiante {nomePeriodoVal}: il <b>{val.percentualeMalSpeso}%</b> dei desideri valutati ({euro(val.totale)} in tutto
                        {val.per.daValutare > 0 ? `, di cui ${euro(val.per.daValutare)} ancora da valutare` : ""}).
                      </div>
                    </>
                  ) : val.numero === 0 ? (
                    <div className="db-val-lead">Nessuna spesa nei Desideri {nomePeriodoVal}.</div>
                  ) : (
                    <div className="db-val-lead">
                      Hai {val.numero} {val.numero === 1 ? "spesa" : "spese"} nei Desideri ({euro(val.totale)}) ancora senza giudizio. Valutale in <b>Budget mensile</b>, o quando le inserisci in Transazioni.
                    </div>
                  )}
                </div>
                <div>
                  <div className="db-val-stack" aria-hidden="true">
                    {VALUTAZIONI.map((v) => (val.per[v.chiave] > 0 ? <span key={v.chiave} style={{ width: `${(val.per[v.chiave] / val.totale) * 100}%`, background: colVal[v.chiave] }} /> : null))}
                    {val.per.daValutare > 0 && <span style={{ width: `${(val.per.daValutare / val.totale) * 100}%`, background: "var(--line)" }} />}
                  </div>
                  <div className="db-val-leg">
                    {VALUTAZIONI.map((v) => (
                      <div key={v.chiave}>
                        <span className="k">
                          <i style={{ background: colVal[v.chiave] }} />
                          {v.nome} · {percento(val.per[v.chiave], val.totale)}%
                        </span>
                        <span className="v">{euro(val.per[v.chiave])}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="db-val-cols">
                <div>
                  <h3 className="db-val-sub">Mese per mese · {vistaVal === "anno" ? annoVal : "ultimi 12 mesi"}</h3>
                  <BarreValutazioni mesi={valMesi} colori={colVal} chiaveOggi={chiaveOggi} scelto={meseValido} onScegli={(k) => setMeseVal(meseValido === k ? null : k)} conAnno={vistaVal === "12"} />
                </div>
                <div>
                  <h3 className="db-val-sub">Dove succede di più</h3>
                  {val.categorie.length === 0 ? (
                    <div className="db-small">{val.valutato > 0 ? "Nessuna spesa impulsiva o rimpianta: ottimo." : "Ancora niente da mostrare."}</div>
                  ) : (
                    val.categorie.slice(0, 4).map((cat) => {
                      const max = Math.max(...val.categorie.slice(0, 4).map((x) => x.totale));
                      return (
                        <div key={cat.nome} className="db-catrow">
                          <span className="name">{cat.nome}</span>
                          <span className="amt">
                            {euro(cat.malSpeso, 0)}
                            <span className="pct">d'impulso o rimpianti</span>
                          </span>
                          <div className="bar" style={{ width: `${(cat.totale / max) * 100}%`, display: "flex" }}>
                            {[...VALUTAZIONI.map((v) => [cat[v.chiave], colVal[v.chiave]]), [cat.daValutare, "var(--line)"]].map(([v, colr], i) =>
                              v > 0 ? <span key={i} style={{ width: `${(v / cat.totale) * 100}%`, background: colr, borderRadius: 0 }} /> : null
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
              {val.categorie.length > 0 && (
                <div className="db-val-tip">
                  Un viaggio e un acquisto d'impulso sono entrambi Desideri, ma valgono in modo diverso. Il punto debole {meseValido ? "del mese" : vistaVal === "anno" ? `del ${annoVal}` : "degli ultimi 12 mesi"} è <b>{val.categorie[0].nome}</b>: {euro(val.categorie[0].malSpeso, 0)} spesi senza pensarci o rimpianti. Non serve rinunciare ai desideri, solo a quelli che non rifaresti.
                </div>
              )}
            </>
          )}
        </section>

        {/* ENTRATE E USCITE */}
        <section className="db-card db-trend">
          <div className="db-h">
            <h2>Entrate e uscite</h2>
            <SceltaPeriodo vista={vistaGrafico} setVista={setVistaGrafico} anno={annoGrafico} setAnno={setAnnoGrafico} annoMin={annoMin} annoMax={annoOggi} />
          </div>
          <div className="db-tot">
            {[
              ["Entrate", totGrafico.entrate, "var(--ent)"],
              ["Uscite", totGrafico.uscite, "var(--des)"],
            ].map(([n, v, colr]) => (
              <div key={n}>
                <span className="k">
                  <i style={{ background: colr }} />
                  {n} {vistaGrafico === "anno" ? (annoGrafico === annoOggi ? `${annoGrafico} finora` : annoGrafico) : "in 12 mesi"}
                </span>
                <span className="v">{euro(v, 0)}</span>
              </div>
            ))}
            <div>
              <span className="k">
                <i style={{ background: "var(--gold)" }} />
                Messo da parte
              </span>
              <span className="v" style={{ color: totGrafico.netto < 0 ? "var(--des)" : undefined }}>
                {conSegno(totGrafico.netto, 0)}
                {totGrafico.entrate > 0 && <small> · {percento(totGrafico.netto, totGrafico.entrate)}% delle entrate</small>}
              </span>
            </div>
          </div>
          <div className="db-legend">
            <span>
              <i style={{ background: "var(--ent)" }} />
              Entrate
            </span>
            <span>
              <i style={{ background: "var(--des)" }} />
              Uscite
            </span>
            <span>
              <i className="line" style={{ background: "var(--gold)" }} />
              Messo da parte (entrate − uscite)
            </span>
          </div>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={serieGrafico} margin={{ top: 18, right: 8, bottom: 0, left: 4 }} barGap={2} barCategoryGap="30%">
                <CartesianGrid vertical={false} stroke={x.lineSoft} />
                <XAxis dataKey="corto" tick={{ fill: c.ink, fontSize: 13, fontWeight: 500 }} axisLine={{ stroke: c.line }} tickLine={false} />
                <YAxis
                  domain={[tacche[0], tacche[tacche.length - 1]]}
                  ticks={tacche}
                  tick={{ fill: c.inkSoft, fontSize: 12.5, fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(v) => (v === 0 ? "0" : `${v < 0 ? "−" : ""}€${Math.abs(v).toLocaleString("it-IT")}`)}
                />
                <ReferenceLine y={0} stroke={c.line} />
                <Tooltip cursor={{ fill: `${c.gold}1F` }} content={<TooltipMese />} />
                <Bar dataKey="entrate" fill={col.ent} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                <Bar dataKey="uscite" fill={col.des} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                <Line dataKey="netto" connectNulls={false} stroke={c.gold} strokeWidth={2} dot={{ r: 4, fill: c.gold, stroke: c.surfaceRaised, strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false}>
                  <LabelList dataKey="netto" content={<EtichettaUltimo ultimo={ultimoConDati} oro={c.gold} testo={c.surfaceRaised} />} />
                </Line>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="db-vals-wrap">
            <table className="db-vtab">
              <tbody>
                <tr>
                  <th />
                  {serieGrafico.map((r) => (
                    <th key={r.chiave} className={r.chiave === chiaveOggi ? "cur" : ""}>
                      {r.corto}
                    </th>
                  ))}
                  <th className="tot">Totale</th>
                </tr>
                <tr>
                  <td>
                    <i style={{ background: "var(--ent)" }} />
                    Entrate
                  </td>
                  {serieGrafico.map((r) => (
                    <td key={r.chiave} className={r.chiave === chiaveOggi ? "cur" : r.futuro ? "fut" : ""}>
                      {r.futuro ? "—" : euro(r.entrate, 0)}
                    </td>
                  ))}
                  <td className="tot">{euro(totGrafico.entrate, 0)}</td>
                </tr>
                <tr>
                  <td>
                    <i style={{ background: "var(--des)" }} />
                    Uscite
                  </td>
                  {serieGrafico.map((r) => (
                    <td key={r.chiave} className={r.chiave === chiaveOggi ? "cur" : r.futuro ? "fut" : ""}>
                      {r.futuro ? "—" : euro(r.uscite, 0)}
                    </td>
                  ))}
                  <td className="tot">{euro(totGrafico.uscite, 0)}</td>
                </tr>
                <tr>
                  <td>
                    <i style={{ background: "var(--gold)" }} />
                    Messo da parte
                  </td>
                  {serieGrafico.map((r) => (
                    <td key={r.chiave} className={r.chiave === chiaveOggi ? "cur" : r.futuro ? "fut" : ""}>
                      {r.futuro ? "—" : <span className={r.netto >= 0 ? "pos" : "neg"}>{conSegno(r.netto, 0)}</span>}
                    </td>
                  ))}
                  <td className="tot">
                    <span className={totGrafico.netto >= 0 ? "pos" : "neg"}>{conSegno(totGrafico.netto, 0)}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* ABBONAMENTI */}
        <section className="db-card db-flat db-sub">
          <div className="db-h">
            <h2>Abbonamenti</h2>
            <span className="db-small">{abbAttivi.length} attivi</span>
          </div>
          <div className="db-sub-total">
            <span className="v">{euro(totAbb)}</span>
            <span className="db-small">al mese · {euro(totAbb * 12, 0)} l'anno</span>
          </div>
          {abbAttivi.length === 0 ? (
            <div className="db-small">Nessun abbonamento attivo.</div>
          ) : (
            <div className="db-list">
              {abbAttivi.slice(0, 5).map((g) => {
                const cat = separaEmoji(g.storico[0]?.categorie?.sottocategoria || "");
                return (
                  <Riga
                    key={g.chiave}
                    icona={cat.emoji !== "•" ? cat.emoji : "🔁"}
                    titolo={g.nome}
                    sotto={g.frequenza === "Mensile" ? "Mensile" : `${g.frequenza} · ${euro(g.importo)}`}
                    importo={euro(mensileEquivalente({ importo: g.importo, frequenza: g.frequenza }))}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* ULTIME TRANSAZIONI */}
        <section className="db-card db-flat db-last">
          <div className="db-h">
            <h2>Ultime transazioni</h2>
          </div>
          {ultime.length === 0 ? (
            <div className="db-small">Nessuna transazione ancora.</div>
          ) : (
            <div className="db-list">
              {ultime.map((t) => {
                const cat = separaEmoji(t.categorie?.sottocategoria || "");
                const imp = Number(t.importo);
                const data = new Date(t.data).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
                return (
                  <Riga
                    key={t.id}
                    icona={cat.emoji}
                    titolo={t.descrizione}
                    sotto={`${data} · ${cat.nome}${t.conti?.nome ? ` · ${t.conti.nome}` : ""}`}
                    importo={conSegno(imp)}
                    entrata={imp > 0}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   Componenti di supporto
----------------------------------------------------------------*/
function media(valori) {
  return valori.length ? valori.reduce((s, v) => s + v, 0) / valori.length : 0;
}

// Barre impilate per mese: i giudizi sulle spese dei Desideri.
// Ogni barra è un pulsante: toccandola si guarda solo quel mese.
function BarreValutazioni({ mesi, colori, chiaveOggi, scelto, onScegli, conAnno }) {
  const tot = (m) => VALUTAZIONI.reduce((s, v) => s + m[v.chiave], 0) + m.daValutare;
  const max = Math.max(1, ...mesi.map(tot));
  const etichetta = (m) => `${m.mese.slice(0, 3)}${conAnno && m.chiave.endsWith("-01") ? ` ’${m.chiave.slice(2, 4)}` : ""}`;
  return (
    <div>
      <div className="db-vbars">
        {mesi.map((m) => (
          <button
            key={m.chiave}
            type="button"
            className={`col${m.chiave === chiaveOggi ? " cur" : ""}${scelto && scelto !== m.chiave ? " dim" : ""}${scelto === m.chiave ? " sel" : ""}`}
            disabled={m.futuro || tot(m) === 0}
            aria-pressed={scelto === m.chiave}
            aria-label={`${m.mese}: ${euro(tot(m), 0)} nei Desideri`}
            title={`${m.mese}: ${euro(tot(m), 0)}`}
            onClick={() => onScegli(m.chiave)}
          >
            {m.daValutare > 0 && <span style={{ height: `${(m.daValutare / max) * 100}%`, background: "var(--line)" }} />}
            {[...VALUTAZIONI].reverse().map((v) => (m[v.chiave] > 0 ? <span key={v.chiave} style={{ height: `${(m[v.chiave] / max) * 100}%`, background: colori[v.chiave] }} /> : null))}
          </button>
        ))}
      </div>
      <div className="db-vbars-l">
        {mesi.map((m) => (
          <span key={m.chiave} className={scelto === m.chiave ? "sel" : ""}>
            {etichetta(m)}
          </span>
        ))}
      </div>
    </div>
  );
}

// Scelta del periodo, uguale per "Entrate e uscite" e "Come hai speso nei
// Desideri": un anno solare (con le frecce per gli anni passati) o gli
// ultimi 12 mesi. Le frecce si fermano al primo anno con transazioni e
// all'anno in corso.
function SceltaPeriodo({ vista, setVista, anno, setAnno, annoMin, annoMax, soloAnno = false, motivoMin }) {
  return (
    <div className="db-trend-ctl">
      {vista === "anno" && (
        <div className="db-year" role="group" aria-label="Anno">
          <button
            type="button"
            aria-label="Anno precedente"
            title={anno <= annoMin ? motivoMin || `Nessuna transazione prima del ${annoMin}` : `Vai al ${anno - 1}`}
            disabled={anno <= annoMin}
            onClick={() => setAnno(anno - 1)}
          >
            ‹
          </button>
          <span aria-live="polite">{anno}</span>
          <button
            type="button"
            aria-label="Anno successivo"
            title={anno >= annoMax ? `Il ${anno + 1} non è ancora iniziato` : `Vai al ${anno + 1}`}
            disabled={anno >= annoMax}
            onClick={() => setAnno(anno + 1)}
          >
            ›
          </button>
        </div>
      )}
      {!soloAnno && (
        <div className="db-seg" role="group" aria-label="Periodo">
          {[
            ["anno", "Anno"],
            ["12", "Ultimi 12 mesi"],
          ].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={vista === k} onClick={() => setVista(k)}>
              {l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function MiniBarre({ valori, colore, etichette }) {
  const max = Math.max(...valori, 0);
  return (
    <div>
      <div className="db-mini">
        {valori.map((v, i) => (
          <span key={i} style={{ height: `${max > 0 ? Math.max(6, (v / max) * 100) : 6}%`, background: colore }} />
        ))}
      </div>
      <div className="db-mini-l">
        <span>{etichette[0].toLowerCase()}</span>
        <span>{etichette[1].toLowerCase()}</span>
      </div>
    </div>
  );
}

function Riga({ icona, titolo, sotto, importo, entrata = false }) {
  return (
    <div className="db-riga">
      <div className="l">
        <span className="ic" aria-hidden="true">
          {icona}
        </span>
        <div className="t">
          <div>{titolo}</div>
          <div>{sotto}</div>
        </div>
      </div>
      <span className={`a${entrata ? " in" : ""}`}>{importo}</span>
    </div>
  );
}

function TooltipMese({ active, payload }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="db-tip">
      <b>{r.mese}</b>
      <div className="db-tip-r">
        <span>
          <i style={{ background: "var(--ent)" }} />
          Entrate
        </span>
        <span>{euro(r.entrate)}</span>
      </div>
      <div className="db-tip-r">
        <span>
          <i style={{ background: "var(--des)" }} />
          Uscite
        </span>
        <span>{euro(r.uscite)}</span>
      </div>
      <div className="db-tip-r tot">
        <span>Messo da parte</span>
        <span>{conSegno(r.netto)}</span>
      </div>
    </div>
  );
}

// Pastiglia oro col valore "messo da parte" solo sull'ultimo mese.
function EtichettaUltimo({ x, y, value, index, ultimo, oro, testo }) {
  if (index !== ultimo || x == null || y == null) return null;
  const lbl = conSegno(value, 0);
  const w = lbl.length * 7.6 + 14;
  const left = Math.max(4, x - w - 18);
  return (
    <g>
      <rect x={left} y={y - 11} width={w} height={22} rx={11} fill={oro} />
      <text x={left + w / 2} y={y + 4} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={testo} fontFamily="Inter, sans-serif">
        {lbl}
      </text>
    </g>
  );
}

/**
 * Il saldo in grande: si rimpicciolisce da solo se non entra nella
 * card, invece di uscirne. Euro e centesimi più piccoli.
 */
function NumeroAdattivo({ valore, max = 48, min = 18, colore, destra = false }) {
  const boxRef = useRef(null);
  const testoRef = useRef(null);
  const [intera, decimali] = Math.abs(valore).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).split(",");

  useLayoutEffect(() => {
    const box = boxRef.current;
    const testo = testoRef.current;
    if (!box || !testo) return;
    function adatta() {
      let dim = max;
      testo.style.fontSize = `${dim}px`;
      while (testo.scrollWidth > box.clientWidth && dim > min) {
        dim -= 1;
        testo.style.fontSize = `${dim}px`;
      }
    }
    adatta();
    const oss = new ResizeObserver(adatta);
    oss.observe(box);
    if (document.fonts) document.fonts.ready.then(adatta);
    return () => oss.disconnect();
  }, [valore, max, min]);

  return (
    <div ref={boxRef} style={{ width: destra ? "auto" : "100%", flex: destra ? "1 1 auto" : undefined, textAlign: destra ? "right" : "left", minWidth: 0, overflow: "hidden" }}>
      <span ref={testoRef} className="db-big" style={{ fontSize: max, color: colore }}>
        {valore < 0 ? "−" : ""}
        <span className="cur">€</span>
        {intera}
        <span className="dec">,{decimali}</span>
      </span>
    </div>
  );
}

/* ---------------------------------------------------------------
   Carte: patrimonio totale (carta di Bilancio) e una per conto.
   Sono carte "realistiche" ma generiche: nessun logo o design di
   banche vere, il nome del conto scritto in chiaro e il colore
   scelto in Impostazioni.
----------------------------------------------------------------*/
function Contactless() {
  return (
    <svg className="nfc" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M8.5 7.5a6 6 0 0 1 0 9M12 5a9.5 9.5 0 0 1 0 14M15.5 3a13 13 0 0 1 0 18" />
    </svg>
  );
}

function ImportoCarta({ valore }) {
  const [intera, decimali] = Math.abs(Number(valore) || 0)
    .toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" })
    .split(",");
  return (
    <div className="amt">
      {valore < 0 ? "−" : ""}
      <span className="c">€</span>
      {intera}
      <span className="d">,{decimali}</span>
    </div>
  );
}

function CartaPatrimonio({ totale }) {
  const oggi = new Date().toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, ".");
  return (
    <div className="cc p-card" aria-label={`Patrimonio totale ${euro(totale)}`}>
      <div className="top">
        <div className="brandmark">
          <span>B</span>Bilancio
        </div>
        <div className="kind" style={{ textAlign: "right" }}>
          Patrimonio
          <br />
          totale
        </div>
      </div>
      <div className="mid">
        <div className="chip" />
        <Contactless />
      </div>
      <div className="bot">
        <div style={{ minWidth: 0 }}>
          <div className="lbl2">Tutto quello che hai</div>
          <ImportoCarta valore={totale} />
        </div>
        <div className="tiny">al {oggi}</div>
      </div>
    </div>
  );
}

function sfondoCarta(colore) {
  return `linear-gradient(135deg, ${colore} 0%, color-mix(in srgb, ${colore} 55%, #000) 100%)`;
}

const dataBreve = (d) => new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });

function CartaConto({ conto, onClick }) {
  const Tag = onClick ? "button" : "div";
  const dal = conto.data_saldo_iniziale ? dataBreve(conto.data_saldo_iniziale) : null;
  return (
    <Tag type={onClick ? "button" : undefined} className="cc" onClick={onClick} aria-label={onClick ? `Apri ${conto.nome}` : undefined} style={{ background: sfondoCarta(conto.colore) }}>
      <div className="top">
        <div style={{ minWidth: 0 }}>
          <div className="name">{conto.nome}</div>
          <div className="kind">
            {conto.tipo || "Conto"}
            {conto.spendibile === false ? " · non spendibile" : ""}
          </div>
        </div>
        <Contactless />
      </div>
      <div className="mid">
        <div className="chip" />
      </div>
      <div className="bot">
        <div style={{ minWidth: 0 }}>
          <div className="lbl2">Saldo</div>
          <ImportoCarta valore={conto.saldo} />
        </div>
        {dal && <div className="tiny">dal {dal}</div>}
      </div>
    </Tag>
  );
}

function DettaglioConto({ conto, conti, transazioni, trasferimenti, onIndietro }) {
  const { movimenti, riepilogo } = movimentiConto(conto, transazioni, trasferimenti);
  const nomeConto = (id) => conti.find((cn) => cn.id === id)?.nome || "conto eliminato";
  const iniziale = Number(conto.saldo_iniziale) || 0;
  const dal = conto.data_saldo_iniziale ? dataBreve(conto.data_saldo_iniziale) : null;

  return (
    <>
      <button type="button" className="db-back" onClick={onIndietro}>
        ← Torna al patrimonio
      </button>
      <div className="db-acc-head">
        <div className="db-card" style={{ gap: 16 }}>
          <CartaConto conto={conto} />
          <div className="db-facts">
            {[
              ["Saldo iniziale", euro(iniziale), dal ? `al ${dal}` : "non impostato"],
              ["Entrate", euro(riepilogo.entrate), dal ? `dal ${dal}` : "in totale"],
              ["Uscite", euro(riepilogo.uscite), dal ? `dal ${dal}` : "in totale"],
              ["Trasferimenti", conSegno(riepilogo.trasferimentiIn - riepilogo.trasferimentiOut), `${euro(riepilogo.trasferimentiIn)} in · ${euro(riepilogo.trasferimentiOut)} out`],
            ].map(([t, v, sub]) => (
              <div key={t} className="db-fact">
                <div className="db-label">{t}</div>
                <div className="v">{v}</div>
                <div className="db-small">{sub}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="db-card db-flat" style={{ alignContent: "start" }}>
          <h2>Come si calcola</h2>
          <p className="db-small" style={{ fontSize: 13.5, lineHeight: 1.55, margin: 0 }}>
            Saldo iniziale ({euro(iniziale)}
            {dal ? ` al ${dal}` : ""}) + entrate − uscite di questo conto ± trasferimenti con gli altri conti = <b style={{ color: "var(--ink)" }}>{euro(conto.saldo)}</b>. Se non
            coincide con l'app della banca, correggi il saldo iniziale in Impostazioni → Conti oppure aggiungi il movimento che manca.
          </p>
          <p className="db-small" style={{ fontSize: 13.5, lineHeight: 1.55, margin: 0 }}>
            Nei conti ci sono solo <b>soldi liquidi</b>. Gli ETF del PAC non stanno in nessun conto: li conta il loro obiettivo in Patrimonio. Su Trade Republic resta solo la liquidità non investita.
          </p>
          {conto.spendibile === false && (
            <p className="db-small" style={{ fontSize: 13.5, lineHeight: 1.55, margin: 0 }}>
              Questo conto è segnato come <b>non spendibile</b>: conta nel patrimonio totale ma non nel "Disponibile sui conti".
            </p>
          )}
        </div>
      </div>
      <CrescitaConto conto={conto} transazioni={transazioni} trasferimenti={trasferimenti} />
      <section className="db-card">
        <div className="db-h">
          <h2>Movimenti del conto</h2>
          <span className="db-small">{movimenti.length} movimenti</span>
        </div>
        <div className="db-list">
          {movimenti.map((m) => {
            if (m.tipo === "trasferimento") {
              const t = m.trasferimento;
              return (
                <Riga
                  key={`tr-${m.id}`}
                  icona="⇄"
                  titolo={`${nomeConto(t.da_conto_id)} → ${nomeConto(t.a_conto_id)}`}
                  sotto={`${dataBreve(t.data)}${t.nota ? ` · ${t.nota}` : ""} · trasferimento, non conta nel budget`}
                  importo={conSegno(m.effetto)}
                  entrata={m.effetto > 0}
                />
              );
            }
            const t = m.transazione;
            const cat = separaEmoji(t.categorie?.sottocategoria || "");
            return <Riga key={`tx-${m.id}`} icona={cat.emoji} titolo={t.descrizione} sotto={`${dataBreve(t.data)} · ${cat.nome}`} importo={conSegno(m.effetto)} entrata={m.effetto > 0} />;
          })}
          <Riga icona="◷" titolo="Saldo iniziale" sotto={dal ? `${dal} · impostato in Impostazioni` : "non impostato · puoi metterlo in Impostazioni → Conti"} importo={euro(iniziale)} />
        </div>
      </section>
    </>
  );
}

/* ---------------------------------------------------------------
   Quanto è cresciuto un conto in un anno: saldo a fine anno (o oggi)
   meno saldo a inizio anno, con entrate, uscite, trasferimenti e la
   variazione mese per mese.
----------------------------------------------------------------*/
const NOMI_MESI_INTERI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

function CrescitaConto({ conto, transazioni, trasferimenti }) {
  const oggi = new Date();
  const annoOggi = oggi.getFullYear();
  const [anno, setAnno] = useState(annoOggi);
  const r = crescitaConto(conto, transazioni, trasferimenti, anno, oggi);
  const contati = r.mesi.filter((m) => m.conta);
  const dataLunga = (d) => new Date(d).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
  const migliore = contati.reduce((b, m) => (b == null || m.netto > b.netto ? m : b), null);
  const maxAbs = Math.max(1, ...contati.map((m) => Math.abs(m.netto)));
  const haNegativi = contati.some((m) => m.netto < 0);
  const H = 150;
  const zero = haNegativi ? H * 0.68 : H - 18;
  const spazio = zero - 18;
  const chiaveOggi = `${annoOggi}-${String(oggi.getMonth() + 1).padStart(2, "0")}`;

  return (
    <section className="db-card db-grow">
      <div className="db-h">
        <div>
          <h2>Quanto è cresciuto il conto</h2>
          <div className="db-small">Saldo a fine anno meno saldo a inizio anno: quello che è rimasto qui, dopo spese e trasferimenti.</div>
        </div>
        <SceltaPeriodo soloAnno vista="anno" setVista={() => {}} anno={anno} setAnno={setAnno} annoMin={r.primoAnno} annoMax={annoOggi} motivoMin={conto.data_saldo_iniziale ? `Il saldo iniziale è del ${dataLunga(conto.data_saldo_iniziale)} ${r.primoAnno}: prima il sito non conosce i soldi del conto` : undefined} />
      </div>
      {contati.length === 0 ? (
        <div className="db-small">Nessun mese da mostrare per il {anno}.</div>
      ) : (
        <>
          <div className="db-grow-hero">
            <div>
              <div className="db-grow-big" style={{ color: r.netto < 0 ? "var(--des)" : "var(--ris)" }}>
                {conSegno(r.netto)}
              </div>
              <div className="db-val-lead">
                {r.netto >= 0 ? "accumulati" : "persi"} su {conto.nome} nel {anno}
                {r.inCorso ? ", finora" : ""}
                {r.parteDa ? ` (dal ${dataLunga(r.parteDa)}, quando hai impostato il saldo iniziale)` : ""}: in media <b>{conSegno(r.mediaMensile)}</b> al mese.
              </div>
            </div>
            <div className="db-grow-flow">
              <div>
                <div className="db-label">{r.parteDa ? `Saldo iniziale · ${dataLunga(r.parteDa)}` : "Saldo al 1° gennaio"}</div>
                <div className="v">{euro(r.partenza)}</div>
              </div>
              <div className="arr" aria-hidden="true">
                →
              </div>
              <div>
                <div className="db-label">{r.inCorso ? `Saldo oggi · ${dataLunga(oggi)}` : "Saldo al 31 dicembre"}</div>
                <div className="v">{euro(r.arrivo)}</div>
              </div>
            </div>
          </div>
          <div className="db-tot db-grow-parts">
            {[
              ["Entrate", r.entrate, "var(--ent)", 1],
              ["Uscite", r.uscite, "var(--des)", -1],
              ["Trasferimenti in", r.trasferimentiIn, "var(--ris)", 1],
              ["Trasferimenti out", r.trasferimentiOut, "var(--ink-mute)", -1],
            ].map(([n, v, colr, segno]) => (
              <div key={n}>
                <span className="k">
                  <i style={{ background: colr }} />
                  {n}
                </span>
                <span className="v">{v ? conSegno(segno * v) : euro(0)}</span>
              </div>
            ))}
          </div>
          <div>
            <h3 className="db-val-sub">Mese per mese · {anno}</h3>
            <div className="db-grow-bars" style={{ height: H }} aria-label="Variazione del saldo per mese">
              <div className="zero" style={{ top: zero }} />
              {r.mesi.map((m) => {
                if (!m.conta) return <div key={m.chiave} className="col" />;
                const h = Math.max(2, (Math.abs(m.netto) / maxAbs) * spazio);
                const pos = m.netto >= 0;
                return (
                  <div key={m.chiave} className="col" title={`${m.mese}: ${conSegno(m.netto)}`}>
                    <span className="bar" style={{ top: pos ? zero - h : zero, height: h, background: pos ? "var(--ris)" : "var(--des)" }} />
                    <span className="t" style={{ top: pos ? zero - h - 16 : zero + h + 2 }}>
                      {conSegno(m.netto, 0)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="db-vbars-l">
              {r.mesi.map((m) => (
                <span key={m.chiave} className={m.chiave === chiaveOggi ? "sel" : ""}>
                  {m.mese.slice(0, 3)}
                </span>
              ))}
            </div>
          </div>
          {migliore && (
            <div className="db-val-tip">
              {r.inCorso ? (
                <>
                  Finora nel {anno} su {conto.nome} sono rimasti <b>{conSegno(r.netto)}</b>. Se sono soldi fermi, a fine anno puoi decidere di investirli.
                </>
              ) : (
                <>
                  Nel {anno} su {conto.nome} sono rimasti <b>{conSegno(r.netto)}</b>.
                </>
              )}{" "}
              Il mese migliore è stato {NOMI_MESI_INTERI[Number(migliore.chiave.slice(5, 7)) - 1]} ({conSegno(migliore.netto, 0)}).
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------
   Stili della Dashboard (classi con prefisso db- per non toccare
   il resto del sito). I colori arrivano come variabili CSS dal tema.
----------------------------------------------------------------*/
const CSS = `
.db { display: flex; flex-direction: column; gap: 20px; max-width: 1180px; margin: 0 auto; color: var(--ink); font-variant-numeric: tabular-nums; }
.db h1, .db h2 { font-family: 'Fraunces', serif; font-weight: 500; margin: 0; }
.db h1 { font-size: 26px; }
.db h2 { font-size: 16px; }
.db-greet p { margin: 4px 0 0; color: var(--ink-soft); font-size: 14px; }

.db-grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 16px; }
.db-card { background: var(--raised); border: 1px solid var(--line); border-radius: 18px; padding: 20px; box-shadow: var(--shadow); min-width: 0; display: flex; flex-direction: column; gap: 14px; }
.db-flat { background: var(--surface); box-shadow: none; }
.db-kpis { grid-column: span 12; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.db-budget { grid-column: span 7; }
.db-goal { grid-column: span 5; }
.db-cat, .db-trend, .db-val { grid-column: span 12; }
.db-sub, .db-last { grid-column: span 6; }
@media (max-width: 980px) {
  .db-hero, .db-kpis, .db-budget, .db-goal { grid-column: span 12; }
}
@media (max-width: 640px) {
  .db-kpis { grid-template-columns: minmax(0, 1fr); }
  .db-sub, .db-last { grid-column: span 12; }
}

.db-h { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.db-label { font-size: 12px; font-weight: 500; color: var(--ink-soft); display: flex; align-items: center; }
.db-small { font-size: 12px; color: var(--ink-soft); }
.db-hint { font-size: 12.5px; color: var(--ink-soft); line-height: 1.5; max-width: 42ch; margin-top: 4px; }
.db-row-wrap { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.db-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; margin-right: 6px; }

.db-hero-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.db-big { display: inline-block; white-space: nowrap; font-family: 'Inter', sans-serif; font-weight: 600; letter-spacing: -0.02em; line-height: 1; }
.db-big .cur { font-size: .52em; font-weight: 500; vertical-align: .6em; margin-right: .1em; color: var(--ink-soft); }
.db-big .dec { font-size: .48em; font-weight: 500; vertical-align: .8em; color: var(--ink-soft); }
.db-pill { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 500; padding: 4px 9px; border-radius: 20px; }
.db-pill.up { background: color-mix(in srgb, var(--ris) 14%, transparent); color: var(--ris); }
.db-pill.down { background: color-mix(in srgb, var(--des) 14%, transparent); color: var(--des); }

.db-kpi { gap: 8px; padding: 18px; justify-content: space-between; }
.db-kpi-v { font-size: 24px; font-weight: 600; letter-spacing: -0.01em; }
.db-stack { display: flex; height: 6px; border-radius: 4px; overflow: hidden; gap: 2px; background: var(--line-soft); }
.db-stack span { display: block; height: 100%; }
.db-mini { display: flex; align-items: flex-end; gap: 4px; height: 44px; margin-top: 6px; }
.db-mini span { flex: 1; border-radius: 3px 3px 0 0; opacity: .35; }
.db-mini span:last-child { opacity: 1; }
.db-mini-l { display: flex; justify-content: space-between; gap: 8px; font-size: 10.5px; color: var(--ink-mute); margin-top: 4px; }

.db-left-big { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.db-left-big .amt { font-size: 32px; font-weight: 600; letter-spacing: -0.02em; }
.db-left-big .txt { color: var(--ink-soft); font-size: 13px; }
.db-meters { display: flex; flex-direction: column; gap: 16px; }
.db-meter-h { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 7px; font-size: 13px; flex-wrap: wrap; }
.db-meter-h .who { display: flex; align-items: center; gap: 8px; font-weight: 500; }
.db-meter-h .who i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.db-meter-h .perc { color: var(--ink-mute); font-weight: 400; }
.db-meter-h .vals { font-size: 12px; color: var(--ink-soft); }
.db-meter-h .vals b { color: var(--ink); font-weight: 600; }
.db-track { position: relative; height: 10px; border-radius: 5px; background: var(--line-soft); }
.db-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 5px; transition: width .6s ease; }
.db-pace { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--ink); opacity: .55; border-radius: 1px; }
.db-meter-f { font-size: 11.5px; color: var(--ink-soft); margin-top: 6px; }
.db-meter-f b { color: var(--ink); font-weight: 500; }
.db-legend-pace { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--ink-soft); }
.db-legend-pace i { width: 2px; height: 12px; background: var(--ink); opacity: .55; display: inline-block; }

.db-goals { display: flex; flex-direction: column; gap: 14px; }
.db-goal-h { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; margin-bottom: 6px; }
.db-goal-h span:last-child { color: var(--ink-soft); font-size: 12px; white-space: nowrap; }

.db-macro-cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 28px; }
@media (max-width: 860px) { .db-macro-cols { grid-template-columns: minmax(0, 1fr); } }
.db-mcol { display: flex; flex-direction: column; gap: 11px; min-width: 0; }
.db-mcol-h { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 8px; border-bottom: 2px solid var(--mc); }
.db-mcol-h .n { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 13px; }
.db-mcol-h .n i { width: 10px; height: 10px; border-radius: 3px; background: var(--mc); display: inline-block; }
.db-mcol-h .t { font-size: 13px; font-weight: 600; }
.db-mcol-h .t small { font-weight: 400; color: var(--ink-soft); font-size: 11.5px; margin-left: 4px; }
.db-catrow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: center; font-size: 13px; }
.db-catrow .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.db-catrow .amt { font-weight: 500; white-space: nowrap; }
.db-catrow .pct { color: var(--ink-mute); font-weight: 400; font-size: 11.5px; margin-left: 6px; }
.db-catrow .bar { grid-column: 1 / -1; height: 8px; border-radius: 4px; background: var(--line-soft); overflow: hidden; }
.db-catrow .bar span { display: block; height: 100%; border-radius: 4px; transition: width .6s ease; }

.db-seg { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.db-seg button { font-size: 12px; padding: 5px 10px; color: var(--ink-soft); }
.db-seg button[aria-pressed="true"] { background: var(--gold); color: var(--surface); }
.db-legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12px; color: var(--ink-soft); }
.db-legend span { display: inline-flex; align-items: center; gap: 6px; }
.db-legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.db-legend i.line { height: 2px; width: 14px; border-radius: 1px; }

.db-vals-wrap { overflow-x: auto; min-width: 0; width: 100%; }
.db-vtab .fut { color: var(--ink-mute); }
.db-vtab .tot { font-weight: 600; border-left: 1px solid var(--line-soft); padding-left: 10px; }
.db-trend-ctl { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.db-year { display: inline-flex; align-items: center; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.db-year button { width: 32px; min-height: 30px; font-size: 16px; color: var(--ink-soft); }
.db-year button:hover:not(:disabled) { background: var(--gold-soft); color: var(--ink); }
.db-year button:disabled { opacity: .35; cursor: default; }
.db-year span { min-width: 50px; text-align: center; font-weight: 600; font-size: 13px; }
.db-tot { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 20px; }
@media (max-width: 640px) { .db-tot { grid-template-columns: repeat(2, minmax(0, 1fr)); } .db-tot > div:last-child { grid-column: 1 / -1; } }
.db-tot > div { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.db-tot .k { display: flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--ink-soft); }
.db-tot .k i { width: 9px; height: 9px; border-radius: 3px; flex: none; }
.db-tot .v { font-size: 20px; font-weight: 600; }
.db-tot .v small { font-size: 12.5px; font-weight: 400; color: var(--ink-soft); }
.db-val-hero { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 20px; align-items: center; }
@media (max-width: 760px) { .db-val-hero { grid-template-columns: minmax(0, 1fr); } }
.db-val-big { font-size: clamp(28px, 6vw, 40px); font-weight: 600; letter-spacing: -.02em; line-height: 1.05; color: var(--des); }
.db-val-lead { font-size: 14px; color: var(--ink-soft); margin-top: 4px; line-height: 1.5; }
.db-val-lead b { color: var(--ink); }
.db-val-stack { display: flex; height: 16px; border-radius: 8px; overflow: hidden; gap: 2px; background: var(--line-soft); }
.db-val-stack span { display: block; height: 100%; }
.db-val-leg { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 18px; margin-top: 12px; }
.db-val-leg > div { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.db-val-leg .k { display: flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--ink-soft); }
.db-val-leg .k i { width: 9px; height: 9px; border-radius: 3px; flex: none; }
.db-val-leg .v { font-size: 16px; font-weight: 600; }
.db-val-cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
@media (max-width: 760px) { .db-val-cols { grid-template-columns: minmax(0, 1fr); } }
.db-val-sub { font-family: 'Fraunces', serif; font-weight: 500; font-size: 15px; margin: 0 0 10px; }
.db-vbars { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 5px; align-items: end; height: 140px; }
.db-vbars .col { display: flex; flex-direction: column; justify-content: flex-end; height: 100%; gap: 1px; border-radius: 3px 3px 0 0; overflow: hidden; padding: 0; border: 0; background: none; transition: opacity .15s; }
.db-vbars .col:not(:disabled):hover { opacity: .8; }
.db-vbars .col:disabled { cursor: default; }
.db-vbars .col.dim { opacity: .35; }
.db-vbars .col.sel { box-shadow: 0 0 0 2px var(--gold); }
.db-vbars .col:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.db-vbars-l .sel { color: var(--ink); font-weight: 600; }
.db-val-focus { display: inline-flex; align-items: center; gap: 4px; padding: 0 4px 0 12px; min-height: 32px; border-radius: 20px; background: var(--gold-soft); border: 1px solid var(--gold); font-size: 13px; font-weight: 600; }
.db-val-focus button { width: 26px; height: 26px; border-radius: 50%; font-size: 16px; color: var(--ink-soft); }
.db-val-focus button:hover { background: var(--gold-soft); color: var(--ink); }
.db-vbars .col span { display: block; flex: none; }
.db-vbars-l { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 5px; font-size: 11px; color: var(--ink-mute); text-align: center; margin-top: 4px; }
.db-grow-hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 22px; align-items: center; }
@media (max-width: 760px) { .db-grow-hero { grid-template-columns: minmax(0, 1fr); } }
.db-grow-big { font-size: clamp(28px, 6vw, 40px); font-weight: 600; letter-spacing: -.02em; line-height: 1.05; }
.db-grow-flow { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 10px; align-items: center; background: var(--surface); border: 1px solid var(--line-soft); border-radius: 14px; padding: 14px; }
.db-grow-flow .v { font-size: 18px; font-weight: 600; }
.db-grow-flow .arr { color: var(--ink-mute); font-size: 18px; }
.db-grow-parts { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.db-grow-parts .v { font-size: 16px; }
@media (max-width: 640px) { .db-grow-parts { grid-template-columns: repeat(2, minmax(0, 1fr)); } .db-grow-parts > div:last-child { grid-column: auto; } }
.db-grow-bars { position: relative; display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 6px; }
.db-grow-bars .zero { position: absolute; left: 0; right: 0; border-top: 1px solid var(--line); }
.db-grow-bars .col { position: relative; height: 100%; }
.db-grow-bars .bar { position: absolute; left: 12%; right: 12%; border-radius: 3px; }
.db-grow-bars .t { position: absolute; left: -10px; right: -10px; text-align: center; font-size: 10.5px; color: var(--ink-soft); font-weight: 600; white-space: nowrap; }
@media (max-width: 560px) { .db-grow-bars .t { display: none; } }
.db-val-tip { font-size: 13px; color: var(--ink-soft); line-height: 1.5; background: var(--gold-soft); border-radius: 12px; padding: 12px 14px; }
.db-val-tip b { color: var(--ink); }
.db-vtab { width: 100%; border-collapse: collapse; font-size: 12.5px; min-width: 520px; }
.db-vtab th, .db-vtab td { padding: 7px 6px; text-align: right; white-space: nowrap; }
.db-vtab th { font-weight: 500; color: var(--ink-soft); font-size: 11.5px; letter-spacing: .03em; text-transform: uppercase; }
.db-vtab th:first-child, .db-vtab td:first-child { text-align: left; color: var(--ink-soft); font-weight: 500; }
.db-vtab tr + tr td { border-top: 1px solid var(--line-soft); }
.db-vtab td i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; margin-right: 6px; }
.db-vtab .pos { color: var(--ris); font-weight: 600; }
.db-vtab .neg { color: var(--des); font-weight: 600; }
.db-vtab .cur { background: var(--gold-soft); }

.db-tip { background: var(--raised); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; font-size: 12px; box-shadow: 0 8px 24px -12px rgba(0,0,0,.4); min-width: 170px; color: var(--ink); }
.db-tip b { display: block; font-family: 'Fraunces', serif; font-weight: 500; font-size: 13px; margin-bottom: 6px; }
.db-tip-r { display: flex; justify-content: space-between; gap: 14px; }
.db-tip-r i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; margin-right: 6px; }
.db-tip-r.tot { margin-top: 4px; padding-top: 4px; border-top: 1px solid var(--line); font-weight: 600; }

.db-sub-total { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.db-sub-total .v { font-size: 26px; font-weight: 600; }
.db-list { display: flex; flex-direction: column; }
.db-riga { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid var(--line-soft); font-size: 13px; }
.db-riga:first-child { border-top: 0; padding-top: 0; }
.db-riga .l { display: flex; align-items: center; gap: 10px; min-width: 0; }
.db-riga .ic { width: 30px; height: 30px; border-radius: 9px; background: var(--surface); border: 1px solid var(--line); display: grid; place-items: center; font-size: 14px; flex: none; }
.db-riga .t { min-width: 0; }
.db-riga .t div:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.db-riga .t div:last-child { font-size: 11.5px; color: var(--ink-soft); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.db-riga .a { font-weight: 500; white-space: nowrap; }
.db-riga .a.in { color: var(--ris); }
@media (prefers-reduced-motion: reduce) { .db-fill, .db-catrow .bar span { transition: none; } }

/* patrimonio e carte */
.db-patr { grid-column: span 12; gap: 18px; }
.db-patr-top { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 22px; align-items: center; }
@media (max-width: 820px) { .db-patr-top { grid-template-columns: minmax(0, 1fr); } }
.db-comp-box { display: grid; gap: 14px; }
.db-comp { display: flex; height: 12px; border-radius: 6px; overflow: hidden; gap: 2px; background: var(--line-soft); }
.db-comp span { display: block; height: 100%; }
.db-comp-leg { display: flex; flex-wrap: wrap; gap: 10px 22px; }
.db-comp-leg div { display: flex; flex-direction: column; gap: 2px; }
.db-comp-leg .k { display: flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--ink-soft); }
.db-comp-leg .k i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.db-comp-leg .v { font-size: 17px; font-weight: 600; }
.db-spend { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }
.db-toggle { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; border-top: 1px solid var(--line-soft); margin: 0 -20px -20px; width: calc(100% + 40px); border-radius: 0 0 18px 18px; font-weight: 600; font-size: 14px; color: var(--gold); }
.db-toggle:hover { background: var(--gold-soft); }
.db-toggle .chev { transition: transform .2s; }
.db-patr.open .db-toggle { border-radius: 0; border-bottom: 1px solid var(--line-soft); margin-bottom: 0; }
.db-patr.open .chev { transform: rotate(180deg); }
.db-accts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 22px; }
@media (max-width: 820px) { .db-accts { grid-template-columns: minmax(0, 1fr); } }
.db-grp h3 { font-family: 'Fraunces', serif; font-weight: 500; font-size: 16px; margin: 0; display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 8px; border-bottom: 2px solid var(--gc); }
.db-grp h3 small { font-family: 'Inter', sans-serif; font-size: 15px; font-weight: 600; }
.db-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 14px; }
.db-row:last-child { border-bottom: 0; }
.db-row .num { font-weight: 600; white-space: nowrap; }
.db-acards { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(250px, 320px); gap: 16px; overflow-x: auto; padding: 12px 2px 14px; scroll-snap-type: x mandatory; }
.db-acards > * { scroll-snap-align: start; }

.cc { position: relative; aspect-ratio: 1.586; width: 100%; max-width: 440px; border-radius: 18px; padding: 5.5% 6.5%; color: #fff; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; box-shadow: 0 18px 40px -22px rgba(0,0,0,.65), inset 0 1px 0 rgba(255,255,255,.25); isolation: isolate; text-align: left; border: 0; font: inherit; }
.cc::before { content: ""; position: absolute; inset: 0; z-index: -1; background: radial-gradient(120% 90% at 100% 0%, rgba(255,255,255,.22), transparent 55%), radial-gradient(90% 70% at 0% 100%, rgba(0,0,0,.25), transparent 60%); }
.cc::after { content: ""; position: absolute; inset: 0; z-index: -1; background: repeating-linear-gradient(115deg, rgba(255,255,255,.03) 0 2px, transparent 2px 7px); }
button.cc { cursor: pointer; transition: transform .15s; }
button.cc:hover { transform: translateY(-3px); }
button.cc:focus-visible { outline: 3px solid var(--gold); outline-offset: 3px; }
.cc .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.cc .name { font-weight: 700; font-size: clamp(15px, 2.4vw, 19px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cc .kind { font-size: 12px; opacity: .8; margin-top: 2px; }
.cc .mid { display: flex; align-items: center; gap: 12px; }
.cc .chip { width: 16%; max-width: 52px; aspect-ratio: 1.3; border-radius: 7px; background: linear-gradient(135deg, #f6e3a1, #c9a44c 45%, #f1d98a 60%, #b48a33); position: relative; box-shadow: inset 0 0 0 1px rgba(0,0,0,.12); }
.cc .chip::before { content: ""; position: absolute; inset: 22% 30%; border: 1px solid rgba(0,0,0,.18); border-radius: 3px; }
.cc .chip::after { content: ""; position: absolute; left: 0; right: 0; top: 50%; border-top: 1px solid rgba(0,0,0,.18); }
.cc .nfc { width: 26px; height: 26px; opacity: .85; flex: none; }
.cc .lbl2 { font-size: 12px; opacity: .8; }
.cc .amt { font-size: clamp(22px, 4.4vw, 34px); font-weight: 600; letter-spacing: -.01em; line-height: 1.05; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cc .amt .c { font-size: .52em; font-weight: 500; vertical-align: .6em; margin-right: .08em; opacity: .75; }
.cc .amt .d { font-size: .48em; font-weight: 500; vertical-align: .8em; opacity: .75; }
.cc .bot { display: flex; justify-content: space-between; align-items: flex-end; gap: 10px; }
.cc .tiny { font-size: 11px; opacity: .75; text-align: right; flex: none; }
.p-card { max-width: 520px; background: linear-gradient(135deg, #2a2112 0%, #5a4519 38%, #a97a22 62%, #3a2d12 100%); color: #fbf3dc; }
.p-card .brandmark { display: flex; align-items: center; gap: 8px; font-family: 'Fraunces', serif; font-size: clamp(16px, 2.6vw, 21px); }
.p-card .brandmark span { width: 26px; height: 26px; border-radius: 50%; border: 1.5px solid #f1d98a; display: grid; place-items: center; font-size: 13px; }

/* dettaglio conto */
.db-back { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; font-weight: 600; color: var(--gold); font-size: 14px; align-self: flex-start; }
.db-acc-head { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 16px; }
@media (max-width: 760px) { .db-acc-head { grid-template-columns: minmax(0, 1fr); } }
.db-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.db-fact { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }
.db-fact .v { font-size: 18px; font-weight: 600; margin-top: 2px; }
`;
