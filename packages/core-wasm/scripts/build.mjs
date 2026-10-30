#!/usr/bin/env node
// =============================================================================
// Name:             build.mjs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Builds the WebAssembly engine: compiles
//                   crates/chromatarium-wasm for wasm32-unknown-unknown, then
//                   runs wasm-bindgen to generate ../pkg (the .wasm file plus
//                   its JavaScript glue and types), then shrinks the module
//                   with wasm-opt when Binaryen is installed (required in
//                   CI). Checks every tool first and explains how to fix
//                   anything missing.
// Requirements:     Node.js 22+, Rust (rust-toolchain.toml) with the
//                   wasm32-unknown-unknown target, wasm-bindgen CLI matching
//                   the crate's pinned version; Binaryen's wasm-opt (optional
//                   locally)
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
const profile = 'wasm-release';
const wasmFile = join(repoRoot, 'target', target, profile, 'chromatarium_wasm.wasm');
const bindgenOut = join(outDir, 'chromatarium_wasm_bg.wasm');
/**
 * wasm-opt settings. The features are the ones Rust's wasm32 target emits
 * by default and every supported browser runs; listing them stops wasm-opt
 * from rejecting the module or using anything newer.
 */
const WASM_OPT_ARGS = [
  '-Oz',
  '--enable-bulk-memory',
  '--enable-mutable-globals',
  '--enable-nontrapping-float-to-int',
  '--enable-sign-ext',
  '--enable-reference-types',
  '--enable-multivalue',
  '--strip-debug',
  '--strip-producers',
];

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
  run('cargo', ['build', '--profile', profile, '--locked', '--target', target, '-p', crateName], { stdio: 'inherit' });
  if (!existsSync(wasmFile)) {
    fail(`expected ${wasmFile} after the build, but it is missing`);
  }
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  console.log('build:wasm: generating JavaScript bindings...');
  run('wasm-bindgen', ['--target', 'web', '--out-dir', outDir, '--out-name', 'chromatarium_wasm', wasmFile], { stdio: 'inherit' });
}

/**
 * Shrinks the module with Binaryen's wasm-opt when it's installed. CI sets
 * CHROMATARIUM_REQUIRE_WASM_OPT=1 so a release build can't skip it.
 */
function optimize() {
  const version = run('wasm-opt', ['--version']);
  if (version === null) {
    if (process.env.CHROMATARIUM_REQUIRE_WASM_OPT === '1') {
      fail('wasm-opt is not installed', 'install Binaryen (https://github.com/WebAssembly/binaryen/releases) and put its bin folder on PATH');
    }
    console.warn('build:wasm: wasm-opt not found; skipping the size optimization (the module will be larger).');
    return;
  }
  console.log(`build:wasm: optimizing with ${version.trim()}...`);
  run('wasm-opt', [...WASM_OPT_ARGS, bindgenOut, '-o', bindgenOut], { stdio: 'inherit' });
}

/** Prints the generated module's raw and gzipped size. */
function report() {
  // Read once and measure the bytes, rather than checking the file and then
  // reading it (which could see two different files).
  const bytes = readFileSync(bindgenOut);
  const raw = bytes.length;
  const gzip = gzipSync(bytes, { level: 9 }).length;
  console.log(`build:wasm: done. ${(raw / 1024).toFixed(1)} KiB raw, ${(gzip / 1024).toFixed(1)} KiB gzipped -> ${outDir}`);
}

/** Entry point: calls functions only. */
function main() {
  const expected = lockedBindgenVersion();
  checkTools(expected);
  build();
  optimize();
  report();
}

main();
