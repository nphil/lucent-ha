import { css, html, nothing } from "lit";
import { LuElement } from "../core/element.ts";
import { renderIcon } from "../core/icon.ts";
import { nextRovingIndex } from "../core/roving.ts";
import { BASE_CSS } from "../tokens/base-css.ts";

export interface LuChoiceOption {
  value: string;
  label: string;
  /** `mdi:name` or SVG path data, before the label. */
  icon?: string;
}

/** One of a few options in a recessed tray; the picked one is raised. Options are as wide as their words need, so
 * five short ones fit on a phone; when the words do not fit, the tray wraps to a second row (it never clips or
 * scrolls sideways). One tab stop; the arrow keys, Home and End move the choice. `value` follows the pick at once and
 * `lu-change` (detail `{ value }`) reports it. `busy`: the pick is on its way, it breathes and further picks are
 * ignored. */
export class LuChoice extends LuElement {
  static luName = "choice";

  static properties = {
    options: { attribute: false },
    value: { type: String },
    label: { type: String },
    disabled: { type: Boolean, reflect: true },
    busy: { type: Boolean, reflect: true },
    as: { type: String },
  };

  declare options: LuChoiceOption[];
  declare value: string;
  /** Names the group for screen readers. */
  declare label: string;
  declare disabled: boolean;
  declare busy: boolean;
  /** `tab` when the choice switches what is shown below it. */
  declare as: "radio" | "tab";

  constructor() {
    super();
    this.options = [];
    this.value = "";
    this.label = "";
    this.disabled = false;
    this.busy = false;
    this.as = "radio";
  }

  private choose(value: string): void {
    if (this.disabled || this.busy || value === this.value) return;
    this.value = value;
    this.emit("lu-change", { value });
  }

  private onKeydown(event: KeyboardEvent): void {
    const current = this.options.findIndex((option) => option.value === this.value);
    const next = nextRovingIndex(event.key, Math.max(0, current), this.options.length);
    if (next === null) return;
    event.preventDefault();
    if (this.disabled || this.busy) return;
    this.renderRoot.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
    const option = this.options[next];
    if (option) this.choose(option.value);
  }

  render() {
    const tabs = this.as === "tab";
    const known = this.options.some((option) => option.value === this.value);
    return html`<div class="tray" role=${tabs ? "tablist" : "radiogroup"} aria-label=${this.label || nothing} aria-busy=${this.busy ? "true" : nothing}>
      ${this.options.map((option, index) => {
        const chosen = option.value === this.value;
        return html`<button type="button" role=${tabs ? "tab" : "radio"} aria-checked=${tabs ? nothing : String(chosen)} aria-selected=${tabs ? String(chosen) : nothing}
          tabindex=${chosen || (!known && index === 0) ? 0 : -1} ?disabled=${this.disabled} @click=${() => this.choose(option.value)} @keydown=${this.onKeydown}>${renderIcon(option.icon)}<span>${option.label}</span></button>`;
      })}
    </div>`;
  }

  static styles = [
    BASE_CSS,
    css`
      :host { display: block; min-width: 0; }
      :host([hidden]) { display: none; }
      .tray { display: flex; flex-wrap: wrap; gap: 2px; padding: var(--lu-space-1); border: 1px solid var(--lu-edge); border-radius: calc(var(--lu-target) / 2 + 5px); background: var(--lu-material-well); box-shadow: var(--lu-neumorphic-inset); }
      /* The basis is the words' own width: an option moves to the next row before its text ever breaks. */
      button { display: inline-flex; flex: 1 1 auto; align-items: center; justify-content: center; gap: var(--lu-space-2); min-width: 0; max-width: 100%; min-height: var(--lu-target); padding: 0 6px; border: 1px solid transparent; border-radius: calc(var(--lu-target) / 2); color: var(--lu-ink-2); background: transparent; font: 600 var(--lu-type-label)/1.2 var(--lu-font); text-align: center; overflow-wrap: anywhere; cursor: pointer; transition: background-color var(--lu-motion-label) var(--lu-ease); -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; }
      .icon { --lu-icon: 20px; }
      button[aria-checked="true"], button[aria-selected="true"] { color: var(--lu-ink); background: var(--lu-glass-raised); border-color: var(--lu-edge-raised); box-shadow: var(--lu-highlight-raised); }
      button:is(:active, [data-pressed]):not(:disabled) { background-image: linear-gradient(var(--lu-material-press-wash), var(--lu-material-press-wash)); transition: none; }
      button:disabled { cursor: not-allowed; }
      :host([disabled]) .tray { opacity: var(--lu-material-disabled-opacity); }
      :host([busy]) button { cursor: progress; }
      :host([busy]) button:is([aria-checked="true"], [aria-selected="true"]) { opacity: 0.7; }
      @media (prefers-reduced-motion: no-preference) { :host([busy]) button:is([aria-checked="true"], [aria-selected="true"]) { animation: lu-breathe 1.2s ease-in-out infinite alternate; } }
      @keyframes lu-breathe { from { opacity: 1; } to { opacity: 0.55; } }
      @media (hover: hover) and (pointer: fine) { button[aria-checked="false"]:hover:not(:disabled), button[aria-selected="false"]:hover:not(:disabled) { background: var(--lu-material-hover-wash); } }
      @media (prefers-reduced-motion: reduce) { button { transition: none; } }
      @media (forced-colors: active) { button[aria-checked="true"], button[aria-selected="true"] { border: 2px solid Highlight; } }
    `,
  ];
}
