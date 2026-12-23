/** Home Assistant's theme application, replayed on <html> for the harness.
 *
 * What Home Assistant does (src/state/themes-mixin.ts + src/common/dom/apply_themes_on_element.ts):
 *   1. The page ships a stylesheet with every default variable (`html { --primary-color: ... }`)      -> installHaDefaults()
 *   2. A theme is applied as INLINE custom properties on <html>, in this order: the default dark
 *      variables (dark mode only), the theme's own variables, the theme's variables for the mode;
 *      together with Home Assistant's "derived" defaults, plus `--rgb-<name>` for every hex colour
 *      that has no `rgb-<name>` of its own. Variables of the previous theme that the new one does not
 *      set are removed.                                                                              -> applyTheme()
 *   3. <html> gets the theme's `primary-background-color` as its background.
 * The theme data is real: Neumorphism (flat) and Frosted Glass (glass) as served by this Home Assistant's
 * `frontend/get_themes` (src/harness/fixtures/themes.json); the defaults come from the frontend source
 * (src/harness/fixtures/ha-defaults.json, refreshed with dev/tools/vendor-ha-defaults.mjs). */
import defaults from "./fixtures/ha-defaults.json";
import fixture from "./fixtures/themes.json";
export const THEME_NAMES = ["flat-light", "flat-dark", "glass-light", "glass-dark"];
/** Home Assistant's `hass.themes.themes`: the raw theme objects by name. */
export const HA_THEMES = fixture.themes;
const EMULATED = fixture.emulated;
const DARK_VARIABLES = defaults.darkVars;
const DERIVED_VARIABLES = defaults.derivedVars;
export function isThemeName(value) {
    return THEME_NAMES.includes(value ?? "");
}
export function describeTheme(name) {
    const { label, theme, dark } = EMULATED[name];
    return { name, label, haTheme: theme, dark };
}
/** Step 1: Home Assistant's default variables as a page stylesheet (once). */
export function installHaDefaults() {
    if (document.getElementById("ha-default-theme"))
        return;
    const style = document.createElement("style");
    style.id = "ha-default-theme";
    style.textContent = defaults.lightCss;
    document.head.append(style);
}
/** Custom properties the previous theme set inline on <html>, so the next one can remove what it does not set. */
const setByTheme = new Set();
/** `#rgb` / `#rrggbb` / `#rrggbbaa` -> "r,g,b" like Home Assistant's hex2rgb (alpha ignored); undefined when it is not a hex colour. */
function hexToRgb(value) {
    const digits = value.slice(1);
    const full = digits.length <= 4 ? [...digits].map((digit) => digit + digit).join("") : digits;
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(full))
        return undefined;
    return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)).join(",");
}
/** Step 2: Home Assistant's `applyThemesOnElement` for <html> with a custom theme. */
function applyThemeVariables(root, themeName, dark) {
    const raw = HA_THEMES[themeName] ?? {};
    const { modes, ...base } = raw;
    const rules = dark ? { ...DARK_VARIABLES } : {};
    Object.assign(rules, base, modes?.[dark ? "dark" : "light"]);
    const combined = { ...DERIVED_VARIABLES, ...rules };
    const next = new Map();
    for (const [key, entry] of Object.entries(combined)) {
        const value = String(entry);
        next.set(`--${key}`, value);
        if (value.startsWith("#") && combined[`rgb-${key}`] === undefined) {
            const rgb = hexToRgb(value);
            if (rgb)
                next.set(`--rgb-${key}`, rgb);
        }
    }
    for (const name of setByTheme)
        if (!next.has(name))
            root.style.removeProperty(name);
    setByTheme.clear();
    for (const [name, value] of next) {
        root.style.setProperty(name, value);
        setByTheme.add(name);
    }
}
/** Switches the page to an emulated theme without a reload. Everything the toolkit reads (`--primary-color`, `--ha-card-*`, ...)
 * changes on <html>, so every `--lu-*` token follows. */
export function applyTheme(name) {
    const emulated = EMULATED[name];
    const root = document.documentElement;
    applyThemeVariables(root, emulated.theme, emulated.dark);
    if (emulated.wallpaper)
        root.style.setProperty("--lovelace-background", emulated.wallpaper);
    // Not Home Assistant's doing (it leaves this to the OS): pinned so native controls, scrollbars and dialogs match the theme in screenshots.
    root.style.colorScheme = emulated.dark ? "dark" : "light";
    root.style.backgroundColor = getComputedStyle(root).getPropertyValue("--primary-background-color");
    syncCardContext(emulated.cardHost);
    return describeTheme(name);
}
/** card-mod puts a `:host { --ha-card-background: ... }` block on every Lovelace card; the harness gives every `ha-card` stand-in the same variables. */
function syncCardContext(cardHost) {
    let style = document.getElementById("hx-card-context");
    if (!style) {
        style = document.createElement("style");
        style.id = "hx-card-context";
        document.head.append(style);
    }
    style.textContent = cardHost ? cardHost.replace(/^:host/, "ha-card") : "";
}
