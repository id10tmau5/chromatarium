#!/usr/bin/env node
// =============================================================================
// Name:             build.mjs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Builds the WebAssembly engine: compiles
//                   crates/chromatarium-wasm for wasm32-unknown-unknown, then
//                   runs wasm-bindgen to generate ../pkg (the .wasm file plus
//                   its JavaScript glue and types). Checks every tool first
//                   and explains how to fix anything missing.
// Requirements:     Node.js 22+, Rust (rust-toolchain.toml) with the
//                   wasm32-unknown-unknown target, wasm-bindgen CLI matching
//                   the crate's pinned version
// Associated Files: ../package.json, ../../../crates/chromatarium-wasm/Cargo.toml,
//                   ../../../Cargo.lock, ../../../.github/workflows/ci.yml
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

// ---- Paths ---------------------------------------------------------------------
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../..');
const outDir = resolve(here, '../pkg');
const crateName = 'chromatarium-wasm';
const target = 'wasm32-unknown-unknown';
const wasmFile = join(repoRoot, 'target', target, 'release', 'chromatarium_wasm.wasm');

/** Prints an error with a fix, then exits with status 1. */
function fail(message, fix) {
  console.error(`build:wasm: error: ${message}`);
  if (fix) {
    console.error(`  Fix: ${fix}`);
  }
  process.exit(1);
}

/** Runs a command, returning its stdout; never uses a shell (no injection). */
function run(command, args, options = {}) {
  try {
    return execFileSync(command, args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...options });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    fail(`'${command} ${args.join(' ')}' failed (exit ${String(error.status)})`);
  }
}

/** The wasm-bindgen version pinned in Cargo.lock (must match the CLI exactly). */
function lockedBindgenVersion() {
  const lock = readFileSync(join(repoRoot, 'Cargo.lock'), 'utf8');
  const match = /\[\[package\]\]\s*name = "wasm-bindgen"\s*version = "([^"]+)"/.exec(lock);
  if (!match) {
    fail('wasm-bindgen is not in Cargo.lock', 'run `cargo build -p chromatarium-wasm` once to update the lockfile');
  }
  return match[1];
}

/** Confirms the Rust target and wasm-bindgen CLI are installed. */
function checkTools(expectedBindgen) {
  const targets = run('rustup', ['target', 'list', '--installed']);
  if (targets === null) {
    fail('rustup is not installed', 'install Rust from https://rustup.rs');
  }
  if (!targets.split(/\r?\n/).includes(target)) {
    fail(`the ${target} target is not installed`, `rustup target add ${target}`);
  }
  const versionLine = run('wasm-bindgen', ['--version']);
  if (versionLine === null) {
    fail('the wasm-bindgen CLI is not installed', `cargo install --locked wasm-bindgen-cli --version ${expectedBindgen}`);
  }
  const found = versionLine.trim().split(/\s+/)[1];
  if (found !== expectedBindgen) {
    fail(
      `wasm-bindgen CLI is ${found}, but the crate uses ${expectedBindgen}; they must match exactly`,
      `cargo install --locked --force wasm-bindgen-cli --version ${expectedBindgen}`,
    );
  }
}

/** Compiles the crate and generates the JavaScript bindings. */
function build() {
  console.log(`build:wasm: compiling ${crateName} for ${target}...`);
  run('cargo', ['build', '--release', '--locked', '--target', target, '-p', crateName], { stdio: 'inherit' });
  if (!existsSync(wasmFile)) {
    fail(`expected ${wasmFile} after the build, but it is missing`);
  }
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  console.log('build:wasm: generating JavaScript bindings...');
  run('wasm-bindgen', ['--target', 'web', '--out-dir', outDir, '--out-name', 'chromatarium_wasm', wasmFile], { stdio: 'inherit' });
}

/** Prints the generated module's raw and gzipped size. */
function report() {
  // Read once and measure the bytes, rather than checking the file and then
  // reading it (which could see two different files).
  const bytes = readFileSync(join(outDir, 'chromatarium_wasm_bg.wasm'));
  const raw = bytes.length;
  const gzip = gzipSync(bytes, { level: 9 }).length;
  console.log(`build:wasm: done. ${(raw / 1024).toFixed(1)} KiB raw, ${(gzip / 1024).toFixed(1)} KiB gzipped -> ${outDir}`);
}

/** Entry point: calls functions only. */
function main() {
  const expected = lockedBindgenVersion();
  checkTools(expected);
  build();
  report();
}

main();
