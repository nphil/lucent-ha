/** Layout checks of a card in a real browser: horizontal scroll, text over text, text outside the card's surface,
 * text cut off by its own box, and controls too small to hit. It walks what is rendered (shadow roots and slotted
 * content included). `<svg>` text and closed dialogs are ignored; while a native dialog is open only its content
 * counts. */
export interface Checks {
    viewport: number;
    scrollWidth: number;
    horizontalScroll: boolean;
    /** Pieces of text looked at. */
    boxes: number;
    overlaps: string[];
    outside: string[];
    /** Text cut off by its own box (mark an intended cut with `data-may-clip`). */
    clipped: string[];
    /** Controls with a hit box under 40 x 40 px. */
    small: string[];
    /** All of the above as one list of sentences; empty means the layout is clean. */
    failures: string[];
}
export declare function layoutChecks(card: Element): Checks;
