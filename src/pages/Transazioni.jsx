import React, { useEffect, useState } from "react";
import { PALETTE, MACRO, inputStyle } from "../theme.js";
import { validaTransazione, validaTrasferimento, MESI_CICLO } from "../calc.js";
import {
  listaConti,
  creaConto,
  listaCategorie,
  listaTransazioni,
  creaTransazione,
  aggiornaTransazione,
  eliminaTransazione,
  listaObiettivi,
  listaTrasferimenti,
  creaTrasferimento,
  aggiornaTrasferimento,
  eliminaTrasferimento,
  riepilogoAnno,
  eliminaAnno,
} from "../lib/api.js";

const OGGI = () => new Date().toISOString().slice(0, 10);

const FORM_VUOTO = { data: OGGI(), conto_id: "", categoria_id: "", descrizione: "", importo: "", ricorrente: false, frequenza: "Mensile", obiettivo_id: "" };

export default function Transazioni({ theme = "light" }) {
  const c = PALETTE[theme];

  const [conti, setConti] = useState([]);
  const [categorie, setCategorie] = useState([]);
  const [obiettivi, setObiettivi] = useState([]);
  const [transazioni, setTransazioni] = useState([]);
  const [trasferimenti, setTrasferimenti] = useState([]);
  const [modo, setModo] = useState("transazione"); // "transazione" | "trasferimento"
  const [trasfAperto, setTrasfAperto] = useState(null);
  const [caricamento, setCaricamento] = useState(true);
  const [erroreCaricamento, setErroreCaricamento] = useState(null);

  const [form, setForm] = useState(FORM_VUOTO);
  const [erroriForm, setErroriForm] = useState({});
  const [salvataggioInCorso, setSalvataggioInCorso] = useState(false);

  const [nuovoContoNome, setNuovoContoNome] = useState("");
  const [contoInCorso, setContoInCorso] = useState(false);

  const [apertaId, setApertaId] = useState(null);
  const [formModifica, setFormModifica] = useState(null);
  const [erroriModifica, setErroriModifica] = useState({});
  const [confermaElimina, setConfermaElimina] = useState(false);

  useEffect(() => {
    caricaTutto();
  }, []);

  async function caricaTutto() {
    setCaricamento(true);
    setErroreCaricamento(null);
    try {
      const [c1, c2, o1, t1, tr1] = await Promise.all([listaConti(), listaCategorie(), listaObiettivi(), listaTransazioni(), listaTrasferimenti()]);
      setConti(c1);
      setTrasferimenti(tr1);
      setCategorie(c2);
      setObiettivi(o1.filter((o) => o.stato !== "Archiviato" && o.misura !== "patrimonio"));
      setTransazioni(t1);
      setForm((f) => ({ ...f, conto_id: f.conto_id || c1[0]?.id || "", categoria_id: f.categoria_id || c2[0]?.id || "" }));
    } catch (err) {
      setErroreCaricamento(err.message || "Errore nel caricamento dei dati.");
    } finally {
      setCaricamento(false);
    }
  }

  async function handleAggiungiConto() {
    if (!nuovoContoNome.trim()) return;
    setContoInCorso(true);
    try {
      const nuovo = await creaConto(nuovoContoNome.trim());
      setConti([...conti, nuovo].sort((a, b) => a.nome.localeCompare(b.nome)));
      setForm((f) => ({ ...f, conto_id: nuovo.id }));
      setNuovoContoNome("");
    } catch (err) {
      setErroreCaricamento(err.message || "Non sono riuscito a creare il conto.");
    } finally {
      setContoInCorso(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errori = validaTransazione({ importo: form.importo, descr: form.descrizione, cat: form.categoria_id, ricorrente: form.ricorrente, frequenza: form.frequenza });
    setErroriForm(errori);
    if (Object.keys(errori).length > 0) return;

    setSalvataggioInCorso(true);
    try {
      // il segno lo decide la categoria: Incasso = positivo, Pagamento = negativo
      const categoria = categorie.find((cat) => cat.id === form.categoria_id);
      const importoAssoluto = Math.abs(Number(form.importo));
      const importoFirmato = categoria?.tipo === "Incasso" ? importoAssoluto : -importoAssoluto;

      const nuova = await creaTransazione({ ...form, importo: importoFirmato });
      setTransazioni([nuova, ...transazioni]);
      setForm({ ...FORM_VUOTO, data: OGGI(), conto_id: form.conto_id, categoria_id: form.categoria_id });
      setErroriForm({});
    } catch (err) {
      setErroriForm({ generico: err.message || "Non sono riuscito a salvare la transazione." });
    } finally {
      setSalvataggioInCorso(false);
    }
  }

  function apriDettaglio(t) {
    setApertaId(t.id);
    setFormModifica({
      data: t.data,
      conto_id: t.conto_id,
      categoria_id: t.categoria_id,
      descrizione: t.descrizione,
      importo: Math.abs(t.importo).toString(),
      ricorrente: t.ricorrente,
      frequenza: t.frequenza || "Mensile",
      stato_abbonamento: t.stato_abbonamento,
      obiettivo_id: t.obiettivo_id || "",
    });
    setErroriModifica({});
    setConfermaElimina(false);
  }

  async function salvaModifica() {
    const errori = validaTransazione({
      importo: formModifica.importo,
      descr: formModifica.descrizione,
      cat: formModifica.categoria_id,
      ricorrente: formModifica.ricorrente,
      frequenza: formModifica.frequenza,
    });
    setErroriModifica(errori);
    if (Object.keys(errori).length > 0) return;

    try {
      const categoria = categorie.find((cat) => cat.id === formModifica.categoria_id);
      const importoAssoluto = Math.abs(Number(formModifica.importo));
      const importoFirmato = categoria?.tipo === "Incasso" ? importoAssoluto : -importoAssoluto;

      const aggiornata = await aggiornaTransazione(apertaId, { ...formModifica, importo: importoFirmato });
      setTransazioni(transazioni.map((t) => (t.id === apertaId ? aggiornata : t)));
      setApertaId(null);
    } catch (err) {
      setErroriModifica({ generico: err.message || "Non sono riuscito a salvare le modifiche." });
    }
  }

  async function confermaEliminazione() {
    try {
      await eliminaTransazione(apertaId);
      setTransazioni(transazioni.filter((t) => t.id !== apertaId));
      setApertaId(null);
      setConfermaElimina(false);
    } catch (err) {
      setErroriModifica({ generico: err.message || "Non sono riuscito a eliminare la transazione." });
    }
  }

  function macroDiCategoria(categoriaId) {
    const cat = categorie.find((x) => x.id === categoriaId);
    return cat?.macrocategoria || "Entrate";
  }

  if (caricamento) {
    return <div style={{ color: c.inkSoft, fontSize: 13 }}>Caricamento…</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {erroreCaricamento && (
        <div style={{ fontSize: 13, color: "#A6403A", background: "#A6403A15", border: "1px solid #A6403A40", borderRadius: 8, padding: "10px 14px" }}>
          {erroreCaricamento}
        </div>
      )}

      {/* Form nuova transazione */}
      <div style={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 16, padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
          <div style={{ fontFamily: "'Fraunces', serif", fontSize: 15 }}>{modo === "trasferimento" ? "Nuovo trasferimento" : "Nuova transazione"}</div>
          {conti.length > 0 && (
            <div role="group" aria-label="Tipo di movimento" style={{ display: "inline-flex", border: `1px solid ${c.line}`, borderRadius: 10, overflow: "hidden", background: c.surfaceRaised }}>
              {[
                ["transazione", "Spesa o entrata"],
                ["trasferimento", "Trasferimento"],
              ].map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={modo === k}
                  onClick={() => setModo(k)}
                  style={{ padding: "8px 14px", fontSize: 13, fontWeight: 600, background: modo === k ? c.gold : "transparent", color: modo === k ? c.surface : c.inkSoft }}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>

        {conti.length > 0 && modo === "trasferimento" ? (
          <FormTrasferimento c={c} conti={conti} onCreato={(t) => setTrasferimenti([t, ...trasferimenti])} />
        ) : conti.length === 0 ? (
          <div style={{ fontSize: 13, color: c.inkSoft, marginBottom: 12 }}>
            Non hai ancora nessun conto. Creane uno per iniziare:
            <div style={{ display: "flex", gap: 8, marginTop: 8, maxWidth: 320 }}>
              <input value={nuovoContoNome} onChange={(e) => setNuovoContoNome(e.target.value)} placeholder="es. PostePay" style={inputStyle(c, false)} />
              <button
                onClick={handleAggiungiConto}
                disabled={contoInCorso}
                style={{ background: c.gold, color: c.surface, borderRadius: 8, padding: "0 14px", fontSize: 13, fontWeight: 500 }}
              >
                {contoInCorso ? "…" : "Crea"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
              <Campo label="Data">
                <input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} style={inputStyle(c, false)} />
              </Campo>
              <Campo label="Importo (€)" errore={erroriForm.importo}>
                <input type="number" step="0.01" value={form.importo} onChange={(e) => setForm({ ...form, importo: e.target.value })} style={inputStyle(c, erroriForm.importo)} placeholder="0.00" />
              </Campo>
              <Campo label="Descrizione" errore={erroriForm.descr}>
                <input value={form.descrizione} onChange={(e) => setForm({ ...form, descrizione: e.target.value })} style={inputStyle(c, erroriForm.descr)} placeholder="es. Spesa supermercato" />
              </Campo>
              <Campo label="Conto">
                <select value={form.conto_id} onChange={(e) => setForm({ ...form, conto_id: e.target.value })} style={inputStyle(c, false)}>
                  {conti.map((cn) => (
                    <option key={cn.id} value={cn.id}>
                      {cn.nome}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo label="Categoria" errore={erroriForm.cat}>
                <select value={form.categoria_id} onChange={(e) => setForm({ ...form, categoria_id: e.target.value })} style={inputStyle(c, erroriForm.cat)}>
                  {categorie.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {MACRO[cat.macrocategoria]?.emoji} {cat.sottocategoria}
                    </option>
                  ))}
                </select>
              </Campo>
              <div style={{ display: "flex", alignItems: "flex-end" }}>
                <button
                  type="submit"
                  disabled={salvataggioInCorso}
                  style={{ width: "100%", background: c.gold, color: c.surface, borderRadius: 8, padding: "9px 0", fontSize: 13, fontWeight: 500, opacity: salvataggioInCorso ? 0.6 : 1 }}
                >
                  {salvataggioInCorso ? "…" : "Aggiungi"}
                </button>
              </div>
            </div>

            <div style={{ borderTop: `1px solid ${c.line}`, marginTop: 16, paddingTop: 14, display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                <input type="checkbox" checked={form.ricorrente} onChange={(e) => setForm({ ...form, ricorrente: e.target.checked })} />
                È un abbonamento ricorrente
              </label>
              {form.ricorrente && (
                <select value={form.frequenza} onChange={(e) => setForm({ ...form, frequenza: e.target.value })} style={{ ...inputStyle(c, false), width: "auto", marginTop: 0 }}>
                  {Object.keys(MESI_CICLO).map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              )}
              {obiettivi.length > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 12, color: c.inkSoft }}>Obiettivo (opzionale)</span>
                  <select value={form.obiettivo_id} onChange={(e) => setForm({ ...form, obiettivo_id: e.target.value })} style={{ ...inputStyle(c, false), width: "auto", marginTop: 0 }}>
                    <option value="">— nessuno —</option>
                    {obiettivi.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div style={{ fontSize: 11, color: c.inkSoft, marginTop: 10 }}>
              Il segno lo decide la categoria scelta: se è di tipo "Incasso" la transazione è un'entrata, altrimenti un'uscita — inserisci sempre l'importo positivo. Collega un versamento a un obiettivo per farlo contare nel suo progresso, in Patrimonio.
            </div>

            {erroriForm.generico && <div style={{ fontSize: 12, color: "#A6403A", marginTop: 8 }}>{erroriForm.generico}</div>}
          </form>
        )}

        <div style={{ marginTop: conti.length > 0 ? 16 : 0, paddingTop: conti.length > 0 ? 14 : 0, borderTop: conti.length > 0 ? `1px solid ${c.line}` : "none" }}>
          {conti.length > 0 && (
            <details>
              <summary style={{ fontSize: 12, color: c.inkSoft, cursor: "pointer" }}>+ nuovo conto</summary>
              <div style={{ display: "flex", gap: 8, marginTop: 8, maxWidth: 320 }}>
                <input value={nuovoContoNome} onChange={(e) => setNuovoContoNome(e.target.value)} placeholder="es. N26" style={inputStyle(c, false)} />
                <button onClick={handleAggiungiConto} disabled={contoInCorso} style={{ background: c.gold, color: c.surface, borderRadius: 8, padding: "0 14px", fontSize: 13, fontWeight: 500 }}>
                  {contoInCorso ? "…" : "Crea"}
                </button>
              </div>
            </details>
          )}
        </div>
      </div>

      {/* Tabella transazioni */}
      <div style={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 16, overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${c.line}` }}>
              {["Data", "Conto", "Descrizione", "Categoria", "Importo"].map((h) => (
                <th key={h} style={{ textAlign: h === "Importo" ? "right" : "left", padding: "10px 16px", color: c.inkSoft, fontWeight: 500, fontSize: 11, letterSpacing: 0.4 }}>
                  {h.toUpperCase()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {transazioni.length === 0 && trasferimenti.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: "24px 16px", textAlign: "center", color: c.inkSoft, fontSize: 13 }}>
                  Nessuna transazione ancora. Aggiungi la prima qui sopra.
                </td>
              </tr>
            )}
            {[...transazioni.map((t) => ({ tipo: "tx", data: t.data, ordine: t.created_at || "", t })), ...trasferimenti.map((t) => ({ tipo: "tr", data: t.data, ordine: t.created_at || "", t }))]
              .sort((a, b) => b.data.localeCompare(a.data) || String(b.ordine).localeCompare(String(a.ordine)))
              .map(({ tipo, t }) =>
                tipo === "tr" ? (
                  <tr key={`tr-${t.id}`} onClick={() => setTrasfAperto(t)} style={{ borderBottom: `1px solid ${c.line}`, cursor: "pointer", background: `${c.gold}0D` }}>
                    <td style={{ padding: "10px 16px", color: c.inkSoft, fontFamily: "'IBM Plex Mono', monospace" }}>
                      {new Date(t.data).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" })}
                    </td>
                    <td style={{ padding: "10px 16px", color: c.inkSoft }}>
                      {conti.find((cn) => cn.id === t.da_conto_id)?.nome} → {conti.find((cn) => cn.id === t.a_conto_id)?.nome}
                    </td>
                    <td style={{ padding: "10px 16px" }}>{t.nota || "Trasferimento"}</td>
                    <td style={{ padding: "10px 16px" }}>
                      <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: c.bg, border: `1px solid ${c.line}` }}>⇄ Trasferimento</span>
                    </td>
                    <td style={{ padding: "10px 16px", textAlign: "right", fontFamily: "'IBM Plex Mono', monospace", color: c.inkSoft }}>€{Number(t.importo).toFixed(2)}</td>
                  </tr>
                ) : (
              <tr key={t.id} onClick={() => apriDettaglio(t)} style={{ borderBottom: `1px solid ${c.line}`, cursor: "pointer" }}>
                <td style={{ padding: "10px 16px", color: c.inkSoft, fontFamily: "'IBM Plex Mono', monospace" }}>
                  {new Date(t.data).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" })}
                </td>
                <td style={{ padding: "10px 16px", color: c.inkSoft }}>{t.conti?.nome}</td>
                <td style={{ padding: "10px 16px" }}>{t.descrizione}</td>
                <td style={{ padding: "10px 16px" }}>
                  <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: c.bg, border: `1px solid ${c.line}` }}>
                    {MACRO[t.categorie?.macrocategoria]?.emoji} {t.categorie?.sottocategoria}
                  </span>
                </td>
                <td style={{ padding: "10px 16px", textAlign: "right", fontFamily: "'IBM Plex Mono', monospace", color: t.importo < 0 ? c.ink : MACRO.Risparmio.light }}>
                  {t.importo < 0 ? "-" : "+"}€{Math.abs(t.importo).toFixed(2)}
                </td>
              </tr>
                )
              )}
          </tbody>
        </table>
      </div>

      <ZonaEliminaAnno c={c} onEliminato={caricaTutto} />

      {trasfAperto && (
        <ModaleTrasferimento
          c={c}
          conti={conti}
          trasferimento={trasfAperto}
          onChiudi={() => setTrasfAperto(null)}
          onAggiornato={(nuovo) => {
            setTrasferimenti(trasferimenti.map((t) => (t.id === nuovo.id ? nuovo : t)));
            setTrasfAperto(null);
          }}
          onEliminato={(id) => {
            setTrasferimenti(trasferimenti.filter((t) => t.id !== id));
            setTrasfAperto(null);
          }}
        />
      )}

      {/* Dettaglio / modifica / elimina */}
      {apertaId && formModifica && (
        <div
          onClick={() => setApertaId(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ background: c.surfaceRaised, border: `1px solid ${c.line}`, borderRadius: 16, width: "min(420px, 90vw)", maxHeight: "85vh", overflowY: "auto", padding: 20 }}>
            <div style={{ fontFamily: "'Fraunces', serif", fontSize: 16, marginBottom: 14 }}>Modifica transazione</div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Campo label="Data">
                <input type="date" value={formModifica.data} onChange={(e) => setFormModifica({ ...formModifica, data: e.target.value })} style={inputStyle(c, false)} />
              </Campo>
              <Campo label="Importo (€)" errore={erroriModifica.importo}>
                <input type="number" step="0.01" value={formModifica.importo} onChange={(e) => setFormModifica({ ...formModifica, importo: e.target.value })} style={inputStyle(c, erroriModifica.importo)} />
              </Campo>
              <Campo label="Descrizione" errore={erroriModifica.descr}>
                <input value={formModifica.descrizione} onChange={(e) => setFormModifica({ ...formModifica, descrizione: e.target.value })} style={inputStyle(c, erroriModifica.descr)} />
              </Campo>
              <Campo label="Conto">
                <select value={formModifica.conto_id} onChange={(e) => setFormModifica({ ...formModifica, conto_id: e.target.value })} style={inputStyle(c, false)}>
                  {conti.map((cn) => (
                    <option key={cn.id} value={cn.id}>
                      {cn.nome}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo label="Categoria" errore={erroriModifica.cat}>
                <select value={formModifica.categoria_id} onChange={(e) => setFormModifica({ ...formModifica, categoria_id: e.target.value })} style={inputStyle(c, erroriModifica.cat)}>
                  {categorie.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {MACRO[cat.macrocategoria]?.emoji} {cat.sottocategoria}
                    </option>
                  ))}
                </select>
              </Campo>

              {/* Abbonamento: si può spuntare (o togliere) anche dopo, se ci si è
                  dimenticati di farlo quando si è inserita la transazione. */}
              <div style={{ borderTop: `1px solid ${c.line}`, paddingTop: 10, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                  <input type="checkbox" checked={formModifica.ricorrente} onChange={(e) => setFormModifica({ ...formModifica, ricorrente: e.target.checked })} />
                  È un abbonamento ricorrente
                </label>
                {formModifica.ricorrente && (
                  <select value={formModifica.frequenza} onChange={(e) => setFormModifica({ ...formModifica, frequenza: e.target.value })} style={{ ...inputStyle(c, erroriModifica.frequenza), width: "auto", marginTop: 0 }}>
                    {Object.keys(MESI_CICLO).map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {erroriModifica.frequenza && <div style={{ fontSize: 11, color: "#A6403A" }}>{erroriModifica.frequenza}</div>}

              {obiettivi.length > 0 && (
                <Campo label="Obiettivo (opzionale)">
                  <select value={formModifica.obiettivo_id} onChange={(e) => setFormModifica({ ...formModifica, obiettivo_id: e.target.value })} style={inputStyle(c, false)}>
                    <option value="">— nessuno —</option>
                    {obiettivi.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.nome}
                      </option>
                    ))}
                  </select>
                </Campo>
              )}
            </div>

            {erroriModifica.generico && <div style={{ fontSize: 12, color: "#A6403A", marginTop: 10 }}>{erroriModifica.generico}</div>}

            {!confermaElimina ? (
              <div style={{ display: "flex", gap: 8, marginTop: 18 }}>
                <button onClick={salvaModifica} style={{ flex: 1, background: c.gold, color: c.surface, borderRadius: 8, padding: "9px 0", fontSize: 13, fontWeight: 500 }}>
                  Salva modifiche
                </button>
                <button onClick={() => setConfermaElimina(true)} style={{ border: `1px solid #A6403A`, color: "#A6403A", borderRadius: 8, padding: "9px 14px", fontSize: 13, background: "transparent" }}>
                  Elimina
                </button>
              </div>
            ) : (
              <div style={{ background: "#A6403A15", border: "1px solid #A6403A", borderRadius: 10, padding: 12, marginTop: 18 }}>
                <div style={{ fontSize: 12, marginBottom: 10 }}>Eliminare questa transazione? Non si può annullare.</div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => setConfermaElimina(false)} style={{ flex: 1, borderRadius: 8, padding: "8px 0", fontSize: 12, border: `1px solid ${c.line}`, background: "transparent", color: c.ink }}>
                    Annulla
                  </button>
                  <button onClick={confermaEliminazione} style={{ flex: 1, borderRadius: 8, padding: "8px 0", fontSize: 12, background: "#A6403A", color: "#fff", fontWeight: 500 }}>
                    Sì, elimina
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Campo({ label, errore, children }) {
  return (
    <div>
      <label style={{ fontSize: 11, color: "#8890" }}>{label}</label>
      {children}
      {errore && <div style={{ fontSize: 11, color: "#A6403A", marginTop: 3 }}>{errore}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------
   TRASFERIMENTI tra conti
   Spostano soldi da un conto all'altro: non contano nel budget e
   non cambiano il totale, cambiano solo il saldo di ogni conto.
----------------------------------------------------------------*/
const OGGI_LOCALE = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function CampiTrasferimento({ c, conti, valori, setValori, errori }) {
  const nome = (id) => conti.find((cn) => cn.id === id)?.nome || "…";
  const importo = Number(valori.importo) || 0;
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, alignItems: "end" }}>
        <Campo label="Data" errore={errori.data}>
          <input type="date" value={valori.data} onChange={(e) => setValori({ ...valori, data: e.target.value })} style={inputStyle(c, errori.data)} />
        </Campo>
        <Campo label="Da conto" errore={errori.da_conto_id}>
          <select value={valori.da_conto_id} onChange={(e) => setValori({ ...valori, da_conto_id: e.target.value })} style={inputStyle(c, errori.da_conto_id)}>
            {conti.map((cn) => (
              <option key={cn.id} value={cn.id}>
                {cn.nome}
              </option>
            ))}
          </select>
        </Campo>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <button
            type="button"
            aria-label="Scambia i due conti"
            onClick={() => setValori({ ...valori, da_conto_id: valori.a_conto_id, a_conto_id: valori.da_conto_id })}
            style={{ border: `1px solid ${c.line}`, background: c.surfaceRaised, borderRadius: 8, height: 38, padding: "0 14px", fontSize: 16 }}
          >
            ⇄
          </button>
        </div>
        <Campo label="A conto" errore={errori.a_conto_id}>
          <select value={valori.a_conto_id} onChange={(e) => setValori({ ...valori, a_conto_id: e.target.value })} style={inputStyle(c, errori.a_conto_id)}>
            {conti.map((cn) => (
              <option key={cn.id} value={cn.id}>
                {cn.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Importo (€)" errore={errori.importo}>
          <input type="number" step="0.01" value={valori.importo} onChange={(e) => setValori({ ...valori, importo: e.target.value })} style={inputStyle(c, errori.importo)} placeholder="0.00" />
        </Campo>
        <Campo label="Nota (facoltativa)">
          <input value={valori.nota} onChange={(e) => setValori({ ...valori, nota: e.target.value })} style={inputStyle(c, false)} placeholder="es. Avanzo del mese" />
        </Campo>
      </div>
      <div style={{ fontSize: 12, color: c.inkSoft, marginTop: 10, background: `${c.gold}14`, borderRadius: 8, padding: "8px 10px" }}>
        {valori.da_conto_id && valori.da_conto_id === valori.a_conto_id
          ? "Scegli due conti diversi."
          : `⇄ ${importo > 0 ? `€${importo.toFixed(2)}` : "L'importo"} esce da ${nome(valori.da_conto_id)} ed entra su ${nome(valori.a_conto_id)}. Non conta nel budget del mese e non cambia il totale: cambia solo quanto c'è su ogni conto.`}
      </div>
    </>
  );
}

function FormTrasferimento({ c, conti, onCreato }) {
  const vuoto = () => ({ data: OGGI_LOCALE(), da_conto_id: conti[0]?.id || "", a_conto_id: conti[1]?.id || conti[0]?.id || "", importo: "", nota: "" });
  const [valori, setValori] = useState(vuoto);
  const [errori, setErrori] = useState({});
  const [inCorso, setInCorso] = useState(false);

  if (conti.length < 2) {
    return <div style={{ fontSize: 13, color: c.inkSoft }}>Per un trasferimento servono almeno due conti. Aggiungine uno qui sotto o in Impostazioni.</div>;
  }

  async function salva() {
    const e = validaTrasferimento(valori);
    setErrori(e);
    if (Object.keys(e).length > 0) return;
    setInCorso(true);
    try {
      const nuovo = await creaTrasferimento(valori);
      onCreato(nuovo);
      setValori({ ...vuoto(), da_conto_id: valori.da_conto_id, a_conto_id: valori.a_conto_id });
      setErrori({});
    } catch (err) {
      setErrori({ generico: err.message || "Non sono riuscito a salvare il trasferimento." });
    } finally {
      setInCorso(false);
    }
  }

  return (
    <div>
      <CampiTrasferimento c={c} conti={conti} valori={valori} setValori={setValori} errori={errori} />
      {errori.generico && <div style={{ fontSize: 12, color: "#A6403A", marginTop: 8 }}>{errori.generico}</div>}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button type="button" onClick={salva} disabled={inCorso} style={{ background: c.gold, color: c.surface, borderRadius: 8, padding: "9px 16px", fontSize: 13, fontWeight: 500, opacity: inCorso ? 0.6 : 1 }}>
          {inCorso ? "…" : "Registra trasferimento"}
        </button>
      </div>
    </div>
  );
}

function ModaleTrasferimento({ c, conti, trasferimento, onChiudi, onAggiornato, onEliminato }) {
  const [valori, setValori] = useState({
    data: trasferimento.data,
    da_conto_id: trasferimento.da_conto_id,
    a_conto_id: trasferimento.a_conto_id,
    importo: String(trasferimento.importo),
    nota: trasferimento.nota || "",
  });
  const [errori, setErrori] = useState({});
  const [conferma, setConferma] = useState(false);

  async function salva() {
    const e = validaTrasferimento(valori);
    setErrori(e);
    if (Object.keys(e).length > 0) return;
    try {
      onAggiornato(await aggiornaTrasferimento(trasferimento.id, valori));
    } catch (err) {
      setErrori({ generico: err.message || "Non sono riuscito a salvare le modifiche." });
    }
  }

  async function elimina() {
    try {
      await eliminaTrasferimento(trasferimento.id);
      onEliminato(trasferimento.id);
    } catch (err) {
      setErrori({ generico: err.message || "Non sono riuscito a eliminare il trasferimento." });
    }
  }

  return (
    <div onClick={onChiudi} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: c.surfaceRaised, border: `1px solid ${c.line}`, borderRadius: 16, width: "min(560px, 100%)", maxHeight: "85vh", overflowY: "auto", padding: 20 }}>
        <div style={{ fontFamily: "'Fraunces', serif", fontSize: 16, marginBottom: 14 }}>Modifica trasferimento</div>
        <CampiTrasferimento c={c} conti={conti} valori={valori} setValori={setValori} errori={errori} />
        {errori.generico && <div style={{ fontSize: 12, color: "#A6403A", marginTop: 10 }}>{errori.generico}</div>}
        {!conferma ? (
          <div style={{ display: "flex", gap: 8, marginTop: 18 }}>
            <button onClick={salva} style={{ flex: 1, background: c.gold, color: c.surface, borderRadius: 8, padding: "9px 0", fontSize: 13, fontWeight: 500 }}>
              Salva modifiche
            </button>
            <button onClick={() => setConferma(true)} style={{ border: "1px solid #A6403A", color: "#A6403A", borderRadius: 8, padding: "9px 14px", fontSize: 13, background: "transparent" }}>
              Elimina
            </button>
          </div>
        ) : (
          <div style={{ background: "#A6403A15", border: "1px solid #A6403A", borderRadius: 10, padding: 12, marginTop: 18 }}>
            <div style={{ fontSize: 12, marginBottom: 10 }}>Eliminare questo trasferimento? Non si può annullare.</div>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setConferma(false)} style={{ flex: 1, borderRadius: 8, padding: "8px 0", fontSize: 12, border: `1px solid ${c.line}`, background: "transparent", color: c.ink }}>
                Annulla
              </button>
              <button onClick={elimina} style={{ flex: 1, borderRadius: 8, padding: "8px 0", fontSize: 12, background: "#A6403A", color: "#fff", fontWeight: 500 }}>
                Sì, elimina
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   ELIMINA LE TRANSAZIONI DI UN ANNO
   Conferma con due clic. Di default sposta i versamenti agli
   obiettivi nel loro "già accumulato", così non si perdono.
----------------------------------------------------------------*/
function ZonaEliminaAnno({ c, onEliminato }) {
  const annoCorrente = new Date().getFullYear();
  const anni = [annoCorrente, annoCorrente - 1, annoCorrente - 2];
  const [aperto, setAperto] = useState(false);
  const [anno, setAnno] = useState(annoCorrente);
  const [info, setInfo] = useState(null);
  const [errore, setErrore] = useState(null);
  const [sposta, setSposta] = useState(true);
  const [passo, setPasso] = useState(0);
  const [inCorso, setInCorso] = useState(false);
  const [fatto, setFatto] = useState(null);

  useEffect(() => {
    if (!aperto) return;
    let attivo = true;
    setInfo(null);
    setPasso(0);
    setErrore(null);
    riepilogoAnno(anno)
      .then((r) => attivo && setInfo(r))
      .catch((err) => attivo && setErrore(err.message || "Non riesco a contare le transazioni."));
    return () => {
      attivo = false;
    };
  }, [aperto, anno]);

  async function elimina() {
    if (passo === 0) {
      setPasso(1);
      return;
    }
    setInCorso(true);
    try {
      const r = await eliminaAnno(anno, sposta && info?.versamenti > 0);
      setFatto(`Eliminate ${r.transazioni} transazioni e ${r.trasferimenti} trasferimenti del ${anno}.`);
      setAperto(false);
      onEliminato();
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a eliminare. Hai eseguito il passo 8 su Supabase?");
    } finally {
      setInCorso(false);
    }
  }

  const totale = info ? info.transazioni + info.trasferimenti : 0;
  const rosso = "#A6403A";

  return (
    <div style={{ border: `1px solid ${rosso}`, borderRadius: 16, padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
      <div style={{ maxWidth: "60ch" }}>
        <div style={{ fontFamily: "'Fraunces', serif", fontSize: 15, color: rosso }}>Elimina le transazioni di un anno</div>
        <div style={{ fontSize: 12, color: c.inkSoft, marginTop: 4 }}>Per ripartire da zero con un anno registrato male. Restano conti, categorie, obiettivi e Patrimonio. Non si può annullare.</div>
        {fatto && <div style={{ fontSize: 12, color: MACRO.Risparmio.light, marginTop: 6 }}>{fatto} Ricordati di aggiornare il saldo iniziale dei conti in Impostazioni.</div>}
      </div>
      <button onClick={() => { setAperto(true); setFatto(null); }} style={{ border: `1px solid ${rosso}`, color: rosso, borderRadius: 8, padding: "9px 14px", fontSize: 13, fontWeight: 600, background: "transparent" }}>
        Elimina un anno…
      </button>

      {aperto && (
        <div onClick={() => !inCorso && setAperto(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 16 }}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} style={{ background: c.surfaceRaised, border: `1px solid ${c.line}`, borderRadius: 16, width: "min(460px, 100%)", maxHeight: "90vh", overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontFamily: "'Fraunces', serif", fontSize: 18 }}>Eliminare tutte le transazioni di un anno?</div>
            <Campo label="Anno">
              <select value={anno} onChange={(e) => setAnno(Number(e.target.value))} style={inputStyle(c, false)}>
                {anni.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </Campo>

            <div style={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 10, padding: "10px 12px", fontSize: 13, display: "grid", gap: 6 }}>
              {!info && !errore && <span style={{ color: c.inkSoft }}>Conto le transazioni…</span>}
              {info && (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Transazioni del {anno}</span>
                    <b>{info.transazioni}</b>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Trasferimenti del {anno}</span>
                    <b>{info.trasferimenti}</b>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Di cui versamenti agli obiettivi</span>
                    <b>
                      {info.versamenti} · €{info.totaleVersamenti.toFixed(2)}
                    </b>
                  </div>
                </>
              )}
            </div>

            {info?.versamenti > 0 && (
              <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13, lineHeight: 1.5, cursor: "pointer" }}>
                <input type="checkbox" checked={sposta} onChange={(e) => setSposta(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: c.gold }} />
                <span>
                  Sposta i €{info.totaleVersamenti.toFixed(2)} versati agli obiettivi nel loro "già accumulato", così gli obiettivi non perdono soldi (consigliato).
                </span>
              </label>
            )}

            {passo === 1 && <div style={{ fontSize: 13, color: rosso, background: "#A6403A15", borderRadius: 8, padding: "8px 10px" }}>Sei sicuro? Le transazioni eliminate non si possono recuperare.</div>}
            {errore && <div style={{ fontSize: 12, color: rosso }}>{errore}</div>}

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button onClick={() => setAperto(false)} disabled={inCorso} style={{ borderRadius: 8, padding: "9px 14px", fontSize: 13, border: `1px solid ${c.line}`, background: "transparent", color: c.ink }}>
                Annulla
              </button>
              <button
                onClick={elimina}
                disabled={!info || totale === 0 || inCorso}
                style={{
                  borderRadius: 8,
                  padding: "9px 14px",
                  fontSize: 13,
                  fontWeight: 600,
                  border: `1px solid ${rosso}`,
                  background: passo === 1 ? rosso : "transparent",
                  color: passo === 1 ? "#fff" : rosso,
                  opacity: !info || totale === 0 || inCorso ? 0.5 : 1,
                }}
              >
                {inCorso ? "Elimino…" : !info ? "…" : totale === 0 ? "Niente da eliminare" : passo === 0 ? `Elimina ${totale} movimenti` : "Sì, elimina definitivamente"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
