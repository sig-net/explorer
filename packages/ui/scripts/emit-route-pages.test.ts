import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'

const scriptPath = join(import.meta.dirname, 'emit-route-pages.ts')
const routeTreePath = join(import.meta.dirname, '..', 'src', 'routeTree.gen.ts')
const indexHtml = '<!doctype html><html><body>app</body></html>\n'

let scratch = ''
let distFolder = ''

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'emit-route-pages-'))
  distFolder = join(scratch, 'dist')
  mkdirSync(distFolder)
})

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true })
})

await test('emits_a_page_per_route', () => {
  writeFileSync(join(distFolder, 'index.html'), indexHtml)

  const run = emit(scriptPath)

  assert.equal(run.status, 0, run.stderr)
  assert.deepEqual(filesOf(distFolder), {
    '404.html': indexHtml,
    'index.html': indexHtml,
    'midnight.html': indexHtml,
    'midnight/contract-analyser.html': indexHtml,
    'midnight/explorer.html': indexHtml,
    'solana.html': indexHtml,
  })
})

await test('fails_without_index', () => {
  writeFileSync(join(distFolder, 'other.html'), indexHtml)
  const before = filesOf(distFolder)

  const run = emit(scriptPath)

  assert.equal(run.status, 1)
  assert.match(run.stderr, /index\.html is missing/)
  assert.deepEqual(filesOf(distFolder), before)
})

await test('refuses_a_parameter_route', () => {
  writeFileSync(join(distFolder, 'index.html'), indexHtml)
  const before = filesOf(distFolder)
  const copiedScriptPath = copyWithRouteTree(
    plantRoute(readFileSync(routeTreePath, 'utf8'), "  '/midnight/$address': typeof Planted\n"),
  )

  const run = emit(copiedScriptPath)

  assert.equal(run.status, 1)
  assert.match(run.stderr, /route \/midnight\/\$address holds a parameter/)
  assert.deepEqual(filesOf(distFolder), before)
})

await test('refuses_a_tree_without_routes', () => {
  writeFileSync(join(distFolder, 'index.html'), indexHtml)
  const before = filesOf(distFolder)
  const routeTree = readFileSync(routeTreePath, 'utf8')
  const renamed = routeTree.replace(
    'export interface FileRoutesByTo {',
    'export interface FileRoutesByPlanted {',
  )
  const emptied = routeTree.replace(
    /export interface FileRoutesByTo \{\n[^}]*\}/,
    "export interface FileRoutesByTo {\n  '/': typeof IndexRoute\n}",
  )
  assert.notEqual(emptied, routeTree, 'the route tree holds FileRoutesByTo')

  for (const [plantedTree, failure] of [
    [renamed, /holds no interface FileRoutesByTo/],
    [emptied, /holds no route besides \//],
  ] as const) {
    const run = emit(copyWithRouteTree(plantedTree))

    assert.equal(run.status, 1)
    assert.match(run.stderr, failure)
    assert.deepEqual(filesOf(distFolder), before)
  }
})

await test('follows_the_route_tree', () => {
  writeFileSync(join(distFolder, 'index.html'), indexHtml)
  const copiedScriptPath = copyWithRouteTree(
    plantRoute(readFileSync(routeTreePath, 'utf8'), "  '/planted/route': typeof Planted\n"),
  )

  const run = emit(copiedScriptPath)

  assert.equal(run.status, 0, run.stderr)
  assert.equal(filesOf(distFolder)['planted/route.html'], indexHtml)
})

function emit(script: string): { status: number | null; stderr: string } {
  const run = spawnSync(process.execPath, [script, distFolder], { encoding: 'utf8' })
  return { status: run.status, stderr: run.stderr }
}

// The script finds the route tree at ../src/routeTree.gen.ts from its own folder.
function copyWithRouteTree(routeTree: string): string {
  const copiedScriptPath = join(scratch, 'ui', 'scripts', 'emit-route-pages.ts')
  mkdirSync(join(scratch, 'ui', 'scripts'), { recursive: true })
  mkdirSync(join(scratch, 'ui', 'src'), { recursive: true })
  copyFileSync(scriptPath, copiedScriptPath)
  writeFileSync(join(scratch, 'ui', 'src', 'routeTree.gen.ts'), routeTree)
  return copiedScriptPath
}

function plantRoute(routeTree: string, line: string): string {
  const header = 'export interface FileRoutesByTo {\n'
  assert.ok(routeTree.includes(header), 'the route tree holds FileRoutesByTo')
  return routeTree.replace(header, header + line)
}

function filesOf(folder: string): Record<string, string> {
  const files: Record<string, string> = {}
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const path = join(entry.parentPath, entry.name)
      files[relative(folder, path)] = readFileSync(path, 'utf8')
    }
  }
  return files
}
