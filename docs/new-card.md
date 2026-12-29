# A new Lovelace card from nothing

Four files, then `npm install`. Rename `my` / `my-card` to your card's name (the `my` prefix keeps your copy of the toolkit apart from every other card's).

`package.json`
```json
{
  "name": "my-card",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "lucent-card build src/main.ts dist/my-card.js",
    "dev": "lucent-card dev dev/harness.ts",
    "shots": "lucent-card shots dev/harness.ts --cdp ${CDP:-http://127.0.0.1:9222} --out shots",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": { "lit": "^3.2.1", "lucent-ha": "github:nphil/lucent-ha#v0.3.0" },
  "devDependencies": { "@mdi/js": "^7.4.47", "esbuild": "^0.25.0", "typescript": "^5.9.3" }
}
```

`tsconfig.json`
```json
{
  "compilerOptions": {
    "target": "ES2022", "module": "ESNext", "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"], "types": [], "strict": true,
    "noEmit": true, "skipLibCheck": true, "allowImportingTsExtensions": true
  },
  "include": ["src", "dev"]
}
```

`src/main.ts`
```ts
import { LitElement, css, html } from "lit";
import { live } from "lit/directives/live.js";
import { LuRoot, LuSetting, LuSwitch, Ops, defineElements } from "lucent-ha";

defineElements("my", [LuRoot, LuSetting, LuSwitch]); // only these reach the bundle

interface Hass {
  states: Record<string, { state: string; attributes: Record<string, unknown> }>;
  callService(domain: string, service: string, data: object, target?: object): Promise<unknown>;
}

export class MyCard extends LitElement {
  static properties = { hass: { attribute: false }, config: { state: true } };
  static styles = css`.card { padding: var(--lu-space-3); }`;
  declare hass: Hass | undefined;
  declare config: { entity: string } | undefined;
  private readonly ops = new Ops({ changed: () => this.requestUpdate() });

  setConfig(config: { entity: string }): void {
    if (!config?.entity) throw new Error("Set `entity` to a switch.");
    this.config = config;
  }

  getCardSize(): number { return 1; }
  willUpdate(): void { this.ops.settle(); }
  disconnectedCallback(): void { super.disconnectedCallback(); this.ops.dispose(); }

  private turn(entity: string, on: boolean): void {
    void this.ops.run("power", on ? "on" : "off",
      () => this.hass!.callService("switch", on ? "turn_on" : "turn_off", {}, { entity_id: entity }),
      () => this.hass?.states[entity]?.state);
  }

  render() {
    const id = this.config?.entity ?? "";
    const entity = this.hass?.states[id];
    const state = entity?.state ?? "unavailable";
    const name = String(entity?.attributes["friendly_name"] ?? id);
    return html`<ha-card><my-lu-root mode="card"><div class="card">
      <my-lu-setting heading=${name} detail=${state === "unavailable" ? "Unavailable" : ""} ?busy=${this.ops.pending("power")} error=${this.ops.error("power")}>
        <my-lu-switch label=${name} .checked=${live(this.ops.shown("power", state) === "on")} ?busy=${this.ops.pending("power")}
          ?disabled=${state === "unavailable"} @lu-change=${(e: CustomEvent<{ value: boolean }>) => this.turn(id, e.detail.value)}></my-lu-switch>
      </my-lu-setting>
    </div></my-lu-root></ha-card>`;
  }
}

if (!customElements.get("my-card")) customElements.define("my-card", MyCard);
const picker = window as Window & { customCards?: Array<Record<string, unknown>> };
(picker.customCards ??= []).push({ type: "my-card", name: "My card", description: "A switch." });
```

`dev/harness.ts`
```ts
import { mountHarness, type FakeHass } from "lucent-ha/harness";
import { MyCard } from "../src/main.ts";

const ENTITY = "switch.demo";

/** A switch that answers like the real one. */
function device(state: string) {
  return (hass: FakeHass): void => {
    hass.serviceDelay = 600;
    hass.onService = ({ service }) => hass.set(ENTITY, service === "turn_on" ? "on" : "off");
    hass.set(ENTITY, state, { friendly_name: "Status light" });
  };
}

mountHarness({
  scenarios: {
    off: device("off"),
    on: device("on"),
    unavailable: device("unavailable"),
    refused: (hass) => {
      device("off")(hass);
      hass.onService = () => { throw new Error("The device is not connected"); };
    },
  },
  create(hass) {
    const card = new MyCard();
    card.setConfig({ entity: ENTITY });
    card.hass = hass;
    return card;
  },
});
```

## Commands

- `npm run dev`: the card on http://127.0.0.1:8770/, rebuilt on every change. URL: `state`, `theme` (`flat-light`, `flat-dark`, `glass-light`, `glass-dark`), `width` (px or `full`), `text` (100 to 200), `chrome=0`; your own parameters reach `create(hass, params)`.
- `npm run shots`: needs a Chrome with `--remote-debugging-port` (set `CDP`). One picture per state x theme x width x text size in `shots/`, and a table of layout faults (scrolling sideways, text over or outside, text cut off, hit boxes under 40px); exit code 1 if any. Narrow it with `--states`, `--themes`, `--widths`, `--text`; `--eval '<js>'` runs before each picture (`window.__lu` has `card`, `hass`, `checks`).
- `npm run build`: the one file Home Assistant loads. `npm run build -- --check` fails if the committed file is out of date. `--also <path>` writes a copy (for example into an integration's `www/`).

## Rules for cards

- Lay out by **container queries** only, never the window's width.
- Sheets: `<my-lu-sheet engine="native" history="false">`. A card adds **no history entry** and **no window listener**.
- Work (timers, subscriptions, cameras) only while on screen: an `IntersectionObserver` on the card, stopped in `disconnectedCallback`.
- Colours only from `--lu-*` (they follow the Home Assistant theme).

## Which control

| For | Use |
|---|---|
| On / off, at once | `lu-switch` |
| One of a few words | `lu-choice` (`lu-segmented`: equal columns, a view or time range) |
| A number | `lu-slider` (rough), `lu-stepper` (exact) |
| An action | `lu-button` (`fill` for a full row) |
| Something hard to undo | `lu-hold-button` |
| A settings row around any of these | `lu-setting` (`stack` for sliders and choices) |
| Status or a filter | `lu-chip` |
| Loading, empty, error | `lu-state` ([content](api/content.md)) |
| A camera's live picture | `lu-live`, imported from `lucent-ha/live` ([live](api/live.md)) |

Every change to a device goes through one `Ops`, so nothing fails silently. Details: [controls](api/controls.md), [sheet](api/sheet.md).
