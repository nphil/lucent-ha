import { type PropertyValues } from "lit";
import { LuElement } from "../core/element.js";
import type { HomeAssistant } from "../ha/types.js";
import { type LiveArea, type LiveState, type LiveWay } from "./live-model.js";
import type * as Scrypted from "./scrypted.js";
export interface LuLiveStateDetail {
    state: LiveState;
    way: LiveWay | null;
    hasSound: boolean;
    /** The picture's width divided by its height, once known. */
    ratio: number | null;
}
/** A camera's live picture, with as little delay as the camera allows: Scrypted's WebRTC for a Scrypted camera (when the card provides `loadScrypted`), else Home Assistant's own player, else the camera's picture again and again. The camera's current still lies under the video, so the box is never black. It fills the box its host is given.
 *
 * `area` (percent of the picture) shows that part only; changing it glides. `sound` switches the sound without reconnecting. `active: false` stops everything and keeps the last picture. It streams only while on the page, active, on screen and the page is visible; it reconnects after 8 s without progress or a lost connection. It draws no controls and no texts: listen for `lu-live-state`. */
export declare class LuLive extends LuElement {
    static luName: string;
    /** How a card loads the Scrypted part (`lucent-ha/live/scrypted`) as its own file; `null` leaves Scrypted out. */
    static loadScrypted: (() => Promise<typeof Scrypted>) | null;
    static properties: {
        hass: {
            attribute: boolean;
        };
        entity: {
            type: StringConstructor;
        };
        area: {
            attribute: boolean;
        };
        sound: {
            type: BooleanConstructor;
        };
        active: {
            attribute: boolean;
        };
        label: {
            type: StringConstructor;
        };
    };
    hass?: HomeAssistant;
    /** Camera entity id. */
    entity: string;
    area: LiveArea | null;
    sound: boolean;
    active: boolean;
    /** Names the picture for screen readers. */
    label: string;
    private _state;
    private _way;
    private _hasSound;
    private _reported;
    private _run?;
    /** What the run (or the pending retry) is for; empty while stopped. */
    private _key;
    private _retries;
    private _retry?;
    private _watch?;
    private _nextPicture?;
    /** The newest still asked for; one that arrives after a newer request is dropped. */
    private _asking?;
    private _asked;
    private _askedAt;
    private _again;
    private _noScrypted;
    private _noStream;
    private _seen;
    private _away;
    private _awayTimer?;
    private _box?;
    private _picture?;
    private _placed;
    private _stopView?;
    private _resize?;
    constructor();
    get state(): LiveState;
    get way(): LiveWay | null;
    get hasSound(): boolean;
    get ratio(): number | null;
    connectedCallback(): void;
    disconnectedCallback(): void;
    private readonly _visibility;
    /** Starts, keeps or stops the picture to match what is asked for and whether anyone can see it. */
    private _sync;
    private _start;
    private _openScrypted;
    private _openStream;
    /** Once a second while something plays, and on the first frame: follow the picture and notice a stall. */
    private readonly _tick;
    private _look;
    /** The picture moved on; the first time, it fades in. */
    private _shown;
    private _fail;
    /** Releases what the current attempt holds. */
    private _close;
    private _halt;
    private _report;
    /** Puts the camera's current still (in the pictures way: the next picture) under the video, once it has arrived: until then, and when it cannot be had, the last one stays. `fresh` fetches it anew. */
    private _showStill;
    private _askPicture;
    private _stillLoaded;
    private _size;
    /** The stage is laid out at the contained picture's size; an area moves and scales it by transform alone, so the video is never touched. */
    private _place;
    private _applySound;
    protected updated(changed: PropertyValues<this>): void;
    render(): import("lit-html").TemplateResult<1>;
    static styles: import("lit").CSSResult[];
}
declare global {
    interface HTMLElementEventMap {
        "lu-live-state": CustomEvent<LuLiveStateDetail>;
    }
}
