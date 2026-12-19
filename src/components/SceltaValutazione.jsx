import React from "react";
import { PALETTE, COLORI_VALUTAZIONE } from "../theme.js";
import { VALUTAZIONI } from "../calc.js";

/**
 * Scelta del giudizio su una spesa dei Desideri. Toccare di nuovo il
 * giudizio scelto lo toglie (torna "da valutare").
 * - variante "schede": 4 riquadri con la spiegazione (form della transazione)
 * - variante "chip": 4 pastiglie compatte (revisione di fine mese)
 */
export default function SceltaValutazione({ valore, onChange, theme = "light", variante = "schede", disabilitato = false }) {
  const c = PALETTE[theme];
  const vars = { "--va-line": c.line, "--va-raised": c.surfaceRaised, "--va-ink": c.ink, "--va-soft": c.inkSoft };
  return (
    <div className={variante === "chip" ? "va-chips" : "va-tiles"} style={vars} role="group" aria-label="Com'è stata questa spesa?">
      <style>{CSS}</style>
      {VALUTAZIONI.map((v) => {
        const col = COLORI_VALUTAZIONE[v.chiave][theme];
        const scelto = valore === v.chiave;
        return (
          <button
            key={v.chiave}
            type="button"
            className={variante === "chip" ? "va-chip" : "va-tile"}
            style={{ "--va-c": col }}
            aria-pressed={scelto}
            disabled={disabilitato}
            title={v.descrizione}
            onClick={() => onChange(scelto ? "" : v.chiave)}
          >
            <b>
              <i style={{ background: col }} />
              {v.nome}
            </b>
            {variante !== "chip" && <span>{v.descrizione}</span>}
          </button>
        );
      })}
    </div>
  );
}

const CSS = `
.va-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.va-tile { display: grid; gap: 2px; text-align: left; border: 1.5px solid var(--va-line); border-radius: 12px; padding: 10px 12px; background: var(--va-raised); color: var(--va-ink); min-height: 60px; min-width: 0; }
.va-tile b, .va-chip b { display: flex; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 600; }
.va-tile b i, .va-chip b i { width: 9px; height: 9px; border-radius: 50%; flex: none; }
.va-tile span { font-size: 12px; color: var(--va-soft); }
.va-tile[aria-pressed="true"], .va-chip[aria-pressed="true"] { border-color: var(--va-c); background: color-mix(in srgb, var(--va-c) 13%, var(--va-raised)); }
.va-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.va-chip { min-height: 34px; padding: 0 12px; border-radius: 20px; border: 1px solid var(--va-line); background: var(--va-raised); color: var(--va-soft); }
.va-chip b { font-size: 12.5px; }
.va-chip[aria-pressed="true"] { color: var(--va-ink); }
.va-tile:disabled, .va-chip:disabled { opacity: .5; cursor: wait; }
.va-tile:focus-visible, .va-chip:focus-visible { outline: 2px solid var(--va-c); outline-offset: 2px; }
`;
