/** The pure parts of `lu-live`: which way a camera is shown, when to try again, and where its picture goes. */
export type LiveWay = "scrypted" | "stream" | "pictures";
export type LiveState = "idle" | "connecting" | "live" | "pictures" | "error";
/** No progress for this long is a stall. */
export declare const STALL_MS = 8000;
/** Attempts in a row that never showed a picture before Scrypted is left for the next way. */
export declare const SCRYPTED_TRIES = 3;
/** The shortest delay first: Scrypted's own WebRTC, then Home Assistant's player, then one picture after another. `usable` says which of the two video ways has not been given up on. */
export declare function pickWay(platform: string | undefined, attributes: Record<string, unknown>, usable: {
    scrypted: boolean;
    stream: boolean;
}): LiveWay;
/** The wait before the next attempt after `failures` in a row: 1, 2, 4 ... 30 seconds. */
export declare function retryDelay(failures: number): number;
/** Counts the failures of one way since it last showed a picture. */
export declare class Retries {
    private failures;
    private misses;
    /** A picture arrived: start counting afresh. */
    connected(): void;
    /** Something failed (`showing`: a picture had been showing). Returns how long to wait before the next attempt. */
    failed(showing: boolean): number;
    /** Enough attempts in a row never got a picture. */
    get gaveUp(): boolean;
}
/** The part of the picture to show, in percent of it. */
export interface LiveArea {
    left: number;
    top: number;
    width: number;
    height: number;
}
export interface LiveSize {
    width: number;
    height: number;
}
export interface LiveRect extends LiveSize {
    x: number;
    y: number;
}
/** Where the whole picture goes in the box, in box pixels. Without an area the picture is contained. With one, the picture is scaled until the area just fits and moved to the area's middle: where the shapes differ, more of the picture shows around it. */
export declare function placePicture(box: LiveSize, picture: LiveSize, area: LiveArea | null | undefined): LiveRect;
/** The same picture address, asked for anew: a parameter the camera proxy ignores (a data or blob address takes a fragment). */
export declare function freshUrl(url: string, n: number): string;
