import React, { useEffect, useState } from "react";
import { PALETTE, MACRO, COLORI_CARTE, coloreConto } from "../theme.js";
import { sommaSplit, splitValido, validaConto, validaCategoria, saldiConti, totaleConti, disponibileSpendibile, validaSaldoIniziale, csvMovimenti } from "../calc.js";
import {
  listaConti,
  creaConto,
  eliminaConto,
  aggiornaConto,
  datiSaldi,
  listaCategorie,
  creaCategoria,
  eliminaCategoria,
  getImpostazioni,
  aggiornaImpostazioni,
  cambiaPassword,
  datiEsportazione,
  riepilogoAnno,
  eliminaAnno,
} from "../lib/api.js";
import Info from "../components/Info.jsx";

/* ---------------------------------------------------------------
   IMPOSTAZIONI
   Organizzate come in un'app professionale: menu laterale a sinistra
   (in alto su telefono) e una sezione alla volta.
----------------------------------------------------------------*/
const euro = (v, d = 2) => `${Number(v) < 0 ? "−" : ""}€${Math.abs(Number(v) || 0).toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" })}`;
const DEFAULT_SPLIT = { Risparmio: 35, Bisogno: 22.7, Desiderio: 42.3 };

const icona = (d) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const SEZIONI = [
  ["account", "Account", icona(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>)],
  ["aspetto", "Aspetto", icona(<><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" /></>)],
  null,
  ["conti", "Conti", icona(<><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18" /></>)],
  ["categorie", "Categorie", icona(<path d="M4 6h16M4 12h10M4 18h7" />)],
  ["budget", "Budget", icona(<><path d="M12 3v9l7 4" /><circle cx="12" cy="12" r="9" /></>)],
  null,
  ["dati", "Dati", icona(<><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>)],
];

export default function Impostazioni({ theme = "light", preferenzaTema = "auto", setPreferenzaTema = () => {}, auth }) {
  const c = PALETTE[theme];
  const [sezione, setSezione] = useState("conti");
  const [errore, setErrore] = useState(null);

  const vars = {
    "--im-bg": c.bg,
    "--im-surface": c.surface,
    "--im-raised": c.surfaceRaised,
    "--im-ink": c.ink,
    "--im-soft": c.inkSoft,
    "--im-mute": theme === "dark" ? "#6F7888" : "#8A919C",
    "--im-line": c.line,
    "--im-line2": theme === "dark" ? "#253040" : "#E8E2D0",
    "--im-gold": c.gold,
    "--im-goldsoft": `${c.gold}1F`,
    "--im-ris": MACRO.Risparmio[theme],
    "--im-bis": MACRO.Bisogno[theme],
    "--im-des": MACRO.Desiderio[theme],
    "--im-ent": MACRO.Entrate[theme],
  };

  return (
    <div className="im" style={vars}>
      <style>{CSS}</style>
      <div className="im-head">
        <h1>Impostazioni</h1>
        <p>Account, aspetto del sito, conti, categorie e budget.</p>
      </div>
      {errore && (
        <div className="im-err" role="alert">
          {errore}
          <button type="button" onClick={() => setErrore(null)} aria-label="Chiudi">
            ×
          </button>
        </div>
      )}
      <div className="im-lay">
        <nav className="im-side" aria-label="Sezioni delle impostazioni">
          {SEZIONI.map((s, i) =>
            s ? (
              <button key={s[0]} type="button" className="im-nv" aria-current={sezione === s[0]} onClick={() => setSezione(s[0])}>
                {s[2]}
                {s[1]}
              </button>
            ) : (
              <div key={`sep-${i}`} className="im-sep" />
            )
          )}
        </nav>
        <div className="im-panel">
          {sezione === "account" && <SezioneAccount auth={auth} setErrore={setErrore} />}
          {sezione === "aspetto" && <SezioneAspetto preferenza={preferenzaTema} setPreferenza={setPreferenzaTema} />}
          {sezione === "conti" && <SezioneConti setErrore={setErrore} theme={theme} />}
          {sezione === "categorie" && <SezioneCategorie setErrore={setErrore} />}
          {sezione === "budget" && <SezioneBudget setErrore={setErrore} />}
          {sezione === "dati" && <SezioneDati setErrore={setErrore} />}
        </div>
      </div>
    </div>
  );
}

function Intestazione({ titolo, testo }) {
  return (
    <div className="im-ph">
      <h2>{titolo}</h2>
      <p>{testo}</p>
    </div>
  );
}

function useAvviso() {
  const [testo, setTesto] = useState("");
  useEffect(() => {
    if (!testo) return;
    const t = setTimeout(() => setTesto(""), 2600);
    return () => clearTimeout(t);
  }, [testo]);
  return [testo, setTesto];
}

/* ---------------- ACCOUNT ---------------- */
function SezioneAccount({ auth, setErrore }) {
  const [apri, setApri] = useState(false);
  const [pw, setPw] = useState({ nuova: "", conferma: "" });
  const [erroriPw, setErroriPw] = useState({});
  const [inCorso, setInCorso] = useState(false);
  const [avviso, setAvviso] = useAvviso();

  async function salvaPassword() {
    const e = {};
    if (pw.nuova.length < 8) e.nuova = "Almeno 8 caratteri";
    if (pw.conferma !== pw.nuova) e.conferma = "Le due password non coincidono";
    setErroriPw(e);
    if (Object.keys(e).length) return;
    setInCorso(true);
    try {
      await cambiaPassword(pw.nuova);
      setPw({ nuova: "", conferma: "" });
      setApri(false);
      setAvviso("✓ Password cambiata");
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a cambiare la password.");
    } finally {
      setInCorso(false);
    }
  }

  return (
    <>
      <Intestazione titolo="Account" testo="Con quale email entri in Bilancio e come proteggi l'accesso." />
      <div className="im-card">
        <div className="im-set">
          <div>
            <div className="t">Email</div>
            <div className="d">{auth?.utente?.email || "—"}</div>
          </div>
        </div>
        <div className="im-set">
          <div>
            <div className="t">Password</div>
            <div className="d">Scegline una nuova di almeno 8 caratteri.</div>
          </div>
          {!apri && (
            <button className="im-ghost" type="button" onClick={() => setApri(true)}>
              Cambia password
            </button>
          )}
        </div>
        {apri && (
          <div className="im-cb im-top">
            <div className="im-g2">
              <label className="im-f">
                Nuova password
                <input id="im-pw-nuova" type="password" autoComplete="new-password" value={pw.nuova} onChange={(e) => setPw({ ...pw, nuova: e.target.value })} className={erroriPw.nuova ? "err" : ""} />
                {erroriPw.nuova && <span className="im-e">{erroriPw.nuova}</span>}
              </label>
              <label className="im-f">
                Ripeti la nuova password
                <input id="im-pw-conferma" type="password" autoComplete="new-password" value={pw.conferma} onChange={(e) => setPw({ ...pw, conferma: e.target.value })} className={erroriPw.conferma ? "err" : ""} />
                {erroriPw.conferma && <span className="im-e">{erroriPw.conferma}</span>}
              </label>
            </div>
            <div className="im-row im-end">
              <button className="im-ghost" type="button" onClick={() => { setApri(false); setErroriPw({}); }}>
                Annulla
              </button>
              <button className="im-btn" type="button" disabled={inCorso} onClick={salvaPassword}>
                {inCorso ? "Salvo…" : "Salva password"}
              </button>
            </div>
          </div>
        )}
        <div className="im-set">
          <div>
            <div className="t">Esci da Bilancio</div>
            <div className="d">Su questo dispositivo dovrai rifare l'accesso.</div>
          </div>
          <button className="im-ghost" type="button" onClick={() => auth?.esci?.()}>
            Esci
          </button>
        </div>
      </div>
      {avviso && <div className="im-ok">{avviso}</div>}
    </>
  );
}

/* ---------------- ASPETTO ---------------- */
function SezioneAspetto({ preferenza, setPreferenza }) {
  const [avviso, setAvviso] = useAvviso();
  const TEMI = [
    ["light", "Chiaro", "Sfondo carta, testo scuro", "l"],
    ["dark", "Scuro", "Sfondo blu notte, comodo la sera", "d"],
    ["auto", "Automatico", "Come il telefono o il computer", "a"],
  ];
  return (
    <>
      <Intestazione titolo="Aspetto" testo={'Scegli il tema del sito. "Automatico" usa quello del telefono o del computer, e cambia da solo di sera se lo fanno anche loro.'} />
      <div className="im-card">
        <div className="im-cb">
          <div className="im-themes">
            {TEMI.map(([k, t, d, m]) => (
              <button
                key={k}
                type="button"
                className="im-th"
                aria-pressed={preferenza === k}
                onClick={() => {
                  setPreferenza(k);
                  setAvviso("Tema salvato: lo ritrovi anche alla prossima apertura su questo dispositivo.");
                }}
              >
                <div className={`im-mini ${m}`}>
                  <div className="tb">
                    <i />
                    <i />
                    <i />
                  </div>
                  <div className="bd">
                    <span />
                    <span />
                  </div>
                </div>
                <div>
                  <b>{t}</b>
                  <small>{d}</small>
                </div>
              </button>
            ))}
          </div>
          {avviso && <div className="im-ok">{avviso}</div>}
        </div>
      </div>
    </>
  );
}

/* ---------------- CONTI ---------------- */
function SezioneConti({ setErrore, theme }) {
  const [conti, setConti] = useState(null);
  const [movimenti, setMovimenti] = useState({ transazioni: [], trasferimenti: [] });
  const [aperto, setAperto] = useState(null);
  const [nome, setNome] = useState("");
  const [erroreNome, setErroreNome] = useState(null);

  async function carica() {
    try {
      const d = await datiSaldi();
      setConti(d.conti);
      setMovimenti({ transazioni: d.transazioni, trasferimenti: d.trasferimenti });
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a caricare i conti.");
      setConti([]);
    }
  }
  useEffect(() => {
    carica();
  }, []);

  async function aggiungi() {
    const e = validaConto(nome, (conti || []).map((cn) => cn.nome));
    setErroreNome(e.nome || null);
    if (e.nome) return;
    try {
      const nuovo = await creaConto(nome.trim());
      const lista = [...conti, nuovo].sort((a, b) => a.nome.localeCompare(b.nome));
      setConti(lista);
      setAperto(nuovo.id);
      setNome("");
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a creare il conto.");
    }
  }

  if (!conti) return <div className="im-soft">Caricamento…</div>;

  const saldi = saldiConti(conti, movimenti.transazioni, movimenti.trasferimenti).map((cn, i) => ({ ...cn, colore: coloreConto(cn, i) }));

  return (
    <>
      <Intestazione titolo="Conti" testo="Saldo iniziale, colore della carta e se i soldi del conto sono spendibili. Tocca un conto per modificarlo." />
      <div className="im-card">
        <div className="im-ch">
          <div>
            <h3>I tuoi conti</h3>
            <p>
              {saldi.length} conti · totale {euro(totaleConti(saldi))} · spendibile {euro(disponibileSpendibile(saldi))}
            </p>
          </div>
        </div>
        {saldi.map((cn) => (
          <RigaConto
            key={cn.id}
            conto={cn}
            aperto={aperto === cn.id}
            onApri={() => setAperto(aperto === cn.id ? null : cn.id)}
            onSalvato={(agg) => setConti(conti.map((x) => (x.id === agg.id ? agg : x)))}
            onEliminato={() => {
              setConti(conti.filter((x) => x.id !== cn.id));
              setAperto(null);
            }}
            setErrore={setErrore}
            theme={theme}
          />
        ))}
        <div className="im-add">
          <div style={{ flex: 1, maxWidth: 340 }}>
            <input id="im-nuovo-conto" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nuovo conto, es. Revolut Pocket" className={erroreNome ? "err" : ""} />
            {erroreNome && <span className="im-e">{erroreNome}</span>}
          </div>
          <button className="im-btn" type="button" onClick={aggiungi}>
            Aggiungi
          </button>
        </div>
      </div>
      <p className="im-note">Il saldo iniziale è quanto c'era sul conto in una certa data (es. quello che vedi oggi nell'app della banca). Da quella data in poi il sito aggiunge e toglie le transazioni e i trasferimenti del conto. Non è un'entrata: non cambia il budget.</p>
    </>
  );
}

function RigaConto({ conto, aperto, onApri, onSalvato, onEliminato, setErrore, theme }) {
  const iniziali = () => ({
    saldo_iniziale: conto.saldo_iniziale != null ? String(Number(conto.saldo_iniziale)) : "0",
    data_saldo_iniziale: conto.data_saldo_iniziale || "",
    tipo: conto.tipo || "",
    colore: conto.colore,
    spendibile: conto.spendibile !== false,
  });
  const [v, setV] = useState(iniziali);
  const [errori, setErrori] = useState({});
  const [inCorso, setInCorso] = useState(false);
  const [avviso, setAvviso] = useAvviso();
  const [conferma, setConferma] = useState(false);

  useEffect(() => {
    if (!aperto) {
      setV(iniziali());
      setConferma(false);
      setErrori({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aperto]);

  async function salva() {
    const e = validaSaldoIniziale(v);
    setErrori(e);
    if (Object.keys(e).length) return;
    setInCorso(true);
    try {
      onSalvato(await aggiornaConto(conto.id, v));
      setAvviso("✓ Salvato");
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a salvare il conto.");
    } finally {
      setInCorso(false);
    }
  }

  async function elimina() {
    try {
      await eliminaConto(conto.id);
      onEliminato();
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a eliminare il conto.");
      setConferma(false);
    }
  }

  const sfondo = (k) => `linear-gradient(135deg, ${k}, color-mix(in srgb, ${k} 55%, #000))`;

  return (
    <div className={`im-acc${aperto ? " open" : ""}`}>
      <button type="button" className="im-ah" aria-expanded={aperto} onClick={onApri}>
        <span className="im-cardmini" style={{ background: sfondo(aperto ? v.colore : conto.colore) }} />
        <span style={{ minWidth: 0 }}>
          <span className="n">{conto.nome}</span>
          {conto.spendibile === false && <span className="im-badge">non spendibile</span>}
          <br />
          <span className="k">{conto.tipo || "Conto"}</span>
        </span>
        <span className="s" style={{ color: conto.saldo < 0 ? "var(--im-des)" : undefined }}>
          {euro(conto.saldo)}
        </span>
        <span className="chev">›</span>
      </button>
      {aperto && (
        <div className="im-ab">
          <div className="im-g3">
            <label className="im-f" htmlFor={`im-ini-${conto.id}`}>
              <span style={{ display: "inline-flex", alignItems: "center" }}>
                Saldo iniziale (€)
                <Info theme={theme} etichetta="Cosa mettere nel saldo iniziale">
                  Solo i <b>soldi liquidi</b> del conto, come li vedi nell'app della banca.
                  <br />
                  Per <b>Trade Republic</b>: solo la liquidità non investita. Gli ETF del PAC li conta l'obiettivo del PAC in Patrimonio: se li metti anche qui, contano due volte.
                </Info>
              </span>
              <input id={`im-ini-${conto.id}`} type="number" step="0.01" value={v.saldo_iniziale} onChange={(e) => setV({ ...v, saldo_iniziale: e.target.value })} className={errori.saldo_iniziale ? "err" : ""} />
              {errori.saldo_iniziale && <span className="im-e">{errori.saldo_iniziale}</span>}
            </label>
            <label className="im-f">
              Alla data
              <input id={`im-data-${conto.id}`} type="date" value={v.data_saldo_iniziale} onChange={(e) => setV({ ...v, data_saldo_iniziale: e.target.value })} className={errori.data_saldo_iniziale ? "err" : ""} />
              {errori.data_saldo_iniziale && <span className="im-e">{errori.data_saldo_iniziale}</span>}
            </label>
            <label className="im-f">
              Tipo (scritto sulla carta)
              <input id={`im-tipo-${conto.id}`} value={v.tipo} onChange={(e) => setV({ ...v, tipo: e.target.value })} placeholder="es. Carta prepagata" />
            </label>
          </div>
          <div className="im-row">
            <div style={{ display: "grid", gap: 6 }}>
              <span className="im-f">Colore della carta</span>
              <div className="im-sws">
                {COLORI_CARTE.map((k) => (
                  <button key={k} type="button" className="im-swc" aria-label={`Colore ${k}`} aria-pressed={v.colore === k} style={{ background: k }} onClick={() => setV({ ...v, colore: k })} />
                ))}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontWeight: 500, fontSize: 14 }}>Conta come spendibile</div>
                <div className="im-soft" style={{ fontSize: 12 }}>
                  Spento: resta nel patrimonio, non nel disponibile
                </div>
              </div>
              <button type="button" role="switch" aria-checked={v.spendibile} aria-label="Conta come spendibile" className="im-sw" onClick={() => setV({ ...v, spendibile: !v.spendibile })} />
            </div>
          </div>
          <div className="im-row">
            {!conferma ? (
              <button type="button" className="im-link-dng" onClick={() => setConferma(true)}>
                Elimina conto
              </button>
            ) : (
              <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13 }}>
                Eliminare {conto.nome}?
                <button type="button" className="im-ghost" onClick={() => setConferma(false)}>
                  Annulla
                </button>
                <button type="button" className="im-dng full" onClick={elimina}>
                  Sì, elimina
                </button>
              </span>
            )}
            <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {avviso && <span className="im-ok">{avviso}</span>}
              <button className="im-btn" type="button" disabled={inCorso} onClick={salva}>
                {inCorso ? "Salvo…" : "Salva"}
              </button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- CATEGORIE ---------------- */
const MACRO_LISTA = ["Entrate", "Risparmio", "Bisogno", "Desiderio"];
const COL_MACRO = { Entrate: "var(--im-ent)", Risparmio: "var(--im-ris)", Bisogno: "var(--im-bis)", Desiderio: "var(--im-des)" };

function separaEmoji(testo = "") {
  const m = testo.match(/^(\p{Extended_Pictographic}\uFE0F?)\s*(.*)$/u);
  return m ? { emoji: m[1], nome: m[2] } : { emoji: "•", nome: testo };
}

function SezioneCategorie({ setErrore }) {
  const [categorie, setCategorie] = useState(null);
  const [macro, setMacro] = useState("Desiderio");
  const [cerca, setCerca] = useState("");
  const [nuova, setNuova] = useState({ sottocategoria: "", categoria: "" });
  const [errori, setErrori] = useState({});
  const [daEliminare, setDaEliminare] = useState(null);

  useEffect(() => {
    listaCategorie()
      .then(setCategorie)
      .catch((err) => {
        setErrore(err.message || "Non sono riuscito a caricare le categorie.");
        setCategorie([]);
      });
  }, []);

  async function aggiungi() {
    const form = {
      sottocategoria: nuova.sottocategoria,
      categoria: nuova.categoria.trim() || "Personalizzate",
      tipo: macro === "Entrate" ? "Incasso" : "Pagamento",
      macrocategoria: macro,
    };
    const e = validaCategoria(form);
    setErrori(e);
    if (Object.keys(e).length) return;
    try {
      const creata = await creaCategoria(form);
      setCategorie([...categorie, creata]);
      setNuova({ sottocategoria: "", categoria: nuova.categoria });
    } catch (err) {
      setErrori({ generico: err.message || "Non sono riuscito a creare la categoria." });
    }
  }

  async function rimuovi(cat) {
    try {
      await eliminaCategoria(cat.id);
      setCategorie(categorie.filter((x) => x.id !== cat.id));
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a eliminare la categoria.");
    } finally {
      setDaEliminare(null);
    }
  }

  if (!categorie) return <div className="im-soft">Caricamento…</div>;

  const q = cerca.trim().toLowerCase();
  const delMacro = categorie.filter((x) => x.macrocategoria === macro);
  const lista = delMacro.filter((x) => (x.sottocategoria + " " + x.categoria).toLowerCase().includes(q));
  const gruppi = [...new Set(delMacro.map((x) => x.categoria))];
  const gruppiVisibili = gruppi
    .map((nome) => ({ nome, voci: lista.filter((x) => x.categoria === nome) }))
    .filter((g) => g.voci.length > 0);
  const nomiMacro = { Entrate: "Entrate", Risparmio: "Risparmio", Bisogno: "Necessità", Desiderio: "Desideri" };
  const emojiMacro = { Entrate: "↙", Risparmio: "◈", Bisogno: "✓", Desiderio: "♡" };
  const simboliGruppo = {
    "Formazione": "🎓", "Necessità": "🛡️", "Abbonamenti & Servizi": "🔁",
    "Lifestyle": "☀️", "Viaggi & Vacanze": "✈️", "Salute": "🩺",
    "Casa": "🏠", "Investimenti": "📈", "Risparmi": "💰"
  };
  const colore = COL_MACRO[macro];

  function scegliMacro(m) {
    if (m === macro) return;
    setMacro(m);
    setCerca("");
    setNuova({ sottocategoria: "", categoria: "" });
    setErrori({});
    setDaEliminare(null);
  }

  return (
    <div className="im-categories" style={{ "--cat-accent": colore }}>
      <Intestazione titolo="Categorie" testo="Organizza entrate e uscite in gruppi e sottocategorie." />

      <div className="im-cat-picker" role="group" aria-label="Macrocategoria">
        {MACRO_LISTA.map((m) => {
          const count = categorie.filter((x) => x.macrocategoria === m).length;
          return (
            <button key={m} type="button" className="im-cat-choice"
              style={{ "--choice": COL_MACRO[m] }} aria-pressed={macro === m}
              onClick={() => scegliMacro(m)}>
              <span className="im-cat-choice-icon" aria-hidden="true">{emojiMacro[m]}</span>
              <span className="im-cat-choice-name">{nomiMacro[m]}</span>
              <span className="im-cat-choice-count">{count} {count === 1 ? "voce" : "voci"}</span>
            </button>
          );
        })}
      </div>

      <section className="im-cat-work" aria-label={nomiMacro[macro]}>
        <div className="im-cat-overview">
          <div className="im-cat-title">
            <h3>{nomiMacro[macro]}</h3>
            <p>{gruppi.length} {gruppi.length === 1 ? "gruppo" : "gruppi"} · {delMacro.length} sottocategorie{q ? ` · ${lista.length} risultati` : ""}</p>
          </div>
          <div className="im-cat-search">
            <span aria-hidden="true">⌕</span>
            <input id="im-cerca-categoria" value={cerca} onChange={(e) => { setCerca(e.target.value); setDaEliminare(null); }} placeholder="Cerca una categoria" aria-label="Cerca una categoria" />
            {cerca && <button type="button" aria-label="Cancella ricerca" onClick={() => setCerca("")}>×</button>}
          </div>
        </div>

        {lista.length === 0 && <div className="im-card im-empty">{q ? "Nessuna categoria trovata." : `Nessuna categoria in ${nomiMacro[macro]}.`}</div>}

        <div className="im-cat-groups">
          {gruppiVisibili.map((g) => (
            <section key={g.nome} className="im-card im-cat-group">
              <div className="im-cat-group-head">
                <span className="im-cat-group-icon" aria-hidden="true">{simboliGruppo[g.nome] || "◈"}</span>
                <div className="im-cat-group-name">
                  <h4>{g.nome}</h4>
                  <span>{g.voci.length} {g.voci.length === 1 ? "sottocategoria" : "sottocategorie"}</span>
                </div>
              </div>
              {g.voci.map((x) => {
                const { emoji, nome } = separaEmoji(x.sottocategoria);
                return (
                  <div key={x.id} className="im-cat-line">
                    <span className={emoji === "•" ? "im-cat-dot" : "im-cat-emoji"} aria-hidden="true">{emoji === "•" ? "" : emoji}</span>
                    <span className="im-cat-line-name">{nome}</span>
                    {daEliminare === x.id ? (
                      <div className="im-cat-confirm">
                        <button type="button" className="im-ghost sm" onClick={() => setDaEliminare(null)}>Annulla</button>
                        <button type="button" className="im-dng full sm" onClick={() => rimuovi(x)}>Elimina</button>
                      </div>
                    ) : (
                      <button type="button" className="im-cat-remove" aria-label={`Elimina ${nome}`} title={`Elimina ${nome}`} onClick={() => setDaEliminare(x.id)}>×</button>
                    )}
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      </section>

      <section className="im-card im-cat-addcard">
        <div className="im-cat-addhead">
          <h3>Aggiungi sottocategoria</h3>
          <p>Nuova voce in {nomiMacro[macro]}</p>
        </div>
        <div className="im-cat-addform">
          <label className="im-f">
            Nome
            <input id="im-nuova-sottocategoria" value={nuova.sottocategoria} onChange={(e) => setNuova({ ...nuova, sottocategoria: e.target.value })} placeholder="es. 🎁 Regali" className={errori.sottocategoria ? "err" : ""} />
            {errori.sottocategoria && <span className="im-e">{errori.sottocategoria}</span>}
          </label>
          <label className="im-f">
            Gruppo
            <input id="im-nuova-categoria" list="im-gruppi" value={nuova.categoria} onChange={(e) => setNuova({ ...nuova, categoria: e.target.value })} placeholder="Scegli o crea un gruppo" />
            <datalist id="im-gruppi">
              {gruppi.map((g) => <option key={g} value={g} />)}
            </datalist>
          </label>
          <button className="im-btn" type="button" onClick={aggiungi}>+ Aggiungi</button>
          {errori.generico && <span className="im-e im-cat-add-error" role="alert">{errori.generico}</span>}
        </div>
      </section>
      <p className="im-note">Una categoria usata da almeno una transazione non si può eliminare: prima sposta quelle transazioni su un'altra categoria.</p>
    </div>
  );
}

/* ---------------- BUDGET ---------------- */
function SezioneBudget({ setErrore }) {
  const [split, setSplit] = useState(null);
  const [inCorso, setInCorso] = useState(false);
  const [avviso, setAvviso] = useAvviso();

  useEffect(() => {
    getImpostazioni()
      .then((imp) => setSplit({ Risparmio: Number(imp.split_risparmio), Bisogno: Number(imp.split_bisogno), Desiderio: Number(imp.split_desiderio) }))
      .catch((err) => {
        setErrore(err.message || "Non sono riuscito a caricare il budget.");
        setSplit({ ...DEFAULT_SPLIT });
      });
  }, []);

  if (!split) return <div className="im-soft">Caricamento…</div>;

  const somma = sommaSplit(split);
  const valido = splitValido(split);
  const imposta = (k, val) => setSplit({ ...split, [k]: Math.round((Number(val) || 0) * 10) / 10 });

  async function salva() {
    setInCorso(true);
    try {
      await aggiornaImpostazioni(split);
      setAvviso("✓ Salvato");
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a salvare il budget.");
    } finally {
      setInCorso(false);
    }
  }

  const COL = { Risparmio: "var(--im-ris)", Bisogno: "var(--im-bis)", Desiderio: "var(--im-des)" };

  return (
    <>
      <Intestazione titolo="Budget" testo="Come dividere ogni entrata tra Risparmio, Bisogno e Desiderio. Lo usano il Budget mensile e la Dashboard." />
      <div className="im-card">
        <div className="im-cb">
          <div className="im-splitbar" aria-hidden="true">
            {Object.entries(split).map(([k, v]) => (
              <span key={k} style={{ width: `${(v / Math.max(somma, 100)) * 100}%`, background: COL[k] }} />
            ))}
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            {Object.entries(split).map(([k, v]) => (
              <div key={k} className="im-sl">
                <span className="n">
                  <i style={{ background: COL[k] }} />
                  {k}
                </span>
                <input type="range" min="0" max="100" step="0.1" value={v} onChange={(e) => imposta(k, e.target.value)} aria-label={`${k} in percentuale`} />
                <span className="pct">
                  <input id={`im-split-${k}`} type="number" step="0.1" value={v} onChange={(e) => imposta(k, e.target.value)} aria-label={`${k} percentuale`} />%
                </span>
              </div>
            ))}
          </div>
          <div className="im-ex">
            Con <b>€1.320</b> di entrate in un mese:{" "}
            {Object.entries(split).map(([k, v], i) => (
              <span key={k}>
                {i > 0 ? " · " : ""}
                {k} <b>{euro((1320 * v) / 100)}</b>
              </span>
            ))}
          </div>
          <div className="im-row">
            <span style={{ fontWeight: 600, color: valido ? "var(--im-ris)" : "var(--im-des)" }}>{valido ? "Totale 100% ✓" : `Totale ${somma.toFixed(1).replace(".", ",")}% · deve fare 100%`}</span>
            <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {avviso && <span className="im-ok">{avviso}</span>}
              <button className="im-ghost" type="button" onClick={() => setSplit({ ...DEFAULT_SPLIT })}>
                Ripristina 35 / 22,7 / 42,3
              </button>
              <button className="im-btn" type="button" disabled={!valido || inCorso} onClick={salva}>
                {inCorso ? "Salvo…" : "Salva"}
              </button>
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

/* ---------------- DATI ---------------- */
function SezioneDati({ setErrore }) {
  const [esporto, setEsporto] = useState(false);
  const [avviso, setAvviso] = useAvviso();

  async function esporta() {
    setEsporto(true);
    try {
      const d = await datiEsportazione();
      const csv = csvMovimenti(d.transazioni, d.trasferimenti, d.conti);
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const oggi = new Date();
      a.href = url;
      a.download = `bilancio-movimenti-${oggi.getFullYear()}-${String(oggi.getMonth() + 1).padStart(2, "0")}-${String(oggi.getDate()).padStart(2, "0")}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setAvviso(`✓ Scaricati ${d.transazioni.length + d.trasferimenti.length} movimenti`);
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a esportare i dati.");
    } finally {
      setEsporto(false);
    }
  }

  return (
    <>
      <Intestazione titolo="Dati" testo="Scarica una copia dei tuoi dati o fai pulizia." />
      <div className="im-card">
        <div className="im-set">
          <div>
            <div className="t">Esporta le transazioni</div>
            <div className="d">Un file CSV che si apre con Excel, con tutte le transazioni e i trasferimenti.</div>
          </div>
          <button className="im-ghost" type="button" disabled={esporto} onClick={esporta}>
            {esporto ? "Preparo…" : "Scarica CSV"}
          </button>
        </div>
      </div>
      {avviso && <div className="im-ok">{avviso}</div>}
      <EliminaAnno setErrore={setErrore} />
    </>
  );
}

function EliminaAnno({ setErrore }) {
  const annoCorrente = new Date().getFullYear();
  const [aperto, setAperto] = useState(false);
  const [anno, setAnno] = useState(annoCorrente);
  const [info, setInfo] = useState(null);
  const [sposta, setSposta] = useState(true);
  const [passo, setPasso] = useState(0);
  const [inCorso, setInCorso] = useState(false);
  const [fatto, setFatto] = useState(null);

  useEffect(() => {
    if (!aperto) return;
    let attivo = true;
    setInfo(null);
    setPasso(0);
    riepilogoAnno(anno)
      .then((r) => attivo && setInfo(r))
      .catch((err) => attivo && setErrore(err.message || "Non riesco a contare le transazioni."));
    return () => {
      attivo = false;
    };
  }, [aperto, anno]);

  const totale = info ? info.transazioni + info.trasferimenti : 0;

  async function elimina() {
    if (passo === 0) {
      setPasso(1);
      return;
    }
    setInCorso(true);
    try {
      const r = await eliminaAnno(anno, sposta && info?.versamenti > 0);
      setFatto(`Eliminate ${r.transazioni} transazioni e ${r.trasferimenti} trasferimenti del ${anno}. Ricordati di aggiornare il saldo iniziale dei conti.`);
      setAperto(false);
    } catch (err) {
      setErrore(err.message || "Non sono riuscito a eliminare.");
    } finally {
      setInCorso(false);
    }
  }

  return (
    <div className="im-card im-danger">
      <div className="im-ch">
        <div>
          <h3 style={{ color: "var(--im-des)" }}>Zona pericolosa</h3>
          <p>Operazioni che non si possono annullare.</p>
        </div>
      </div>
      <div className="im-set">
        <div>
          <div className="t">Elimina le transazioni di un anno</div>
          <div className="d">Per ripartire da zero con un anno registrato male. Restano conti, categorie, obiettivi e Patrimonio.</div>
        </div>
        {!aperto && (
          <button className="im-dng" type="button" onClick={() => { setAperto(true); setFatto(null); }}>
            Elimina un anno…
          </button>
        )}
      </div>
      {fatto && <div className="im-cb im-top im-ok">{fatto}</div>}
      {aperto && (
        <div className="im-cb im-top">
          <div className="im-row">
            <label className="im-f" style={{ maxWidth: 160, flex: 1 }}>
              Anno
              <select id="im-anno" value={anno} onChange={(e) => setAnno(Number(e.target.value))}>
                {[annoCorrente, annoCorrente - 1, annoCorrente - 2].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
            <span style={{ fontSize: 14 }}>
              {!info ? (
                "Conto i movimenti…"
              ) : (
                <>
                  Verranno eliminati <b>{info.transazioni} transazioni</b> e <b>{info.trasferimenti} trasferimenti</b>
                </>
              )}
            </span>
          </div>
          {info?.versamenti > 0 && (
            <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13.5, lineHeight: 1.5, cursor: "pointer" }}>
              <input type="checkbox" checked={sposta} onChange={(e) => setSposta(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: "var(--im-gold)", minHeight: 0 }} />
              <span>Sposta i {euro(info.totaleVersamenti)} versati agli obiettivi nel loro "già accumulato", così gli obiettivi non perdono soldi (consigliato).</span>
            </label>
          )}
          {passo === 1 && <div className="im-ex" style={{ background: "color-mix(in srgb, var(--im-des) 14%, transparent)", color: "var(--im-des)" }}>Sei sicuro? Le transazioni eliminate non si possono recuperare.</div>}
          <div className="im-row im-end">
            <button className="im-ghost" type="button" disabled={inCorso} onClick={() => setAperto(false)}>
              Annulla
            </button>
            <button className={`im-dng${passo === 1 ? " full" : ""}`} type="button" disabled={!info || totale === 0 || inCorso} onClick={elimina}>
              {inCorso ? "Elimino…" : !info ? "…" : totale === 0 ? "Niente da eliminare" : passo === 0 ? `Elimina ${totale} movimenti` : "Sì, elimina definitivamente"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------
   Stili (prefisso im- per non toccare il resto del sito)
----------------------------------------------------------------*/
const CSS = `
.im { max-width: 1120px; margin: 0 auto; color: var(--im-ink); }
.im-head { margin-bottom: 18px; }
.im-head h1 { font-family: 'Fraunces', serif; font-weight: 500; font-size: clamp(26px, 4vw, 34px); margin: 0; }
.im-head p { margin: 4px 0 0; color: var(--im-soft); font-size: 14px; }
.im-err { display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 13px; color: var(--im-des); background: color-mix(in srgb, var(--im-des) 12%, transparent); border: 1px solid color-mix(in srgb, var(--im-des) 40%, transparent); border-radius: 10px; padding: 10px 14px; margin-bottom: 14px; }
.im-err button { font-size: 18px; color: inherit; }
.im-lay { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 28px; align-items: start; }
.im-side { position: sticky; top: 16px; display: grid; gap: 2px; }
.im-nv { display: flex; align-items: center; gap: 12px; min-height: 46px; padding: 0 12px; border-radius: 10px; color: var(--im-soft); font-weight: 500; font-size: 14px; text-align: left; width: 100%; }
.im-nv svg { width: 18px; height: 18px; flex: none; }
.im-nv:hover { background: var(--im-goldsoft); color: var(--im-ink); }
.im-nv[aria-current="true"] { background: var(--im-raised); color: var(--im-ink); box-shadow: 0 1px 0 var(--im-line), inset 3px 0 0 var(--im-gold); }
.im-sep { height: 1px; background: var(--im-line); margin: 8px 12px; }
@media (max-width: 820px) {
  .im-lay { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .im-side { position: static; display: flex; overflow-x: auto; gap: 6px; padding-bottom: 4px; }
  .im-nv { width: auto; flex: none; border: 1px solid var(--im-line); min-height: 42px; }
  .im-nv[aria-current="true"] { box-shadow: inset 0 -3px 0 var(--im-gold); }
  .im-sep { display: none; }
}
.im-panel { display: grid; gap: 16px; min-width: 0; }
.im-ph h2 { font-family: 'Fraunces', serif; font-weight: 500; font-size: 22px; margin: 0; }
.im-ph p { margin: 4px 0 0; color: var(--im-soft); font-size: 14px; max-width: 62ch; }
.im-card { background: var(--im-surface); border: 1px solid var(--im-line); border-radius: 16px; overflow: hidden; }
.im-danger { border-color: var(--im-des); }
.im-ch { padding: 16px 20px; border-bottom: 1px solid var(--im-line2); display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.im-ch h3 { font-family: 'Fraunces', serif; font-weight: 500; font-size: 16px; margin: 0; }
.im-ch p { margin: 2px 0 0; font-size: 13px; color: var(--im-soft); }
.im-cb { padding: 16px 20px; display: grid; gap: 14px; }
.im-top { border-top: 1px solid var(--im-line2); }
.im-set { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 16px; align-items: center; padding: 14px 20px; border-top: 1px solid var(--im-line2); }
.im-set:first-child { border-top: 0; }
.im-set .t { font-weight: 500; font-size: 14px; }
.im-set .d { font-size: 13px; color: var(--im-soft); }
.im input, .im select { min-height: 42px; font-size: 15px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--im-line); background: var(--im-raised); color: var(--im-ink); width: 100%; }
.im input.err { border-color: var(--im-des); }
.im input[type="range"] { padding: 0; min-height: 32px; border: 0; background: none; accent-color: var(--im-gold); }
.im-f { display: grid; gap: 5px; font-size: 12.5px; font-weight: 500; color: var(--im-soft); }
.im-e { font-size: 11.5px; color: var(--im-des); font-weight: 400; }
.im-btn { min-height: 40px; padding: 0 16px; border-radius: 10px; background: var(--im-gold); color: var(--im-surface); font-weight: 600; font-size: 14px; }
.im-btn:disabled, .im-ghost:disabled, .im-dng:disabled { opacity: .45; cursor: not-allowed; }
.im-ghost { min-height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--im-line); background: var(--im-raised); font-size: 14px; font-weight: 500; color: var(--im-ink); }
.im-dng { min-height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--im-des); color: var(--im-des); font-size: 14px; font-weight: 600; background: transparent; }
.im-dng.full { background: var(--im-des); color: #fff; }
.im-ghost.sm, .im-dng.sm { min-height: 32px; padding: 0 10px; font-size: 12.5px; }
.im-link-dng { color: var(--im-des); font-size: 13px; font-weight: 600; min-height: 40px; }
.im-ok { font-size: 13px; color: var(--im-ris); font-weight: 500; }
.im-soft { color: var(--im-soft); font-size: 13px; }
.im-note { margin: 0; font-size: 12.5px; color: var(--im-soft); line-height: 1.5; max-width: 72ch; }
.im-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.im-end { justify-content: flex-end; }
.im-g2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.im-g3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 640px) { .im-g2, .im-g3 { grid-template-columns: minmax(0, 1fr); } }

.im-themes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
@media (max-width: 560px) { .im-themes { grid-template-columns: minmax(0, 1fr); } }
.im-th { border: 2px solid var(--im-line); border-radius: 14px; padding: 10px; display: grid; gap: 10px; text-align: left; background: var(--im-raised); color: var(--im-ink); }
.im-th[aria-pressed="true"] { border-color: var(--im-gold); box-shadow: 0 0 0 3px var(--im-goldsoft); }
.im-th b { font-weight: 600; font-size: 14px; }
.im-th small { display: block; color: var(--im-soft); font-size: 12.5px; }
.im-mini { border-radius: 9px; height: 96px; overflow: hidden; display: grid; grid-template-rows: 16px 1fr; border: 1px solid rgba(0,0,0,.08); }
.im-mini .tb { display: flex; gap: 4px; align-items: center; padding: 0 6px; }
.im-mini .tb i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: .5; }
.im-mini .bd { display: grid; grid-template-columns: 1fr 1.4fr; gap: 6px; padding: 6px; }
.im-mini .bd span { border-radius: 5px; }
.im-mini.l { background: #F2EEE3; color: #1C2A3A; } .im-mini.l .tb { background: #FBF9F2; } .im-mini.l .bd span { background: #fff; } .im-mini.l .bd span:first-child { background: linear-gradient(135deg, #5a4519, #a97a22); }
.im-mini.d { background: #131A24; color: #ECE7D9; } .im-mini.d .tb { background: #1A2330; } .im-mini.d .bd span { background: #212C3B; } .im-mini.d .bd span:first-child { background: linear-gradient(135deg, #5a4519, #d9a94a); }
.im-mini.a { background: linear-gradient(90deg, #F2EEE3 50%, #131A24 50%); }

.im-acc { border-top: 1px solid var(--im-line2); }
.im-ah { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; gap: 14px; align-items: center; width: 100%; padding: 14px 20px; text-align: left; min-height: 64px; color: var(--im-ink); }
.im-ah:hover { background: var(--im-goldsoft); }
.im-cardmini { width: 46px; height: 30px; border-radius: 6px; box-shadow: 0 3px 8px -3px rgba(0,0,0,.45); position: relative; }
.im-cardmini::after { content: ""; position: absolute; left: 6px; top: 9px; width: 9px; height: 7px; border-radius: 2px; background: linear-gradient(135deg, #f6e3a1, #c9a44c); }
.im-ah .n { font-weight: 600; font-size: 14px; }
.im-ah .k { font-size: 13px; color: var(--im-soft); }
.im-ah .s { font-weight: 600; white-space: nowrap; font-size: 14px; }
.im-badge { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 20px; background: var(--im-line2); color: var(--im-soft); margin-left: 6px; vertical-align: 1px; }
.im-ah .chev { color: var(--im-mute); transition: transform .15s; font-size: 18px; }
.im-acc.open .chev { transform: rotate(90deg); }
.im-ab { padding: 4px 20px 18px 80px; display: grid; gap: 14px; }
@media (max-width: 600px) { .im-ab { padding-left: 20px; } }
.im-sws { display: flex; gap: 8px; flex-wrap: wrap; }
.im-swc { width: 32px; height: 32px; border-radius: 9px; border: 2px solid transparent; box-shadow: inset 0 0 0 1px rgba(0,0,0,.15); }
.im-swc[aria-pressed="true"] { border-color: var(--im-ink); }
.im-sw { position: relative; width: 44px; height: 26px; border-radius: 13px; background: var(--im-line); transition: background .15s; flex: none; }
.im-sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.3); transition: transform .15s; }
.im-sw[aria-checked="true"] { background: var(--im-gold); }
.im-sw[aria-checked="true"]::after { transform: translateX(18px); }
.im-add { display: flex; gap: 10px; align-items: flex-start; padding: 14px 20px; border-top: 1px solid var(--im-line2); }

.im-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
.im-tab { min-height: 38px; padding: 0 12px; border-radius: 20px; border: 1px solid var(--im-line); font-size: 13px; font-weight: 600; color: var(--im-soft); display: inline-flex; align-items: center; gap: 8px; background: var(--im-raised); }
.im-tab i { width: 9px; height: 9px; border-radius: 3px; }
.im-tab[aria-pressed="true"] { border-color: var(--im-ink); color: var(--im-ink); }
.im-tab em { font-style: normal; font-weight: 500; color: var(--im-mute); }
.im-cat { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 20px; border-top: 1px solid var(--im-line2); }
.im-cat .e { width: 34px; height: 34px; border-radius: 10px; background: var(--im-raised); border: 1px solid var(--im-line); display: grid; place-items: center; }
.im-cat .nm { font-weight: 500; font-size: 14px; }
.im-cat .sub { font-size: 12.5px; color: var(--im-soft); }
.im-del { width: 36px; height: 36px; border-radius: 9px; color: var(--im-mute); font-size: 18px; }
.im-del:hover { background: var(--im-goldsoft); color: var(--im-des); }
.im-empty { padding: 18px 20px; color: var(--im-soft); font-size: 14px; }


/* Categorie — navigazione e schede per gruppo */
.im-categories { display: grid; gap: 20px; min-width: 0; }
.im-cat-picker { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.im-cat-choice { min-width: 0; display: grid; justify-items: start; gap: 7px; padding: 14px; text-align: left; color: var(--im-ink); background: var(--im-surface); border: 1px solid var(--im-line); border-radius: 14px; transition: background .15s, border-color .15s; }
.im-cat-choice:hover { border-color: var(--choice); }
.im-cat-choice[aria-pressed="true"] { border-color: var(--choice); background: color-mix(in srgb, var(--choice) 10%, var(--im-surface)); box-shadow: inset 0 -3px 0 var(--choice); }
.im-cat-choice-icon { width: 32px; height: 32px; display: grid; place-items: center; background: color-mix(in srgb, var(--choice) 15%, var(--im-raised)); border-radius: 9px; color: var(--choice); font-size: 19px; font-weight: 600; }
.im-cat-choice-name { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.im-cat-choice-count { font-size: 12px; color: var(--im-soft); }
.im-cat-work { display: grid; gap: 14px; min-width: 0; }
.im-cat-overview { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.im-cat-title h3, .im-cat-addhead h3 { margin: 0; font-family: 'Fraunces', serif; font-weight: 500; font-size: 21px; }
.im-cat-title p, .im-cat-addhead p { margin: 4px 0 0; color: var(--im-soft); font-size: 12.5px; }
.im-cat-search { position: relative; flex: 0 1 270px; min-width: 0; display: flex; align-items: center; }
.im-cat-search > span { position: absolute; left: 12px; font-size: 23px; color: var(--im-soft); pointer-events: none; line-height: 1; }
.im-cat-search input { padding-left: 35px; padding-right: 38px; }
.im-cat-search button { position: absolute; right: 3px; width: 36px; height: 36px; border-radius: 8px; color: var(--im-soft); font-size: 20px; }
.im-cat-search button:hover { background: var(--im-goldsoft); }
.im-cat-groups { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
.im-cat-group { border-radius: 16px; }
.im-cat-group-head { display: flex; align-items: center; gap: 12px; padding: 15px 16px; background: color-mix(in srgb, var(--cat-accent) 7%, var(--im-raised)); border-bottom: 1px solid var(--im-line); }
.im-cat-group-icon { flex: none; width: 41px; height: 41px; display: grid; place-items: center; font-size: 21px; border: 1px solid color-mix(in srgb, var(--cat-accent) 30%, var(--im-line)); border-radius: 11px; background: var(--im-raised); color: var(--cat-accent); }
.im-cat-group-name { min-width: 0; }
.im-cat-group-name h4 { font-family: 'Fraunces', serif; font-size: 17px; font-weight: 500; margin: 0; overflow-wrap: anywhere; }
.im-cat-group-name span { font-size: 12px; color: var(--im-soft); }
.im-cat-line { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 7px 12px 7px 16px; min-height: 49px; }
.im-cat-line + .im-cat-line { border-top: 1px solid var(--im-line2); }
.im-cat-line:hover { background: color-mix(in srgb, var(--cat-accent) 4%, var(--im-surface)); }
.im-cat-line-name { font-size: 14px; font-weight: 500; overflow-wrap: anywhere; }
.im-cat-emoji { font-size: 17px; text-align: center; }
.im-cat-dot { justify-self: center; width: 7px; height: 7px; border-radius: 50%; background: var(--cat-accent); opacity: .8; }
.im-cat-remove { width: 36px; height: 36px; display: grid; place-items: center; border-radius: 8px; color: var(--im-soft); font-size: 19px; }
.im-cat-remove:hover { color: var(--im-des); background: color-mix(in srgb, var(--im-des) 12%, transparent); }
.im-cat-confirm { grid-column: 2 / -1; display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
.im-cat-addcard { border-radius: 16px; }
.im-cat-addhead { padding: 16px 20px; border-bottom: 1px solid var(--im-line2); }
.im-cat-addhead h3 { font-size: 18px; }
.im-cat-addform { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) auto; gap: 12px; align-items: end; padding: 16px 20px 20px; }
.im-cat-addform .im-btn { min-height: 42px; white-space: nowrap; }
.im-cat-add-error { grid-column: 1 / -1; }
.im-categories button:focus-visible { outline: 2px solid var(--im-gold); outline-offset: 3px; }
@media (max-width: 1050px) and (min-width: 821px) { .im-cat-groups { grid-template-columns: minmax(0, 1fr); } .im-cat-picker { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) {
  .im-cat-picker { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .im-cat-groups { grid-template-columns: minmax(0, 1fr); }
  .im-cat-search { flex: 1 1 100%; }
  .im-cat-addform { grid-template-columns: minmax(0, 1fr); }
  .im-cat-addform .im-btn { width: 100%; }
}

.im-splitbar { display: flex; height: 16px; border-radius: 8px; overflow: hidden; gap: 2px; background: var(--im-line2); }
.im-splitbar span { display: block; height: 100%; transition: width .2s; }
.im-sl { display: grid; grid-template-columns: 150px minmax(0, 1fr) 100px; gap: 14px; align-items: center; }
@media (max-width: 600px) { .im-sl { grid-template-columns: minmax(0, 1fr) 100px; } .im-sl input[type="range"] { grid-column: 1 / -1; grid-row: 2; } }
.im-sl .n { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 14px; }
.im-sl .n i { width: 10px; height: 10px; border-radius: 3px; }
.im-sl .pct { display: flex; align-items: center; gap: 4px; }
.im-sl .pct input { text-align: right; padding: 8px; }
.im-ex { background: var(--im-goldsoft); border-radius: 12px; padding: 12px 14px; font-size: 14px; line-height: 1.6; }
@media (prefers-reduced-motion: reduce) { .im * { transition: none !important; } }
`;
