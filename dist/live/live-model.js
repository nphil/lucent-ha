/** The pure parts of `lu-live`: which way a camera is shown, when to try again, and where its picture goes. */
/** Home Assistant's `CameraEntityFeature.STREAM`. */
const STREAM_FEATURE = 2;
/** No progress for this long is a stall. */
export const STALL_MS = 8000;
/** Attempts in a row that never showed a picture before Scrypted is left for the next way. */
export const SCRYPTED_TRIES = 3;
/** The shortest delay first: Scrypted's own WebRTC, then Home Assistant's player, then one picture after another. `usable` says which of the two video ways has not been given up on. */
export function pickWay(platform, attributes, usable) {
    if (usable.scrypted && platform === "scrypted" && attributes.device_id)
        return "scrypted";
    if (usable.stream && (Number(attributes.supported_features) & STREAM_FEATURE) !== 0)
        return "stream";
    return "pictures";
}
/** The wait before the next attempt after `failures` in a row: 1, 2, 4 ... 30 seconds. */
export function retryDelay(failures) {
    return Math.min(1000 * 2 ** (failures - 1), 30_000);
}
/** Counts the failures of one way since it last showed a picture. */
export class Retries {
    constructor() {
        this.failures = 0;
        this.misses = 0;
    }
    /** A picture arrived: start counting afresh. */
    connected() {
        this.failures = 0;
        this.misses = 0;
    }
    /** Something failed (`showing`: a picture had been showing). Returns how long to wait before the next attempt. */
    failed(showing) {
        if (!showing)
            this.misses++;
        return retryDelay(++this.failures);
    }
    /** Enough attempts in a row never got a picture. */
    get gaveUp() {
        return this.misses >= SCRYPTED_TRIES;
    }
}
const WHOLE = { left: 0, top: 0, width: 1, height: 1 };
/** The area as fractions of the picture, kept inside it; no area, or an empty one, is the whole picture. */
function fractions(area) {
    if (!area)
        return WHOLE;
    const left = Math.min(Math.max(area.left, 0), 100);
    const top = Math.min(Math.max(area.top, 0), 100);
    const width = Math.min(area.width, 100 - left);
    const height = Math.min(area.height, 100 - top);
    return width > 0 && height > 0 ? { left: left / 100, top: top / 100, width: width / 100, height: height / 100 } : WHOLE;
}
/** Where a side of the picture (`size` long) starts in a box side `room` long, so that `centre` (a fraction of the picture) is in the middle without showing past the picture's edges. A side shorter than the box is centred. */
function slide(room, size, centre) {
    return size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, room / 2 - centre * size));
}
/** Where the whole picture goes in the box, in box pixels. Without an area the picture is contained. With one, the picture is scaled until the area just fits and moved to the area's middle: where the shapes differ, more of the picture shows around it. */
export function placePicture(box, picture, area) {
    const view = fractions(area);
    const scale = Math.min(box.width / (picture.width * view.width), box.height / (picture.height * view.height));
    const width = picture.width * scale;
    const height = picture.height * scale;
    return { x: slide(box.width, width, view.left + view.width / 2), y: slide(box.height, height, view.top + view.height / 2), width, height };
}
/** The same picture address, asked for anew: a parameter the camera proxy ignores (a data or blob address takes a fragment). */
export function freshUrl(url, n) {
    if (/^(data|blob):/.test(url))
        return `${url}#${n}`;
    return `${url}${url.includes("?") ? "&" : "?"}_=${n}`;
}
