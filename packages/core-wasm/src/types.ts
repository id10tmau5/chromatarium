// =============================================================================
// Name:             types.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      TypeScript mirrors of every value the Rust engine sends
//                   across the WebAssembly boundary. Field names match the
//                   JSON exactly (the report keeps Rust's snake_case; the
//                   wrapper types use camelCase, as Rust renames them).
// Requirements:     TypeScript 6.0+
// Associated Files: engine.ts, guards.ts,
//                   ../../../crates/chromatarium-wasm/src/api.rs,
//                   ../../../crates/chromatarium-core/src/report.rs,
//                   ../../../crates/chromatarium-config/src/settings.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

// ---- Colors ----------------------------------------------------------------

/** An 8-bit sRGB color. */
export interface Srgb8 {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** OKLCH lightness (0–1), chroma (0+) and hue (degrees). */
export interface Oklch {
  readonly l: number;
  readonly c: number;
  readonly h: number;
}

/** How a color was written (mirrors Rust `InputKind`). */
export type InputKind =
  | 'Hex'
  | 'Rgb'
  | 'Hsl'
  | 'Oklch'
  | 'Oklab'
  | 'DisplayP3'
  | 'Srgb'
  | 'Ansi'
  | 'Escape'
  | 'Name';

/** A palette or named-color match and its distance (ΔE OK ×100). */
export interface Match {
  readonly color: Srgb8;
  readonly delta_e: number;
}

/** A terminal palette match. */
export interface AnsiMatch extends Match {
  readonly index: number;
}

/** A CSS named-color match. */
export interface NameMatch extends Match {
  readonly name: string;
}

/** Every copy-ready code for one color (mirrors Rust `ColorReport`). */
export interface ColorReport {
  readonly input: string;
  readonly input_kind: InputKind | null;
  readonly hex: string;
  readonly rgb: string;
  readonly hsl: string;
  readonly hsv: string;
  readonly oklch: string;
  readonly oklab: string;
  readonly cielab: string;
  readonly display_p3: string;
  readonly cmyk: string;
  readonly ansi256: AnsiMatch;
  readonly ansi16: AnsiMatch;
  readonly escape_truecolor: string;
  readonly escape_256: string;
  readonly nearest_name: NameMatch;
  readonly description: string;
  readonly in_srgb_gamut: boolean;
  readonly in_display_p3_gamut: boolean;
  readonly opposite_hex: string;
  readonly inverse_hex: string;
  readonly generator: string;
}

/** Everything the app shows for one color (mirrors Rust `ColorInfo`). */
export interface ColorInfo {
  readonly report: ColorReport;
  /** The displayable color as [r, g, b]. */
  readonly srgb8: readonly [number, number, number];
  /** OKLCH as requested (may be outside what screens can show). */
  readonly oklch: Oklch;
  /** OKLCH of the displayable color. */
  readonly displayOklch: Oklch;
  /** A CSS value that is always safe to paint with. */
  readonly css: string;
  readonly luminance: number;
  readonly contrastWhite: number;
  readonly contrastBlack: number;
}

/** WCAG level names (mirrors Rust `ContrastLevel`). */
export type ContrastLevel = 'Fail' | 'AaLarge' | 'Aa' | 'Aaa';

/** A contrast check result. */
export interface ContrastInfo {
  readonly ratio: number;
  readonly level: ContrastLevel;
}

/** Seeded random colors. */
export interface RandomColors {
  readonly seed: number;
  readonly colors: readonly string[];
}

/** Chameleon theme token names. */
export type ChameleonToken = 'bg' | 'surface' | 'surface2' | 'line' | 'fg' | 'muted' | 'accent' | 'accentFg';

/** A generated Chameleon theme. */
export interface ChameleonTheme {
  readonly tokens: Readonly<Record<ChameleonToken, string>>;
  readonly contrast: Readonly<Record<'fg' | 'muted' | 'accent' | 'accentFg', number>>;
}

/** One colored light for Light Lab (mirrors Rust `LightInput`). */
export interface LightInput {
  /** Any color text the engine accepts, for example `#FF0000` or `red`. */
  readonly color: string;
  /** Brightness from 0 (off) to 4; 1 is full. */
  readonly intensity: number;
}

/** The additive mix of lights (mirrors Rust `LightMixInfo`). */
export interface LightMixInfo {
  readonly info: ColorInfo;
  /** True when the lights add up to more than a screen can show. */
  readonly clipped: boolean;
}

/** Export file formats. */
export type ExportFormat = 'txt' | 'md' | 'json';

// ---- Settings (mirrors crates/chromatarium-config/src/settings.rs) -----------

export type Layout = 'observatory' | 'studio' | 'glass';
export type Theme = 'system' | 'light' | 'dark' | 'chameleon';
export type Language = 'en';
export type SystemToggle = 'system' | 'on' | 'off';
export type AutoToggle = 'auto' | 'on' | 'off';
export type HexCaseSetting = 'upper' | 'lower';
export type OutputFormat =
  | 'hex'
  | 'rgb'
  | 'hsl'
  | 'hsv'
  | 'oklch'
  | 'oklab'
  | 'cielab'
  | 'displayP3'
  | 'cmyk'
  | 'ansi256'
  | 'ansi16'
  | 'escape'
  | 'name';
export type TutorialTrack = 'basic' | 'advanced';

/** The complete, validated settings. */
export interface Settings {
  readonly $schema?: string;
  readonly schemaVersion: number;
  readonly ui: {
    readonly layout: Layout;
    readonly showLayoutSwitcher: boolean;
    readonly theme: Theme;
    readonly language: Language;
  };
  readonly motion: {
    readonly reduceMotion: SystemToggle;
    readonly skipAnimations: boolean;
    readonly lowPower: AutoToggle;
  };
  readonly output: {
    readonly hexCase: HexCaseSetting;
    readonly formats: readonly OutputFormat[];
    readonly defaultExport: ExportFormat;
  };
  readonly tutorial: {
    readonly enabled: boolean;
    readonly track: TutorialTrack;
    readonly lastSeenVersion: string;
  };
  readonly privacy: {
    readonly rememberSettings: boolean;
    readonly telemetry: boolean;
    readonly allowGoogleFonts: boolean;
  };
  readonly demo: {
    readonly seed: number;
    readonly layout: Layout;
    readonly colorCount: number;
  };
}
