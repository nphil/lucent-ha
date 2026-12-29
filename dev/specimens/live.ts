import { html } from "lit";
import type { HomeAssistant } from "../../src/ha/types.ts";
import type { LiveArea, LuLive } from "../../src/live/index.ts";
import type { Specimen } from "../specimen-types.ts";

/** Specimens of `lu-live` with a pretend camera (no camera, no network): a drawn yard as the still, and as video through a stand-in for Home Assistant's `<ha-camera-stream>`. */

const scene = (extra = "") =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="200" fill="#7fa6c9"/><rect y="200" width="640" height="160" fill="#557a46"/><rect x="435" y="72" width="154" height="216" fill="#8a5a3c"/><ellipse cx="147" cy="274" rx="62" ry="24" fill="#c9b27c"/>${extra}</svg>`)}`;
const MOVING = scene(`<circle cy="236" r="26" fill="#e8a13c"><animate attributeName="cx" values="230;390;230" dur="4s" repeatCount="indefinite"/></circle>`);

const HASS: HomeAssistant = {
  states: {
    "camera.yard": { state: "idle", attributes: { supported_features: 2, entity_picture: scene() } },
    "camera.pictures": { state: "idle", attributes: { supported_features: 0, entity_picture: MOVING } },
    "camera.lost": { state: "idle", attributes: { supported_features: 0, entity_picture: "data:image/png;base64,AAAA" } },
  },
};

/** What Home Assistant's player does, as far as `lu-live` looks: a `<video>` in its shadow root that plays. */
class PretendStream extends HTMLElement {
  private timer?: number;

  connectedCallback(): void {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const context = canvas.getContext("2d")!;
    const paint = (): void => {
      context.fillStyle = "#7fa6c9";
      context.fillRect(0, 0, 640, 200);
      context.fillStyle = "#557a46";
      context.fillRect(0, 200, 640, 160);
      context.fillStyle = "#8a5a3c";
      context.fillRect(435, 72, 154, 216);
      context.fillStyle = "#c9b27c";
      context.beginPath();
      context.ellipse(147, 274, 62, 24, 0, 0, 7);
      context.fill();
      context.fillStyle = "#e8a13c";
      context.beginPath();
      context.arc(310 + 90 * Math.sin(performance.now() / 900), 236, 26, 0, 7);
      context.fill();
    };
    paint();
    this.timer = window.setInterval(paint, 100);
    const video = document.createElement("video");
    video.muted = video.autoplay = video.playsInline = true;
    video.style.cssText = "display:block;width:100%;height:100%;object-fit:contain";
    video.srcObject = canvas.captureStream(10);
    (this.shadowRoot ?? this.attachShadow({ mode: "open" })).replaceChildren(video);
    void video.play().catch(() => {});
  }

  disconnectedCallback(): void {
    clearInterval(this.timer);
  }
}
if (!customElements.get("ha-camera-stream")) customElements.define("ha-camera-stream", PretendStream);

const BOWL: LiveArea = { left: 8, top: 60, width: 30, height: 30 };
const DOOR: LiveArea = { left: 68, top: 20, width: 24, height: 60 };
const frame = (ratio: string) => `aspect-ratio:${ratio};border-radius:var(--lu-radius-tile);overflow:hidden`;
const show = (event: Event, area: LiveArea | null) => {
  (event.target as HTMLElement).closest("[data-spec]")!.querySelector<LuLive>("spec-lu-live")!.area = area;
};

export const specimens: Specimen[] = [
  {
    id: "live-video",
    title: "Live camera: video, parts of the picture glide",
    group: "live",
    size: "wide",
    render: () => html`<div data-spec="live-video" style="display:grid;gap:var(--lu-space-2)">
      <div style=${frame("16 / 9")}><spec-lu-live .hass=${HASS} entity="camera.yard" label="Yard camera"></spec-lu-live></div>
      <div style="display:flex;gap:var(--lu-space-2);flex-wrap:wrap">
        <spec-lu-button label="Whole picture" @click=${(event: Event) => show(event, null)}></spec-lu-button>
        <spec-lu-button label="Bowl" @click=${(event: Event) => show(event, BOWL)}></spec-lu-button>
        <spec-lu-button label="Door" @click=${(event: Event) => show(event, DOOR)}></spec-lu-button>
      </div>
    </div>`,
  },
  {
    id: "live-shapes",
    title: "Live camera: one area in wide, square and tall boxes",
    group: "live",
    render: () => html`<div data-spec="live-shapes" style="display:grid;gap:var(--lu-space-2);grid-template-columns:2fr 1fr 1fr;align-items:start">
      <div style=${frame("16 / 9")}><spec-lu-live .hass=${HASS} entity="camera.yard" .area=${BOWL} label="Bowl, wide"></spec-lu-live></div>
      <div style=${frame("1 / 1")}><spec-lu-live .hass=${HASS} entity="camera.pictures" .area=${BOWL} label="Bowl, square"></spec-lu-live></div>
      <div style=${frame("3 / 4")}><spec-lu-live .hass=${HASS} entity="camera.pictures" .area=${DOOR} label="Door, tall"></spec-lu-live></div>
    </div>`,
  },
  {
    id: "live-states",
    title: "Live camera: pictures, stopped, and a lost camera",
    group: "live",
    render: () => html`<div data-spec="live-states" style="display:grid;gap:var(--lu-space-2);grid-template-columns:repeat(3,1fr)">
      <div style=${frame("4 / 3")}><spec-lu-live .hass=${HASS} entity="camera.pictures" label="Pictures"></spec-lu-live></div>
      <div style=${frame("4 / 3")}><spec-lu-live .hass=${HASS} entity="camera.yard" .active=${false} label="Stopped"></spec-lu-live></div>
      <div style=${frame("4 / 3")}><spec-lu-live .hass=${HASS} entity="camera.lost" label="Lost camera"></spec-lu-live></div>
    </div>`,
  },
];
