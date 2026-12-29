import type { HomeAssistant } from "../ha/types.js";
export interface ScryptedViewOptions {
    hass: HomeAssistant;
    /** Scrypted's own device id (the camera entity's `device_id` attribute). */
    deviceId: string;
    video: HTMLVideoElement;
    /** The peer connection was lost. */
    onLost(): void;
}
export interface ScryptedView {
    /** Signalling has started; rejects when it cannot. */
    ready: Promise<void>;
    /** Releases everything, also while still connecting. */
    close(): void;
}
export declare function openScrypted({ hass, deviceId, video, onLost }: ScryptedViewOptions): ScryptedView;
