import React, { useEffect, useState } from "react";
import { PALETTE, MACRO, inputStyle, COLORI_CARTE, coloreConto } from "../theme.js";
import { sommaSplit, splitValido, validaConto, validaCategoria, saldiConti, validaSaldoIniziale } from "../calc.js";
import { listaConti, creaConto, eliminaConto, aggiornaConto, datiSaldi, listaCategorie, creaCategoria, eliminaCategoria, getImpostazioni, aggiornaImpostazioni } from "../lib/api.js";

export default function Impostazioni({ theme = "light" }) {
  const c = PALETTE[theme];

  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState(null);

  const [conti, setConti] = useState([]);
  const [categorie, setCategorie] = useState([]);
  const [ratio, setRatio] = useState(null);

  useEffect(() => {
    carica();
  }, []);

  async function carica() {
    setCaricamento(true);
    setErrore(null);
    try {
      const [c1, c2, imp] = await Promise.all([listaConti(), listaCategorie(), getImpostazioni()]);
      setConti(c1);
      setCategorie(c2);
      setRatio({ Risparmio: Number(imp.split_risparmio), Bisogno: Number(imp.split_bisogno), Desiderio: Number(imp.split_desiderio) });
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a caricare le impostazioni.");
    } finally {
      setCaricamento(false);
    }
  }

  if (caricamento) {
    return <div style={{ color: c.inkSoft, fontSize: 13 }}>Caricamento…</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {errore && (
        <div style={{ fontSize: 13, color: "#A6403A", background: "#A6403A15", border: "1px solid #A6403A40", borderRadius: 8, padding: "10px 14px" }}>{errore}</div>
      )}

      <SezioneConti c={c} conti={conti} setConti={setConti} setErrore={setErrore} />
      <SezioneSplit c={c} theme={theme} ratio={ratio} setRatio={setRatio} setErrore={setErrore} />
      <SezioneCategorie c={c} theme={theme} categorie={categorie} setCategorie={setCategorie} setErrore={setErrore} />
    </div>
  );
}

/* ---------------------------------------------------------------
   CONTI
----------------------------------------------------------------*/
function SezioneConti({ c, conti, setConti, setErrore }) {
  const [nome, setNome] = useState("");
  const [erroreNome, setErroreNome] = useState(null);
  const [inCorso, setInCorso] = useState(false);
  const [movimenti, setMovimenti] = useState({ transazioni: [], trasferimenti: [] });

  // Transazioni e trasferimenti servono solo per mostrare il saldo di oggi di ogni conto.
  async function caricaMovimenti() {
    try {
      const d = await datiSaldi();
      setMovimenti({ transazioni: d.transazioni, trasferimenti: d.trasferimenti });
    } catch {
      /* il saldo di oggi è solo informativo */
    }
  }
  useEffect(() => {
    caricaMovimenti();
  }, []);

  async function aggiungi() {
    const errori = validaConto(nome, conti.map((cn) => cn.nome));
    setErroreNome(errori.nome || null);
    if (errori.nome) return;

    setInCorso(true);
    try {
      const nuovo = await creaConto(nome.trim());
      setConti([...conti, nuovo].sort((a, b) => a.nome.localeCompare(b.nome)));
      setNome("");
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a creare il conto.");
    } finally {
      setInCorso(false);
    }
  }

  async function rimuovi(cn) {
    try {
      await eliminaConto(cn.id);
      setConti(conti.filter((x) => x.id !== cn.id));
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a eliminare il conto.");
    }
  }

  const saldi = saldiConti(conti, movimenti.transazioni, movimenti.trasferimenti);

  return (
    <div style={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 16, padding: 20 }}>
      <div style={{ fontFamily: "'Fraunces', serif", fontSize: 15, marginBottom: 4 }}>Conti</div>
      <div style={{ fontSize: 12, color: c.inkSoft, marginBottom: 6, maxWidth: "70ch", lineHeight: 1.5 }}>
        Per ogni conto scrivi il <b>saldo iniziale</b>: quanti soldi avevi in una certa data (per esempio quelli che vedi oggi nell'app della banca). Da quella data in poi il sito aggiunge e toglie le transazioni e i
        trasferimenti del conto. Il saldo iniziale non è un'entrata: non cambia il budget. Un conto <b>non spendibile</b> (es. un pocket di risparmio) conta nel patrimonio totale ma non nel "Disponibile sui conti".
      </div>

      <div>
        {saldi.map((cn, i) => (
          <RigaConto key={cn.id} c={c} conto={cn} indice={i} onSalvato={(agg) => setConti(conti.map((x) => (x.id === agg.id ? agg : x)))} onElimina={() => rimuovi(cn)} setErrore={setErrore} />
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, maxWidth: 360, marginTop: 14 }}>
        <div style={{ flex: 1 }}>
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nuovo conto, es. Revolut Pocket" style={inputStyle(c, erroreNome)} />
          {erroreNome && <div style={{ fontSize: 11, color: "#A6403A", marginTop: 3 }}>{erroreNome}</div>}
        </div>
        <button onClick={aggiungi} disabled={inCorso} style={{ background: c.gold, color: c.surface, borderRadius: 8, padding: "0 14px", fontSize: 13, fontWeight: 500, height: 38, marginTop: 4 }}>
          {inCorso ? "…" : "Aggiungi"}
        </button>
      </div>
    </div>
  );
}

function RigaConto({ c, conto, indice, onSalvato, onElimina, setErrore }) {
  const iniziali = () => ({
    saldo_iniziale: conto.saldo_iniziale != null ? String(Number(conto.saldo_iniziale)) : "0",
    data_saldo_iniziale: conto.data_saldo_iniziale || "",
    tipo: conto.tipo || "",
    colore: coloreConto(conto, indice),
    spendibile: conto.spendibile !== false,
  });
  const [v, setV] = useState(iniziali);
  const [errori, setErrori] = useState({});
  const [stato, setStato] = useState(null); // null | "salvo" | "salvato"
  const [confermaElimina, setConfermaElimina] = useState(false);

  const cambiato = JSON.stringify(v) !== JSON.stringify(iniziali());

  async function salva() {
    const e = validaSaldoIniziale(v);
    setErrori(e);
    if (Object.keys(e).length > 0) return;
    setStato("salvo");
    try {
      const agg = await aggiornaConto(conto.id, v);
      onSalvato(agg);
      setStato("salvato");
    } catch (err) {
      setStato(null);
      setErrore(err.message || "Non sono riuscito a salvare il conto. Hai eseguito il passo 8 su Supabase?");
    }
  }

  const etichetta = { fontSize: 11, color: c.inkSoft };
  const saldo = Number(conto.saldo) || 0;

  return (
    <div style={{ borderTop: `1px solid ${c.line}`, padding: "14px 0", display: "grid", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 34, height: 22, borderRadius: 5, background: `linear-gradient(135deg, ${v.colore}, color-mix(in srgb, ${v.colore} 55%, #000))`, boxShadow: "0 2px 6px -2px rgba(0,0,0,.4)" }} aria-hidden="true" />
          <span style={{ fontWeight: 600, fontSize: 14 }}>{conto.nome}</span>
          {!v.spendibile && <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: c.bg, border: `1px solid ${c.line}`, color: c.inkSoft }}>non spendibile</span>}
        </div>
        <div style={{ fontSize: 12, color: c.inkSoft }}>
          saldo oggi <b style={{ color: saldo < 0 ? "#A6403A" : c.ink, fontSize: 14 }}>€{saldo.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        <div>
          <label style={etichetta}>Saldo iniziale (€)</label>
          <input type="number" step="0.01" value={v.saldo_iniziale} onChange={(e) => { setV({ ...v, saldo_iniziale: e.target.value }); setStato(null); }} style={inputStyle(c, errori.saldo_iniziale)} />
          {errori.saldo_iniziale && <div style={{ fontSize: 11, color: "#A6403A", marginTop: 3 }}>{errori.saldo_iniziale}</div>}
        </div>
        <div>
          <label style={etichetta}>Alla data</label>
          <input type="date" value={v.data_saldo_iniziale} onChange={(e) => { setV({ ...v, data_saldo_iniziale: e.target.value }); setStato(null); }} style={inputStyle(c, errori.data_saldo_iniziale)} />
          {errori.data_saldo_iniziale && <div style={{ fontSize: 11, color: "#A6403A", marginTop: 3 }}>{errori.data_saldo_iniziale}</div>}
        </div>
        <div>
          <label style={etichetta}>Tipo (sulla carta)</label>
          <input value={v.tipo} onChange={(e) => { setV({ ...v, tipo: e.target.value }); setStato(null); }} placeholder="es. Carta prepagata" style={inputStyle(c, false)} />
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span style={etichetta}>Colore della carta</span>
          {COLORI_CARTE.map((k) => (
            <button
              key={k}
              type="button"
              aria-label={`Colore ${k}`}
              aria-pressed={v.colore === k}
              onClick={() => { setV({ ...v, colore: k }); setStato(null); }}
              style={{ width: 28, height: 28, borderRadius: 8, background: k, border: v.colore === k ? `2px solid ${c.ink}` : "2px solid transparent", boxShadow: "inset 0 0 0 1px rgba(0,0,0,.15)" }}
            />
          ))}
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
          <input type="checkbox" checked={v.spendibile} onChange={(e) => { setV({ ...v, spendibile: e.target.checked }); setStato(null); }} />
          Conta come spendibile
        </label>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button onClick={salva} disabled={!cambiato || stato === "salvo"} style={{ background: c.gold, color: c.surface, borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 500, opacity: !cambiato || stato === "salvo" ? 0.5 : 1 }}>
          {stato === "salvo" ? "Salvo…" : "Salva"}
        </button>
        {stato === "salvato" && !cambiato && <span style={{ fontSize: 12, color: MACRO.Risparmio.light }}>✓ Salvato</span>}
        <span style={{ flex: 1 }} />
        {!confermaElimina ? (
          <button onClick={() => setConfermaElimina(true)} style={{ fontSize: 12, color: c.inkSoft }}>
            Elimina conto
          </button>
        ) : (
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
            Eliminare {conto.nome}?
            <button onClick={() => setConfermaElimina(false)} style={{ fontSize: 12, color: c.inkSoft }}>
              Annulla
            </button>
            <button onClick={onElimina} style={{ fontSize: 12, color: "#fff", background: "#A6403A", borderRadius: 6, padding: "4px 10px" }}>
              Sì, elimina
            </button>
          </span>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   SPLIT BUDGET
----------------------------------------------------------------*/
function SezioneSplit({ c, theme, ratio, setRatio, setErrore }) {
  const [locale, setLocale] = useState(ratio);
  const [salvataggio, setSalvataggio] = useState(false);
  const [salvato, setSalvato] = useState(false);

  const somma = sommaSplit(locale);
  const valido = splitValido(locale);

  async function salva() {
    if (!valido) return;
    setSalvataggio(true);
    setSalvato(false);
    try {
      await aggiornaImpostazioni(locale);
      setRatio(locale);
      setSalvato(true);
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a salvare lo split.");
    } finally {
      setSalvataggio(false);
    }
  }

  return (
    <div style={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 16, padding: 20 }}>
      <div style={{ fontFamily: "'Fraunces', serif", fontSize: 15, marginBottom: 4 }}>Split budget mensile</div>
      <div style={{ fontSize: 12, color: c.inkSoft, marginBottom: 14 }}>Percentuale di entrata assegnata a ciascuna macrocategoria, usata nella pagina Budget mensile.</div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14 }}>
        {Object.entries(locale).map(([macro, val]) => (
          <div key={macro}>
            <label style={{ fontSize: 12 }}>
              {MACRO[macro].emoji} {macro}
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
              <input type="number" step="0.1" value={val} onChange={(e) => setLocale({ ...locale, [macro]: Number(e.target.value) })} style={inputStyle(c, false)} />
              <span style={{ fontSize: 13, color: c.inkSoft }}>%</span>
            </div>
          </div>
        ))}
      </div>

      <div style={{ fontSize: 12, marginTop: 14, color: valido ? MACRO.Risparmio[theme] : MACRO.Desiderio[theme] }}>
        Totale: {somma.toFixed(1)}% {valido ? "✓" : "— deve fare 100%"}
      </div>

      <button
        onClick={salva}
        disabled={!valido || salvataggio}
        style={{ marginTop: 14, background: valido ? c.gold : c.line, color: valido ? c.surface : c.inkSoft, borderRadius: 8, padding: "9px 16px", fontSize: 13, fontWeight: 500 }}
      >
        {salvataggio ? "Salvataggio…" : "Salva split"}
      </button>
      {salvato && <span style={{ marginLeft: 10, fontSize: 12, color: MACRO.Risparmio[theme] }}>✓ Salvato</span>}
    </div>
  );
}

/* ---------------------------------------------------------------
   CATEGORIE
----------------------------------------------------------------*/
const FORM_CATEGORIA_VUOTO = { sottocategoria: "", categoria: "", tipo: "Pagamento", macrocategoria: "Bisogno" };

function SezioneCategorie({ c, theme, categorie, setCategorie, setErrore }) {
  const [form, setForm] = useState(FORM_CATEGORIA_VUOTO);
  const [erroriForm, setErroriForm] = useState({});
  const [inCorso, setInCorso] = useState(false);
  const [mostraForm, setMostraForm] = useState(false);

  const gruppi = ["Entrate", "Risparmio", "Bisogno", "Desiderio"].map((macro) => ({
    macro,
    voci: categorie.filter((cat) => cat.macrocategoria === macro),
  }));

  async function aggiungi() {
    const errori = validaCategoria(form);
    setErroriForm(errori);
    if (Object.keys(errori).length > 0) return;

    setInCorso(true);
    try {
      const nuova = await creaCategoria(form);
      setCategorie([...categorie, nuova]);
      setForm(FORM_CATEGORIA_VUOTO);
      setMostraForm(false);
    } catch (err) {
      setErroriForm({ generico: err.message || "Non sono riuscito a creare la categoria." });
    } finally {
      setInCorso(false);
    }
  }

  async function rimuovi(cat) {
    try {
      await eliminaCategoria(cat.id);
      setCategorie(categorie.filter((x) => x.id !== cat.id));
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a eliminare la categoria.");
    }
  }

  return (
    <div style={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 16, padding: 20 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div style={{ fontFamily: "'Fraunces', serif", fontSize: 15 }}>Categorie</div>
        <button onClick={() => setMostraForm(!mostraForm)} style={{ fontSize: 12, color: c.gold }}>
          {mostraForm ? "Annulla" : "+ nuova categoria"}
        </button>
      </div>

      {mostraForm && (
        <div style={{ background: c.bg, border: `1px dashed ${c.lineStrong}`, borderRadius: 12, padding: 14, marginBottom: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
            <div>
              <label style={{ fontSize: 11, color: c.inkSoft }}>Sottocategoria</label>
              <input value={form.sottocategoria} onChange={(e) => setForm({ ...form, sottocategoria: e.target.value })} style={inputStyle(c, erroriForm.sottocategoria)} placeholder="es. Palestra" />
            </div>
            <div>
              <label style={{ fontSize: 11, color: c.inkSoft }}>Categoria</label>
              <input value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} style={inputStyle(c, erroriForm.categoria)} placeholder="es. Sport & Fitness" />
            </div>
            <div>
              <label style={{ fontSize: 11, color: c.inkSoft }}>Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} style={inputStyle(c, false)}>
                <option value="Pagamento">Pagamento</option>
                <option value="Incasso">Incasso</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11, color: c.inkSoft }}>Macrocategoria</label>
              <select value={form.macrocategoria} onChange={(e) => setForm({ ...form, macrocategoria: e.target.value })} style={inputStyle(c, false)}>
                {["Entrate", "Risparmio", "Bisogno", "Desiderio"].map((m) => (
                  <option key={m} value={m}>
                    {MACRO[m].emoji} {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {erroriForm.generico && <div style={{ fontSize: 12, color: "#A6403A", marginTop: 8 }}>{erroriForm.generico}</div>}
          <button onClick={aggiungi} disabled={inCorso} style={{ marginTop: 12, background: c.gold, color: c.surface, borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 500 }}>
            {inCorso ? "…" : "Crea categoria"}
          </button>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        {gruppi.map((g) => (
          <div key={g.macro}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span style={{ color: MACRO[g.macro][theme], fontSize: 13 }}>{MACRO[g.macro].emoji}</span>
              <div style={{ fontSize: 13, fontWeight: 500 }}>{g.macro}</div>
            </div>
            {g.voci.length === 0 && <div style={{ fontSize: 12, color: c.inkSoft }}>Nessuna categoria.</div>}
            {g.voci.map((v, i) => (
              <div key={v.id} style={{ padding: "6px 0", borderTop: i > 0 ? `1px solid ${c.line}` : "none", fontSize: 12, color: c.inkSoft, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                {v.sottocategoria}
                <button onClick={() => rimuovi(v)} aria-label={`Rimuovi ${v.sottocategoria}`} style={{ color: c.inkSoft, fontSize: 13, lineHeight: 1 }}>
                  ×
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
