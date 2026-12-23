/** The few Home Assistant elements the toolkit relies on being there, small and honest:
 *   <ha-icon icon="mdi:camera">  how the toolkit draws `mdi:` icons. Sized ONLY by `--mdc-icon-size` (24px), like the real one; its
 *                                host is inline, so width/height set on it do nothing (they do nothing in Home Assistant either).
 *   <ha-svg-icon .path=...>      the inline-flex box inside it.
 *   <ha-card>                    surface = `--ha-card-background` / `--card-background-color`, `backdrop-filter: var(--ha-card-backdrop-filter)`,
 *                                shadow, border and radius from the `--ha-card-*` variables. In glass themes the backdrop filter is real, so
 *                                a `position: fixed` element inside a card is positioned against the card, as it is in Home Assistant.
 * Icon artwork comes from ./mdi-subset.ts, plus whatever `lucent-card` put in `window.__luIcons`; an unknown name draws a
 * dimmed question mark and warns once. */
import { LitElement, nothing, type PropertyValues, type TemplateResult } from "lit";
export declare class HaSvgIcon extends LitElement {
    static properties: {
        path: {};
        viewBox: {
            attribute: boolean;
        };
    };
    path: string | undefined;
    viewBox: string | undefined;
    protected render(): TemplateResult;
    static styles: import("lit").CSSResult;
}
export declare class HaIcon extends LitElement {
    static properties: {
        icon: {};
    };
    icon: string | undefined;
    /** The path for `mdi:name`, or undefined when the harness does not have that icon (or it is not an mdi icon). */
    private get path();
    protected willUpdate(changed: PropertyValues<this>): void;
    protected render(): TemplateResult | typeof nothing;
}
export declare class HaCard extends LitElement {
    static properties: {
        header: {};
        raised: {
            type: BooleanConstructor;
            reflect: boolean;
        };
    };
    header: string | undefined;
    raised: boolean;
    constructor();
    protected render(): TemplateResult;
    static styles: import("lit").CSSResult;
}
