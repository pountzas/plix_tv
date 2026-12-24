import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const BLOCKING_CLIENT_RX = /\breqwest\s*::\s*(?:blocking\b|\{[^}]*\bblocking\b)/;

/**
 * Remove `#` comments outside single- and double-quoted strings.
 * @param {string} toml
 */
export function stripTomlHashComments(toml) {
  let out = '';
  let inStr = null;
  let escape = false;

  for (let i = 0; i < toml.length; i += 1) {
    const ch = toml[i];

    if (inStr) {
      out += ch;
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === '\\' && inStr === '"') {
        escape = true;
        continue;
      }
      if (ch === inStr) inStr = null;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inStr = ch;
      out += ch;
      continue;
    }

    if (ch === '#') {
      while (i < toml.length && toml[i] !== '\n') i += 1;
      continue;
    }

    out += ch;
  }

  return out;
}

/**
 * Strip `//` line comments outside string literals.
 * @param {string} source
 */
export function stripRustLineComments(source) {
  return source
    .split('\n')
    .map((line) => stripRustLineComment(line))
    .join('\n');
}

function stripRustLineComment(line) {
  let inStr = null;
  let escape = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (inStr) {
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === '\\') {
        escape = true;
        continue;
      }
      if (ch === inStr) inStr = null;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inStr = ch;
      continue;
    }

    if (ch === '/' && line[i + 1] === '/') {
      return line.slice(0, i);
    }
  }

  return line;
}

/**
 * True when Rust source uses reqwest's blocking client (after comment strip).
 * @param {string} source
 */
export function rustSourceUsesReqwestBlocking(source) {
  return BLOCKING_CLIENT_RX.test(stripRustLineComments(source));
}

/**
 * True when a Cargo.toml fragment enables reqwest's `blocking` feature.
 * @param {string} toml
 */
export function reqwestTomlEnablesBlocking(toml) {
  const stripped = stripTomlHashComments(toml);
  if (featuresSectionEnablesReqwestBlocking(stripped)) return true;
  if (dottedReqwestFeaturesEnableBlocking(stripped)) return true;

  for (const block of enumerateReqwestDependencyBlocks(stripped)) {
    if (dependencyBlockEnablesBlocking(block)) return true;
  }

  return false;
}

function featuresSectionEnablesReqwestBlocking(stripped) {
  const match = stripped.match(/\n\[features\]([\s\S]*?)(?=\n\[|$)/);
  if (!match) return false;
  return /["']reqwest\/blocking["']/.test(match[1]);
}

function dottedReqwestFeaturesEnableBlocking(stripped) {
  const featuresSlice = matchFeatureArrayAfterKey(stripped, /\breqwest\.features\s*=\s*\[/);
  if (!featuresSlice) return false;
  return parseTomlFeatureNames(featuresSlice).includes('blocking');
}

function matchFeatureArrayAfterKey(text, keyRx) {
  const match = text.match(keyRx);
  if (!match) return null;
  const start = match.index + match[0].length;
  return extractBracketArrayContent(text, start - 1);
}

function enumerateReqwestDependencyBlocks(stripped) {
  /** @type {string[]} */
  const blocks = [];

  const tableRx =
    /(?:^|\n)\[(?:target\.[^\]]+\.)?(?:dev-)?dependencies\.reqwest\]\s*\n([\s\S]*?)(?=\n\[|$)/g;
  let tableMatch = tableRx.exec(stripped);
  while (tableMatch) {
    blocks.push(tableMatch[1]);
    tableMatch = tableRx.exec(stripped);
  }

  const inlineRx = /(?:^|\n)\s*(\w+)\s*=\s*\{/g;
  let inlineMatch = inlineRx.exec(stripped);
  while (inlineMatch) {
    const name = inlineMatch[1];
    const braceStart = stripped.indexOf('{', inlineMatch.index + inlineMatch[0].length - 1);
    const body = extractBraceBlock(stripped, braceStart);
    if (!body) {
      inlineMatch = inlineRx.exec(stripped);
      continue;
    }
    if (name === 'reqwest' || blockDeclaresReqwestPackage(body)) {
      blocks.push(body);
    }
    inlineMatch = inlineRx.exec(stripped);
  }

  const directReqwestRx = /(?:^|\n)\s*reqwest\s*=\s*\{/g;
  let directMatch = directReqwestRx.exec(stripped);
  while (directMatch) {
    const braceStart = stripped.indexOf('{', directMatch.index);
    const body = extractBraceBlock(stripped, braceStart);
    if (body) blocks.push(body);
    directMatch = directReqwestRx.exec(stripped);
  }

  return blocks;
}

function blockDeclaresReqwestPackage(block) {
  return /package\s*=\s*["']reqwest["']/.test(block);
}

function dependencyBlockEnablesBlocking(block) {
  const inlineFeatures = extractFeaturesArrayContent(block);
  if (inlineFeatures && parseTomlFeatureNames(inlineFeatures).includes('blocking')) {
    return true;
  }
  return false;
}

function extractBraceBlock(text, braceIndex) {
  if (text[braceIndex] !== '{') return '';

  let depth = 0;
  let inStr = null;
  let escape = false;
  let body = '';

  for (let i = braceIndex; i < text.length; i += 1) {
    const ch = text[i];
    body += ch;

    if (inStr) {
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === '\\' && inStr === '"') {
        escape = true;
        continue;
      }
      if (ch === inStr) inStr = null;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inStr = ch;
      continue;
    }

    if (ch === '{') depth += 1;
    if (ch === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }

  return depth === 0 ? body : '';
}

function extractBracketArrayContent(text, openBracketIndex) {
  if (text[openBracketIndex] !== '[') return null;

  let depth = 0;
  let inStr = null;
  let escape = false;
  const start = openBracketIndex;

  for (let i = openBracketIndex; i < text.length; i += 1) {
    const ch = text[i];

    if (inStr) {
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === '\\' && inStr === '"') {
        escape = true;
        continue;
      }
      if (ch === inStr) inStr = null;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inStr = ch;
      continue;
    }

    if (ch === '[') depth += 1;
    if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start + 1, i);
      }
    }
  }

  return null;
}

function extractFeaturesArrayContent(reqwestBlock) {
  const match = reqwestBlock.match(/\bfeatures\s*=\s*\[/);
  if (!match || match.index == null) return null;
  const openIndex = match.index + match[0].length - 1;
  return extractBracketArrayContent(reqwestBlock, openIndex);
}

function parseTomlFeatureNames(featuresSlice) {
  const names = [];
  const rx = /"([^"]+)"|'([^']+)'/g;
  let m = rx.exec(featuresSlice);
  while (m) {
    names.push(m[1] ?? m[2]);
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
    if (rustSourceUsesReqwestBlocking(source)) hits.push(relPath);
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