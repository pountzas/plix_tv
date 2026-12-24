import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  collectReqwestBlockingViolations,
  reqwestTomlEnablesBlocking,
  rustSourceUsesReqwestBlocking,
  scanMediaServerSrcForBlockingClient,
  stripRustLineComments,
  stripTomlHashComments,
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

test('reqwestTomlEnablesBlocking detects single-quoted blocking feature', () => {
  const toml = "reqwest = { version = \"0.13\", features = ['blocking'] }\n";
  assert.equal(reqwestTomlEnablesBlocking(toml), true);
});

test('reqwestTomlEnablesBlocking detects [dependencies.reqwest] table', () => {
  const toml = `[dependencies.reqwest]
version = "0.13"
features = ["json", "blocking"]
`;
  assert.equal(reqwestTomlEnablesBlocking(toml), true);
});

test('reqwestTomlEnablesBlocking detects target-specific reqwest dependency', () => {
  const toml = `[target.'cfg(unix)'.dependencies]
reqwest = { version = "0.13", features = ["blocking"] }
`;
  assert.equal(reqwestTomlEnablesBlocking(toml), true);
});

test('reqwestTomlEnablesBlocking detects dev-dependencies reqwest', () => {
  const toml = `[dev-dependencies]
reqwest = { version = "0.13", features = ["blocking"] }
`;
  assert.equal(reqwestTomlEnablesBlocking(toml), true);
});

test('reqwestTomlEnablesBlocking detects renamed package = "reqwest"', () => {
  const toml = `[dependencies]
http = { package = "reqwest", version = "0.13", features = ["blocking"] }
`;
  assert.equal(reqwestTomlEnablesBlocking(toml), true);
});

test('reqwestTomlEnablesBlocking detects dotted reqwest.features keys', () => {
  const toml = `[dependencies]
reqwest.version = "0.13"
reqwest.features = ["json", "blocking"]
`;
  assert.equal(reqwestTomlEnablesBlocking(toml), true);
});

test('reqwestTomlEnablesBlocking detects [features] pulling reqwest/blocking', () => {
  const toml = `[dependencies]
reqwest = { version = "0.13", optional = true }

[features]
network = ["reqwest/blocking"]
`;
  assert.equal(reqwestTomlEnablesBlocking(toml), true);
});

test('reqwestTomlEnablesBlocking ignores hash-commented blocking feature', () => {
  const toml = `[dependencies]
reqwest = { version = "0.13", features = ["json"] } # was: "blocking"
# reqwest = { version = "0.13", features = ["blocking"] }
`;
  assert.equal(reqwestTomlEnablesBlocking(toml), false);
});

test('reqwestTomlEnablesBlocking ignores brace inside hash comment before reqwest', () => {
  const toml = `# { features = ["blocking"] }
[dependencies]
reqwest = { version = "0.13", features = ["json"] }
`;
  assert.equal(reqwestTomlEnablesBlocking(toml), false);
});

test('stripTomlHashComments preserves quoted hash characters', () => {
  const input = 'key = "val#ue"\n# trailing\n';
  assert.equal(stripTomlHashComments(input), 'key = "val#ue"\n\n');
});

test('scanMediaServerSrcForBlockingClient reports reqwest::blocking paths', () => {
  const hits = scanMediaServerSrcForBlockingClient(
    new Map([['crates/media-server/src/foo.rs', 'let c = reqwest::blocking::Client::new();\n']]),
  );
  assert.deepEqual(hits, ['crates/media-server/src/foo.rs']);
});

test('scanMediaServerSrcForBlockingClient reports braced blocking import', () => {
  const hits = scanMediaServerSrcForBlockingClient(
    new Map([['crates/media-server/src/foo.rs', 'use reqwest::{blocking, Client};\n']]),
  );
  assert.deepEqual(hits, ['crates/media-server/src/foo.rs']);
});

test('scanMediaServerSrcForBlockingClient reports spaced path', () => {
  const hits = scanMediaServerSrcForBlockingClient(
    new Map([
      ['crates/media-server/src/foo.rs', 'fn f() { reqwest :: blocking::Client::new(); }\n'],
    ]),
  );
  assert.deepEqual(hits, ['crates/media-server/src/foo.rs']);
});

test('scanMediaServerSrcForBlockingClient ignores line comments mentioning blocking', () => {
  const hits = scanMediaServerSrcForBlockingClient(
    new Map([['crates/media-server/src/foo.rs', '// reqwest::blocking::Client\nuse reqwest::Client;\n']]),
  );
  assert.deepEqual(hits, []);
});

test('scanMediaServerSrcForBlockingClient ignores async reqwest::Client', () => {
  const hits = scanMediaServerSrcForBlockingClient(
    new Map([['crates/media-server/src/foo.rs', "use reqwest::Client;\n"]]),
  );
  assert.deepEqual(hits, []);
});

test('rustSourceUsesReqwestBlocking and stripRustLineComments are consistent', () => {
  const src = 'let x = 1; // reqwest::blocking\n';
  assert.equal(stripRustLineComments(src).includes('reqwest::blocking'), false);
  assert.equal(rustSourceUsesReqwestBlocking(src), false);
});

test('collectReqwestBlockingViolations passes on current workspace crates', () => {
  const violations = collectReqwestBlockingViolations(repoRoot);
  assert.deepEqual(
    violations,
    [],
    violations.length ? `reqwest blocking violations:\n${violations.join('\n')}` : undefined,
  );
});