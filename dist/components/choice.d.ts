import { LuElement } from "../core/element.js";
export interface LuChoiceOption {
    value: string;
    label: string;
    /** `mdi:name` or SVG path data, before the label. */
    icon?: string;
    /** Image address: a round face before the label, instead of the icon. */
    picture?: string;
    /** CSS colour: the ring around the face; without a `picture` the icon is drawn tinted with it in the same face. */
    color?: string;
}
/** One of a few options in a recessed tray; the picked one is raised. Options are as wide as their words need, so
 * five short ones fit on a phone; when the words do not fit, the tray wraps to a second row (it never clips or
 * scrolls sideways). One tab stop; the arrow keys, Home and End move the choice. `value` follows the pick at once and
 * `lu-change` (detail `{ value }`) reports it. `busy`: the pick is on its way, it breathes and further picks are
 * ignored. */
export declare class LuChoice extends LuElement {
    static luName: string;
    static properties: {
        options: {
            attribute: boolean;
        };
        value: {
            type: StringConstructor;
        };
        label: {
            type: StringConstructor;
        };
        disabled: {
            type: BooleanConstructor;
            reflect: boolean;
        };
        busy: {
            type: BooleanConstructor;
            reflect: boolean;
        };
        as: {
            type: StringConstructor;
        };
    };
    options: LuChoiceOption[];
    value: string;
    /** Names the group for screen readers. */
    label: string;
    disabled: boolean;
    busy: boolean;
    /** `tab` when the choice switches what is shown below it. */
    as: "radio" | "tab";
    constructor();
    private choose;
    private onKeydown;
    /** What goes before the label: a round face for an option with a picture or a colour, else the plain icon. */
    private lead;
    render(): import("lit-html").TemplateResult<1>;
    static styles: import("lit").CSSResult[];
}
