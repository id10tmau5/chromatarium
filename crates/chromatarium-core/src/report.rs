// =============================================================================
// Name:             report.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      ColorReport: every code, name and fact about one color,
//                   plus its .txt and .md export formats. The CLI and the web
//                   app's output panel both render from this, so exports are
//                   identical everywhere. (JSON comes from the "serde" feature.)
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: format.rs, ansi.rs, names.rs, transform.rs, parse.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Color reports and their text and Markdown exports.

use crate::ansi::{self, AnsiMatch, Layer};
use crate::color::Color;
use crate::format::{self, HexCase};
use crate::names::{self, NameMatch};
use crate::parse::InputKind;
use crate::transform;

/// Everything Chromatarium knows about one color, as copy-ready strings.
#[derive(Clone, Debug, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct ColorReport {
    /// The input exactly as given (trimmed).
    pub input: String,
    /// What kind of input it was, when the report came from parsed text.
    pub input_kind: Option<InputKind>,
    /// Hex code, for example `#3A7F8C`.
    pub hex: String,
    /// `rgb(...)`.
    pub rgb: String,
    /// `hsl(...)`.
    pub hsl: String,
    /// `hsv(...)`.
    pub hsv: String,
    /// `oklch(...)`.
    pub oklch: String,
    /// `oklab(...)`.
    pub oklab: String,
    /// CIELAB as `lab(...)`.
    pub cielab: String,
    /// `color(display-p3 ...)`.
    pub display_p3: String,
    /// Approximate `cmyk(...)`.
    pub cmyk: String,
    /// Closest fixed 256-color terminal entry.
    pub ansi256: AnsiMatch,
    /// Closest basic 16-color terminal entry (xterm defaults).
    pub ansi16: AnsiMatch,
    /// Truecolor foreground escape, printable form (`\e[38;2;r;g;bm`).
    pub escape_truecolor: String,
    /// 256-color foreground escape, printable form (`\e[38;5;Nm`).
    pub escape_256: String,
    /// Nearest CSS named color.
    pub nearest_name: NameMatch,
    /// Generated descriptive name.
    pub description: String,
    /// Whether a standard screen can show the color exactly.
    pub in_srgb_gamut: bool,
    /// Whether a Display P3 screen can show the color exactly.
    pub in_display_p3_gamut: bool,
    /// Hex of the opposite color (hue flipped).
    pub opposite_hex: String,
    /// Hex of the inverse color (RGB flipped).
    pub inverse_hex: String,
    /// Chromatarium version that produced the report.
    pub generator: String,
}

impl ColorReport {
    /// Builds a report for `color`. `input` is shown as-is; pass the
    /// parsed [`InputKind`] when the color came from text.
    #[must_use]
    pub fn new(
        input: &str,
        input_kind: Option<InputKind>,
        color: Color,
        hex_case: HexCase,
    ) -> Self {
        let srgb8 = color.to_srgb8();
        Self {
            input: input.trim().to_owned(),
            input_kind,
            hex: format::hex(srgb8, hex_case),
            rgb: format::rgb(srgb8),
            hsl: format::hsl(color.to_hsl()),
            hsv: format::hsv(color.to_hsv()),
            oklch: format::oklch(color.to_oklch()),
            oklab: format::oklab(color.to_oklab()),
            cielab: format::cielab(color.to_cielab()),
            display_p3: format::display_p3(color.to_display_p3()),
            cmyk: format::cmyk(color.to_cmyk()),
            ansi256: ansi::nearest_ansi256(color),
            ansi16: ansi::nearest_ansi16(color),
            escape_truecolor: ansi::printable_escape(&ansi::truecolor_escape(
                srgb8,
                Layer::Foreground,
            )),
            escape_256: ansi::printable_escape(&ansi::ansi256_escape(
                ansi::nearest_ansi256(color).index,
                Layer::Foreground,
            )),
            nearest_name: names::nearest_css_name(color),
            description: names::describe(color),
            in_srgb_gamut: color.in_srgb_gamut(),
            in_display_p3_gamut: color.in_display_p3_gamut(),
            opposite_hex: format::hex(transform::opposite(color).to_srgb8(), hex_case),
            inverse_hex: format::hex(transform::inverse(color).to_srgb8(), hex_case),
            generator: format!("Chromatarium {}", crate::VERSION),
        }
    }

    /// The nearest-name value as shown to people: `teal (exact)` or
    /// `teal (ΔE 3.2)`.
    #[must_use]
    pub fn name_label(&self) -> String {
        if self.nearest_name.is_exact() {
            format!("{} (exact)", self.nearest_name.name)
        } else {
            format!(
                "{} (ΔE {})",
                self.nearest_name.name,
                format::number(self.nearest_name.delta_e, 1)
            )
        }
    }

    /// Reusable list of (label, value) rows shared by every text export.
    #[must_use]
    pub fn rows(&self) -> Vec<(&'static str, String)> {
        vec![
            ("Hex", self.hex.clone()),
            ("RGB", self.rgb.clone()),
            ("HSL", self.hsl.clone()),
            ("HSV", self.hsv.clone()),
            ("OKLCH", self.oklch.clone()),
            ("OKLab", self.oklab.clone()),
            ("CIELAB", self.cielab.clone()),
            ("Display P3", self.display_p3.clone()),
            ("CMYK (approx.)", self.cmyk.clone()),
            ("ANSI 256", ansi_label(&self.ansi256)),
            ("ANSI 16", ansi_label(&self.ansi16)),
            ("Escape (truecolor)", self.escape_truecolor.clone()),
            ("Escape (256)", self.escape_256.clone()),
            ("Nearest name", self.name_label()),
            ("Description", self.description.clone()),
            ("Opposite", self.opposite_hex.clone()),
            ("Inverse", self.inverse_hex.clone()),
        ]
    }

    /// Notes worth showing alongside the codes (gamut warnings).
    #[must_use]
    pub fn notes(&self) -> Vec<&'static str> {
        let mut notes = Vec::new();
        if !self.in_srgb_gamut {
            notes.push(
                "This color is outside what standard screens can show; the codes use the closest displayable color.",
            );
        }
        if !self.in_display_p3_gamut {
            notes.push("This color is also outside the Display P3 wide gamut.");
        }
        notes
    }

    /// Plain-text export (`.txt`): aligned label/value lines.
    #[must_use]
    pub fn to_text(&self) -> String {
        let rows = self.rows();
        let width = rows
            .iter()
            .map(|(label, _)| label.chars().count())
            .max()
            .unwrap_or(0);
        // Built as a list of lines and joined once: simple, and no
        // formatting call can fail part-way through.
        let mut lines = vec![
            format!("Chromatarium color report: {}", self.input),
            String::new(),
        ];
        lines.extend(
            rows.into_iter()
                .map(|(label, value)| format!("{label:<width$}  {value}")),
        );
        for note in self.notes() {
            lines.push(String::new());
            lines.push(format!("Note: {note}"));
        }
        lines.push(String::new());
        lines.push(format!("Generated by {}", self.generator));
        lines.join("\n") + "\n"
    }

    /// Markdown export (`.md`): a heading, a table and any notes.
    #[must_use]
    pub fn to_markdown(&self) -> String {
        let mut lines = vec![
            format!("# Color report: {}", escape_markdown(&self.input)),
            String::new(),
            format!("**{}**", escape_markdown(&self.description)),
            String::new(),
            "| Format | Value |".to_owned(),
            "|---|---|".to_owned(),
        ];
        // Backticks inside a code span would end it early, so swap them out.
        lines.extend(
            self.rows()
                .into_iter()
                .map(|(label, value)| format!("| {label} | `{}` |", value.replace('`', "'"))),
        );
        for note in self.notes() {
            lines.push(String::new());
            lines.push(format!("> {note}"));
        }
        lines.push(String::new());
        lines.push(format!("_Generated by {}_", self.generator));
        lines.join("\n") + "\n"
    }
}

/// `30 (#008787, ΔE 4.1)`.
fn ansi_label(m: &AnsiMatch) -> String {
    format!(
        "{} ({}, ΔE {})",
        m.index,
        m.color.hex_upper(),
        format::number(m.delta_e, 1)
    )
}

/// Escapes characters that would change Markdown formatting in user text
/// (the input string is user-controlled and must not inject markup).
fn escape_markdown(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        if matches!(
            c,
            '\\' | '`' | '*' | '_' | '[' | ']' | '<' | '>' | '#' | '|' | '!'
        ) {
            out.push('\\');
        }
        out.push(c);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::ColorReport;
    use crate::format::HexCase;
    use crate::parse::parse_color_detailed;

    fn report(input: &str) -> ColorReport {
        let parsed = parse_color_detailed(input).unwrap();
        ColorReport::new(input, Some(parsed.kind), parsed.color, HexCase::Upper)
    }

    #[test]
    fn teal_report_values() {
        let r = report("teal");
        assert_eq!(r.hex, "#008080");
        assert_eq!(r.rgb, "rgb(0, 128, 128)");
        assert_eq!(r.nearest_name.name, "teal");
        assert!(r.name_label().ends_with("(exact)"));
        assert!(r.in_srgb_gamut);
        assert_eq!(r.inverse_hex, "#FF7F7F");
        assert!(r.escape_256.starts_with("\\e[38;5;"));
    }

    #[test]
    fn text_and_markdown_exports() {
        let r = report("#3A7F8C");
        let text = r.to_text();
        assert!(text.contains("Hex") && text.contains("#3A7F8C") && text.contains("Generated by"));
        let md = r.to_markdown();
        assert!(md.starts_with("# Color report: \\#3A7F8C"));
        assert!(md.contains("| Hex | `#3A7F8C` |"));
    }

    #[test]
    fn markdown_escapes_user_input() {
        let r = report("  Rebecca Purple ");
        assert!(
            r.to_markdown()
                .starts_with("# Color report: Rebecca Purple")
        );
        let md = report("rgb(1 2 3)").to_markdown();
        assert!(md.contains("rgb(1 2 3)"));
    }

    #[test]
    fn wide_gamut_report_has_notes() {
        let r = report("color(display-p3 1 0 0)");
        assert!(!r.in_srgb_gamut);
        assert_eq!(r.notes().len(), 1);
        assert!(r.to_text().contains("Note:"));
    }
}
