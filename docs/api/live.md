# Live camera (`lucent-ha/live`)

`lu-live` shows a camera's live picture with as little delay as the camera allows. It fills its box and draws no controls and no texts. It is not in the main entry or `defineLucent`, so a card without a camera pays nothing for it.

```ts
import { defineElements } from "lucent-ha";
import { LuLive } from "lucent-ha/live";

defineElements("my", [LuLive]); // <my-lu-live>
```

```ts
html`<div style="aspect-ratio: 16 / 9">
  <my-lu-live .hass=${this.hass} entity="camera.yard" label="Yard"></my-lu-live>
</div>`;
```

Like every element it takes its colours and sizes from a toolkit root around it. The host is `width: 100%; height: 100%`: its parent sets the size, and a `border-radius` on it rounds the picture.

## Properties

| Property | Value | Default | |
|---|---|---|---|
| `hass` | `HomeAssistant` | | needed |
| `entity` | string | `""` | camera entity id |
| `area` | `{ left, top, width, height }` in % of the picture, or `null` | `null` | show that part: all of it visible, filling the box, never past the picture's edges. Changing it glides (380 ms, not with reduced motion) |
| `sound` | boolean | `false` | switching it does not reconnect. A browser may refuse sound without a tap, and then plays muted |
| `active` | boolean | `true` | `false` stops everything and keeps the last picture. Set it as a property (`.active=`) |
| `label` | string | `""` | names the picture for screen readers |

Read-only: `state` (`"idle"`, `"connecting"`, `"live"`, `"pictures"`, `"error"`), `way` (`"scrypted"`, `"stream"`, `"pictures"` or `null`), `hasSound`, `ratio` (width / height, or `null`).

Event `lu-live-state` (bubbles, composed): `detail` is `{ state, way, hasSound, ratio }`, sent whenever one of them changes.

## How it gets the picture

1. **Scrypted's WebRTC** (least delay): the entity belongs to the Scrypted integration, it has a `device_id` attribute, and the card set `LuLive.loadScrypted`. After three failures in a row the camera goes on to the next way.
2. **Home Assistant's own stream** (`<ha-camera-stream>`): the camera says it streams.
3. **Pictures**: the camera's still again and again, at most one a second, the next only after the last has arrived. A picture that cannot be fetched leaves the last one on show.

The camera's current still lies under the video, which fades in on its first frame. It streams only while it is on the page, `active`, on screen and the page is visible (a hidden page stops after 60 s). After 8 s without progress, a lost connection or an error it tries again after 1, 2, 4 ... 30 s, with a small spinner. Removing the element releases everything.

## The Scrypted part

`@scrypted/client` is large, so the Scrypted part is a second file that the card loads when it first opens a camera. In the card:

```sh
npm install @scrypted/client@1.3.26
```

`src/scrypted.ts`:

```ts
export * from "lucent-ha/live/scrypted";
```

`package.json`:

```json
"build": "lucent-card build src/main.ts dist/my-card.js && lucent-card build src/scrypted.ts dist/my-card-scrypted.js"
```

`src/main.ts` (the address is made at run time, so esbuild does not put the file into the card):

```ts
import { LuLive } from "lucent-ha/live";

const VERSION = "1.0.0"; // the card's own, so a new release is not served from the browser's cache
LuLive.loadScrypted = () => import(new URL(`./my-card-scrypted.js?v=${VERSION}`, import.meta.url).href);
```

Ship both files in the same folder. `lucent-card build` and `dev` bundle `@scrypted/client` for a browser without extra flags.

It needs the Home Assistant Scrypted integration in a version that serves `/api/scrypted_session`; with an older one the camera falls back to Home Assistant's stream after three tries. Viewing only (no talkback).

## Limits

- Motion JPEG (one of Home Assistant's players) gives no sign of progress after its first frame, so a frozen one is not noticed.
- If the page has no global `Buffer`, the Scrypted part adds a small one: `@scrypted/client` needs it.
