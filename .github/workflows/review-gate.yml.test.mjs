// Contract test for review-gate.yml: a webhook POST that does not succeed must
// fail the job with a clear ::error:: message, and the secret must never be printed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync } from 'node:fs'
import { platform, tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const here = dirname(fileURLToPath(import.meta.url))
const yaml = readFileSync(join(here, 'review-gate.yml'), 'utf8')
const STUB_SECRET = 'stub-secret-value-not-real'

const GH_JSON_REVIEW =
  '{"author":{"login":"pountzas"},"isDraft":false,"state":"OPEN","baseRefName":"dev","headRefName":"feat/x","headRefOid":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","reviews":[],"statusCheckRollup":[{"__typename":"CheckRun","name":"test","status":"COMPLETED","conclusion":"SUCCESS"}]}'

const GH_JSON_WAIT_IN_PROGRESS =
  '{"author":{"login":"pountzas"},"isDraft":false,"state":"OPEN","baseRefName":"dev","headRefName":"feat/x","headRefOid":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","reviews":[],"statusCheckRollup":[{"__typename":"CheckRun","name":"test","status":"IN_PROGRESS","conclusion":null}]}'

function pathForBash(p) {
  return `/${p[0].toLowerCase()}${p.slice(2).replaceAll('\\', '/')}`
}

function testPath(extraBin) {
  if (platform() !== 'win32') {
    return extraBin + delimiter + process.env.PATH
  }
  const gitRoot = join(process.env.ProgramFiles, 'Git')
  return [extraBin, join(gitRoot, 'usr', 'bin'), join(gitRoot, 'bin')].join(delimiter)
}

function buildWindowsCurlExe(curlExe) {
  const buildPs1 = join(dirname(curlExe), 'build-curl.ps1')
  writeFileSync(
    buildPs1,
    [
      '$code = @"',
      'using System;',
      'using System.IO;',
      'public class CurlStub {',
      '  static void Emit(string body, string code, string outFile, string fmt) {',
      '    if (!string.IsNullOrEmpty(outFile)) File.WriteAllText(outFile, body);',
      '    else if (string.IsNullOrEmpty(fmt)) Console.Write(body);',
      '    if (!string.IsNullOrEmpty(fmt)) Console.Write(code);',
      '  }',
      '  public static int Main(string[] args) {',
      '    string outFile = null;',
      '    string fmt = null;',
      '    string prev = null;',
      '    foreach (var arg in args) {',
      '      if (prev == "-o") outFile = arg;',
      '      if (prev == "-w") fmt = arg;',
      '      prev = arg;',
      '    }',
      '    var scenario = Environment.GetEnvironmentVariable("SCENARIO") ?? "";',
      '    switch (scenario) {',
      '      case "ok": Emit("{\\"success\\":true,\\"runUuid\\":\\"stub\\"}", "200", outFile, fmt); return 0;',
      '      case "401": Emit("{\\"code\\":\\"error\\",\\"message\\":\\"Invalid API key\\"}", "401", outFile, fmt); return 0;',
      '      case "403": Emit("{\\"code\\":\\"error\\",\\"message\\":\\"Forbidden\\"}", "403", outFile, fmt); return 0;',
      '      case "500": Emit("internal error", "500", outFile, fmt); return 0;',
      '      case "netfail": Emit("", "000", outFile, fmt); return 7;',
      '      default: return 1;',
      '    }',
      '  }',
      '}',
      '"@',
      `Add-Type -TypeDefinition $code -OutputAssembly '${curlExe.replaceAll("'", "''")}'`,
      '',
    ].join('\n'),
  )
  const built = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', buildPs1],
    { encoding: 'utf8' },
  )
  assert.equal(built.status, 0, `curl.exe stub build failed: ${built.stderr || built.stdout}`)
}

function buildWindowsGhExe(ghExe, ghJson) {
  const escapedJson = ghJson.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  const buildPs1 = join(dirname(ghExe), 'build-gh.ps1')
  writeFileSync(
    buildPs1,
    [
      '$code = @"',
      'using System;',
      'public class GhStub {',
      '  public static int Main(string[] args) {',
      '    if (args.Length >= 2 && args[0] == "pr" && args[1] == "view") {',
      `      Console.Write("${escapedJson}");`,
      '      return 0;',
      '    }',
      '    return 1;',
      '  }',
      '}',
      '"@',
      `Add-Type -TypeDefinition $code -OutputAssembly '${ghExe.replaceAll("'", "''")}'`,
      '',
    ].join('\n'),
  )
  const built = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', buildPs1],
    { encoding: 'utf8' },
  )
  assert.equal(built.status, 0, `gh.exe stub build failed: ${built.stderr || built.stdout}`)
}

// Pull the single "run: |" block out of the workflow and strip its indentation.
function runScript() {
  const lines = yaml.split('\n')
  const start = lines.findIndex((l) => /^\s*run: \|\s*$/.test(l))
  assert.notEqual(start, -1, 'review-gate.yml must have a run: | block')
  const indent = lines[start].match(/^\s*/)[0].length + 2
  const body = []
  for (const line of lines.slice(start + 1)) {
    if (line.trim() !== '' && line.match(/^\s*/)[0].length < indent) break
    body.push(line.slice(indent))
  }
  return body.join('\n')
}

function ghBashStub(ghJson) {
  return [
    '#!/usr/bin/env bash',
    'if [ "$1" = "pr" ] && [ "$2" = "view" ]; then',
    `  echo '${ghJson}'`,
    '  exit 0',
    'fi',
    'exit 1',
    '',
  ].join('\n')
}

// Fake curl: honours -o and -w like the real one; --fail exits 22 on HTTP errors.
const CURL_STUB = [
  '#!/usr/bin/env bash',
  'out=""; fmt=""; prev=""; fail=0',
  'for a in "$@"; do',
  '  [ "$prev" = "-o" ] && out="$a"',
  '  [ "$prev" = "-w" ] && fmt="$a"',
  '  case "$a" in --fail|--fail-with-body|-f) fail=1 ;; esac',
  '  prev="$a"',
  'done',
  'emit() { if [ -n "$out" ]; then printf \'%s\' "$1" > "$out"; else printf \'%s\' "$1"; fi; [ -n "$fmt" ] && printf \'%s\' "$2"; }',
  'case "$SCENARIO" in',
  '  ok) emit \'{"success":true,"runUuid":"stub"}\' 200; exit 0 ;;',
  '  401) emit \'{"code":"error","message":"Invalid API key"}\' 401; [ "$fail" = 1 ] && exit 22; exit 0 ;;',
  '  403) emit \'{"code":"error","message":"Forbidden"}\' 403; [ "$fail" = 1 ] && exit 22; exit 0 ;;',
  '  500) emit \'internal error\' 500; [ "$fail" = 1 ] && exit 22; exit 0 ;;',
  '  netfail) emit \'\' 000; exit 7 ;;',
  'esac',
  '',
].join('\n')

function runGate(scenario, { ghJson = GH_JSON_REVIEW, verdict = 'REVIEW first', secret = STUB_SECRET } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'review-gate-test-'))
  try {
    mkdirSync(join(dir, 'bin'))
    writeFileSync(join(dir, 'bin', 'gh'), ghBashStub(ghJson))
    writeFileSync(join(dir, 'bin', 'curl'), CURL_STUB)
    if (platform() === 'win32') {
      writeFileSync(join(dir, 'bin', 'python3.cmd'), '@echo off\r\npy -3 %*\r\n')
      const pyWin = join(process.env.SystemRoot ?? 'C:\\Windows', 'py.exe')
      const pyBash = `/${pyWin[0].toLowerCase()}${pyWin.slice(2).replaceAll('\\', '/')}`
      writeFileSync(join(dir, 'bin', 'python3'), ['#!/usr/bin/env bash', `exec "${pyBash}" -3 "$@"`, ''].join('\n'))
      chmodSync(join(dir, 'bin', 'python3'), 0o755)
      buildWindowsGhExe(join(dir, 'bin', 'gh.exe'), ghJson)
      buildWindowsCurlExe(join(dir, 'bin', 'curl.exe'))
    }
    chmodSync(join(dir, 'bin', 'gh'), 0o755)
    chmodSync(join(dir, 'bin', 'curl'), 0o755)
    const binDir = join(dir, 'bin')
    const stepBody = runScript()
    const stepPreamble =
      platform() === 'win32'
        ? [
            'shopt -s expand_aliases',
            `export PATH="${pathForBash(binDir)}:$PATH"`,
            `alias curl='${pathForBash(join(binDir, 'curl.exe'))}'`,
            '',
          ].join('\n')
        : ''
    writeFileSync(join(dir, 'step.sh'), stepPreamble + stepBody)
    const bash =
      platform() === 'win32' && process.env.ProgramFiles
        ? join(process.env.ProgramFiles, 'Git', 'bin', 'bash.exe')
        : 'bash'
    const res = spawnSync(bash, ['--noprofile', '--norc', '-e', '-o', 'pipefail', join(dir, 'step.sh')], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: testPath(join(dir, 'bin')),
        MSYS2_PATH_TYPE: 'inherit',
        SCENARIO: scenario,
        REPO: 'pountzas/stub',
        EVENT_NAME: 'pull_request',
        EVENT_ACTION: 'synchronize',
        PR_NUMBER: '7',
        REVIEWER_WEBHOOK_SECRET: secret,
        WEBHOOK_URL: 'https://example.invalid/webhook',
        RUN_URL: 'https://example.invalid/run',
      },
    })
    const output = String(res.stdout) + String(res.stderr)
    assert.match(output, new RegExp(verdict), `expected gate verdict matching /${verdict}/`)
    assert.ok(!output.includes(STUB_SECRET), 'the webhook secret must never be printed')
    return { code: res.status, output }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('review gate passes when the Reviewer webhook accepts the POST (2xx)', () => {
  const { code } = runGate('ok')
  assert.equal(code, 0)
})

test('review gate fails loudly when the webhook returns 401 (secret mismatch)', () => {
  const { code, output } = runGate('401')
  assert.notEqual(code, 0, 'a 401 must fail the job')
  assert.match(output, /::error::.*HTTP 401/)
  assert.match(output, /::error::.*REVIEWER_WEBHOOK_SECRET/)
})

test('review gate fails loudly when the webhook returns 403 (secret mismatch)', () => {
  const { code, output } = runGate('403')
  assert.notEqual(code, 0, 'a 403 must fail the job')
  assert.match(output, /::error::.*HTTP 403/)
  assert.match(output, /::error::.*REVIEWER_WEBHOOK_SECRET/)
})

test('review gate fails loudly when the webhook returns 500', () => {
  const { code, output } = runGate('500')
  assert.notEqual(code, 0, 'a 5xx must fail the job')
  assert.match(output, /::error::.*HTTP 500/)
})

test('review gate fails loudly when the webhook cannot be reached', () => {
  const { code, output } = runGate('netfail')
  assert.notEqual(code, 0, 'a network error must fail the job')
  assert.match(output, /::error::.*Reviewer webhook/)
})

test('review gate fails loudly when REVIEWER_WEBHOOK_SECRET is not set at REVIEW', () => {
  const { code, output } = runGate('ok', { secret: '' })
  assert.notEqual(code, 0, 'a missing secret must fail the job instead of skipping silently')
  assert.match(output, /::error::REVIEWER_WEBHOOK_SECRET is not set/)
})

test('review gate waits without error when checks are pending and secret is unset', () => {
  const { code, output } = runGate('ok', {
    ghJson: GH_JSON_WAIT_IN_PROGRESS,
    verdict: 'WAIT test',
    secret: '',
  })
  assert.equal(code, 0, 'WAIT must not fail the job')
  assert.doesNotMatch(output, /::error::/)
})

test('review-gate.yml retries transient webhook POST failures', () => {
  assert.match(
    yaml,
    /--retry 2 --retry-delay 5 --retry-connrefused/,
    'curl must retry connection errors and transient 5xx without retrying 401/403',
  )
})
