import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const BLOCKING_CLIENT_RX = /reqwest::blocking/;

/**
 * True when a Cargo.toml fragment enables reqwest's `blocking` feature.
 * @param {string} toml
 */
export function reqwestTomlEnablesBlocking(toml) {
  if (!/\breqwest\s*=/.test(toml)) return false;

  const reqwestBlock = extractReqwestAssignmentBlock(toml);
  if (!reqwestBlock) return false;

  const featuresSlice = extractFeaturesArrayContent(reqwestBlock);
  if (!featuresSlice) return false;

  return parseTomlFeatureNames(featuresSlice).includes('blocking');
}

function extractReqwestAssignmentBlock(toml) {
  const start = toml.search(/\breqwest\s*=/);
  if (start < 0) return '';

  let depth = 0;
  let inString = false;
  let escape = false;
  let body = '';

  for (let i = start; i < toml.length; i += 1) {
    const ch = toml[i];
    body += ch;

    if (inString) {
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === '\\') {
        escape = true;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') depth += 1;
    if (ch === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
    if (ch === '\n' && depth === 0 && body.length > 0) break;
  }

  return body;
}

function extractFeaturesArrayContent(reqwestBlock) {
  const match = reqwestBlock.match(/\bfeatures\s*=\s*\[([\s\S]*?)\]/);
  return match ? match[1] : null;
}

function parseTomlFeatureNames(featuresSlice) {
  const names = [];
  const rx = /"([^"]+)"/g;
  let m = rx.exec(featuresSlice);
  while (m) {
    names.push(m[1]);
    m = rx.exec(featuresSlice);
  }
  return names;
}

/**
 * @param {Map<string, string>} relativePathToSource
 * @returns {string[]}
 */
export function scanMediaServerSrcForBlockingClient(relativePathToSource) {
  const hits = [];
  for (const [relPath, source] of relativePathToSource) {
    if (BLOCKING_CLIENT_RX.test(source)) hits.push(relPath);
  }
  hits.sort();
  return hits;
}

function listRustSourcesUnderMediaServerSrc(repoRoot) {
  const root = join(repoRoot, 'crates/media-server/src');
  /** @type {Map<string, string>} */
  const files = new Map();

  function walk(dir) {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, name.name);
      if (name.isDirectory()) {
        walk(abs);
        continue;
      }
      if (!name.name.endsWith('.rs')) continue;
      const rel = relative(repoRoot, abs).split('\\').join('/');
      files.set(rel, readFileSync(abs, 'utf8'));
    }
  }

  walk(root);
  return files;
}

function listCrateCargoTomlFiles(repoRoot) {
  const cratesDir = join(repoRoot, 'crates');
  const paths = [];
  for (const name of readdirSync(cratesDir, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    paths.push(join(cratesDir, name.name, 'Cargo.toml'));
  }
  return paths.sort();
}

/**
 * @param {string} repoRoot
 * @returns {string[]}
 */
export function collectReqwestBlockingViolations(repoRoot) {
  const violations = [];

  for (const tomlPath of listCrateCargoTomlFiles(repoRoot)) {
    const rel = relative(repoRoot, tomlPath).split('\\').join('/');
    const content = readFileSync(tomlPath, 'utf8');
    if (reqwestTomlEnablesBlocking(content)) {
      violations.push(`${rel}: reqwest must not enable the "blocking" feature`);
    }
  }

  for (const relPath of scanMediaServerSrcForBlockingClient(
    listRustSourcesUnderMediaServerSrc(repoRoot),
  )) {
    violations.push(`${relPath}: must not use reqwest::blocking`);
  }

  return violations.sort();
}