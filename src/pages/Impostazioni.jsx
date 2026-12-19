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
