import React, { useRef, useState } from "react";
import { PALETTE } from "../theme.js";

/**
 * Piccola "i" con una spiegazione: compare passando il mouse, oppure
 * toccandola (sul telefono il mouse non c'è). Si chiude toccando altrove.
 */
export default function Info({ children, theme = "light", etichetta = "Spiegazione" }) {
  const [aperto, setAperto] = useState(false);
  const [sinistra, setSinistra] = useState(-8);
  const rif = useRef(null);
  // Sposta la nuvoletta a sinistra se uscirebbe dallo schermo (es. su telefono)
  function posiziona() {
    const el = rif.current;
    if (!el || typeof window === "undefined") return;
    const x = el.getBoundingClientRect().left;
    const larghezza = Math.min(290, window.innerWidth * 0.78);
    setSinistra(Math.min(-8, window.innerWidth - 12 - x - larghezza));
  }
  const c = PALETTE[theme];
  const vars = { "--if-ink": c.ink, "--if-soft": c.inkSoft, "--if-line": c.line, "--if-raised": c.surfaceRaised, "--if-gold": c.gold };
  return (
    <span className="if-w" style={vars} ref={rif} onMouseEnter={posiziona}>
      <style>{CSS}</style>
      <button
        type="button"
        className="if-b"
        aria-label={etichetta}
        aria-expanded={aperto}
        onClick={(e) => {
          e.preventDefault();
          posiziona();
          setAperto(!aperto);
        }}
        onBlur={() => setAperto(false)}
      >
        i
      </button>
      <span role="tooltip" className={`if-p${aperto ? " on" : ""}`} style={{ left: sinistra }}>
        {children}
      </span>
    </span>
  );
}

const CSS = `
.if-w { position: relative; display: inline-flex; vertical-align: middle; margin-left: 6px; }
.if-b { width: 18px; height: 18px; border-radius: 50%; border: 1px solid var(--if-line); background: var(--if-raised); color: var(--if-soft); font: italic 600 11px/1 Georgia, serif; display: grid; place-items: center; padding: 0; cursor: help; }
.if-b:hover, .if-b[aria-expanded="true"] { border-color: var(--if-gold); color: var(--if-gold); }
.if-b:focus-visible { outline: 2px solid var(--if-gold); outline-offset: 2px; }
.if-p { display: none; position: absolute; z-index: 50; top: calc(100% + 8px); left: -8px; width: min(290px, 78vw); padding: 10px 12px; border-radius: 10px; background: var(--if-raised); color: var(--if-ink); border: 1px solid var(--if-line); box-shadow: 0 10px 28px -10px rgba(0,0,0,.35); font: 400 12.5px/1.5 Inter, system-ui, sans-serif; text-align: left; white-space: normal; text-transform: none; letter-spacing: 0; }
.if-p b { font-weight: 600; }
.if-w:hover .if-p, .if-p.on { display: block; }
`;
