// =============================================================================
// Name:             cli.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      End-to-end tests that run the real `chromatarium` binary:
//                   every command, exit codes, file export safety, stdin
//                   input and the settings workflow.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: ../src/main.rs, ../src/commands/*.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Integration tests for the `chromatarium` binary.

// Helpers here run outside #[test] functions, where clippy.toml's test
// allowances don't reach. A failing helper should stop the test loudly.
#![allow(clippy::expect_used, reason = "test helpers should fail loudly")]

use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Output, Stdio};

/// Runs the binary with arguments (and optional stdin), color forced off
/// so output is predictable.
fn run(args: &[&str], stdin: Option<&str>) -> Output {
    let mut child = Command::new(env!("CARGO_BIN_EXE_chromatarium"))
        .args(args)
        .env("NO_COLOR", "1")
        .env_remove("CHROMATARIUM_CONFIG")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("binary starts");
    if let Some(text) = stdin {
        child
            .stdin
            .take()
            .expect("stdin")
            .write_all(text.as_bytes())
            .expect("write stdin");
    }
    drop(child.stdin.take());
    child.wait_with_output().expect("binary finishes")
}

/// Stdout as text.
fn stdout(output: &Output) -> String {
    String::from_utf8_lossy(&output.stdout).into_owned()
}

/// Stderr as text.
fn stderr(output: &Output) -> String {
    String::from_utf8_lossy(&output.stderr).into_owned()
}

/// A fresh scratch folder for one test.
fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("chromatarium-cli-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("scratch dir");
    dir
}

#[test]
fn version_and_help() {
    let out = run(&["--version"], None);
    assert!(out.status.success());
    assert!(stdout(&out).starts_with("chromatarium 0.0.1"));
    let out = run(&["--help"], None);
    assert!(out.status.success());
    assert!(stdout(&out).contains("convert"));
}

#[test]
fn usage_errors_exit_2() {
    assert_eq!(run(&["frobnicate"], None).status.code(), Some(2));
    assert_eq!(
        run(&["convert"], None).status.code(),
        Some(2),
        "a color is required"
    );
    assert_eq!(
        run(&["swatch", "teal", "--width", "0"], None).status.code(),
        Some(2)
    );
}

#[test]
fn convert_text_report() {
    let out = run(&["convert", "#3A7F8C"], None);
    assert!(out.status.success(), "{}", stderr(&out));
    let text = stdout(&out);
    assert!(text.contains("rgb(58, 127, 140)"), "{text}");
    assert!(text.contains("OKLCH"), "{text}");
    assert!(!text.contains('\x1b'), "no escape codes with NO_COLOR");
}

#[test]
fn convert_json_is_valid_json() {
    let out = run(&["convert", "teal", "--format", "json"], None);
    assert!(out.status.success());
    let value: serde_json::Value = serde_json::from_str(&stdout(&out)).expect("valid JSON");
    assert_eq!(value["hex"], "#008080");
    assert_eq!(value["nearest_name"]["name"], "teal");

    let out = run(&["convert", "teal", "red", "--format", "json"], None);
    let value: serde_json::Value = serde_json::from_str(&stdout(&out)).expect("valid JSON");
    assert_eq!(value.as_array().map(Vec::len), Some(2));
}

#[test]
fn bad_colors_exit_1_and_list_every_problem() {
    let out = run(&["convert", "teal", "#12", "rebecapurple"], None);
    assert_eq!(out.status.code(), Some(1));
    let err = stderr(&out);
    assert!(
        err.contains("'#12'") && err.contains("rebeccapurple"),
        "{err}"
    );
    assert!(
        stdout(&out).is_empty(),
        "nothing printed when any input fails"
    );
}

#[test]
fn export_refuses_to_overwrite_without_force() {
    let dir = scratch("export");
    let file = dir.join("teal.md");
    let file_arg = file.to_string_lossy().into_owned();
    let out = run(
        &["convert", "teal", "--format", "md", "--output", &file_arg],
        None,
    );
    assert!(out.status.success(), "{}", stderr(&out));
    let written = std::fs::read_to_string(&file).expect("file written");
    assert!(written.starts_with("# Color report: teal"));
    assert!(!written.contains('\x1b'));

    let again = run(&["convert", "red", "--output", &file_arg], None);
    assert_eq!(again.status.code(), Some(1));
    assert!(stderr(&again).contains("--force"));
    let forced = run(&["convert", "red", "--output", &file_arg, "--force"], None);
    assert!(forced.status.success());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn reads_colors_from_stdin() {
    let out = run(&["name", "-"], Some("teal\n\n#FF0000\n"));
    assert!(out.status.success(), "{}", stderr(&out));
    let text = stdout(&out);
    assert_eq!(text.lines().count(), 2, "blank lines skipped: {text}");
    assert!(
        text.contains("teal (exact)") && text.contains("red (exact)"),
        "{text}"
    );
}

#[test]
fn mirror_commands() {
    let out = run(&["inverse", "#3A7F8C"], None);
    assert!(stdout(&out).contains("#C58073"), "{}", stdout(&out));
    let out = run(&["opposite", "#808080"], None);
    assert_eq!(
        stdout(&out),
        "#808080  →  #808080\n",
        "a grey is its own opposite"
    );
}

#[test]
fn random_is_repeatable_with_a_seed() {
    let a = run(&["random", "--seed", "42", "--count", "3"], None);
    let b = run(&["random", "--seed", "42", "--count", "3"], None);
    assert!(a.status.success());
    assert_eq!(stdout(&a), stdout(&b));
    assert!(stderr(&a).contains("--seed 42"));
    assert_eq!(stdout(&a).lines().count(), 3);
}

#[test]
fn config_workflow() {
    let dir = scratch("config");
    let file = dir.join("settings.json");
    let f = file.to_string_lossy().into_owned();

    // No file yet: defaults are reported.
    let out = run(&["config", "get", "ui.layout", "--file", &f], None);
    assert_eq!(stdout(&out).trim(), "observatory");

    // set creates a minimal file and validates.
    assert!(
        run(
            &["config", "set", "ui.layout", "studio", "--file", &f],
            None
        )
        .status
        .success()
    );
    assert_eq!(
        stdout(&run(&["config", "get", "ui.layout", "--file", &f], None)).trim(),
        "studio"
    );
    let text = std::fs::read_to_string(&file).expect("file");
    assert!(
        !text.contains("theme"),
        "only the changed setting is written: {text}"
    );

    // Invalid values and typos are rejected without touching the file.
    let bad = run(&["config", "set", "ui.layout", "neon", "--file", &f], None);
    assert_eq!(bad.status.code(), Some(1));
    let typo = run(&["config", "get", "ui.layot", "--file", &f], None);
    assert!(
        stderr(&typo).contains("did you mean 'ui.layout'"),
        "{}",
        stderr(&typo)
    );
    assert_eq!(std::fs::read_to_string(&file).expect("file"), text);

    // validate, unset, reset.
    assert!(
        run(&["config", "validate", "--file", &f], None)
            .status
            .success()
    );
    assert!(
        run(&["config", "unset", "ui.layout", "--file", &f], None)
            .status
            .success()
    );
    assert_eq!(
        run(&["config", "reset", "--file", &f], None).status.code(),
        Some(1),
        "needs --force"
    );
    assert!(
        run(&["config", "reset", "--force", "--file", &f], None)
            .status
            .success()
    );

    // A file with a forbidden key fails validation.
    std::fs::write(&file, r#"{"__proto__": {}}"#).expect("write");
    let out = run(&["config", "validate", "--file", &f], None);
    assert_eq!(out.status.code(), Some(1));
    assert!(stderr(&out).contains("__proto__"));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn config_schema_matches_committed_file() {
    let out = run(&["config", "schema"], None);
    assert!(out.status.success());
    let committed = include_str!("../../../config/chromatarium.schema.json").replace("\r\n", "\n");
    assert_eq!(stdout(&out), committed);
}
