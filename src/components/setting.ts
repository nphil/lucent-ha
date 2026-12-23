import { css, html, nothing } from "lit";
import { LuElement } from "../core/element.ts";
import { renderIcon } from "../core/icon.ts";
import { BASE_CSS } from "../tokens/base-css.ts";
import { ICON_ALERT_CIRCLE, ICON_CLOCK } from "./controls-icons.ts";

/** One row of a settings list: a heading with an optional detail line, and the control (default slot) at its end.
 * Words wrap and are never cut. With `stack`, or in a row narrower than 300px, the control goes below at full width.
 * `busy` shows a small spinner before the control, `error` a line below (announced as an alert), `waiting` a quiet
 * line for a change the device takes over later. */
export class LuSetting extends LuElement {
  static luName = "setting";

  static properties = {
    heading: { type: String },
    detail: { type: String },
    error: { type: String },
    waiting: { type: String },
    busy: { type: Boolean },
    stack: { type: Boolean, reflect: true },
  };

  declare heading: string;
  declare detail: string;
  declare error: string;
  declare waiting: string;
  declare busy: boolean;
  declare stack: boolean;

  constructor() {
    super();
    this.heading = "";
    this.detail = "";
    this.error = "";
    this.waiting = "";
    this.busy = false;
    this.stack = false;
  }

  render() {
    return html`<div class="row">
        <div class="main"><span class="heading">${this.heading}</span>${this.detail ? html`<span class="detail">${this.detail}</span>` : nothing}</div>
        <div class="control">${this.busy ? html`<span class="spinner" role="img" aria-label="Saving"></span>` : nothing}<slot></slot></div>
      </div>
      ${this.waiting ? html`<div class="note" role="status">${renderIcon(ICON_CLOCK)}<span>${this.waiting}</span></div>` : nothing}
      ${this.error ? html`<div class="note bad" role="alert">${renderIcon(ICON_ALERT_CIRCLE)}<span>${this.error}</span></div>` : nothing}`;
  }

  static styles = [
    BASE_CSS,
    css`
      :host { display: block; min-width: 0; container-type: inline-size; color: var(--lu-ink); font-family: var(--lu-font); }
      :host([hidden]) { display: none; }
      .row { display: flex; align-items: center; gap: var(--lu-space-3); min-height: var(--lu-row); padding: var(--lu-space-2) var(--lu-space-4); border-radius: var(--lu-radius-row); background: var(--lu-tile); }
      .main { display: flex; flex: 1 1 8em; flex-direction: column; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
      .heading { font-size: var(--lu-type-body); line-height: 1.3; }
      .detail { color: var(--lu-ink-2); font-size: var(--lu-type-label); line-height: 1.35; }
      .control { display: flex; flex: 0 1 auto; align-items: center; justify-content: flex-end; gap: var(--lu-space-2); min-width: 0; }
      .spinner { flex: none; width: 18px; height: 18px; border: 2px solid var(--lu-track-off); border-top-color: var(--lu-ink); border-radius: 50%; }
      @media (prefers-reduced-motion: no-preference) { .spinner { animation: lu-spin 0.9s linear infinite; } }
      @keyframes lu-spin { to { transform: rotate(360deg); } }
      .note { display: flex; align-items: flex-start; gap: var(--lu-space-2); min-width: 0; padding: var(--lu-space-2) var(--lu-space-4) 0; color: var(--lu-ink-2); font-size: var(--lu-type-label); line-height: 1.4; overflow-wrap: anywhere; }
      .note .icon { --lu-icon: 18px; }
      .note.bad { color: var(--lu-ink); }
      .note.bad .icon { color: var(--lu-danger); }
      :host([stack]) .row { flex-direction: column; align-items: stretch; }
      :host([stack]) .main { flex-basis: auto; }
      :host([stack]) .control ::slotted(*) { flex: 1 1 auto; min-width: 0; }
      @container (max-width: 299px) {
        .row { flex-direction: column; align-items: stretch; }
        .main { flex-basis: auto; }
        .control ::slotted(*) { flex: 1 1 auto; min-width: 0; }
      }
      @media (forced-colors: active) { .row { border: 1px solid CanvasText; } }
    `,
  ];
}
