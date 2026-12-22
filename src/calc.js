// calc.js
// Tutta la logica di calcolo del progetto vive qui, separata dall'interfaccia.
// Ogni funzione è pura (stessi input -> stesso output, nessun effetto
// collaterale) per poterla testare senza dover simulare React o il database.

/* ------------------------------------------------------------------
   ABBONAMENTI
------------------------------------------------------------------ */

// Mesi coperti da ogni ciclo di fatturazione, per normalizzare
// qualunque frequenza a un "costo mensile equivalente".
export const MESI_CICLO = { Mensile: 1, Trimestrale: 3, Semestrale: 6, Annuale: 12 };

/**
 * Costo mensile equivalente di un abbonamento, a prescindere dalla
 * frequenza con cui viene addebitato.
 * @param {{importo: number, frequenza: keyof typeof MESI_CICLO}} abbonamento
 */
export function mensileEquivalente(abbonamento) {
  const mesi = MESI_CICLO[abbonamento.frequenza];
  if (!mesi) {
    throw new Error(`Frequenza non valida: "${abbonamento.frequenza}"`);
  }
  return abbonamento.importo / mesi;
}

/**
 * Totale mensile di tutti gli abbonamenti attivi (gli abbandonati
 * non contano più nel costo corrente, ma restano nello storico).
 */
export function totaleAbbonamentiMensile(abbonamenti) {
  return abbonamenti.filter((a) => a.stato === "Attivo").reduce((s, a) => s + mensileEquivalente(a), 0);
}

/* ------------------------------------------------------------------
   BUDGET MENSILE (split Risparmio / Bisogno / Desiderio)
------------------------------------------------------------------ */

/**
 * Split di budget dato in percentuali (es. {Risparmio: 35, Bisogno: 22.7,
 * Desiderio: 42.3}). Deve sommare a 100 — la UI valida questo, qui lo
 * verifichiamo per non propagare uno split rotto nei calcoli.
 */
export function sommaSplit(ratio) {
  return ratio.Risparmio + ratio.Bisogno + ratio.Desiderio;
}

export function splitValido(ratio, tolleranza = 0.05) {
  return Math.abs(sommaSplit(ratio) - 100) <= tolleranza;
}

/**
 * Target teorico di spesa per ciascuna macrocategoria, dato l'incasso
 * del mese e lo split percentuale.
 */
export function budgetTeorico(entrata, ratio) {
  return {
    Risparmio: (entrata * ratio.Risparmio) / 100,
    Bisogno: (entrata * ratio.Bisogno) / 100,
    Desiderio: (entrata * ratio.Desiderio) / 100,
  };
}

/**
 * Riga di budget per un singolo mese: target teorico per categoria,
 * spesa effettiva, quanto è rimasto "non allocato" (positivo = sotto
 * budget, negativo = sopra budget).
 */
export function rigaBudgetMensile(mese, ratio) {
  const teorico = budgetTeorico(mese.entrata, ratio);
  const spesaIpotetica = teorico.Risparmio + teorico.Bisogno + teorico.Desiderio;
  const spesaEffettiva = mese.risReale + mese.bisReale + mese.desReale;
  return {
    ...mese,
    risT: teorico.Risparmio,
    bisT: teorico.Bisogno,
    desT: teorico.Desiderio,
    spesaIpotetica,
    spesaEffettiva,
    nonAllocato: spesaIpotetica - spesaEffettiva,
  };
}

/**
 * Tabella budget completa (una riga per mese) con la colonna
 * Cumulativo calcolata a cascata, esattamente come nel foglio Excel
 * originale "Dettagli Mesi".
 */
export function tabellaBudgetMensile(mesi, ratio) {
  let cumulativo = 0;
  return mesi.map((m) => {
    const riga = rigaBudgetMensile(m, ratio);
    cumulativo += riga.nonAllocato;
    return { ...riga, cumulativo };
  });
}

/* ------------------------------------------------------------------
   AGGREGAZIONE TRANSAZIONI PER MESE
   Trasforma una lista piatta di transazioni (con la macrocategoria
   già "espansa" dalla query) nelle righe mensili che servono a
   tabellaBudgetMensile — entrata, e speso reale per ciascuna
   macrocategoria.
------------------------------------------------------------------ */

const NOMI_MESI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];

/** Chiave "YYYY-MM" da una data ISO ("YYYY-MM-DD..."). */
export function meseChiave(dataISO) {
  return dataISO.slice(0, 7);
}

/** Etichetta leggibile da una chiave "YYYY-MM", es. "Marzo 2026". */
export function etichettaMese(chiave) {
  const [anno, mese] = chiave.split("-").map(Number);
  return `${NOMI_MESI[mese - 1]} ${anno}`;
}

/**
 * Raggruppa le transazioni per mese. Ogni transazione deve avere
 * `data` (stringa ISO) e `importo` (positivo = entrata, negativo =
 * uscita), più la macrocategoria della sua categoria — accettata sia
 * come `categorie.macrocategoria` (forma della query con join
 * Supabase) sia come `macrocategoria` diretta (comodo per i test).
 */
export function aggregaTransazioniPerMese(transazioni) {
  const mappa = new Map();

  for (const t of transazioni) {
    const chiave = meseChiave(t.data);
    if (!mappa.has(chiave)) {
      mappa.set(chiave, { chiave, mese: etichettaMese(chiave), entrata: 0, risReale: 0, bisReale: 0, desReale: 0 });
    }
    const riga = mappa.get(chiave);
    const macro = t.categorie?.macrocategoria ?? t.macrocategoria;

    if (macro === "Entrate" && t.importo > 0) {
      riga.entrata += t.importo;
    } else if (macro === "Risparmio" && t.importo < 0) {
      riga.risReale += Math.abs(t.importo);
    } else if (macro === "Bisogno" && t.importo < 0) {
      riga.bisReale += Math.abs(t.importo);
    } else if (macro === "Desiderio" && t.importo < 0) {
      riga.desReale += Math.abs(t.importo);
    }
  }

  return [...mappa.values()].sort((a, b) => a.chiave.localeCompare(b.chiave));
}

/* ------------------------------------------------------------------
   ABBONAMENTI, DERIVATI DALLE TRANSAZIONI RICORRENTI
   Non esiste una tabella "abbonamenti" separata: un abbonamento è
   il raggruppamento di tutte le transazioni con ricorrente = true
   che condividono la stessa descrizione. Lo stato attuale
   (Attivo/Abbandonato) è quello dell'addebito più recente.
------------------------------------------------------------------ */

/**
 * Raggruppa le transazioni ricorrenti per abbonamento (stessa
 * descrizione, senza distinguere maiuscole/minuscole o spazi ai
 * bordi). Ogni gruppo ha lo storico ordinato dal più recente, e lo
 * stato attuale è quello dell'addebito più recente — mai calcolato
 * "a memoria" separatamente, sempre derivato dalle transazioni vere.
 */
export function raggruppaAbbonamenti(transazioni) {
  const mappa = new Map();

  for (const t of transazioni) {
    if (!t.ricorrente) continue;
    const chiave = t.descrizione.trim().toLowerCase();
    if (!mappa.has(chiave)) mappa.set(chiave, []);
    mappa.get(chiave).push(t);
  }

  const gruppi = [];
  for (const [chiave, lista] of mappa) {
    const storico = [...lista].sort((a, b) => b.data.localeCompare(a.data));
    const ultima = storico[0];
    gruppi.push({
      chiave,
      nome: ultima.descrizione,
      frequenza: ultima.frequenza,
      importo: Math.abs(ultima.importo),
      stato: ultima.stato_abbonamento,
      // un nuovo addebito arrivato mentre l'abbonamento era segnato
      // come abbandonato non lo riattiva da solo, ma vale la pena
      // segnalarlo perché l'utente lo veda e decida lui
      nuovoAddebitoDaAbbandonato: storico.length > 1 && ultima.stato_abbonamento === "Abbandonato",
      storico,
    });
  }

  return gruppi.sort((a, b) => {
    if (a.stato !== b.stato) return a.stato === "Attivo" ? -1 : 1;
    return mensileEquivalente({ importo: b.importo, frequenza: b.frequenza }) - mensileEquivalente({ importo: a.importo, frequenza: a.frequenza });
  });
}

/** Totale mensile equivalente dei soli abbonamenti attivi. */
export function totaleAbbonamentiAttivi(gruppi) {
  return gruppi.filter((g) => g.stato === "Attivo").reduce((s, g) => s + mensileEquivalente({ importo: g.importo, frequenza: g.frequenza }), 0);
}

/* ------------------------------------------------------------------
   OBIETTIVI DI RISPARMIO
------------------------------------------------------------------ */

/**
 * Somma dei versamenti di un obiettivo. Un versamento è una
 * transazione collegata all'obiettivo e di solito è un'uscita
 * (importo negativo, es. -200 verso "Risparmio Norvegia"): conta
 * sempre come soldi messi da parte, quindi si somma in valore
 * assoluto. Number() perché Supabase può restituire i numeric come
 * stringhe.
 */
export function accumulatoObiettivo(obiettivo) {
  // Obiettivo che misura il patrimonio totale: vale quanto il patrimonio
  // di oggi (messo in `patrimonio_attuale` da conPatrimonio).
  if (obiettivo.misura === "patrimonio") return Math.max(0, Number(obiettivo.patrimonio_attuale) || 0);
  // Obiettivo che segue il saldo di un conto (es. il pocket): vale quanto
  // quel saldo (messo in `saldo_conto` da conSaldiConti).
  if (obiettivo.misura === "conto") return Math.max(0, Number(obiettivo.saldo_conto) || 0);
  // `iniziale` = quanto avevi già accumulato prima di registrarlo in
  // Bilancio (es. versamenti dei mesi passati): si somma ai versamenti.
  const iniziale = Math.max(0, Number(obiettivo.iniziale) || 0);
  return iniziale + (obiettivo.storico || []).reduce((s, h) => s + Math.abs(Number(h.importo) || 0), 0);
}

/**
 * Stato "visibile" di un obiettivo: se l'accumulato ha raggiunto il
 * target, l'obiettivo va automaticamente in Archiviato, a prescindere
 * dallo stato manuale (Attivo/In pausa) che aveva prima.
 */
export function statoVisibileObiettivo(obiettivo) {
  return accumulatoObiettivo(obiettivo) >= Number(obiettivo.target) ? "Archiviato" : obiettivo.stato;
}

/** Percentuale di avanzamento, sempre compresa tra 0 e 100. */
export function progressoObiettivo(obiettivo) {
  const target = Number(obiettivo.target);
  if (!(target > 0)) return 0;
  return Math.max(0, Math.min(100, (accumulatoObiettivo(obiettivo) / target) * 100));
}

/* ------------------------------------------------------------------
   PATRIMONIO
------------------------------------------------------------------ */

// Tipi di risparmio "non spendibile": contano nel patrimonio totale,
// mai nel saldo dei conti né nel budget del mese.
export const TIPI_PATRIMONIO = ["Buono fruttifero", "Libretto", "Obbligazioni", "Fondo trading"];

/**
 * Avanzamento di una voce di patrimonio verso il suo target
 * facoltativo (es. Fondo trading verso 10.000 €). Ritorna null se la
 * voce non ha target, altrimenti percentuale (0–100) e se è raggiunto.
 */
export function progressoVoce(voce) {
  const target = Number(voce.target);
  if (!(target > 0)) return null;
  const importo = Number(voce.importo) || 0;
  return {
    percentuale: Math.max(0, Math.min(100, (importo / target) * 100)),
    raggiunto: importo >= target,
    mancante: Math.max(0, target - importo),
  };
}

/**
 * Patrimonio netto totale: conti liquidi + libretto, buoni,
 * obbligazioni, fondo trading + quanto hai accumulato negli obiettivi.
 * Gli obiettivi contano perché i versamenti sono uscite: escono dal
 * saldo dei conti, ma quei soldi li hai ancora (investiti o da parte),
 * insieme al "già accumulato" dei mesi passati.
 * `obiettivi` deve avere lo storico collegato (collegaVersamentiAObiettivi).
 * Number() perché Supabase può restituire i numeric come stringhe.
 */
export function patrimonioNetto(saldoConti, buoni, obiettivi = []) {
  const totBuoni = buoni.reduce((s, b) => s + (Number(b.importo) || 0), 0);
  return Number(saldoConti) + totBuoni + totaleObiettivi(obiettivi);
}

/** L'obiettivo si riempie con i versamenti collegati (il tipo "classico"). */
export const aVersamenti = (o) => !o.misura || o.misura === "versamenti";

/**
 * Somma di quanto accumulato negli obiettivi (anche archiviati) che si
 * riempiono con i versamenti. Quelli che seguono il patrimonio totale o
 * il saldo di un conto NON si sommano: i loro soldi sono già contati
 * (nei conti o nel totale), altrimenti si conterebbero due volte.
 */
export function totaleObiettivi(obiettivi = []) {
  return obiettivi.filter(aVersamenti).reduce((s, o) => s + accumulatoObiettivo(o), 0);
}

/** Dà agli obiettivi "saldo di un conto" il saldo attuale del loro conto. */
export function conSaldiConti(obiettivi = [], saldi = []) {
  return obiettivi.map((o) => (o.misura === "conto" ? { ...o, saldo_conto: saldi.find((c) => c.id === o.conto_id)?.saldo ?? 0 } : o));
}

/** Tappe del patrimonio (dalla più piccola) e la prossima ancora da raggiungere. */
export function tappePatrimonio(obiettivi = [], patrimonio = 0) {
  const tappe = obiettivi.filter((o) => o.misura === "patrimonio").sort((a, b) => Number(a.target) - Number(b.target));
  const prossima = tappe.find((t) => Number(t.target) > patrimonio) || null;
  return { tappe, prossima, mancante: prossima ? Number(prossima.target) - patrimonio : 0 };
}

/** Dà agli obiettivi "patrimonio totale" il valore del patrimonio di oggi. */
export function conPatrimonio(obiettivi = [], patrimonio = 0) {
  return obiettivi.map((o) => (o.misura === "patrimonio" ? { ...o, patrimonio_attuale: patrimonio } : o));
}

export const MISURE_OBIETTIVO = {
  versamenti: "Con i versamenti collegati",
  conto: "Il saldo di un conto",
  patrimonio: "Il patrimonio totale",
};

/**
 * Collega ogni obiettivo ai suoi versamenti (le transazioni che hanno
 * quell'obiettivo_id), così `accumulatoObiettivo` può sommarli senza
 * bisogno di un totale salvato separatamente nel database.
 */
export function collegaVersamentiAObiettivi(obiettivi, versamenti) {
  return obiettivi.map((o) => ({
    ...o,
    storico: versamenti.filter((v) => v.obiettivo_id === o.id).sort((a, b) => b.data.localeCompare(a.data)),
  }));
}

/* ------------------------------------------------------------------
   VALIDAZIONE FORM OBIETTIVI E BUONI FRUTTIFERI
------------------------------------------------------------------ */

export function validaObiettivo(form) {
  const errori = {};
  if (!form.nome || !form.nome.trim()) {
    errori.nome = "Il nome dell'obiettivo è obbligatorio";
  }
  const target = Number(form.target);
  if (!form.target || Number.isNaN(target) || target <= 0) {
    errori.target = "Inserisci un target maggiore di zero";
  }
  if (form.misura && !(form.misura in MISURE_OBIETTIVO)) {
    errori.misura = "Scegli come si misura l'obiettivo";
  }
  if (form.misura === "conto" && !form.conto_id) {
    errori.conto_id = "Scegli il conto da seguire";
  }
  // già accumulato: facoltativo, ma non negativo
  if (form.iniziale !== undefined && form.iniziale !== null && form.iniziale !== "") {
    const iniziale = Number(form.iniziale);
    if (Number.isNaN(iniziale) || iniziale < 0) {
      errori.iniziale = "Inserisci un importo pari o maggiore di zero (o lascialo vuoto)";
    }
  }
  return errori;
}

export function validaBuono(form) {
  const errori = {};
  if (!form.nome || !form.nome.trim()) {
    errori.nome = "Il nome è obbligatorio";
  }
  const importo = Number(form.importo);
  if (!form.importo || Number.isNaN(importo) || importo <= 0) {
    errori.importo = "Inserisci un importo maggiore di zero";
  }
  // La scadenza serve solo ai buoni fruttiferi (un libretto non scade).
  // Senza tipo si assume buono fruttifero, come prima di questa modifica.
  const tipo = form.tipo || "Buono fruttifero";
  if (!TIPI_PATRIMONIO.includes(tipo)) {
    errori.tipo = "Seleziona un tipo valido";
  }
  if (tipo === "Buono fruttifero" && !form.scadenza) {
    errori.scadenza = "Seleziona una data di scadenza";
  }
  // il target è facoltativo, ma se c'è deve essere maggiore di zero
  if (form.target !== undefined && form.target !== null && form.target !== "") {
    const target = Number(form.target);
    if (Number.isNaN(target) || target <= 0) {
      errori.target = "Il target deve essere maggiore di zero (o lascialo vuoto)";
    }
  }
  return errori;
}

/* ------------------------------------------------------------------
   VALIDAZIONE FORM TRANSAZIONE
------------------------------------------------------------------ */

/**
 * Valida i campi del form "nuova transazione". Ritorna un oggetto
 * di errori: vuoto {} se tutto è valido.
 */
export function validaTransazione(form) {
  const errori = {};
  const importo = Number(form.importo);
  if (!form.importo || Number.isNaN(importo) || importo <= 0) {
    errori.importo = "Inserisci un importo maggiore di zero";
  }
  if (!form.descr || !form.descr.trim()) {
    errori.descr = "La descrizione è obbligatoria";
  }
  if (!form.cat) {
    errori.cat = "Seleziona una categoria";
  }
  if (form.ricorrente && !MESI_CICLO[form.frequenza]) {
    errori.frequenza = "Seleziona una frequenza valida";
  }
  return errori;
}

/* ------------------------------------------------------------------
   VALIDAZIONE FORM AUTENTICAZIONE
------------------------------------------------------------------ */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Valida email e password per login/registrazione.
 * Ritorna un oggetto di errori: vuoto {} se tutto è valido.
 */
export function validaAuth(form) {
  const errori = {};
  if (!form.email || !EMAIL_REGEX.test(form.email.trim())) {
    errori.email = "Inserisci un indirizzo email valido";
  }
  if (!form.password || form.password.length < 8) {
    errori.password = "La password deve avere almeno 8 caratteri";
  }
  return errori;
}

/* ------------------------------------------------------------------
   VALIDAZIONE FORM IMPOSTAZIONI (conti, categorie)
------------------------------------------------------------------ */

const TIPI_VALIDI = ["Incasso", "Pagamento"];
const MACRO_VALIDE = ["Entrate", "Risparmio", "Bisogno", "Desiderio"];

/** Valida il nome di un nuovo conto. */
export function validaConto(nome, contiEsistenti = []) {
  const errori = {};
  if (!nome || !nome.trim()) {
    errori.nome = "Il nome del conto è obbligatorio";
  } else if (contiEsistenti.some((c) => c.trim().toLowerCase() === nome.trim().toLowerCase())) {
    errori.nome = "Hai già un conto con questo nome";
  }
  return errori;
}

/** Valida i campi di una nuova categoria. */
export function validaCategoria(form) {
  const errori = {};
  if (!form.sottocategoria || !form.sottocategoria.trim()) {
    errori.sottocategoria = "Il nome della sottocategoria è obbligatorio";
  }
  if (!form.categoria || !form.categoria.trim()) {
    errori.categoria = "Il nome della categoria è obbligatorio";
  }
  if (!TIPI_VALIDI.includes(form.tipo)) {
    errori.tipo = "Seleziona Incasso o Pagamento";
  }
  if (!MACRO_VALIDE.includes(form.macrocategoria)) {
    errori.macrocategoria = "Seleziona una macrocategoria valida";
  }
  return errori;
}

/* ------------------------------------------------------------------
   DASHBOARD
------------------------------------------------------------------ */

/** Chiavi "YYYY-MM" degli ultimi n mesi, dal più vecchio al mese di `oggi`. */
export function chiaviUltimiMesi(n, oggi = new Date()) {
  const chiavi = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(oggi.getFullYear(), oggi.getMonth() - i, 1);
    chiavi.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return chiavi;
}

/**
 * Entrate, uscite e messo da parte (entrate − uscite) per ciascun mese
 * richiesto, anche quelli senza transazioni (a zero). Le uscite sono le
 * stesse del Budget mensile: Risparmio + Bisogno + Desiderio.
 */
export function serieEntrateUscite(transazioni, chiavi) {
  const perMese = new Map(aggregaTransazioniPerMese(transazioni).map((r) => [r.chiave, r]));
  return chiavi.map((chiave) => {
    const r = perMese.get(chiave);
    const entrate = r ? r.entrata : 0;
    const uscite = r ? r.risReale + r.bisReale + r.desReale : 0;
    return { chiave, mese: etichettaMese(chiave), entrate, uscite, netto: entrate - uscite };
  });
}

/** Saldo dei conti (somma di tutte le transazioni) alla fine di ciascun mese. */
export function saldoFineMese(transazioni, chiavi) {
  const movimenti = transazioni.map((t) => ({ chiave: meseChiave(t.data), importo: Number(t.importo) || 0 }));
  return chiavi.map((chiave) => movimenti.filter((m) => m.chiave <= chiave).reduce((s, m) => s + m.importo, 0));
}

/**
 * Tutte le uscite del mese raggruppate per macrocategoria e, dentro, per
 * sottocategoria (dalla più alta alla più bassa).
 */
export function speseDelMesePerCategoria(transazioni, chiave) {
  const gruppi = ["Risparmio", "Bisogno", "Desiderio"].map((macro) => ({ macro, totale: 0, voci: new Map() }));
  for (const t of transazioni) {
    const importo = Number(t.importo) || 0;
    if (meseChiave(t.data) !== chiave || importo >= 0) continue;
    const macro = t.categorie?.macrocategoria ?? t.macrocategoria;
    const gruppo = gruppi.find((g) => g.macro === macro);
    if (!gruppo) continue;
    const nome = t.categorie?.sottocategoria ?? t.sottocategoria ?? "Altro";
    gruppo.totale += Math.abs(importo);
    gruppo.voci.set(nome, (gruppo.voci.get(nome) || 0) + Math.abs(importo));
  }
  return gruppi.map((g) => ({
    macro: g.macro,
    totale: g.totale,
    voci: [...g.voci].map(([nome, importo]) => ({ nome, importo })).sort((a, b) => b.importo - a.importo),
  }));
}

/**
 * Budget del mese in corso: per ogni macrocategoria quanto era previsto,
 * quanto hai speso e quanto resta; in totale quanto ti resta da spendere
 * o risparmiare e quanto fa al giorno da qui a fine mese. `ritmo` è la
 * percentuale del mese già passata (dove "dovresti essere" oggi).
 * `riga` è la riga del mese di aggregaTransazioniPerMese (o null).
 */
export function budgetDelMese(riga, ratio, giorno, giorniMese) {
  const r = riga ?? { entrata: 0, risReale: 0, bisReale: 0, desReale: 0 };
  const teorico = budgetTeorico(r.entrata, ratio);
  const reale = { Risparmio: r.risReale, Bisogno: r.bisReale, Desiderio: r.desReale };
  const macro = ["Risparmio", "Bisogno", "Desiderio"].map((m) => ({
    macro: m,
    percentuale: ratio[m],
    budget: teorico[m],
    speso: reale[m],
    resta: teorico[m] - reale[m],
    avanzamento: teorico[m] > 0 ? Math.min(100, (reale[m] / teorico[m]) * 100) : reale[m] > 0 ? 100 : 0,
  }));
  const uscite = r.risReale + r.bisReale + r.desReale;
  const resta = r.entrata - uscite;
  const giorniRimasti = Math.max(1, giorniMese - giorno + 1);
  return {
    entrata: r.entrata,
    uscite,
    resta,
    alGiorno: Math.max(0, resta) / giorniRimasti,
    ritmo: Math.min(100, (giorno / giorniMese) * 100),
    macro,
  };
}

/* ------------------------------------------------------------------
   CONTI, SALDO INIZIALE E TRASFERIMENTI
   Il saldo di un conto = saldo iniziale + transazioni del conto +
   trasferimenti in entrata − trasferimenti in uscita, contando solo i
   movimenti dalla data del saldo iniziale in poi (quelli prima sono
   già compresi nel saldo iniziale). I trasferimenti non sono entrate
   né uscite: non toccano il budget e non cambiano il totale.
------------------------------------------------------------------ */

const contaDal = (conto) => {
  const dal = conto.data_saldo_iniziale || null;
  return (data) => !dal || String(data).slice(0, 10) >= dal;
};

/** Saldo attuale di un conto. */
export function saldoConto(conto, transazioni = [], trasferimenti = []) {
  const conta = contaDal(conto);
  let saldo = Number(conto.saldo_iniziale) || 0;
  for (const t of transazioni) {
    if (t.conto_id === conto.id && conta(t.data)) saldo += Number(t.importo) || 0;
  }
  for (const tr of trasferimenti) {
    if (!conta(tr.data)) continue;
    const importo = Number(tr.importo) || 0;
    if (tr.da_conto_id === conto.id) saldo -= importo;
    if (tr.a_conto_id === conto.id) saldo += importo;
  }
  return saldo;
}

/** Ogni conto con il suo saldo attuale. */
export function saldiConti(conti = [], transazioni = [], trasferimenti = []) {
  return conti.map((c) => ({ ...c, saldo: saldoConto(c, transazioni, trasferimenti) }));
}

/** Somma dei saldi di tutti i conti (spendibili e no). */
export function totaleConti(saldi = []) {
  return saldi.reduce((s, c) => s + (Number(c.saldo) || 0), 0);
}

/**
 * "Disponibile sui conti": solo i conti spendibili. Un conto segnato
 * come non spendibile (es. un pocket di risparmio) resta nel patrimonio
 * totale ma non qui.
 */
export function disponibileSpendibile(saldi = []) {
  return saldi.filter((c) => c.spendibile !== false).reduce((s, c) => s + (Number(c.saldo) || 0), 0);
}

/**
 * Movimenti che hanno cambiato il saldo di un conto (dalla data del saldo
 * iniziale in poi), dal più recente, con un riepilogo. `effetto` è quanto
 * il movimento ha aggiunto (+) o tolto (−) a QUESTO conto.
 */
export function movimentiConto(conto, transazioni = [], trasferimenti = []) {
  const conta = contaDal(conto);
  const lista = [];
  for (const t of transazioni) {
    if (t.conto_id !== conto.id || !conta(t.data)) continue;
    lista.push({ tipo: "transazione", id: t.id, data: t.data, ordine: t.created_at || "", effetto: Number(t.importo) || 0, transazione: t });
  }
  for (const tr of trasferimenti) {
    if (!conta(tr.data)) continue;
    const importo = Number(tr.importo) || 0;
    if (tr.da_conto_id === conto.id) lista.push({ tipo: "trasferimento", id: tr.id, data: tr.data, ordine: tr.created_at || "", effetto: -importo, trasferimento: tr });
    else if (tr.a_conto_id === conto.id) lista.push({ tipo: "trasferimento", id: tr.id, data: tr.data, ordine: tr.created_at || "", effetto: importo, trasferimento: tr });
  }
  lista.sort((a, b) => b.data.localeCompare(a.data) || String(b.ordine).localeCompare(String(a.ordine)));

  const riepilogo = { entrate: 0, uscite: 0, trasferimentiIn: 0, trasferimentiOut: 0 };
  for (const m of lista) {
    if (m.tipo === "transazione") m.effetto >= 0 ? (riepilogo.entrate += m.effetto) : (riepilogo.uscite += -m.effetto);
    else m.effetto >= 0 ? (riepilogo.trasferimentiIn += m.effetto) : (riepilogo.trasferimentiOut += -m.effetto);
  }
  return { movimenti: lista, riepilogo };
}

/** Valida il form di un trasferimento. Ritorna {} se è tutto a posto. */
export function validaTrasferimento(form) {
  const errori = {};
  if (!form.data) errori.data = "Scegli una data";
  if (!form.da_conto_id) errori.da_conto_id = "Scegli il conto da cui escono i soldi";
  if (!form.a_conto_id) errori.a_conto_id = "Scegli il conto su cui arrivano";
  if (form.da_conto_id && form.a_conto_id && form.da_conto_id === form.a_conto_id) {
    errori.a_conto_id = "I due conti devono essere diversi";
  }
  const importo = Number(form.importo);
  if (!form.importo || Number.isNaN(importo) || importo <= 0) errori.importo = "Inserisci un importo maggiore di zero";
  return errori;
}

/** Valida il saldo iniziale di un conto (può essere anche negativo o zero). */
export function validaSaldoIniziale(form) {
  const errori = {};
  if (form.saldo_iniziale !== "" && form.saldo_iniziale !== null && form.saldo_iniziale !== undefined && Number.isNaN(Number(form.saldo_iniziale))) {
    errori.saldo_iniziale = "Inserisci un numero";
  }
  if (Number(form.saldo_iniziale) !== 0 && form.saldo_iniziale !== "" && !form.data_saldo_iniziale) {
    errori.data_saldo_iniziale = "Scegli la data a cui si riferisce il saldo";
  }
  return errori;
}

/* ------------------------------------------------------------------
   ESPORTAZIONE CSV (per Excel in italiano: separatore ";" e virgola
   decimale)
------------------------------------------------------------------ */

function cellaCsv(v) {
  const s = v == null ? "" : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const importoCsv = (n) => (Number(n) || 0).toFixed(2).replace(".", ",");

/**
 * Transazioni e trasferimenti in un unico CSV, dal più recente.
 * Colonne: Data;Tipo;Conto;Verso conto;Descrizione;Categoria;Macrocategoria;Importo
 */
export function csvMovimenti(transazioni = [], trasferimenti = [], conti = []) {
  const nome = (id) => conti.find((c) => c.id === id)?.nome || "";
  const righe = [
    ...transazioni.map((t) => ({
      data: t.data,
      celle: [t.data, "Transazione", t.conti?.nome || nome(t.conto_id), "", t.descrizione, t.categorie?.sottocategoria || "", t.categorie?.macrocategoria || "", importoCsv(t.importo)],
    })),
    ...trasferimenti.map((tr) => ({
      data: tr.data,
      celle: [tr.data, "Trasferimento", nome(tr.da_conto_id), nome(tr.a_conto_id), tr.nota || "", "", "", importoCsv(tr.importo)],
    })),
  ].sort((a, b) => String(b.data).localeCompare(String(a.data)));
  const intestazione = ["Data", "Tipo", "Conto", "Verso conto", "Descrizione", "Categoria", "Macrocategoria", "Importo"];
  return [intestazione, ...righe.map((r) => r.celle)].map((r) => r.map(cellaCsv).join(";")).join("\r\n");
}

/* ------------------------------------------------------------------
   VALUTAZIONE DELLE SPESE NEI DESIDERI
   Ogni uscita della macrocategoria Desiderio può avere un giudizio
   facoltativo (colonna transazioni.valutazione). Serve a distinguere
   i desideri voluti (un viaggio) da quelli presi d'impulso o
   rimpianti, invece di guardare solo il totale dei Desideri.
------------------------------------------------------------------ */

export const VALUTAZIONI = [
  { chiave: "programmata", nome: "Programmata", descrizione: "L'avevo messa in conto" },
  { chiave: "ponderata", nome: "Ponderata", descrizione: "Non prevista, ma ci ho pensato" },
  { chiave: "impulsiva", nome: "Impulsiva", descrizione: "Presa sul momento" },
  { chiave: "rimpianta", nome: "Rimpianta", descrizione: "Superflua, non la rifarei" },
];
const CHIAVI_VALUTAZIONE = VALUTAZIONI.map((v) => v.chiave);

/** True se la transazione è un'uscita dei Desideri (le uniche che si valutano). */
export function eSpesaDesiderio(t) {
  const macro = t.categorie?.macrocategoria ?? t.macrocategoria;
  return macro === "Desiderio" && Number(t.importo) < 0;
}

/** La valutazione da salvare: null se la categoria non è un Desiderio o il valore non è valido. */
export function valutazioneDaSalvare(valutazione, macrocategoria) {
  if (macrocategoria !== "Desiderio") return null;
  return CHIAVI_VALUTAZIONE.includes(valutazione) ? valutazione : null;
}

/**
 * Le spese dei Desideri di un periodo: `{ anno }` per un anno intero,
 * `{ mese: "YYYY-MM" }` per un mese, `{ chiavi: [...] }` per un elenco di mesi.
 */
export function speseDesiderioPeriodo(transazioni, { anno, mese, chiavi } = {}) {
  const insieme = chiavi ? new Set(chiavi) : null;
  return transazioni.filter((t) => {
    if (!eSpesaDesiderio(t)) return false;
    if (mese) return meseChiave(t.data) === mese;
    if (insieme) return insieme.has(meseChiave(t.data));
    if (anno) return t.data.slice(0, 4) === String(anno);
    return true;
  });
}

function vuotoValutazioni() {
  return { programmata: 0, ponderata: 0, impulsiva: 0, rimpianta: 0, daValutare: 0 };
}

/**
 * Riepilogo di come si è speso nei Desideri in un periodo.
 * - per: euro per giudizio (più "daValutare" per le spese senza giudizio)
 * - malSpeso: impulsive + rimpiante
 * - percentualeMalSpeso: sul totale delle spese GIÀ valutate (quelle da
 *   valutare non contano come "buone", altrimenti la percentuale scende)
 * - categorie: dove si spende di più d'impulso o con rimpianto
 */
export function riepilogoValutazioni(transazioni, periodo = {}) {
  const spese = speseDesiderioPeriodo(transazioni, periodo);
  const per = vuotoValutazioni();
  const perCategoria = new Map();
  for (const t of spese) {
    const importo = Math.abs(Number(t.importo) || 0);
    const k = CHIAVI_VALUTAZIONE.includes(t.valutazione) ? t.valutazione : "daValutare";
    per[k] += importo;
    const nome = t.categorie?.sottocategoria || "Senza categoria";
    if (!perCategoria.has(nome)) perCategoria.set(nome, { nome, ...vuotoValutazioni() });
    perCategoria.get(nome)[k] += importo;
  }
  const arrotonda = (v) => Math.round(v * 100) / 100;
  Object.keys(per).forEach((k) => (per[k] = arrotonda(per[k])));
  const totale = arrotonda(Object.values(per).reduce((s, v) => s + v, 0));
  const valutato = arrotonda(totale - per.daValutare);
  const malSpeso = arrotonda(per.impulsiva + per.rimpianta);
  const categorie = [...perCategoria.values()]
    .map((cat) => {
      const tot = CHIAVI_VALUTAZIONE.reduce((s, k) => s + cat[k], 0) + cat.daValutare;
      return { ...cat, totale: arrotonda(tot), malSpeso: arrotonda(cat.impulsiva + cat.rimpianta) };
    })
    .filter((cat) => cat.malSpeso > 0)
    .sort((a, b) => b.malSpeso - a.malSpeso);
  return {
    per,
    totale,
    valutato,
    malSpeso,
    percentualeMalSpeso: valutato > 0 ? Math.round((malSpeso / valutato) * 100) : 0,
    numero: spese.length,
    numeroValutate: spese.filter((t) => CHIAVI_VALUTAZIONE.includes(t.valutazione)).length,
    categorie,
  };
}

/** Per ogni mese richiesto: euro dei Desideri divisi per giudizio. */
export function valutazioniPerChiavi(transazioni, chiavi) {
  return chiavi.map((chiave) => ({ chiave, mese: etichettaMese(chiave), ...riepilogoValutazioni(transazioni, { mese: chiave }).per }));
}

/** Per ogni mese dell'anno: euro dei Desideri divisi per giudizio. */
export function valutazioniPerMese(transazioni, anno) {
  return valutazioniPerChiavi(transazioni, chiaviAnno(anno));
}

/* ------------------------------------------------------------------
   ENTRATE E USCITE PER ANNO SOLARE
------------------------------------------------------------------ */

/** Le 12 chiavi "YYYY-MM" di un anno, da gennaio a dicembre. */
export function chiaviAnno(anno) {
  return Array.from({ length: 12 }, (_, i) => `${anno}-${String(i + 1).padStart(2, "0")}`);
}

/** Gli anni con almeno una transazione, più l'anno in corso, dal più recente. */
export function anniDisponibili(transazioni, oggi = new Date()) {
  const anni = new Set([oggi.getFullYear()]);
  for (const t of transazioni) {
    const a = Number(String(t.data).slice(0, 4));
    if (a) anni.add(a);
  }
  return [...anni].sort((a, b) => b - a);
}

/**
 * Entrate e uscite dei 12 mesi di un anno. I mesi futuri hanno
 * `futuro: true` e il "messo da parte" a null, così la linea del
 * grafico si ferma al mese in corso invece di scendere a zero.
 * `totali` somma solo i mesi passati e quello in corso.
 */
export function serieAnno(transazioni, anno, oggi = new Date()) {
  const chiaveOggi = `${oggi.getFullYear()}-${String(oggi.getMonth() + 1).padStart(2, "0")}`;
  const mesi = serieEntrateUscite(transazioni, chiaviAnno(anno)).map((r) => {
    const futuro = r.chiave > chiaveOggi;
    return { ...r, futuro, netto: futuro ? null : r.netto };
  });
  const passati = mesi.filter((r) => !r.futuro);
  const entrate = passati.reduce((s, r) => s + r.entrate, 0);
  const uscite = passati.reduce((s, r) => s + r.uscite, 0);
  return {
    mesi,
    totali: {
      entrate,
      uscite,
      netto: entrate - uscite,
      tassoRisparmio: entrate > 0 ? Math.round(((entrate - uscite) / entrate) * 100) : null,
      mesiConDati: passati.filter((r) => r.entrate > 0 || r.uscite > 0).length,
    },
  };
}

/* ------------------------------------------------------------------
   QUANTO È CRESCIUTO UN CONTO IN UN ANNO
   Saldo a fine anno (o oggi, per l'anno in corso) meno saldo a inizio
   anno. Se il saldo iniziale del conto è stato impostato durante
   l'anno, si parte da quel giorno. Prima del saldo iniziale il sito non
   conosce i soldi del conto, quindi quegli anni non sono disponibili.
------------------------------------------------------------------ */

/** Il primo anno di cui il sito conosce il saldo del conto. */
export function primoAnnoConto(conto, transazioni = [], trasferimenti = [], oggi = new Date()) {
  if (conto.data_saldo_iniziale) return Number(conto.data_saldo_iniziale.slice(0, 4));
  const { movimenti } = movimentiConto(conto, transazioni, trasferimenti);
  const anni = movimenti.map((m) => Number(m.data.slice(0, 4))).filter(Boolean);
  return anni.length ? Math.min(...anni) : oggi.getFullYear();
}

export function crescitaConto(conto, transazioni = [], trasferimenti = [], anno, oggi = new Date()) {
  const { movimenti } = movimentiConto(conto, transazioni, trasferimenti);
  const iniziale = Number(conto.saldo_iniziale) || 0;
  const dataIni = conto.data_saldo_iniziale || null;
  const primoAnno = primoAnnoConto(conto, transazioni, trasferimenti, oggi);
  const annoOggi = oggi.getFullYear();
  const chiaveOggi = `${annoOggi}-${String(oggi.getMonth() + 1).padStart(2, "0")}`;
  const disponibile = anno >= primoAnno && anno <= annoOggi;
  const inizioAnno = `${anno}-01-01`;
  const parteDaSaldoIniziale = !!dataIni && dataIni >= inizioAnno && dataIni.slice(0, 4) === String(anno);
  const chiaveInizio = parteDaSaldoIniziale ? meseChiave(dataIni) : `${anno}-01`;

  const partenza = parteDaSaldoIniziale ? iniziale : iniziale + movimenti.filter((m) => m.data < inizioAnno).reduce((s, m) => s + m.effetto, 0);

  const mesi = chiaviAnno(anno).map((chiave) => {
    const delMese = movimenti.filter((m) => meseChiave(m.data) === chiave);
    const r = { chiave, mese: etichettaMese(chiave), entrate: 0, uscite: 0, trasferimentiIn: 0, trasferimentiOut: 0 };
    for (const m of delMese) {
      if (m.tipo === "transazione") m.effetto >= 0 ? (r.entrate += m.effetto) : (r.uscite += -m.effetto);
      else m.effetto >= 0 ? (r.trasferimentiIn += m.effetto) : (r.trasferimentiOut += -m.effetto);
    }
    r.netto = r.entrate - r.uscite + r.trasferimentiIn - r.trasferimentiOut;
    r.futuro = chiave > chiaveOggi;
    r.primaDelSaldo = chiave < chiaveInizio;
    r.conta = !r.futuro && !r.primaDelSaldo;
    return r;
  });
  const contati = mesi.filter((r) => r.conta);
  const somma = (k) => contati.reduce((s, r) => s + r[k], 0);
  const netto = somma("netto");
  return {
    anno,
    disponibile,
    primoAnno,
    inCorso: anno === annoOggi,
    parteDa: parteDaSaldoIniziale ? dataIni : null,
    partenza,
    arrivo: partenza + netto,
    netto,
    mediaMensile: contati.length ? netto / contati.length : 0,
    entrate: somma("entrate"),
    uscite: somma("uscite"),
    trasferimentiIn: somma("trasferimentiIn"),
    trasferimentiOut: somma("trasferimentiOut"),
    mesi,
  };
}
