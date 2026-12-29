import { css, html, nothing } from "lit";
import { LuElement } from "../core/element.js";
import { observeInView } from "../core/in-view.js";
import { BASE_CSS } from "../tokens/base-css.js";
import { freshUrl, pickWay, placePicture, Retries, STALL_MS } from "./live-model.js";
/** A hidden page keeps its video this long, so a quick look elsewhere costs no reconnect. */
const HIDDEN_MS = 60_000;
/** Pictures: at most one a second. */
const PICTURE_MS = 1000;
/** The only words the element has: for screen readers. */
const STATUS = {
    idle: "",
    connecting: "Connecting to the camera",
    live: "Live video",
    pictures: "Camera pictures",
    error: "Camera connection lost, trying again",
};
let asking;
/** Home Assistant defines `<ha-camera-stream>` only once a card that needs it has been made: one live picture card is made (and thrown away) to get it. */
async function askForCameraStream(entity) {
    const helpers = window.loadCardHelpers;
    if (!helpers)
        return false;
    try {
        (await helpers()).createCardElement({ type: "picture-entity", entity, camera_view: "live" });
    }
    catch {
        return false;
    }
    let timer;
    const defined = await Promise.race([customElements.whenDefined("ha-camera-stream").then(() => true), new Promise((done) => (timer = window.setTimeout(done, 5000, false)))]);
    clearTimeout(timer);
    return defined;
}
function haveCameraStream(entity) {
    if (customElements.get("ha-camera-stream"))
        return Promise.resolve(true);
    return (asking ??= askForCameraStream(entity).finally(() => (asking = undefined)));
}
/** The `<video>` (or Motion JPEG `<img>`) on show inside Home Assistant's player, which keeps it in the shadow roots of its own players. */
function findMedia(player) {
    const roots = [player.shadowRoot ?? player];
    let waiting;
    for (const root of roots) {
        for (const element of root.querySelectorAll("*")) {
            if (element.shadowRoot)
                roots.push(element.shadowRoot);
            // Home Assistant loads two players and hides one: a hidden one has no box.
            if (!(element instanceof HTMLVideoElement || element instanceof HTMLImageElement) || element.getClientRects().length === 0)
                continue;
            if (element instanceof HTMLVideoElement && element.videoWidth)
                return element;
            waiting ??= element;
        }
    }
    return waiting;
}
function hasAudio(video) {
    const source = video.srcObject;
    // A remote track stays muted until sound arrives on it, so a camera without a microphone does not count.
    if (source && "getAudioTracks" in source)
        return source.getAudioTracks().some((track) => !track.muted);
    const media = video;
    return media.mozHasAudio ?? (media.audioTracks ? media.audioTracks.length > 0 : (media.webkitAudioDecodedByteCount ?? 0) > 0);
}
/** A browser may refuse to play with sound without a tap; then it plays without. */
function play(video) {
    video.play().catch(() => {
        video.muted = true;
        video.play().catch(() => { });
    });
}
/** A camera's live picture, with as little delay as the camera allows: Scrypted's WebRTC for a Scrypted camera (when the card provides `loadScrypted`), else Home Assistant's own player, else the camera's picture again and again. The camera's current still lies under the video, so the box is never black. It fills the box its host is given.
 *
 * `area` (percent of the picture) shows that part only; changing it glides. `sound` switches the sound without reconnecting. `active: false` stops everything and keeps the last picture. It streams only while on the page, active, on screen and the page is visible; it reconnects after 8 s without progress or a lost connection. It draws no controls and no texts: listen for `lu-live-state`. */
export class LuLive extends LuElement {
    constructor() {
        super();
        this._state = "idle";
        this._way = null;
        this._hasSound = false;
        this._reported = { state: "idle", way: null, hasSound: false, ratio: null };
        /** What the run (or the pending retry) is for; empty while stopped. */
        this._key = "";
        this._retries = new Retries();
        this._asked = 0;
        this._askedAt = 0;
        this._again = false;
        this._noScrypted = false;
        this._noStream = false;
        this._seen = false;
        this._away = false;
        this._placed = false;
        this._visibility = () => {
            clearTimeout(this._awayTimer);
            const run = this._run;
            if (document.hidden && run) {
                this._awayTimer = window.setTimeout(() => {
                    this._away = true;
                    this._sync();
                }, HIDDEN_MS);
                return;
            }
            this._away = document.hidden;
            if (!this._away && run) {
                // Nothing was watched while hidden, so it is not a stall.
                run.progressAt = performance.now();
                if (run.way === "pictures")
                    this._askPicture(run);
            }
            this._sync();
        };
        /** Once a second while something plays, and on the first frame: follow the picture and notice a stall. */
        this._tick = () => {
            const run = this._run;
            if (!run || document.hidden)
                return;
            if (run.way !== "pictures")
                this._look(run);
            if (performance.now() - run.progressAt > STALL_MS)
                this._fail();
        };
        this.entity = "";
        this.area = null;
        this.sound = false;
        this.active = true;
        this.label = "";
    }
    get state() {
        return this._state;
    }
    get way() {
        return this._way;
    }
    get hasSound() {
        return this._hasSound;
    }
    get ratio() {
        return this._picture ? this._picture.width / this._picture.height : null;
    }
    connectedCallback() {
        super.connectedCallback();
        this._noScrypted = this._noStream = false;
        this._away = document.hidden;
        document.addEventListener("visibilitychange", this._visibility);
        this._stopView = observeInView(this, (seen) => {
            this._seen = seen;
            this._sync();
        });
        this._resize = new ResizeObserver((entries) => {
            const rect = entries[entries.length - 1].contentRect;
            this._box = { width: rect.width, height: rect.height };
            this._place(false);
        });
        this._resize.observe(this);
    }
    disconnectedCallback() {
        document.removeEventListener("visibilitychange", this._visibility);
        this._stopView?.();
        this._resize?.disconnect();
        clearTimeout(this._awayTimer);
        this._seen = false;
        this._asking = undefined;
        this._halt();
        this._report();
        super.disconnectedCallback();
    }
    /** Starts, keeps or stops the picture to match what is asked for and whether anyone can see it. */
    _sync() {
        if (!this.hasUpdated)
            return;
        const camera = this.hass?.states?.[this.entity];
        const scrypted = !this._noScrypted && this.constructor.loadScrypted !== null;
        this._way = camera && camera.state !== "unavailable" ? pickWay(this.hass?.entities?.[this.entity]?.platform, camera.attributes, { scrypted, stream: !this._noStream }) : null;
        const wanted = this._way !== null && this.active && this.isConnected && this._seen && !this._away;
        const key = wanted ? `${this.entity} ${this._way} ${this._way === "scrypted" ? camera.attributes.device_id : ""}` : "";
        if (key !== this._key) {
            this._halt();
            this._key = key;
            if (key)
                this._start();
        }
        this._report();
    }
    _start() {
        const way = this._way;
        const run = { way, showing: false, progressAt: performance.now() };
        this._run = run;
        this._state = "connecting";
        this._hasSound = false;
        this._watch = window.setInterval(this._tick, 1000);
        if (way === "pictures")
            return this._askPicture(run);
        this._showStill(true);
        if (way === "scrypted")
            void this._openScrypted(run);
        else
            void this._openStream(run);
    }
    async _openScrypted(run) {
        const video = document.createElement("video");
        video.autoplay = video.playsInline = true;
        video.muted = !this.sound;
        video.addEventListener("loadeddata", this._tick);
        this.renderRoot.querySelector(".video").append(video);
        run.video = video;
        const deviceId = String(this.hass.states[this.entity].attributes.device_id);
        try {
            const { openScrypted } = await this.constructor.loadScrypted();
            if (this._run !== run)
                return;
            const view = openScrypted({
                hass: this.hass,
                deviceId,
                video,
                onLost: () => {
                    if (this._run === run)
                        this._fail();
                },
            });
            run.close = view.close;
            await view.ready;
        }
        catch (error) {
            if (this._run !== run)
                return;
            console.warn("lu-live: Scrypted could not start", error);
            this._fail();
        }
    }
    async _openStream(run) {
        const usable = await haveCameraStream(this.entity);
        if (this._run !== run)
            return;
        if (!usable) {
            this._noStream = true;
            return this._sync();
        }
        const stream = document.createElement("ha-camera-stream");
        stream.hass = this.hass;
        stream.stateObj = this.hass?.states?.[this.entity];
        stream.muted = !this.sound;
        stream.controls = false;
        stream.fitMode = "contain";
        // Its players announce their first frame.
        stream.addEventListener("load", this._tick);
        this.renderRoot.querySelector(".video").append(stream);
        run.stream = stream;
    }
    _look(run) {
        const media = run.stream ? findMedia(run.stream) : run.video;
        if (!media)
            return;
        if (media instanceof HTMLImageElement) {
            // Motion JPEG gives no sign of progress after its first frame: a loaded picture counts as playing.
            if (media.complete && media.naturalWidth)
                this._shown(run, media.naturalWidth, media.naturalHeight);
            return;
        }
        if (run.video !== media) {
            run.video = media;
            run.time = undefined;
            media.muted = !this.sound;
        }
        if (media.paused && media.readyState > 0)
            play(media);
        if (media.videoWidth && media.readyState >= 2 && media.currentTime !== run.time) {
            run.time = media.currentTime;
            this._shown(run, media.videoWidth, media.videoHeight, media);
        }
    }
    /** The picture moved on; the first time, it fades in. */
    _shown(run, width, height, video) {
        run.progressAt = performance.now();
        if (!run.showing) {
            run.showing = true;
            this._retries.connected();
            this._again = false;
            this._state = run.way === "pictures" ? "pictures" : "live";
            (run.stream ?? run.video)?.classList.add("shown");
        }
        this._size(width, height);
        this._hasSound = video ? hasAudio(video) : false;
        this._report();
    }
    _fail() {
        const run = this._run;
        if (!run)
            return;
        const wait = this._retries.failed(run.showing);
        this._close();
        if (run.way === "scrypted" && this._retries.gaveUp) {
            this._noScrypted = true;
            return this._sync();
        }
        this._state = "error";
        this._hasSound = false;
        this._again = true;
        this._retry = window.setTimeout(() => {
            this._start();
            this._report();
        }, wait);
        this._report();
    }
    /** Releases what the current attempt holds. */
    _close() {
        clearInterval(this._watch);
        clearTimeout(this._nextPicture);
        clearTimeout(this._retry);
        const run = this._run;
        this._run = undefined;
        if (!run)
            return;
        run.close?.();
        if (run.stream)
            run.stream.remove();
        else if (run.video) {
            run.video.srcObject = null;
            run.video.remove();
        }
    }
    _halt() {
        this._close();
        this._retries = new Retries();
        this._key = "";
        this._again = this._hasSound = false;
        this._state = "idle";
    }
    _report() {
        const last = this._reported;
        const ratio = this.ratio;
        if (last.state === this._state && last.way === this._way && last.hasSound === this._hasSound && last.ratio === ratio)
            return;
        this._reported = { state: this._state, way: this._way, hasSound: this._hasSound, ratio };
        this.requestUpdate();
        this.emit("lu-live-state", this._reported);
    }
    /** Puts the camera's current still (in the pictures way: the next picture) under the video, once it has arrived: until then, and when it cannot be had, the last one stays. `fresh` fetches it anew. */
    _showStill(fresh) {
        const path = this.hass?.states?.[this.entity]?.attributes.entity_picture;
        if (typeof path !== "string" || !path)
            return;
        const url = this.hass?.hassUrl?.(path) ?? path;
        const img = new Image();
        img.alt = "";
        img.onload = () => {
            if (this._asking === img)
                this._stillLoaded(img);
        };
        img.onerror = () => {
            if (this._asking === img && this._run?.way === "pictures")
                this._fail();
        };
        this._asking = img;
        img.src = fresh ? freshUrl(url, ++this._asked) : url;
    }
    _askPicture(run) {
        clearTimeout(this._nextPicture);
        if (this._run !== run || document.hidden)
            return;
        this._askedAt = performance.now();
        this._showStill(true);
    }
    _stillLoaded(img) {
        this.renderRoot.querySelector(".still").replaceChildren(img);
        const run = this._run;
        if (run?.way !== "pictures") {
            if (!run?.showing)
                this._size(img.naturalWidth, img.naturalHeight);
            return this._report();
        }
        this._shown(run, img.naturalWidth, img.naturalHeight);
        clearTimeout(this._nextPicture);
        this._nextPicture = window.setTimeout(() => this._askPicture(run), Math.max(0, PICTURE_MS - (performance.now() - this._askedAt)));
    }
    _size(width, height) {
        if (!width || !height || (this._picture?.width === width && this._picture.height === height))
            return;
        this._picture = { width, height };
        this._place(false);
    }
    /** The stage is laid out at the contained picture's size; an area moves and scales it by transform alone, so the video is never touched. */
    _place(glide) {
        const stage = this.renderRoot.querySelector(".stage");
        if (!stage)
            return;
        const box = this._box;
        const picture = this._picture;
        if (!box?.width || !box.height || !picture) {
            stage.removeAttribute("style");
            this._placed = false;
            return;
        }
        const base = placePicture(box, picture, null);
        const view = placePicture(box, picture, this.area);
        stage.classList.toggle("glide", glide && this._placed);
        stage.style.width = `${base.width}px`;
        stage.style.height = `${base.height}px`;
        stage.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.width / base.width})`;
        this._placed = true;
    }
    _applySound() {
        const run = this._run;
        if (run?.stream)
            run.stream.muted = !this.sound;
        if (!run?.video)
            return;
        run.video.muted = !this.sound;
        play(run.video);
    }
    updated(changed) {
        if (changed.has("entity") && changed.get("entity") !== undefined) {
            this._noScrypted = this._noStream = false;
            this._halt();
            this._picture = this._asking = undefined;
            this.renderRoot.querySelector(".still").replaceChildren();
            this._place(false);
        }
        if (changed.has("hass") || changed.has("entity") || changed.has("active")) {
            this._sync();
            const stream = this._run?.stream;
            if (stream && changed.has("hass")) {
                stream.hass = this.hass;
                stream.stateObj = this.hass?.states?.[this.entity];
            }
            // Stopped by the card: fetch the picture once more, so what stays is what was last seen.
            if (changed.get("active") === true && !this.active)
                this._showStill(true);
            else if (!this._asking)
                this._showStill(false);
        }
        // On the first render the new video already has the right setting.
        if (changed.get("sound") !== undefined)
            this._applySound();
        if (changed.has("area"))
            this._place(true);
    }
    render() {
        const reconnecting = this._again && (this._state === "connecting" || this._state === "error");
        return html `<div class="box" role="group" aria-label=${this.label || nothing}>
      <div class="stage"><div class="still"></div><div class="video"></div></div>
      ${reconnecting ? html `<span class="spinner" aria-hidden="true"></span>` : nothing}
      <span class="sr-only" role="status">${STATUS[this._state]}</span>
    </div>`;
    }
}
LuLive.luName = "live";
/** How a card loads the Scrypted part (`lucent-ha/live/scrypted`) as its own file; `null` leaves Scrypted out. */
LuLive.loadScrypted = null;
LuLive.properties = {
    hass: { attribute: false },
    entity: { type: String },
    area: { attribute: false },
    sound: { type: Boolean },
    active: { attribute: false },
    label: { type: String },
};
LuLive.styles = [
    BASE_CSS,
    css `
      :host { display: block; position: relative; width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: hidden; background: var(--lu-tile); }
      :host([hidden]) { display: none; }
      .box { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; }
      .stage { position: absolute; top: 0; left: 0; width: 100%; height: 100%; transform-origin: 0 0; }
      .stage.glide { transition: transform 380ms var(--lu-ease, cubic-bezier(0.33, 1, 0.68, 1)); }
      .still, .still > img, .video, .video > * { position: absolute; inset: 0; width: 100%; height: 100%; }
      .still > img, .video > video { object-fit: contain; }
      .video > * { display: block; --video-max-height: none; opacity: 0; transition: opacity var(--lu-motion-card, 180ms) var(--lu-ease, ease); }
      .video > .shown { opacity: 1; }
      .spinner { position: absolute; top: var(--lu-space-2, 8px); inset-inline-start: var(--lu-space-2, 8px); width: 22px; height: 22px; border: 2px solid color-mix(in srgb, var(--lu-ink) 30%, transparent); border-top-color: var(--lu-ink); border-radius: 50%; background: var(--lu-reading); animation: lu-live-spin 0.8s linear infinite; }
      @keyframes lu-live-spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) { .stage.glide, .video > * { transition: none; } .spinner { animation: none; } }
    `,
];
