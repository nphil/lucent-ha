import { LuElement } from "../core/element.js";
/** One row of a settings list: a heading with an optional detail line, and the control (default slot) at its end.
 * Words wrap and are never cut. With `stack`, or in a row narrower than 300px, the control goes below at full width.
 * `busy` shows a small spinner before the control, `error` a line below (announced as an alert), `waiting` a quiet
 * line for a change the device takes over later. */
export declare class LuSetting extends LuElement {
    static luName: string;
    static properties: {
        heading: {
            type: StringConstructor;
        };
        detail: {
            type: StringConstructor;
        };
        error: {
            type: StringConstructor;
        };
        waiting: {
            type: StringConstructor;
        };
        busy: {
            type: BooleanConstructor;
        };
        stack: {
            type: BooleanConstructor;
            reflect: boolean;
        };
    };
    heading: string;
    detail: string;
    error: string;
    waiting: string;
    busy: boolean;
    stack: boolean;
    constructor();
    render(): import("lit-html").TemplateResult<1>;
    static styles: import("lit").CSSResult[];
}
