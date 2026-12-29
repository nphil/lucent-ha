/** `lu-live`'s Scrypted way: the camera as Scrypted's own WebRTC, the shortest path from the camera to the screen. Viewing only. A card loads this module when a camera is opened (`LuLive.loadScrypted`): `@scrypted/client` is large.
 *
 * It goes through the Home Assistant Scrypted integration, which keeps the Scrypted token on the server and lets a signed-in browser through `/api/scrypted/<entry>/` with a short-lived cookie from `POST /api/scrypted_session`. The signalling session follows Scrypted's `common/src/rtc-signaling.ts` (ISC, see THIRD_PARTY_NOTICES.md), reduced to what a viewer needs. */
import { connectScryptedClient } from "@scrypted/client";
import { provideBuffer } from "./byte-buffer.js";
/** The integration's cookie lives 15 minutes; it is renewed this often while a view is open. */
const RENEW_MS = 5 * 60_000;
let viewers = 0;
let renewing;
let entry;
async function postSession(hass) {
    const response = await hass.fetchWithAuth("/api/scrypted_session", { method: "POST" });
    if (!response.ok)
        throw new Error(`Scrypted session refused (${response.status})`);
}
/** Keeps the cookie fresh while at least one view is open; returns the release. */
function holdSession(hass) {
    viewers++;
    renewing ??= window.setInterval(() => void postSession(hass).catch(() => { }), RENEW_MS);
    return () => {
        if (--viewers > 0)
            return;
        clearInterval(renewing);
        renewing = undefined;
    };
}
/** The Scrypted integration's config entry, looked up once per page (again after a failure). */
function scryptedEntry(hass) {
    entry ??= hass.callWS({ type: "config_entries/get", domain: "scrypted" }).then((entries) => {
        const found = entries.find((candidate) => candidate.state === "loaded") ?? entries[0];
        if (!found)
            throw new Error("Home Assistant has no Scrypted integration");
        return found.entry_id.toLowerCase();
    });
    entry.catch(() => (entry = undefined));
    return entry;
}
/** Live video wants no jitter buffering beyond what the network forces; these hints are optional and browser-specific. */
function lowLatency(receiver) {
    const hinted = receiver;
    try {
        hinted.playoutDelayHint = 0;
        hinted.jitterBufferTarget = 0;
    }
    catch {
        // Not supported here.
    }
}
/** The browser's end of Scrypted's signalling: it answers what Scrypted asks and plays the tracks that arrive. */
class ViewerSession {
    constructor(video, onLost) {
        this.closed = false;
        this.options = {
            // Lets Scrypted's own WebRTC sink serve the session.
            proxy: true,
            userAgent: navigator.userAgent,
            capabilities: { audio: RTCRtpReceiver.getCapabilities?.("audio"), video: RTCRtpReceiver.getCapabilities?.("video") },
            screen: { width: screen.width, height: screen.height, devicePixelRatio: window.devicePixelRatio || 1 },
        };
        /** Scrypted reads these without a round trip. */
        this.__proxy_props = { options: this.options };
        this.video = video;
        this.onLost = onLost;
    }
    async getOptions() {
        return this.options;
    }
    connection(setup) {
        if (this.closed)
            throw new Error("the view is closed");
        if (this.pc)
            return this.pc;
        const pc = new RTCPeerConnection({ iceServers: [], ...setup.configuration });
        this.pc = pc;
        if (setup.datachannel)
            pc.createDataChannel(setup.datachannel.label, setup.datachannel.dict);
        if (setup.audio)
            pc.addTransceiver("audio", setup.audio);
        if (setup.video)
            pc.addTransceiver("video", setup.video);
        pc.addEventListener("iceconnectionstatechange", () => {
            if (pc.iceConnectionState === "disconnected" || pc.iceConnectionState === "failed" || pc.iceConnectionState === "closed")
                this.onLost();
        });
        const remote = new MediaStream();
        pc.addEventListener("track", (event) => {
            lowLatency(event.receiver);
            remote.addTrack(event.track);
            this.video.srcObject = remote;
            this.video.play().catch(() => { });
        });
        return pc;
    }
    async createLocalDescription(type, setup, sendIceCandidate) {
        const pc = this.connection(setup);
        const gathered = new Promise((resolve) => {
            pc.addEventListener("icecandidate", (event) => {
                if (!event.candidate)
                    resolve();
                else
                    sendIceCandidate?.(event.candidate.toJSON())?.catch(() => { });
            });
            pc.addEventListener("icegatheringstatechange", () => {
                if (pc.iceGatheringState === "complete")
                    resolve();
            });
        });
        const description = type === "offer" ? await pc.createOffer() : await pc.createAnswer();
        const set = pc.setLocalDescription(description);
        // With trickle ICE the description goes at once; without it, after the candidates are in it.
        if (sendIceCandidate)
            return { type: description.type, sdp: description.sdp };
        await set;
        await gathered;
        const local = pc.localDescription ?? description;
        return { type: local.type, sdp: local.sdp };
    }
    async setRemoteDescription(description, setup) {
        await this.connection(setup).setRemoteDescription(description);
    }
    async addIceCandidate(candidate) {
        await this.pc?.addIceCandidate(candidate);
    }
    async endSession() {
        this.close();
    }
    close() {
        this.closed = true;
        this.pc?.close();
        this.pc = undefined;
    }
}
export function openScrypted({ hass, deviceId, video, onLost }) {
    const session = new ViewerSession(video, onLost);
    let client;
    let release;
    let closed = false;
    const close = () => {
        if (closed)
            return;
        closed = true;
        session.close();
        client?.disconnect();
        release?.();
    };
    const open = async () => {
        provideBuffer();
        const id = await scryptedEntry(hass);
        await postSession(hass);
        if (closed)
            return;
        release = holdSession(hass);
        // The trailing slash matters: the client resolves "endpoint/..." against this address.
        const connected = await connectScryptedClient({ baseUrl: `${location.origin}/api/scrypted/${id}/`, pluginId: "@scrypted/core", clientName: "lucent-ha" });
        if (closed)
            return connected.disconnect();
        client = connected;
        const device = client.systemManager.getDeviceById(deviceId);
        if (!device?.interfaces?.includes("RTCSignalingChannel"))
            throw new Error(`Scrypted device ${deviceId} offers no WebRTC`);
        await device.startRTCSignalingSession(session);
    };
    return {
        close,
        ready: open().catch((error) => {
            close();
            throw error;
        }),
    };
}
