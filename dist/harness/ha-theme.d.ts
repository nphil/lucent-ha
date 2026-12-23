export declare const THEME_NAMES: readonly ["flat-light", "flat-dark", "glass-light", "glass-dark"];
export type ThemeName = (typeof THEME_NAMES)[number];
type Variables = Record<string, string>;
type RawTheme = Record<string, unknown> & {
    modes?: Partial<Record<"light" | "dark", Variables>>;
};
/** Home Assistant's `hass.themes.themes`: the raw theme objects by name. */
export declare const HA_THEMES: Record<string, RawTheme>;
export declare function isThemeName(value: string | null | undefined): value is ThemeName;
export interface AppliedTheme {
    name: ThemeName;
    label: string;
    /** Home Assistant's theme name (what `hass.selectedTheme.theme` carries). */
    haTheme: string;
    dark: boolean;
}
export declare function describeTheme(name: ThemeName): AppliedTheme;
/** Step 1: Home Assistant's default variables as a page stylesheet (once). */
export declare function installHaDefaults(): void;
/** Switches the page to an emulated theme without a reload. Everything the toolkit reads (`--primary-color`, `--ha-card-*`, ...)
 * changes on <html>, so every `--lu-*` token follows. */
export declare function applyTheme(name: ThemeName): AppliedTheme;
export {};
