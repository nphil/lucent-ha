/** The few Home Assistant elements the toolkit relies on being there, small and honest:
 *   <ha-icon icon="mdi:camera">  how the toolkit draws `mdi:` icons. Sized ONLY by `--mdc-icon-size` (24px), like the real one; its
 *                                host is inline, so width/height set on it do nothing (they do nothing in Home Assistant either).
 *   <ha-svg-icon .path=...>      the inline-flex box inside it.
 *   <ha-card>                    surface = `--ha-card-background` / `--card-background-color`, `backdrop-filter: var(--ha-card-backdrop-filter)`,
 *                                shadow, border and radius from the `--ha-card-*` variables. In glass themes the backdrop filter is real, so
 *                                a `position: fixed` element inside a card is positioned against the card, as it is in Home Assistant.
 * Icon artwork comes from ./mdi-subset.ts, plus whatever `lucent-card` put in `window.__luIcons`; an unknown name draws a
 * dimmed question mark and warns once. */
import { LitElement, css, html, nothing, svg } from "lit";
import { MDI_PATHS } from "./mdi-subset.js";
export class HaSvgIcon extends LitElement {
    render() {
        return html `<svg viewBox=${this.viewBox || "0 0 24 24"} preserveAspectRatio="xMidYMid meet" focusable="false" role="img" aria-hidden="true">${this.path ? svg `<path d=${this.path}></path>` : nothing}</svg>`;
    }
}
HaSvgIcon.properties = { path: {}, viewBox: { attribute: false } };
HaSvgIcon.styles = css `
    :host {
      display: var(--ha-icon-display, inline-flex);
      align-items: center;
      justify-content: center;
      position: relative;
      vertical-align: middle;
      fill: var(--icon-primary-color, currentcolor);
      width: var(--mdc-icon-size, 24px);
      height: var(--mdc-icon-size, 24px);
    }
    svg { width: 100%; height: 100%; pointer-events: none; display: block; }
  `;
const warned = new Set();
export class HaIcon extends LitElement {
    /** The path for `mdi:name`, or undefined when the harness does not have that icon (or it is not an mdi icon). */
    get path() {
        const name = this.icon?.startsWith("mdi:") ? this.icon.slice(4) : undefined;
        return name === undefined ? undefined : (MDI_PATHS[name] ?? globalThis.__luIcons?.[name]);
    }
    willUpdate(changed) {
        if (changed.has("icon") && this.icon && this.path === undefined && !warned.has(this.icon)) {
            warned.add(this.icon);
            console.warn(`ha-icon stand-in: no artwork for "${this.icon}". A card: add @mdi/js to its devDependencies. The toolkit: node dev/tools/add-icon.mjs ${this.icon.replace(/^mdi:/, "")}`);
        }
    }
    render() {
        if (!this.icon)
            return nothing;
        return html `<ha-svg-icon .path=${this.path ?? MDI_PATHS["help-circle-outline"]} style=${this.path === undefined ? "opacity: .45" : nothing}></ha-svg-icon>`;
    }
}
HaIcon.properties = { icon: {} };
export class HaCard extends LitElement {
    constructor() {
        super();
        this.raised = false;
    }
    render() {
        return html `${this.header ? html `<h1 class="card-header">${this.header}</h1>` : nothing}<slot></slot>`;
    }
}
HaCard.properties = { header: {}, raised: { type: Boolean, reflect: true } };
HaCard.styles = css `
    :host {
      background: var(--ha-card-background, var(--card-background-color, white));
      -webkit-backdrop-filter: var(--ha-card-backdrop-filter, none);
      backdrop-filter: var(--ha-card-backdrop-filter, none);
      box-shadow: var(--ha-card-box-shadow, none);
      box-sizing: border-box;
      border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
      border-width: var(--ha-card-border-width, 1px);
      border-style: solid;
      border-color: var(--ha-card-border-color, var(--divider-color, #e0e0e0));
      color: var(--primary-text-color);
      display: block;
      position: relative;
    }
    :host([raised]) { border: none; box-shadow: var(--ha-card-box-shadow, 0 2px 1px -1px rgba(0, 0, 0, 0.2), 0 1px 1px 0 rgba(0, 0, 0, 0.14), 0 1px 3px 0 rgba(0, 0, 0, 0.12)); }
    .card-header {
      margin: 0;
      padding: var(--ha-space-3) var(--ha-space-4) var(--ha-space-4);
      color: var(--ha-card-header-color, var(--primary-text-color));
      font-family: var(--ha-card-header-font-family, inherit);
      font-size: var(--ha-card-header-font-size, var(--ha-font-size-2xl));
      font-weight: var(--ha-font-weight-normal);
      line-height: var(--ha-line-height-expanded);
      letter-spacing: -0.012em;
    }
  `;
