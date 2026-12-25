import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const workflowPath = join(here, 'deploy-landing.yml')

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

test('deploy-landing.yml deploys on main only with landing path filters', () => {
  assert.equal(existsSync(workflowPath), true, 'deploy-landing.yml must exist')
  const yaml = readFileSync(workflowPath, 'utf8')

  const push = eventBlock(yaml, 'push')
  assert.match(push, /^\s*branches:\s*\[main\]\s*$/m)
  assert.match(push, /apps\/landing\/\*\*/)
  assert.match(push, /deploy-landing\.yml/)

  assert.doesNotMatch(yaml, /pull_request/)
  assert.match(yaml, /workflow_dispatch/)
  assert.match(yaml, /group:\s*deploy-landing/)
  assert.match(yaml, /cancel-in-progress:\s*true/)
})

test('deploy-landing.yml requires Vercel secrets before deploy', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const deploy = jobBlock(yaml, 'deploy')

  assert.match(deploy, /VERCEL_TOKEN/)
  assert.match(deploy, /VERCEL_ORG_ID/)
  assert.match(deploy, /VERCEL_PROJECT_ID/)
  assert.match(deploy, /::error::Missing GitHub Actions secrets/)
  assert.match(deploy, /secret:VERCEL_TOKEN/)
  assert.match(deploy, /secret:VERCEL_ORG_ID/)
  assert.match(deploy, /secret:VERCEL_PROJECT_ID/)
})

const PINNED_VERCEL_CLI = '69.10.0'

test('deploy-landing.yml uses Node 22 and prebuilt Vercel production deploy from repo root', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const deploy = jobBlock(yaml, 'deploy')
  const vercelPin = `vercel@${PINNED_VERCEL_CLI}`

  assert.match(deploy, /node-version:\s*22\b/)
  assert.doesNotMatch(yaml, /vercel@latest/)
  assert.match(
    deploy,
    new RegExp(
      `npx ${vercelPin.replaceAll('.', '\\.')} pull --yes --environment=production --token="\\$VERCEL_TOKEN"`,
    ),
  )
  assert.match(
    deploy,
    new RegExp(`npx ${vercelPin.replaceAll('.', '\\.')} build --prod --token="\\$VERCEL_TOKEN"`),
  )
  assert.match(
    deploy,
    new RegExp(
      `npx ${vercelPin.replaceAll('.', '\\.')} deploy --prebuilt --prod --yes --token="\\$VERCEL_TOKEN"`,
    ),
  )
  assert.doesNotMatch(deploy, /working-directory:\s*apps\/landing/)
})

test('deploy-landing.yml pins third-party actions', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  for (const line of yaml.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:-\s*)?uses:\s*(\S+)(.*)$/)
    if (!match || match[1].startsWith('./')) continue
    assert.match(match[1], /@[0-9a-f]{40}$/, `unpinned action ${match[1]}`)
    assert.match(match[2], /^\s+#\s*\S+/, `missing version comment on ${match[1]}`)
  }
})