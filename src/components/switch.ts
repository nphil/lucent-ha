import { LitElement, css, html, nothing } from "lit";
import { LuElement } from "../core/element.ts";
import { renderIcon } from "../core/icon.ts";
import { BASE_CSS } from "../tokens/base-css.ts";
import { ICON_CHECK } from "./controls-icons.ts";

/** On or off. A click (or Space / Enter) flips `checked` at once and reports it with `lu-change` (detail
 * `{ value: boolean }`); set `checked` from code to take a refused change back. `busy` means the change is on its
 * way: clicks are ignored and the thumb breathes. The thumb carries a tick when on, so the state never rests on
 * colour alone. */
export class LuSwitch extends LuElement {
  static luName = "switch";
  static shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };

  static properties = {
    checked: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    busy: { type: Boolean, reflect: true },
    label: { type: String },
  };

  declare checked: boolean;
  declare disabled: boolean;
  declare busy: boolean;
  /** The accessible name (the switch shows no text of its own). */
  declare label: string;

  constructor() {
    super();
    this.checked = false;
    this.disabled = false;
    this.busy = false;
    this.label = "";
  }

  /** Programmatic `.click()` on the element behaves like a click on the switch inside. */
  click(): void {
    this.renderRoot.querySelector("button")?.click();
  }

  private toggle(event: Event): void {
    if (this.disabled || this.busy) {
      event.stopImmediatePropagation();
      return;
    }
    this.checked = !this.checked;
    this.emit("lu-change", { value: this.checked });
  }

  render() {
    return html`<button type="button" role="switch" aria-checked=${this.checked ? "true" : "false"} aria-label=${this.label || nothing}
      aria-busy=${this.busy ? "true" : nothing} ?disabled=${this.disabled} @click=${this.toggle}><span class="thumb">${renderIcon(ICON_CHECK)}</span></button>`;
  }

  static styles = [
    BASE_CSS,
    css`
      :host { display: inline-flex; flex: none; vertical-align: middle; }
      :host([hidden]) { display: none; }
      button { position: relative; flex: none; width: 52px; height: 32px; padding: 0; border: 2px solid var(--lu-track-readable); border-radius: var(--lu-radius-pill); background: var(--lu-track-off); cursor: pointer; transition: background-color var(--lu-motion-layer) var(--lu-ease), border-color var(--lu-motion-layer) var(--lu-ease); -webkit-tap-highlight-color: transparent; }
      /* The hit area reaches the target size around the smaller track. */
      button::before { content: ""; position: absolute; inset: min(-2px, calc((28px - var(--lu-target, 48px)) / 2)) min(-6px, calc((48px - var(--lu-target, 48px)) / 2)); }
      .thumb { position: absolute; top: 2px; left: 2px; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; color: var(--lu-ink); background: var(--lu-ink-2); transition: translate var(--lu-motion-layer) var(--lu-ease); }
      .thumb .icon { --lu-icon: 16px; opacity: 0; }
      :host([checked]) button { border-color: var(--lu-accent); background: var(--lu-accent); }
      :host([checked]) .thumb { translate: 20px 0; background: var(--lu-canvas); }
      :host([checked]) .thumb .icon { opacity: 1; }
      button:is(:active, [data-pressed]):not(:disabled) .thumb { box-shadow: 0 0 0 6px var(--lu-material-press-wash); }
      button:disabled { cursor: not-allowed; opacity: var(--lu-material-disabled-opacity); }
      :host([busy]) button { cursor: progress; }
      :host([busy]) .thumb { opacity: 0.65; }
      @media (prefers-reduced-motion: no-preference) { :host([busy]) .thumb { animation: lu-breathe 1.2s ease-in-out infinite alternate; } }
      @keyframes lu-breathe { from { opacity: 1; } to { opacity: 0.45; } }
      @media (prefers-reduced-motion: reduce) { button, .thumb { transition: none; } }
      @media (forced-colors: active) {
        button { border-color: ButtonText; }
        .thumb { background: ButtonText; color: ButtonFace; }
        :host([checked]) button { border-color: Highlight; background: Highlight; }
        :host([checked]) .thumb { background: HighlightText; color: Highlight; }
      }
    `,
  ];
}
