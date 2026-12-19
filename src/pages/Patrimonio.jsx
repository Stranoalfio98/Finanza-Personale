import React, { useEffect, useState } from "react";
import { PALETTE, MACRO, inputStyle } from "../theme.js";
import {
  patrimonioNetto,
  totaleObiettivi,
  conPatrimonio,
  conSaldiConti,
  tappePatrimonio,
  aVersamenti,
  MISURE_OBIETTIVO,
  collegaVersamentiAObiettivi,
  accumulatoObiettivo,
  statoVisibileObiettivo,
  progressoObiettivo,
  validaObiettivo,
  validaBuono,
  TIPI_PATRIMONIO,
  progressoVoce,
  saldiConti,
  totaleConti,
} from "../calc.js";
import {
  datiSaldi,
  listaObiettivi,
  creaObiettivo,
  aggiornaObiettivo,
  aggiornaStatoObiettivo,
  eliminaObiettivo,
  listaVersamentiObiettivi,
  listaBuoni,
  creaBuono,
  aggiornaBuono,
  aggiornaStatoBuono,
  eliminaBuono,
} from "../lib/api.js";

const ROSSO = "#A6403A";
const euro = (v, d = 2) => `€${Number(v).toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" })}`;

export default function Patrimonio({ theme = "light" }) {
  const c = PALETTE[theme];

  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState(null);
  const [saldi, setSaldi] = useState([]);
  const [obiettivi, setObiettivi] = useState([]);
  const [buoni, setBuoni] = useState([]);

  useEffect(() => {
    carica();
  }, []);

  async function carica() {
    setCaricamento(true);
    setErrore(null);
    try {
      const [d, o, v, b] = await Promise.all([datiSaldi(), listaObiettivi(), listaVersamentiObiettivi(), listaBuoni()]);
      setSaldi(saldiConti(d.conti, d.transazioni, d.trasferimenti));
      setObiettivi(collegaVersamentiAObiettivi(o, v));
      setBuoni(b);
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a caricare il patrimonio.");
    } finally {
      setCaricamento(false);
    }
  }

  if (caricamento) {
    return <div style={{ color: c.inkSoft, fontSize: 13 }}>Caricamento…</div>;
  }

  const saldo = totaleConti(saldi);
  const netto = patrimonioNetto(saldo, buoni, obiettivi);
  const inObiettivi = totaleObiettivi(obiettivi);
  const inVoci = netto - saldo - inObiettivi;
  const obiettiviCalcolati = conSaldiConti(conPatrimonio(obiettivi, netto), saldi);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <style>{CSS_OB}</style>
      {errore && (
        <div style={{ fontSize: 13, color: ROSSO, background: "#A6403A15", border: "1px solid #A6403A40", borderRadius: 8, padding: "10px 14px" }}>{errore}</div>
      )}

      <div style={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 16, padding: 20 }}>
        <div style={{ fontSize: 13, color: c.inkSoft }}>Patrimonio netto totale</div>
        <div style={{ fontFamily: "'Fraunces', serif", fontSize: 32, marginTop: 4 }}>{euro(netto)}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 20px", fontSize: 12, color: c.inkSoft, marginTop: 8 }}>
          <span>
            Conti: <strong style={{ color: c.ink, fontWeight: 500 }}>{euro(saldo)}</strong>
          </span>
          <span>
            Obiettivi a versamenti: <strong style={{ color: c.ink, fontWeight: 500 }}>{euro(inObiettivi)}</strong>
          </span>
          <span>
            Libretto, buoni, obbligazioni e trading: <strong style={{ color: c.ink, fontWeight: 500 }}>{euro(inVoci)}</strong>
          </span>
        </div>
      </div>

      <SezioneObiettivi c={c} theme={theme} obiettivi={obiettiviCalcolati} conti={saldi} patrimonio={netto} setErrore={setErrore} ricarica={carica} />
      <SezioneBuoni c={c} theme={theme} buoni={buoni} setBuoni={setBuoni} setErrore={setErrore} />
    </div>
  );
}

/* ---------------------------------------------------------------
   OBIETTIVI, in due gruppi:
   - Tappe del patrimonio: seguono il patrimonio netto totale
   - Obiettivi di risparmio: con i versamenti collegati oppure con il
     saldo di un conto (es. il pocket)
----------------------------------------------------------------*/
function SezioneObiettivi({ c, theme, obiettivi, conti, patrimonio, setErrore, ricarica }) {
  const [aperto, setAperto] = useState(null); // obiettivo esistente, oppure { nuovo: true, misura }
  const [showArchivio, setShowArchivio] = useState(false);

  const { tappe, prossima, mancante } = tappePatrimonio(obiettivi, patrimonio);
  const risparmio = obiettivi.filter((o) => o.misura !== "patrimonio");
  const attivi = risparmio.filter((o) => statoVisibileObiettivo(o) !== "Archiviato");
  const archiviati = risparmio.filter((o) => statoVisibileObiettivo(o) === "Archiviato");
  const visibili = showArchivio ? archiviati : attivi;
  const nomeConto = (id) => conti.find((cn) => cn.id === id)?.nome || "un conto";

  // Scala "compressa" (logaritmica): così 50k e 500k stanno sulla stessa barra.
  const massimo = Math.max(patrimonio, ...tappe.map((t) => Number(t.target)), 20000) * 1.08;
  const lo = Math.log10(10000);
  const hi = Math.log10(massimo);
  const pos = (v) => Math.max(0, Math.min(100, ((Math.log10(Math.max(v, 10000)) - lo) / (hi - lo)) * 100));
  const k = (v) => (v >= 1000 ? `€${Math.round(v / 1000).toLocaleString("it-IT")}k` : euro(v, 0));

  return (
    <>
      <section className="ob-card" style={{ "--ob-line": c.line, "--ob-line2": theme === "dark" ? "#253040" : "#E8E2D0", "--ob-gold": c.gold, "--ob-soft": c.inkSoft, "--ob-ink": c.ink, "--ob-raised": c.surfaceRaised, "--ob-surface": c.surface }}>
        <div className="ob-head">
          <div>
            <div className="ob-title">Tappe del patrimonio</div>
            <div className="ob-sub">Seguono da sole il patrimonio netto totale: non servono transazioni.</div>
          </div>
          <button className="ob-btn" type="button" onClick={() => setAperto({ nuovo: true, misura: "patrimonio" })}>
            + Nuova tappa
          </button>
        </div>

        {tappe.length === 0 ? (
          <div className="ob-sub" style={{ padding: "6px 0" }}>Nessuna tappa. Creane una, per esempio €50.000.</div>
        ) : (
          <>
            <div className="ob-ladder" aria-hidden="true">
              <div className="ob-rail" />
              <div className="ob-fill" style={{ width: `${pos(patrimonio)}%` }} />
              {tappe.map((t) => {
                const fatto = Number(t.target) <= patrimonio;
                return (
                  <div key={t.id} className={`ob-stop${fatto ? " done" : t === prossima ? " next" : ""}`} style={{ left: `${pos(Number(t.target))}%` }}>
                    <i />
                    <span>{k(Number(t.target))}</span>
                  </div>
                );
              })}
              <div className="ob-you" style={{ left: `${pos(patrimonio)}%` }}>
                oggi {euro(patrimonio, 0)}
              </div>
            </div>

            <div className="ob-next">
              {prossima ? (
                <>
                  <div>
                    <div className="ob-sub">Prossima tappa · {prossima.nome}</div>
                    <b>mancano {euro(mancante, 0)}</b>
                  </div>
                  <div className="ob-sub">
                    {Math.round((patrimonio / Number(prossima.target)) * 100)}% di {euro(Number(prossima.target), 0)}
                  </div>
                </>
              ) : (
                <b>Hai raggiunto tutte le tappe.</b>
              )}
            </div>

            <div className="ob-miles">
              {tappe.map((t) => {
                const p = Math.min(100, (patrimonio / Number(t.target)) * 100);
                const fatto = Number(t.target) <= patrimonio;
                return (
                  <button key={t.id} type="button" className="ob-mile" onClick={() => setAperto(t)}>
                    <span className="ob-sub">{t.nome}</span>
                    <span className="v">{euro(Number(t.target), 0)}</span>
                    <span className="ob-bar">
                      <span style={{ width: `${p}%`, background: fatto ? MACRO.Risparmio[theme] : c.gold }} />
                    </span>
                    <span className="ob-sub">{fatto ? "Raggiunta" : `${p.toFixed(0)}% · mancano ${euro(Number(t.target) - patrimonio, 0)}`}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      <section className="ob-card" style={{ "--ob-line": c.line, "--ob-line2": theme === "dark" ? "#253040" : "#E8E2D0", "--ob-gold": c.gold, "--ob-soft": c.inkSoft, "--ob-ink": c.ink, "--ob-raised": c.surfaceRaised, "--ob-surface": c.surface }}>
        <div className="ob-head">
          <div>
            <div className="ob-title">Obiettivi di risparmio</div>
            <div className="ob-sub">Si riempiono con i versamenti che colleghi alle transazioni, oppure seguono il saldo di un conto.</div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="ob-ghost" type="button" aria-pressed={showArchivio} onClick={() => setShowArchivio(!showArchivio)}>
              Archivio ({archiviati.length})
            </button>
            {!showArchivio && (
              <button className="ob-btn" type="button" onClick={() => setAperto({ nuovo: true, misura: "versamenti" })}>
                + Nuovo obiettivo
              </button>
            )}
          </div>
        </div>

        {visibili.length === 0 && <div className="ob-sub" style={{ padding: "6px 0" }}>{showArchivio ? "Nessun obiettivo archiviato." : "Nessun obiettivo attivo."}</div>}
        <div style={{ display: "grid", gap: 10 }}>
          {visibili.map((o) => {
            const v = accumulatoObiettivo(o);
            const p = progressoObiettivo(o);
            const target = Number(o.target);
            const segueConto = o.misura === "conto";
            const stato = statoVisibileObiettivo(o);
            return (
              <button key={o.id} type="button" className="ob-goal" onClick={() => setAperto(o)} style={{ opacity: stato === "In pausa" ? 0.6 : 1 }}>
                <div>
                  <div className="nm">{o.nome}</div>
                  <div className="how">
                    <span className="ob-chip">{segueConto ? `segue ${nomeConto(o.conto_id)}` : "versamenti"}</span>
                    {!segueConto && o.storico?.length > 0 && <span>{o.storico.length} versamenti collegati</span>}
                    {stato === "In pausa" && <span>in pausa</span>}
                  </div>
                </div>
                <span className="ob-bar" style={{ height: 8 }}>
                  <span style={{ width: `${p}%`, background: stato === "Archiviato" ? MACRO.Risparmio[theme] : segueConto ? MACRO.Entrate[theme] : c.gold }} />
                </span>
                <span className="val">
                  {euro(v, 0)} / {euro(target, 0)}
                  <small>
                    {p.toFixed(0)}% · {v >= target ? "raggiunto" : `mancano ${euro(target - v, 0)}`}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {aperto && <ModaleObiettivo c={c} theme={theme} obiettivo={aperto} conti={conti} onChiudi={() => setAperto(null)} ricarica={ricarica} setErrore={setErrore} />}
    </>
  );
}

function ModaleObiettivo({ c, theme, obiettivo, conti, onChiudi, ricarica, setErrore }) {
  const nuovo = Boolean(obiettivo.nuovo);
  const [form, setForm] = useState({
    nome: nuovo ? "" : obiettivo.nome,
    target: nuovo ? "" : String(obiettivo.target),
    misura: obiettivo.misura || "versamenti",
    conto_id: obiettivo.conto_id || conti.find((cn) => cn.spendibile === false)?.id || conti[0]?.id || "",
    iniziale: !nuovo && Number(obiettivo.iniziale) > 0 ? String(obiettivo.iniziale) : "",
  });
  const [modifica, setModifica] = useState(nuovo);
  const [errori, setErrori] = useState({});
  const [inCorso, setInCorso] = useState(false);
  const [confermaElimina, setConfermaElimina] = useState(false);

  async function salva() {
    const e = validaObiettivo(form);
    setErrori(e);
    if (Object.keys(e).length > 0) return;
    setInCorso(true);
    try {
      if (nuovo) await creaObiettivo(form);
      else await aggiornaObiettivo(obiettivo.id, form);
      await ricarica();
      onChiudi();
    } catch (err) {
      setErrori({ generico: err.message || "Non sono riuscito a salvare. Hai eseguito i passi SQL su Supabase?" });
    } finally {
      setInCorso(false);
    }
  }

  async function togglePausa() {
    try {
      await aggiornaStatoObiettivo(obiettivo.id, obiettivo.stato === "Attivo" ? "In pausa" : "Attivo");
      await ricarica();
      onChiudi();
    } catch (err) {
      setErrore(err.message || "Non sono riuscito ad aggiornare l'obiettivo.");
    }
  }

  async function elimina() {
    try {
      await eliminaObiettivo(obiettivo.id);
      await ricarica();
      onChiudi();
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a eliminare l'obiettivo.");
    }
  }

  const DESCR = {
    versamenti: "Si riempie con le transazioni che colleghi (es. il PAC) più il già accumulato.",
    conto: "Segue da solo il saldo del conto che scegli (es. il pocket). Niente transazioni da collegare.",
    patrimonio: "Una tappa: segue il patrimonio netto totale.",
  };
  const etichetta = { fontSize: 11, color: c.inkSoft };
  const valore = nuovo ? 0 : accumulatoObiettivo(obiettivo);

  return (
    <div onClick={onChiudi} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 16 }}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} style={{ background: c.surfaceRaised, border: `1px solid ${c.line}`, borderRadius: 16, width: "min(480px, 100%)", maxHeight: "90vh", overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 14, color: c.ink }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <div>
            <div style={{ fontFamily: "'Fraunces', serif", fontSize: 18 }}>{nuovo ? (form.misura === "patrimonio" ? "Nuova tappa" : "Nuovo obiettivo") : obiettivo.nome}</div>
            {!nuovo && (
              <div style={{ fontSize: 12, color: c.inkSoft, marginTop: 2 }}>
                {euro(valore, 0)} di {euro(Number(obiettivo.target), 0)} · {statoVisibileObiettivo(obiettivo)}
              </div>
            )}
          </div>
          <button onClick={onChiudi} aria-label="Chiudi" style={{ fontSize: 20, color: c.inkSoft, lineHeight: 1 }}>
            ×
          </button>
        </div>

        {modifica ? (
          <>
            <div>
              <label style={etichetta}>Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} style={inputStyle(c, errori.nome)} placeholder={form.misura === "patrimonio" ? "es. Obiettivo 1 - Patrimonio" : "es. Fondo Auto"} />
              {errori.nome && <div style={{ fontSize: 11, color: ROSSO, marginTop: 3 }}>{errori.nome}</div>}
            </div>
            <div>
              <label style={etichetta}>Target (€)</label>
              <input type="number" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} style={inputStyle(c, errori.target)} placeholder="10000" />
              {errori.target && <div style={{ fontSize: 11, color: ROSSO, marginTop: 3 }}>{errori.target}</div>}
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              <span style={etichetta}>Come si misura</span>
              {Object.entries(MISURE_OBIETTIVO).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={form.misura === k}
                  onClick={() => setForm({ ...form, misura: k })}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "auto minmax(0,1fr)",
                    gap: "2px 12px",
                    textAlign: "left",
                    border: `1.5px solid ${form.misura === k ? c.gold : c.line}`,
                    background: form.misura === k ? `${c.gold}1F` : "transparent",
                    borderRadius: 12,
                    padding: "10px 12px",
                  }}
                >
                  <span style={{ width: 16, height: 16, borderRadius: "50%", border: form.misura === k ? `5px solid ${c.gold}` : `2px solid ${c.line}`, marginTop: 2, gridRow: "span 2" }} />
                  <b style={{ fontWeight: 600, fontSize: 14 }}>{l}</b>
                  <span style={{ fontSize: 12, color: c.inkSoft }}>{DESCR[k]}</span>
                </button>
              ))}
            </div>
            {form.misura === "conto" && (
              <div>
                <label style={etichetta}>Quale conto</label>
                <select value={form.conto_id} onChange={(e) => setForm({ ...form, conto_id: e.target.value })} style={inputStyle(c, errori.conto_id)}>
                  {conti.map((cn) => (
                    <option key={cn.id} value={cn.id}>
                      {cn.nome} · {euro(cn.saldo, 0)}
                    </option>
                  ))}
                </select>
                {errori.conto_id && <div style={{ fontSize: 11, color: ROSSO, marginTop: 3 }}>{errori.conto_id}</div>}
              </div>
            )}
            {form.misura === "versamenti" && (
              <div>
                <label style={etichetta}>Già accumulato prima di Bilancio (€, facoltativo)</label>
                <input type="number" step="0.01" value={form.iniziale} onChange={(e) => setForm({ ...form, iniziale: e.target.value })} style={inputStyle(c, errori.iniziale)} placeholder="0" />
                {errori.iniziale && <div style={{ fontSize: 11, color: ROSSO, marginTop: 3 }}>{errori.iniziale}</div>}
              </div>
            )}
            {errori.generico && <div style={{ fontSize: 12, color: ROSSO }}>{errori.generico}</div>}
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={nuovo ? onChiudi : () => setModifica(false)} style={{ flex: 1, borderRadius: 8, padding: "9px 0", fontSize: 13, border: `1px solid ${c.line}`, background: "transparent", color: c.ink }}>
                Annulla
              </button>
              <button onClick={salva} disabled={inCorso} style={{ flex: 1, borderRadius: 8, padding: "9px 0", fontSize: 13, background: c.gold, color: c.surface, fontWeight: 600, opacity: inCorso ? 0.6 : 1 }}>
                {inCorso ? "…" : nuovo ? "Crea" : "Salva modifiche"}
              </button>
            </div>
          </>
        ) : (
          <>
            {obiettivo.misura === "patrimonio" && (
              <div style={{ fontSize: 13, color: c.inkSoft, background: c.surface, border: `1px solid ${c.line}`, borderRadius: 10, padding: "10px 12px", lineHeight: 1.5 }}>
                Segue il <b style={{ color: c.ink }}>patrimonio netto totale</b>, oggi {euro(valore, 0)}. Cresce e scende da solo con conti, obiettivi a versamenti, libretto, buoni e trading.
              </div>
            )}
            {obiettivo.misura === "conto" && (
              <div style={{ fontSize: 13, color: c.inkSoft, background: c.surface, border: `1px solid ${c.line}`, borderRadius: 10, padding: "10px 12px", lineHeight: 1.5 }}>
                Segue il saldo di <b style={{ color: c.ink }}>{conti.find((cn) => cn.id === obiettivo.conto_id)?.nome || "un conto eliminato"}</b>, oggi {euro(valore, 0)}. Per farlo crescere registra un trasferimento verso quel conto.
              </div>
            )}
            {aVersamenti(obiettivo) && (
              <div>
                <div style={{ fontSize: 11, letterSpacing: 0.4, color: c.inkSoft, marginBottom: 6 }}>STORICO VERSAMENTI</div>
                {obiettivo.storico?.length === 0 && !(Number(obiettivo.iniziale) > 0) && <div style={{ fontSize: 12, color: c.inkSoft }}>Nessun versamento ancora — collegane uno da Transazioni.</div>}
                {obiettivo.storico?.map((h, i) => (
                  <div key={h.id} style={{ padding: "8px 0", borderTop: i > 0 ? `1px solid ${c.line}` : "none", display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <span style={{ color: c.inkSoft }}>{new Date(h.data).toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" })}</span>
                    <span>{euro(Math.abs(h.importo))}</span>
                  </div>
                ))}
                {Number(obiettivo.iniziale) > 0 && (
                  <div style={{ padding: "8px 0", borderTop: obiettivo.storico?.length ? `1px solid ${c.line}` : "none", display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <span style={{ color: c.inkSoft }}>Accumulato prima di Bilancio</span>
                    <span>{euro(Number(obiettivo.iniziale))}</span>
                  </div>
                )}
              </div>
            )}

            {!confermaElimina ? (
              <div style={{ display: "grid", gap: 8 }}>
                <button onClick={() => setModifica(true)} style={{ borderRadius: 8, padding: "9px 0", fontSize: 13, fontWeight: 600, background: c.gold, color: c.surface }}>
                  Modifica
                </button>
                <div style={{ display: "flex", gap: 8 }}>
                  {obiettivo.misura !== "patrimonio" && statoVisibileObiettivo(obiettivo) !== "Archiviato" && (
                    <button onClick={togglePausa} style={{ flex: 1, borderRadius: 8, padding: "9px 0", fontSize: 13, border: `1px solid ${c.line}`, color: c.ink, background: "transparent" }}>
                      {obiettivo.stato === "Attivo" ? "Metti in pausa" : "Riprendi"}
                    </button>
                  )}
                  <button onClick={() => setConfermaElimina(true)} style={{ flex: 1, borderRadius: 8, padding: "9px 0", fontSize: 13, border: `1px solid ${MACRO.Desiderio[theme]}`, color: MACRO.Desiderio[theme], background: "transparent" }}>
                    Elimina
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ background: "#A6403A15", border: `1px solid ${ROSSO}`, borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 12, marginBottom: 10 }}>
                  Eliminare <strong>{obiettivo.nome}</strong>? Non si può annullare. Le transazioni collegate restano.
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => setConfermaElimina(false)} style={{ flex: 1, borderRadius: 8, padding: "8px 0", fontSize: 12, border: `1px solid ${c.line}`, background: "transparent", color: c.ink }}>
                    Annulla
                  </button>
                  <button onClick={elimina} style={{ flex: 1, borderRadius: 8, padding: "8px 0", fontSize: 12, background: ROSSO, color: "#fff", fontWeight: 600 }}>
                    Sì, elimina
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const CSS_OB = `
.ob-card { background: var(--ob-surface); border: 1px solid var(--ob-line); border-radius: 16px; padding: 20px; display: flex; flex-direction: column; gap: 14px; color: var(--ob-ink); }
.ob-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; }
.ob-title { font-family: 'Fraunces', serif; font-size: 17px; }
.ob-sub { font-size: 12.5px; color: var(--ob-soft); }
.ob-btn { background: var(--ob-gold); color: var(--ob-surface); border-radius: 8px; padding: 8px 12px; font-size: 13px; font-weight: 600; }
.ob-ghost { border: 1px solid var(--ob-line); border-radius: 8px; padding: 7px 12px; font-size: 13px; color: var(--ob-soft); background: transparent; }
.ob-ghost[aria-pressed="true"] { background: var(--ob-gold); color: var(--ob-surface); border-color: var(--ob-gold); }
.ob-ladder { position: relative; height: 64px; margin: 18px 34px 4px; }
.ob-rail { position: absolute; left: 0; right: 0; top: 20px; height: 10px; border-radius: 5px; background: var(--ob-line2); }
.ob-fill { position: absolute; left: 0; top: 20px; height: 10px; border-radius: 5px; background: linear-gradient(90deg, color-mix(in srgb, var(--ob-gold) 55%, transparent), var(--ob-gold)); }
.ob-stop { position: absolute; top: 0; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 4px; width: 70px; }
.ob-stop i { width: 18px; height: 18px; border-radius: 50%; background: var(--ob-raised); border: 3px solid var(--ob-line); margin-top: 16px; }
.ob-stop.done i { background: var(--ob-gold); border-color: var(--ob-gold); }
.ob-stop.next i { border-color: var(--ob-gold); }
.ob-stop span { font-size: 12px; font-weight: 600; color: var(--ob-soft); white-space: nowrap; }
.ob-stop.next span { color: var(--ob-gold); }
.ob-you { position: absolute; top: -10px; transform: translateX(-50%); font-size: 11px; font-weight: 700; color: var(--ob-surface); background: var(--ob-ink); border-radius: 20px; padding: 2px 8px; white-space: nowrap; }
.ob-next { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; background: color-mix(in srgb, var(--ob-gold) 13%, transparent); border-radius: 12px; padding: 12px 14px; }
.ob-next b { font-size: 19px; }
.ob-miles { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; }
.ob-mile { border: 1px solid var(--ob-line); border-radius: 12px; padding: 12px; background: var(--ob-raised); display: grid; gap: 6px; text-align: left; color: var(--ob-ink); }
.ob-mile:hover, .ob-goal:hover { border-color: var(--ob-gold); }
.ob-mile .v { font-size: 18px; font-weight: 600; }
.ob-bar { display: block; height: 6px; border-radius: 3px; background: var(--ob-line2); overflow: hidden; }
.ob-bar > span { display: block; height: 100%; border-radius: 3px; }
.ob-goal { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 2fr) auto; gap: 8px 16px; align-items: center; background: var(--ob-raised); border: 1px solid var(--ob-line); border-radius: 12px; padding: 14px; text-align: left; width: 100%; color: var(--ob-ink); }
@media (max-width: 640px) { .ob-goal { grid-template-columns: minmax(0, 1fr) auto; } .ob-goal .ob-bar { grid-column: 1 / -1; grid-row: 2; } }
.ob-goal .nm { font-weight: 500; font-size: 14px; }
.ob-goal .how { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12px; color: var(--ob-soft); margin-top: 3px; }
.ob-chip { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 20px; background: var(--ob-line2); color: var(--ob-soft); }
.ob-goal .val { font-weight: 600; white-space: nowrap; text-align: right; font-size: 14px; }
.ob-goal .val small { display: block; font-weight: 400; font-size: 12px; color: var(--ob-soft); }
`;

/* ---------------------------------------------------------------
   LIBRETTO, BUONI E OBBLIGAZIONI
   Soldi non spendibili: contano nel patrimonio totale, mai nel
   saldo dei conti né nel budget del mese. Non vanno inseriti come
   transazioni.
----------------------------------------------------------------*/
const STATI_BUONO = ["Bloccato", "In scadenza", "Scambiato"];
const FORM_BUONO_VUOTO = { tipo: "Buono fruttifero", nome: "", importo: "", scadenza: "", target: "" };

function ordinaPerScadenza(lista) {
  return [...lista].sort((a, b) => {
    if (!a.scadenza) return 1;
    if (!b.scadenza) return -1;
    return a.scadenza.localeCompare(b.scadenza);
  });
}

function SezioneBuoni({ c, theme, buoni, setBuoni, setErrore }) {
  const [nuovoVisibile, setNuovoVisibile] = useState(false);
  const [nuovo, setNuovo] = useState(FORM_BUONO_VUOTO);
  const [erroriNuovo, setErroriNuovo] = useState({});
  const [inCorso, setInCorso] = useState(false);

  const [modificaId, setModificaId] = useState(null);
  const [modifica, setModifica] = useState(null);
  const [erroriModifica, setErroriModifica] = useState({});
  const [eliminaId, setEliminaId] = useState(null);

  async function crea() {
    const errori = validaBuono(nuovo);
    setErroriNuovo(errori);
    if (Object.keys(errori).length > 0) return;

    setInCorso(true);
    try {
      const creato = await creaBuono(nuovo);
      setBuoni(ordinaPerScadenza([...buoni, creato]));
      setNuovo(FORM_BUONO_VUOTO);
      setNuovoVisibile(false);
    } catch (err) {
      setErroriNuovo({ generico: err.message || "Non sono riuscito a salvare la voce." });
    } finally {
      setInCorso(false);
    }
  }

  function apriModifica(b) {
    setModificaId(b.id);
    setModifica({ tipo: b.tipo || "Buono fruttifero", nome: b.nome, importo: String(b.importo), scadenza: b.scadenza || "", target: b.target ? String(b.target) : "" });
    setErroriModifica({});
    setEliminaId(null);
  }

  async function salvaModifica() {
    const errori = validaBuono(modifica);
    setErroriModifica(errori);
    if (Object.keys(errori).length > 0) return;

    setInCorso(true);
    try {
      const aggiornato = await aggiornaBuono(modificaId, modifica);
      setBuoni(ordinaPerScadenza(buoni.map((x) => (x.id === modificaId ? aggiornato : x))));
      setModificaId(null);
    } catch (err) {
      setErroriModifica({ generico: err.message || "Non sono riuscito a salvare le modifiche." });
    } finally {
      setInCorso(false);
    }
  }

  async function cambiaStato(b, stato) {
    try {
      const aggiornato = await aggiornaStatoBuono(b.id, stato);
      setBuoni(buoni.map((x) => (x.id === b.id ? aggiornato : x)));
    } catch (err) {
      setErrore(err.message || "Non sono riuscito ad aggiornare lo stato.");
    }
  }

  async function rimuovi(b) {
    try {
      await eliminaBuono(b.id);
      setBuoni(buoni.filter((x) => x.id !== b.id));
      setEliminaId(null);
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a eliminare la voce.");
    }
  }

  const totale = buoni.reduce((s, b) => s + (Number(b.importo) || 0), 0);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4, gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontFamily: "'Fraunces', serif", fontSize: 15 }}>Libretto, buoni, obbligazioni e fondo trading</div>
        <button onClick={() => setNuovoVisibile(!nuovoVisibile)} style={{ background: c.gold, color: c.surface, borderRadius: 8, padding: "6px 10px", fontSize: 12 }}>
          + Aggiungi
        </button>
      </div>
      <div style={{ fontSize: 12, color: c.inkSoft, marginBottom: 12 }}>
        Soldi che hai ma non puoi spendere subito. Contano nel patrimonio totale ({euro(totale)}), non nel saldo né nel budget del mese, quindi non vanno inseriti anche come transazioni. Puoi dare a una voce un target (es. Fondo trading a €10.000) per vedere quanto manca.
      </div>

      {nuovoVisibile && (
        <FormBuono c={c} valori={nuovo} setValori={setNuovo} errori={erroriNuovo} inCorso={inCorso} etichetta="Salva" onSalva={crea} onAnnulla={() => setNuovoVisibile(false)} />
      )}

      {buoni.length === 0 && <div style={{ fontSize: 13, color: c.inkSoft }}>Nessuna voce ancora.</div>}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {buoni.map((b) =>
          modificaId === b.id ? (
            <FormBuono key={b.id} c={c} valori={modifica} setValori={setModifica} errori={erroriModifica} inCorso={inCorso} etichetta="Salva modifiche" onSalva={salvaModifica} onAnnulla={() => setModificaId(null)} />
          ) : (
            <div key={b.id} style={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 10, letterSpacing: 0.4, padding: "2px 7px", borderRadius: 20, border: `1px solid ${c.line}`, color: c.inkSoft, background: c.bg }}>{(b.tipo || "Buono fruttifero").toUpperCase()}</span>
                    <span style={{ fontSize: 14 }}>{b.nome}</span>
                  </div>
                  {b.scadenza && <div style={{ fontSize: 12, color: c.inkSoft, marginTop: 3 }}>scade il {new Date(b.scadenza).toLocaleDateString("it-IT")}</div>}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  {(b.tipo || "Buono fruttifero") === "Buono fruttifero" && (
                    <select
                      value={b.stato}
                      onChange={(e) => cambiaStato(b, e.target.value)}
                      style={{ fontSize: 11, borderRadius: 20, background: c.bg, border: `1px solid ${c.line}`, color: c.inkSoft, padding: "3px 8px" }}
                    >
                      {STATI_BUONO.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  )}
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 14 }}>{euro(b.importo)}</span>
                  <button onClick={() => apriModifica(b)} style={{ fontSize: 12, color: c.gold }}>
                    Modifica
                  </button>
                  <button onClick={() => setEliminaId(b.id)} aria-label={`Elimina ${b.nome}`} style={{ color: c.inkSoft, fontSize: 16, lineHeight: 1 }}>
                    ×
                  </button>
                </div>
              </div>
              <BarraTarget c={c} theme={theme} voce={b} />
              {eliminaId === b.id && (
                <div style={{ background: "#A6403A15", border: `1px solid ${ROSSO}`, borderRadius: 10, padding: 10, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12 }}>
                    Eliminare <strong>{b.nome}</strong>? Non si può annullare.
                  </span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => setEliminaId(null)} style={{ borderRadius: 8, padding: "6px 12px", fontSize: 12, border: `1px solid ${c.line}`, background: "transparent", color: c.ink }}>
                      Annulla
                    </button>
                    <button onClick={() => rimuovi(b)} style={{ borderRadius: 8, padding: "6px 12px", fontSize: 12, background: ROSSO, color: "#fff", fontWeight: 500 }}>
                      Sì, elimina
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
}

function FormBuono({ c, valori, setValori, errori, inCorso, etichetta, onSalva, onAnnulla }) {
  const serveScadenza = valori.tipo === "Buono fruttifero";
  return (
    <div style={{ background: c.surface, border: `1px dashed ${c.lineStrong}`, borderRadius: 12, padding: 14, marginBottom: 12, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
        <div>
          <label style={{ fontSize: 11, color: c.inkSoft }}>Tipo</label>
          <select value={valori.tipo} onChange={(e) => setValori({ ...valori, tipo: e.target.value })} style={inputStyle(c, errori.tipo)}>
            {TIPI_PATRIMONIO.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 11, color: c.inkSoft }}>Nome</label>
          <input
            value={valori.nome}
            onChange={(e) => setValori({ ...valori, nome: e.target.value })}
            style={inputStyle(c, errori.nome)}
            placeholder={{ Libretto: "es. Libretto Postale", Obbligazioni: "es. BTP Valore 2030", "Fondo trading": "es. Capitale trading" }[valori.tipo] || "es. Buono 3x4"}
          />
          {errori.nome && <div style={{ fontSize: 11, color: ROSSO, marginTop: 3 }}>{errori.nome}</div>}
        </div>
        <div>
          <label style={{ fontSize: 11, color: c.inkSoft }}>Importo (€)</label>
          <input type="number" step="0.01" value={valori.importo} onChange={(e) => setValori({ ...valori, importo: e.target.value })} style={inputStyle(c, errori.importo)} placeholder="3000" />
          {errori.importo && <div style={{ fontSize: 11, color: ROSSO, marginTop: 3 }}>{errori.importo}</div>}
        </div>
        <div>
          <label style={{ fontSize: 11, color: c.inkSoft }}>Scadenza{serveScadenza ? "" : " (opzionale)"}</label>
          <input type="date" value={valori.scadenza} onChange={(e) => setValori({ ...valori, scadenza: e.target.value })} style={inputStyle(c, errori.scadenza)} />
          {errori.scadenza && <div style={{ fontSize: 11, color: ROSSO, marginTop: 3 }}>{errori.scadenza}</div>}
        </div>
        <div>
          <label style={{ fontSize: 11, color: c.inkSoft }}>Target € (opzionale)</label>
          <input type="number" step="0.01" value={valori.target} onChange={(e) => setValori({ ...valori, target: e.target.value })} style={inputStyle(c, errori.target)} placeholder={valori.tipo === "Fondo trading" ? "10000" : "nessuno"} />
          {errori.target && <div style={{ fontSize: 11, color: ROSSO, marginTop: 3 }}>{errori.target}</div>}
        </div>
      </div>
      {errori.generico && <div style={{ fontSize: 12, color: ROSSO }}>{errori.generico}</div>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button onClick={onAnnulla} style={{ borderRadius: 8, padding: "8px 14px", fontSize: 13, border: `1px solid ${c.line}`, background: "transparent", color: c.ink }}>
          Annulla
        </button>
        <button onClick={onSalva} disabled={inCorso} style={{ background: c.gold, color: c.surface, borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 500, opacity: inCorso ? 0.6 : 1 }}>
          {inCorso ? "…" : etichetta}
        </button>
      </div>
    </div>
  );
}

/** Barra di avanzamento verso il target di una voce (solo se ha un target). */
function BarraTarget({ c, theme, voce }) {
  const p = progressoVoce(voce);
  if (!p) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ background: c.line, height: 8, borderRadius: 4, overflow: "hidden" }}>
        <div style={{ width: `${p.percentuale}%`, height: "100%", background: p.raggiunto ? MACRO.Risparmio[theme] : c.gold }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", fontSize: 12, color: c.inkSoft }}>
        <span>
          {p.percentuale.toFixed(0)}% di {euro(voce.target)}
        </span>
        <span>{p.raggiunto ? "" : `mancano ${euro(p.mancante)}`}</span>
      </div>
      {p.raggiunto && (
        <div style={{ fontSize: 12, color: MACRO.Risparmio[theme], background: `${MACRO.Risparmio[theme]}15`, border: `1px solid ${MACRO.Risparmio[theme]}40`, borderRadius: 8, padding: "8px 10px" }}>
          Target raggiunto.{" "}
          {voce.tipo === "Fondo trading"
            ? "Da ora puoi registrare i nuovi profitti in Transazioni come entrata (📈 P/L Trading Profitto): conteranno come soldi da spendere."
            : "Puoi alzare il target o lasciarlo così."}
        </div>
      )}
    </div>
  );
}
