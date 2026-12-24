import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '../..')
const workflowPath = join(here, 'ci.yml')
const securityWorkflowPath = join(here, 'security.yml')

function eventBlock(yaml, event) {
  const lines = yaml.split(/\r?\n/)
  const start = lines.findIndex((line) => new RegExp(`^\\s*${event}:\\s*$`).test(line))
  if (start < 0) return ''
  const indent = lines[start].match(/^(\s*)/)[1].length
  const body = []
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim() === '') {
      body.push(line)
      continue
    }
    const lineIndent = line.match(/^(\s*)/)[1].length
    if (lineIndent <= indent) break
    body.push(line)
  }
  return body.join('\n')
}

function jobBlock(yaml, job) {
  const lines = yaml.split(/\r?\n/)
  const start = lines.findIndex((line) => line === `  ${job}:`)
  assert.ok(start >= 0, `missing job ${job}`)
  const body = []
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim() === '') {
      body.push(line)
      continue
    }
    if (/^  [A-Za-z0-9-]+:\s*$/.test(line)) break
    body.push(line)
  }
  return body.join('\n')
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function listRepoTestMjsFiles() {
  const listed = execFileSync('git', ['ls-files', '-z', '--', '*.test.mjs'], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
  return listed.split('\0').filter(Boolean).sort()
}

function testMjsFromWorkflowContract(jobYaml) {
  const block = stepBlock(jobYaml, 'workflow contract')
  const match = block.match(/run:\s*node --test\s+(.+)/)
  assert.ok(match, 'workflow contract step must run node --test')
  return match[1].trim().split(/\s+/)
}

function testMjsFromApiSpecNpmScript() {
  const pkgPath = join(repoRoot, 'packages/api-spec/package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  const script = pkg.scripts?.test ?? ''
  const match = script.match(/node --test\s+(\S+)/)
  assert.ok(match, 'packages/api-spec package.json test script must run node --test')
  return [`packages/api-spec/${match[1]}`]
}

function wiredTestMjsInCi() {
  const ciYaml = readFileSync(workflowPath, 'utf8')
  const securityYaml = readFileSync(securityWorkflowPath, 'utf8')
  return new Set([
    ...testMjsFromWorkflowContract(jobBlock(ciYaml, 'test')),
    ...testMjsFromWorkflowContract(jobBlock(securityYaml, 'contracts')),
    ...testMjsFromApiSpecNpmScript(),
  ])
}

function stepBlock(jobYaml, stepName) {
  const lines = jobYaml.split(/\r?\n/)
  const nameRx = new RegExp(`^\\s+- name: ${escapeRegExp(stepName)}\\s*$`)
  const start = lines.findIndex((line) => nameRx.test(line))
  assert.ok(start >= 0, `missing step ${stepName}`)
  const indent = lines[start].match(/^(\s+)/)[1].length
  const body = []
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index]
    if (index > start && line.trim() !== '') {
      const lineIndent = line.match(/^(\s*)/)[1].length
      if (lineIndent <= indent && /^\s*-\s+name:/.test(line)) break
    }
    body.push(line)
  }
  return body.join('\n')
}

test('ci.yml runs on pushes to dev; pull_request targets dev and main', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const push = eventBlock(yaml, 'push')
  assert.match(push, /^\s*branches:\s*$/m)
  assert.match(push, /^\s*-\s*dev\s*$/m)
  assert.doesNotMatch(push, /^\s*-\s*main\s*$/m)
  const pullRequest = eventBlock(yaml, 'pull_request')
  assert.match(pullRequest, /^\s*-\s*dev\s*$/m)
  assert.match(pullRequest, /^\s*-\s*main\s*$/m)
  // Required status checks must see `test` on every PR, including docs-only.
  assert.doesNotMatch(pullRequest, /paths-ignore/)
})

test('android tv job runs every debug unit test', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  assert.match(yaml, /:android-tv:testDebugUnitTest/)
  assert.doesNotMatch(yaml, /--tests\b/)
  assert.doesNotMatch(yaml, /BrowsePlixTest/)
})

test('PR ci.yml runs full checks on Linux only; macOS is workflow_dispatch only', () => {
  assert.equal(existsSync(workflowPath), true, 'ci.yml must exist')
  const yaml = readFileSync(workflowPath, 'utf8')

  assert.match(yaml, /pull_request/)
  assert.match(yaml, /\bdev\b/)
  assert.match(yaml, /\bmain\b/)

  const linux = jobBlock(yaml, 'test')
  assert.match(linux, /runs-on:\s*ubuntu-latest/)
  assert.doesNotMatch(linux, /macos-latest/)
  assert.doesNotMatch(linux, /matrix:/)
  assert.doesNotMatch(linux, /matrix\.os/)
  assert.match(linux, /cargo test --workspace/)

  const macos = jobBlock(yaml, 'test-macos')
  assert.match(macos, /runs-on:\s*macos-latest/)
  assert.match(macos, /if:\s*github\.event_name == 'workflow_dispatch'/)
  assert.doesNotMatch(macos, /android-tv:testDebugUnitTest/)

  assert.match(yaml, /cancel-in-progress:\s*true/)
  assert.match(yaml, /workflow_dispatch/)
  assert.doesNotMatch(yaml, /paths-ignore/)

  assert.match(yaml, /actions\/checkout@/)
  assert.match(yaml, /dtolnay\/rust-toolchain@[0-9a-f]{40} # stable/)

  assert.match(yaml, /apps\/mobile/)
  assert.match(yaml, /apps\/desktop/)
  assert.match(yaml, /packages\/api-spec/)
  assert.match(yaml, /packages\/watch-providers/)
  assert.match(yaml, /npm test/)
  assert.match(yaml, /ci\.yml\.test\.mjs/)
  assert.match(yaml, /deploy-landing\.yml\.test\.mjs/)
  assert.match(yaml, /apps\/landing/)

  const windowsDesktop = jobBlock(yaml, 'test-windows-desktop-rust')
  assert.doesNotMatch(linux, /ffmpeg/i)
  assert.match(windowsDesktop, /ffmpeg/)
  assert.doesNotMatch(yaml, /tauri build/)
  assert.doesNotMatch(yaml, /\bsecrets\./)
})

test('every workflow uses: line is pinned to a 40-char commit SHA with a version comment', () => {
  const files = readdirSync(here).filter((name) => /\.ya?ml$/.test(name))
  assert.ok(files.length > 0, 'no workflow files found')
  for (const file of files) {
    const yaml = readFileSync(join(here, file), 'utf8')
    for (const line of yaml.split(/\r?\n/)) {
      const match = line.match(/^\s*(?:-\s*)?uses:\s*(\S+)(.*)$/)
      if (!match || match[1].startsWith('./')) continue
      assert.match(match[1], /@[0-9a-f]{40}$/, `${file}: unpinned action ${match[1]}`)
      assert.match(match[2], /^\s+#\s*\S+/, `${file}: missing version comment on ${match[1]}`)
    }
  }
})

test('test job path-filters cargo and Android TV steps and caches their builds', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const linux = jobBlock(yaml, 'test')
  assert.match(linux, /dorny\/paths-filter@[0-9a-f]{40} # v/)
  assert.match(linux, /Swatinem\/rust-cache@[0-9a-f]{40} # v/)
  assert.match(linux, /cache:\s*gradle/)
  assert.match(linux, /name: cargo test\s*\n\s*if:.*steps\.changes\.outputs\.rust == 'true'/)
  assert.match(linux, /name: android tv unit tests\s*\n\s*if:.*steps\.changes\.outputs\.android == 'true'/)
  assert.match(linux, /apps\/mobile\/modules\/plix-pinned-http\/android\/\*\*/)
  assert.match(linux, /apps\/landing\/\*\*/)
  assert.match(linux, /apps\/web-tv\/\*\*/)
  assert.match(linux, /packages\/plix-api\/\*\*/)
  assert.match(linux, /apps\/tizen\/\*\*/)
  assert.match(linux, /apps\/webos\/\*\*/)
  assert.match(
    linux,
    /name: npm test landing\s*\n\s*if:[\s\S]*?steps\.changes\.outputs\.landing == 'true'/,
  )
  assert.match(
    linux,
    /name: npm test web-tv\s*\n\s*if:[\s\S]*?steps\.changes\.outputs\.web_tv == 'true'/,
  )
  assert.match(
    linux,
    /name: npm test tizen wrapper\s*\n\s*if:[\s\S]*?steps\.changes\.outputs\.web_tv == 'true'/,
  )
  assert.match(
    linux,
    /name: npm test plix-api\s*\n\s*if:[\s\S]*?steps\.changes\.outputs\.web_tv == 'true'/,
  )
  assert.match(linux, /working-directory: packages\/plix-api[\s\S]*?npm run lint/m)
  assert.match(linux, /verify:legacy/)
  assert.match(linux, /name: npm test mobile\s*\n\s*if:.*steps\.scope\.outputs\.code == 'true'/)
})

test('mobile CI runs expo-doctor and expo install --check on every code run without path filters', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const linux = jobBlock(yaml, 'test')
  const unfilteredMobileIf =
    "if: env.RUN_RUST == 'true' || steps.scope.outputs.code == 'true'"
  const escapedIf = escapeRegExp(unfilteredMobileIf)
  for (const step of ['expo doctor mobile', 'expo install check mobile', 'npm ci mobile']) {
    const block = stepBlock(linux, step)
    assert.match(
      block,
      new RegExp(`^\\s+- name: ${escapeRegExp(step)}\\s*\\n\\s*${escapedIf}\\s*$`, 'm'),
    )
  }
  const doctorStep = stepBlock(linux, 'expo doctor mobile')
  assert.match(doctorStep, /working-directory: apps\/mobile/)
  assert.match(doctorStep, /run: npx expo-doctor/)
  const installCheckStep = stepBlock(linux, 'expo install check mobile')
  assert.match(installCheckStep, /working-directory: apps\/mobile/)
  assert.match(installCheckStep, /run: npx expo install --check/)
  assert.doesNotMatch(yaml, /EXPO_DOCTOR_SKIP_DEPENDENCY_VERSION_CHECK/)
})

test('test job detects docs-only PRs with git diff and skips heavy work', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const linux = jobBlock(yaml, 'test')
  assert.match(linux, /id:\s*scope/)
  assert.match(linux, /name:.*detect.*\n[\s\S]*?if:\s*github\.event_name == 'pull_request'/m)
  assert.match(linux, /git diff --name-only/)
  assert.match(linux, /code=true.*GITHUB_OUTPUT|GITHUB_OUTPUT[\s\S]*code=true/m)
  assert.match(linux, /code=false.*GITHUB_OUTPUT|GITHUB_OUTPUT[\s\S]*code=false/m)
  assert.match(linux, /docs\/\|third_party/)
  assert.match(linux, /changed=\$\(git diff --name-only/)
  assert.doesNotMatch(
    linux,
    /if:\s*git diff --name-only[\s\S]*?\|\s*grep -qvE/m,
  )
  assert.match(linux, /name: cargo test\s*\n\s*if:.*steps\.scope\.outputs\.code == 'true'/)
  for (const step of [
    'npm test desktop',
    'npm test api-spec',
    'npm test watch-providers',
    'android tv unit tests',
  ]) {
    assert.match(
      linux,
      new RegExp(`name: ${step}\\s*\\n[\\s\\S]*?if:.*steps\\.scope\\.outputs\\.code == 'true'`),
    )
  }
  assert.match(linux, /name: workflow contract\s*\n\s*run:/m)
  assert.doesNotMatch(linux, /name: workflow contract\s*\n\s*if:/)
  assert.match(linux, /scripts\/hooks\/rust-pre-commit-plan\.test\.mjs/)
})

test('desktop src-tauri runs fmt and clippy when its paths change', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const linux = jobBlock(yaml, 'test')
  assert.match(linux, /apps\/desktop\/src-tauri\/\*\*/)
  assert.match(
    linux,
    /name: desktop tauri fmt\s*\n\s*if:.*steps\.changes\.outputs\.desktop_tauri == 'true'/,
  )
  assert.match(
    linux,
    /name: desktop tauri clippy\s*\n\s*if:.*steps\.changes\.outputs\.desktop_tauri == 'true'/,
  )
})

test('workspace rust fmt, clippy, and cargo-deny run when rust paths change', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const linux = jobBlock(yaml, 'test')
  const rustIf = /steps\.changes\.outputs\.rust == 'true'/
  for (const step of ['workspace fmt', 'workspace clippy']) {
    assert.match(
      linux,
      new RegExp(`name: ${escapeRegExp(step)}\\s*\\n\\s*if:.*${rustIf.source}`),
    )
  }
  const denyWorkspace = stepBlock(linux, 'cargo deny workspace')
  assert.match(denyWorkspace, rustIf)
  assert.match(denyWorkspace, /manifest-path: Cargo\.toml/)
  const denyDesktop = stepBlock(linux, 'cargo deny desktop tauri')
  assert.match(denyDesktop, rustIf)
  assert.match(denyDesktop, /manifest-path: apps\/desktop\/src-tauri\/Cargo\.toml/)
  assert.match(denyWorkspace, /EmbarkStudios\/cargo-deny-action@[0-9a-f]{40} # v/)
  assert.match(denyDesktop, /EmbarkStudios\/cargo-deny-action@[0-9a-f]{40} # v/)
})

test('rust path filter includes shared lint config and desktop src-tauri', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const linux = jobBlock(yaml, 'test')
  for (const fragment of [
    'rustfmt.toml',
    'clippy.toml',
    'deny.toml',
    'apps/desktop/src-tauri/**',
  ]) {
    assert.match(linux, new RegExp(escapeRegExp(fragment)))
  }
})

test('test job installs rustfmt and clippy components', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const linux = jobBlock(yaml, 'test')
  assert.match(linux, /dtolnay\/rust-toolchain@[0-9a-f]{40} # stable[\s\S]*components: rustfmt, clippy/m)
})

test('every *.test.mjs file is wired into CI', () => {
  const wired = wiredTestMjsInCi()
  const onDisk = new Set(listRepoTestMjsFiles())

  const unwired = [...onDisk].filter((file) => !wired.has(file))
  assert.deepEqual(
    unwired,
    [],
    `unwired *.test.mjs (ci.yml or security.yml workflow contract, or packages/api-spec npm test): ${unwired.join(', ')}`,
  )

  const stale = [...wired].filter((file) => !onDisk.has(file))
  assert.deepEqual(
    stale,
    [],
    `CI references missing *.test.mjs files: ${stale.join(', ')}`,
  )
})

test('windows job lints desktop src-tauri for cfg(windows) modules', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const windows = jobBlock(yaml, 'test-windows-desktop-rust')
  assert.match(windows, /runs-on:\s*windows-latest/)
  assert.match(windows, /working-directory: apps\/desktop\/src-tauri/)
  assert.match(windows, /cargo fmt --check/)
  assert.match(windows, /cargo clippy --locked --all-targets -- -D warnings/)
})

test('promotion build-apps workflow is removed', () => {
  const buildAppsYml = join(here, 'build-apps.yml')
  const buildAppsTest = join(here, 'build-apps.yml.test.mjs')
  assert.equal(existsSync(buildAppsYml), false, 'build-apps.yml must be removed')
  assert.equal(existsSync(buildAppsTest), false, 'build-apps.yml.test.mjs must be removed')
  const ciYaml = readFileSync(workflowPath, 'utf8')
  const contract = stepBlock(jobBlock(ciYaml, 'test'), 'workflow contract')
  assert.doesNotMatch(contract, /build-apps/)
  const releaseDoc = readFileSync(join(repoRoot, 'docs/release.md'), 'utf8')
  assert.doesNotMatch(releaseDoc, /## Promotion builds/)
  assert.doesNotMatch(releaseDoc, /promo-/)
})
