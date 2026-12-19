import { supabase } from "./supabaseClient.js";
import { saldiConti, totaleConti } from "../calc.js";

/* ------------------------------------------------------------
   CONTI
------------------------------------------------------------ */

export async function listaConti() {
  const { data, error } = await supabase.from("conti").select("*").order("nome");
  if (error) throw error;
  return data;
}

export async function creaConto(nome) {
  const { data: sessione } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("conti")
    .insert({ nome, user_id: sessione.user.id })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function eliminaConto(id) {
  const { error } = await supabase.from("conti").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      throw new Error("Questo conto è usato da almeno una transazione o un trasferimento, non puoi eliminarlo.");
    }
    throw error;
  }
}

// Saldo iniziale, data, colore della carta, tipo e "spendibile" di un conto.
export async function aggiornaConto(id, input) {
  const campi = {};
  if ("saldo_iniziale" in input) campi.saldo_iniziale = Number(input.saldo_iniziale) || 0;
  if ("data_saldo_iniziale" in input) campi.data_saldo_iniziale = input.data_saldo_iniziale || null;
  if ("colore" in input) campi.colore = input.colore || null;
  if ("tipo" in input) campi.tipo = input.tipo?.trim() || null;
  if ("spendibile" in input) campi.spendibile = Boolean(input.spendibile);
  const { data, error } = await supabase.from("conti").update(campi).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

/* ------------------------------------------------------------
   TRASFERIMENTI tra conti
------------------------------------------------------------ */

export async function listaTrasferimenti() {
  const { data, error } = await supabase
    .from("trasferimenti")
    .select("*")
    .order("data", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function creaTrasferimento(input) {
  const { data: sessione } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("trasferimenti")
    .insert({
      user_id: sessione.user.id,
      data: input.data,
      da_conto_id: input.da_conto_id,
      a_conto_id: input.a_conto_id,
      importo: Math.abs(Number(input.importo)),
      nota: input.nota?.trim() || null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function aggiornaTrasferimento(id, input) {
  const { data, error } = await supabase
    .from("trasferimenti")
    .update({
      data: input.data,
      da_conto_id: input.da_conto_id,
      a_conto_id: input.a_conto_id,
      importo: Math.abs(Number(input.importo)),
      nota: input.nota?.trim() || null,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function eliminaTrasferimento(id) {
  const { error } = await supabase.from("trasferimenti").delete().eq("id", id);
  if (error) throw error;
}

/** Tutto quello che serve per calcolare il saldo di ogni conto. */
export async function datiSaldi() {
  const [conti, transazioni, trasferimenti] = await Promise.all([
    listaConti(),
    supabase.from("transazioni").select("id, data, created_at, importo, conto_id").then(({ data, error }) => {
      if (error) throw error;
      return data;
    }),
    listaTrasferimenti(),
  ]);
  return { conti, transazioni, trasferimenti };
}

/* ------------------------------------------------------------
   ELIMINA LE TRANSAZIONI DI UN ANNO
------------------------------------------------------------ */

// Cosa verrebbe eliminato, prima di chiedere conferma.
export async function riepilogoAnno(anno) {
  const dal = `${anno}-01-01`;
  const al = `${anno + 1}-01-01`;
  const [tx, tr, ver] = await Promise.all([
    supabase.from("transazioni").select("id", { count: "exact", head: true }).gte("data", dal).lt("data", al),
    supabase.from("trasferimenti").select("id", { count: "exact", head: true }).gte("data", dal).lt("data", al),
    supabase.from("transazioni").select("importo, obiettivo_id").not("obiettivo_id", "is", null).gte("data", dal).lt("data", al),
  ]);
  for (const r of [tx, tr, ver]) if (r.error) throw r.error;
  return {
    transazioni: tx.count || 0,
    trasferimenti: tr.count || 0,
    versamenti: ver.data.length,
    totaleVersamenti: ver.data.reduce((s, v) => s + Math.abs(Number(v.importo) || 0), 0),
    obiettivi: new Set(ver.data.map((v) => v.obiettivo_id)).size,
  };
}

// Elimina transazioni e trasferimenti dell'anno, tutto insieme (funzione su Supabase).
export async function eliminaAnno(anno, spostaObiettivi) {
  const { data, error } = await supabase.rpc("elimina_anno", { anno, sposta_obiettivi: Boolean(spostaObiettivi) });
  if (error) throw error;
  return data;
}

/* ------------------------------------------------------------
   CATEGORIE
------------------------------------------------------------ */

export async function listaCategorie() {
  const { data, error } = await supabase.from("categorie").select("*").order("categoria").order("sottocategoria");
  if (error) throw error;
  return data;
}

export async function creaCategoria(input) {
  const { data: sessione } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("categorie")
    .insert({
      user_id: sessione.user.id,
      sottocategoria: input.sottocategoria.trim(),
      categoria: input.categoria.trim(),
      tipo: input.tipo,
      macrocategoria: input.macrocategoria,
    })
    .select()
    .single();
  if (error) {
    if (error.code === "23505") {
      throw new Error("Hai già una sottocategoria con questo nome.");
    }
    throw error;
  }
  return data;
}

export async function eliminaCategoria(id) {
  const { error } = await supabase.from("categorie").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      throw new Error("Questa categoria è usata da almeno una transazione, non puoi eliminarla.");
    }
    throw error;
  }
}

/* ------------------------------------------------------------
   TRANSAZIONI
------------------------------------------------------------ */

// Include i dati di conto e categoria già "espansi" (join), così
// le pagine non devono fare query separate per mostrare i nomi.
const SELECT_TRANSAZIONE = "*, conti(nome), categorie(sottocategoria, categoria, macrocategoria)";

export async function listaTransazioni({ limite = 100 } = {}) {
  const { data, error } = await supabase
    .from("transazioni")
    .select(SELECT_TRANSAZIONE)
    .order("data", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return data;
}

/**
 * Stato di partenza di un addebito appena segnato come ricorrente:
 * eredita quello dell'ultimo addebito con la stessa descrizione, così
 * un nuovo addebito (o uno spuntato dopo, in modifica) non riattiva
 * mai da solo un abbonamento che avevi segnato come abbandonato.
 * `escludiId` serve in modifica, per non trovare la transazione stessa.
 */
async function statoAbbonamentoEreditato(descrizione, escludiId = null) {
  let query = supabase
    .from("transazioni")
    .select("stato_abbonamento")
    .eq("ricorrente", true)
    .ilike("descrizione", descrizione.trim())
    .order("data", { ascending: false })
    .limit(1);
  if (escludiId) query = query.neq("id", escludiId);
  const { data, error } = await query;
  if (error) throw error;
  return data?.[0]?.stato_abbonamento ?? "Attivo";
}

export async function creaTransazione(input) {
  const { data: sessione } = await supabase.auth.getUser();

  const statoAbbonamento = input.ricorrente ? await statoAbbonamentoEreditato(input.descrizione) : null;

  const riga = {
    user_id: sessione.user.id,
    data: input.data,
    conto_id: input.conto_id,
    categoria_id: input.categoria_id,
    descrizione: input.descrizione,
    importo: input.importo,
    ricorrente: input.ricorrente ?? false,
    frequenza: input.ricorrente ? input.frequenza : null,
    stato_abbonamento: statoAbbonamento,
    obiettivo_id: input.obiettivo_id || null,
    valutazione: input.valutazione || null,
  };
  const { data, error } = await supabase.from("transazioni").insert(riga).select(SELECT_TRANSAZIONE).single();
  if (error) throw error;
  return data;
}

export async function aggiornaTransazione(id, input) {
  // Se era già un abbonamento, tiene il suo stato. Se viene spuntato
  // ora come abbonamento (stato ancora vuoto), lo eredita dagli
  // addebiti precedenti con la stessa descrizione, come alla creazione.
  let statoAbbonamento = null;
  if (input.ricorrente) {
    statoAbbonamento = input.stato_abbonamento || (await statoAbbonamentoEreditato(input.descrizione, id));
  }

  const { data, error } = await supabase
    .from("transazioni")
    .update({
      data: input.data,
      conto_id: input.conto_id,
      categoria_id: input.categoria_id,
      descrizione: input.descrizione,
      importo: input.importo,
      ricorrente: input.ricorrente ?? false,
      frequenza: input.ricorrente ? input.frequenza : null,
      stato_abbonamento: statoAbbonamento,
      obiettivo_id: input.obiettivo_id || null,
      valutazione: input.valutazione || null,
    })
    .eq("id", id)
    .select(SELECT_TRANSAZIONE)
    .single();
  if (error) throw error;
  return data;
}

export async function eliminaTransazione(id) {
  const { error } = await supabase.from("transazioni").delete().eq("id", id);
  if (error) throw error;
}

// Versione leggera per il Budget mensile: solo i campi che servono
// per aggregare per mese, non l'intera riga con tutti i join.
export async function listaTransazioniPerBudget() {
  const { data, error } = await supabase.from("transazioni").select("id, data, created_at, descrizione, importo, valutazione, categorie(sottocategoria, macrocategoria)").order("data", { ascending: true });
  if (error) throw error;
  return data;
}

// Per la Dashboard: tutte le transazioni con i campi che servono a
// saldo, budget del mese, categorie e ultime transazioni.
/** Cambia solo il giudizio di una spesa dei Desideri (null = da valutare). */
export async function aggiornaValutazione(id, valutazione) {
  const { error } = await supabase.from("transazioni").update({ valutazione: valutazione || null }).eq("id", id);
  if (error) throw error;
}

export async function listaTransazioniDashboard() {
  const { data, error } = await supabase
    .from("transazioni")
    .select("id, data, created_at, descrizione, importo, conto_id, obiettivo_id, valutazione, conti(nome), categorie(sottocategoria, macrocategoria)")
    .order("data", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

/* ------------------------------------------------------------
   IMPOSTAZIONI
------------------------------------------------------------ */

export async function getImpostazioni() {
  const { data: sessione } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("impostazioni").select("*").eq("user_id", sessione.user.id).single();
  if (error) throw error;
  return data;
}

export async function aggiornaImpostazioni(ratio) {
  const { data: sessione } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("impostazioni")
    .update({
      split_risparmio: ratio.Risparmio,
      split_bisogno: ratio.Bisogno,
      split_desiderio: ratio.Desiderio,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", sessione.user.id)
    .select()
    .single();
  if (error) {
    if (error.code === "23514") {
      throw new Error("Le tre percentuali devono sommare a 100.");
    }
    throw error;
  }
  return data;
}

/* ------------------------------------------------------------
   PATRIMONIO: saldo totale, obiettivi, buoni fruttiferi
------------------------------------------------------------ */

// Somma dei saldi di tutti i conti (saldo iniziale + transazioni ± trasferimenti).
export async function saldoContiTotale() {
  const { conti, transazioni, trasferimenti } = await datiSaldi();
  return totaleConti(saldiConti(conti, transazioni, trasferimenti));
}

export async function listaObiettivi() {
  const { data, error } = await supabase.from("obiettivi").select("*").order("created_at");
  if (error) throw error;
  return data;
}

export async function creaObiettivo(input) {
  const { data: sessione } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("obiettivi")
    .insert({
      user_id: sessione.user.id,
      nome: input.nome.trim(),
      target: Number(input.target),
      misura: input.misura || "versamenti",
      conto_id: input.misura === "conto" ? input.conto_id : null,
      iniziale: input.misura && input.misura !== "versamenti" ? 0 : Number(input.iniziale) || 0,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function aggiornaObiettivo(id, input) {
  const { data, error } = await supabase
    .from("obiettivi")
    .update({
      nome: input.nome.trim(),
      target: Number(input.target),
      misura: input.misura || "versamenti",
      conto_id: input.misura === "conto" ? input.conto_id : null,
      iniziale: input.misura && input.misura !== "versamenti" ? 0 : Number(input.iniziale) || 0,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function aggiornaStatoObiettivo(id, stato) {
  const { data, error } = await supabase.from("obiettivi").update({ stato }).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function eliminaObiettivo(id) {
  // "Abbandona" per gli obiettivi cancella davvero (decisione esplicita,
  // diversa dagli abbonamenti) — le transazioni collegate NON vengono
  // toccate: la colonna obiettivo_id diventa solo NULL (ON DELETE SET NULL).
  const { error } = await supabase.from("obiettivi").delete().eq("id", id);
  if (error) throw error;
}

export async function listaVersamentiObiettivi() {
  const { data, error } = await supabase.from("transazioni").select("id, data, importo, obiettivo_id").not("obiettivo_id", "is", null);
  if (error) throw error;
  return data;
}

// La tabella si chiama ancora buoni_fruttiferi, ma ora contiene tutti i
// risparmi non spendibili (libretto, buoni, obbligazioni, fondo trading), distinti
// dalla colonna `tipo`. Prima quelli con scadenza, i senza in fondo.
export async function listaBuoni() {
  const { data, error } = await supabase.from("buoni_fruttiferi").select("*").order("scadenza", { ascending: true, nullsFirst: false });
  if (error) throw error;
  return data;
}

export async function creaBuono(input) {
  const { data: sessione } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("buoni_fruttiferi")
    .insert({
      user_id: sessione.user.id,
      tipo: input.tipo || "Buono fruttifero",
      nome: input.nome.trim(),
      importo: Number(input.importo),
      scadenza: input.scadenza || null,
      target: input.target ? Number(input.target) : null,
      stato: input.stato || "Bloccato",
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function aggiornaBuono(id, input) {
  const { data, error } = await supabase
    .from("buoni_fruttiferi")
    .update({
      tipo: input.tipo,
      nome: input.nome.trim(),
      importo: Number(input.importo),
      scadenza: input.scadenza || null,
      target: input.target ? Number(input.target) : null,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function aggiornaStatoBuono(id, stato) {
  const { data, error } = await supabase.from("buoni_fruttiferi").update({ stato }).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function eliminaBuono(id) {
  const { error } = await supabase.from("buoni_fruttiferi").delete().eq("id", id);
  if (error) throw error;
}

/* ------------------------------------------------------------
   ABBONAMENTI (derivati dalle transazioni ricorrenti)
------------------------------------------------------------ */

export async function listaTransazioniRicorrenti() {
  const { data, error } = await supabase
    .from("transazioni")
    .select("id, data, conto_id, categoria_id, descrizione, importo, ricorrente, frequenza, stato_abbonamento, categorie(sottocategoria)")
    .eq("ricorrente", true)
    .order("data", { ascending: false });
  if (error) throw error;
  return data;
}

/* ------------------------------------------------------------
   ACCOUNT ED ESPORTAZIONE
------------------------------------------------------------ */

// Cambia la password di chi è collegato.
export async function cambiaPassword(nuova) {
  const { error } = await supabase.auth.updateUser({ password: nuova });
  if (error) throw error;
}

// Tutto quello che serve per il CSV: transazioni, trasferimenti, conti.
export async function datiEsportazione() {
  const [tx, trasferimenti, conti] = await Promise.all([
    supabase
      .from("transazioni")
      .select("data, descrizione, importo, conto_id, conti(nome), categorie(sottocategoria, macrocategoria)")
      .order("data", { ascending: false })
      .then(({ data, error }) => {
        if (error) throw error;
        return data;
      }),
    listaTrasferimenti(),
    listaConti(),
  ]);
  return { transazioni: tx, trasferimenti, conti };
}
