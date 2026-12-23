/** A card's whole test page: emulated Home Assistant themes and wallpaper, `ha-card` / `ha-icon` / `ha-svg-icon`
 * stand-ins, toasts, a scripted `hass` and the layout checks. A card's `dev/harness.ts` only describes its
 * scenarios and how to create itself; `lucent-card dev` and `lucent-card shots` do the rest.
 *
 * URL: `state` (scenario, default the first), `theme`, `width` (px or `full`), `text` (100..200, percent of the root
 * font size), `chrome=0` (no toolbar). The whole query is also handed to `create` as `params`. */
import { layoutChecks } from "./checks.js";
import { FakeHass } from "./fake-hass.js";
import { HaCard, HaIcon, HaSvgIcon } from "./ha-standins.js";
import { HA_THEMES, THEME_NAMES, applyTheme, installHaDefaults, isThemeName } from "./ha-theme.js";
const PAGE_CSS = `
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; min-height: 100vh; padding: 8px; box-sizing: border-box; color: var(--primary-text-color); font-family: var(--ha-font-family-body, Roboto, system-ui, sans-serif); background: var(--lovelace-background, var(--primary-background-color)); background-attachment: fixed; }
.lu-frame { margin: 0 auto; max-width: 100%; }
.lu-bar { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 0 0 8px; font: 12px/1.2 system-ui, sans-serif; }
.lu-bar label { display: inline-flex; align-items: center; gap: 4px; }
.lu-bar select { min-height: 40px; font: inherit; color: var(--primary-text-color); background: var(--card-background-color); border: 1px solid var(--divider-color); border-radius: 8px; }
.lu-toast { position: fixed; left: 50%; bottom: 16px; z-index: 10; translate: -50% 0; width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box; padding: 12px 16px; border-radius: 8px; background: var(--primary-text-color); color: var(--primary-background-color); font: 14px/1.4 system-ui, sans-serif; }
.lu-toast:empty { display: none; }
`;
function installToasts() {
    const toast = document.createElement("div");
    toast.className = "lu-toast";
    toast.setAttribute("role", "status");
    document.body.append(toast);
    let timer;
    document.addEventListener("hass-notification", (event) => {
        const { message, duration } = event.detail;
        toast.textContent = message;
        clearTimeout(timer);
        timer = setTimeout(() => { toast.textContent = ""; }, duration ?? 4000);
    });
}
function toolbar(fields) {
    const bar = document.createElement("div");
    bar.className = "lu-bar";
    for (const [label, key, values, current] of fields) {
        const wrap = document.createElement("label");
        const select = document.createElement("select");
        for (const value of values.includes(current) ? values : [...values, current])
            select.add(new Option(value, value, false, value === current));
        select.addEventListener("change", () => {
            const next = new URLSearchParams(location.search);
            next.set(key, select.value);
            location.search = next.toString();
        });
        wrap.append(label, select);
        bar.append(wrap);
    }
    return bar;
}
export function mountHarness(options) {
    const errors = [];
    window.addEventListener("error", (event) => {
        if (!event.message.startsWith("ResizeObserver loop"))
            errors.push(`error: ${event.message}`);
    });
    window.addEventListener("unhandledrejection", (event) => errors.push(`unhandled rejection: ${String(event.reason)}`));
    for (const [tag, element] of [["ha-svg-icon", HaSvgIcon], ["ha-icon", HaIcon], ["ha-card", HaCard]]) {
        if (!customElements.get(tag))
            customElements.define(tag, element);
    }
    const params = new URLSearchParams(location.search);
    const names = Object.keys(options.scenarios);
    const asked = params.get("state");
    const state = asked !== null && names.includes(asked) ? asked : (names[0] ?? "");
    if (asked !== null && asked !== state)
        errors.push(`error: no scenario "${asked}" (known: ${names.join(", ")})`);
    const theme = isThemeName(params.get("theme")) ? params.get("theme") : "flat-light";
    const width = params.get("width") ?? "390";
    const text = Math.min(200, Math.max(100, Number(params.get("text")) || 100));
    installHaDefaults();
    const applied = applyTheme(theme);
    document.documentElement.style.fontSize = `${text}%`;
    const style = document.createElement("style");
    style.textContent = PAGE_CSS;
    document.head.append(style);
    installToasts();
    if (params.get("chrome") !== "0") {
        document.body.append(toolbar([
            ["State", "state", names, state],
            ["Theme", "theme", THEME_NAMES, theme],
            ["Width", "width", ["320", "390", "560", "768", "1024", "full"], width],
            ["Text", "text", ["100", "150", "200"], String(text)],
        ]));
    }
    const frame = document.createElement("div");
    frame.className = "lu-frame";
    frame.style.width = width === "full" ? "100%" : `${Number(width) || 390}px`;
    document.body.append(frame);
    const hass = new FakeHass();
    hass.themes = { darkMode: applied.dark, theme: applied.haTheme, themes: HA_THEMES };
    options.scenarios[state]?.(hass);
    const card = options.create(hass, params);
    // Never leave the card holding the FakeHass itself: it must see old and new `hass` as two objects.
    card.hass = hass.view();
    frame.append(card);
    hass.subscribe((view) => { card.hass = view; });
    const checks = () => {
        const result = layoutChecks(card);
        return { ...result, failures: [...errors, ...result.failures] };
    };
    Object.assign(window, { __lu: { card, hass, checks, scenarios: names } });
    const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    void (async () => {
        await document.fonts.ready;
        await card.updateComplete;
        await frames();
        Object.assign(window, { __luReady: true });
    })();
    return { hass, card };
}
