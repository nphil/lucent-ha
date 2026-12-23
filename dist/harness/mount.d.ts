import { FakeHass } from "./fake-hass.js";
/** The card as far as the page cares: it takes `hass` again after every change. */
export type HarnessCard = HTMLElement & {
    hass?: unknown;
    updateComplete?: Promise<unknown>;
};
export interface HarnessOptions {
    /** Named situations; each prepares the fake `hass` before the card is created. The first is the default. */
    scenarios: Record<string, (hass: FakeHass) => void>;
    /** Creates and configures the card (`setConfig`, then `hass`). */
    create(hass: FakeHass, params: URLSearchParams): HarnessCard;
}
export declare function mountHarness(options: HarnessOptions): {
    hass: FakeHass;
    card: HarnessCard;
};
