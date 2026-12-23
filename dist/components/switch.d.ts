import { LuElement } from "../core/element.js";
/** On or off. A click (or Space / Enter) flips `checked` at once and reports it with `lu-change` (detail
 * `{ value: boolean }`); set `checked` from code to take a refused change back. `busy` means the change is on its
 * way: clicks are ignored and the thumb breathes. The thumb carries a tick when on, so the state never rests on
 * colour alone. */
export declare class LuSwitch extends LuElement {
    static luName: string;
    static shadowRootOptions: {
        delegatesFocus: boolean;
        clonable?: boolean;
        customElementRegistry?: CustomElementRegistry;
        mode: ShadowRootMode;
        serializable?: boolean;
        slotAssignment?: SlotAssignmentMode;
    };
    static properties: {
        checked: {
            type: BooleanConstructor;
            reflect: boolean;
        };
        disabled: {
            type: BooleanConstructor;
            reflect: boolean;
        };
        busy: {
            type: BooleanConstructor;
            reflect: boolean;
        };
        label: {
            type: StringConstructor;
        };
    };
    checked: boolean;
    disabled: boolean;
    busy: boolean;
    /** The accessible name (the switch shows no text of its own). */
    label: string;
    constructor();
    /** Programmatic `.click()` on the element behaves like a click on the switch inside. */
    click(): void;
    private toggle;
    render(): import("lit-html").TemplateResult<1>;
    static styles: import("lit").CSSResult[];
}
