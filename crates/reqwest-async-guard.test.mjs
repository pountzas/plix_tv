import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  collectReqwestBlockingViolations,
  reqwestTomlEnablesBlocking,
  scanMediaServerSrcForBlockingClient,
} from './reqwest-async-guard.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..');

test('reqwestTomlEnablesBlocking is false when blocking feature is absent', () => {
  const toml = readFileSync(join(repoRoot, 'crates/media-server/Cargo.toml'), 'utf8');
  assert.equal(reqwestTomlEnablesBlocking(toml), false);
});

test('reqwestTomlEnablesBlocking detects blocking in inline features array', () => {
  const toml =
    'reqwest = { version = "0.13", default-features = false, features = ["json", "blocking"] }\n';
  assert.equal(reqwestTomlEnablesBlocking(toml), true);
});

test('reqwestTomlEnablesBlocking detects blocking in multiline reqwest table', () => {
  const toml = `[dependencies]
reqwest = { version = "0.13", features = [
  "json",
  "blocking",
] }
`;
  assert.equal(reqwestTomlEnablesBlocking(toml), true);
});

test('reqwestTomlEnablesBlocking ignores files without reqwest', () => {
  assert.equal(reqwestTomlEnablesBlocking('[dependencies]\nserde = "1"\n'), false);
});

test('scanMediaServerSrcForBlockingClient reports reqwest::blocking paths', () => {
  const hits = scanMediaServerSrcForBlockingClient(
    new Map([['crates/media-server/src/foo.rs', 'let c = reqwest::blocking::Client::new();\n']]),
  );
  assert.deepEqual(hits, ['crates/media-server/src/foo.rs']);
});

test('scanMediaServerSrcForBlockingClient ignores async reqwest::Client', () => {
  const hits = scanMediaServerSrcForBlockingClient(
    new Map([['crates/media-server/src/foo.rs', "use reqwest::Client;\n"]]),
  );
  assert.deepEqual(hits, []);
});

test('collectReqwestBlockingViolations passes on current workspace crates', () => {
  const violations = collectReqwestBlockingViolations(repoRoot);
  assert.deepEqual(
    violations,
    [],
    violations.length ? `reqwest blocking violations:\n${violations.join('\n')}` : undefined,
  );
});