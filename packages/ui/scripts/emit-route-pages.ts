// Usage: node packages/ui/scripts/emit-route-pages.ts <dist folder>
// GitHub Pages answers /<route> with status 200 only when <route>.html backs it, and serves
// 404.html with status 404 for every other path, so each is a copy of index.html.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

function main(args: readonly string[]): void {
  if (args.length !== 1) {
    fail('usage: node emit-route-pages.ts <dist folder>')
  }
  const [distFolder] = args
  const indexPath = join(distFolder, 'index.html')
  // Every check runs before the first write, so a failure leaves the dist folder as it was.
  if (!existsSync(indexPath)) {
    fail(`${indexPath} is missing: build the app first`)
  }
  const routeTreePath = join(import.meta.dirname, '..', 'src', 'routeTree.gen.ts')
  const pages = ['404.html', ...routesOf(routeTreePath).map(pageOf)]
  for (const page of pages) {
    const pagePath = join(distFolder, page)
    mkdirSync(dirname(pagePath), { recursive: true })
    copyFileSync(indexPath, pagePath)
    console.log(`emitted ${pagePath}`)
  }
}

function routesOf(routeTreePath: string): string[] {
  const routeTree = readFileSync(routeTreePath, 'utf8')
  const body = /^export interface FileRoutesByTo \{\n([^}]*)\}/m.exec(routeTree)?.[1]
  if (body === undefined) {
    fail(`${routeTreePath} holds no interface FileRoutesByTo`)
  }
  const routes: string[] = []
  for (const line of body.split('\n')) {
    if (line.trim() === '') {
      continue
    }
    const route = /^\s*'([^']*)': typeof \w+$/.exec(line)?.[1]
    if (route === undefined) {
      fail(`FileRoutesByTo holds a line that is no route: ${line.trim()}`)
    }
    if (route === '/') {
      continue
    }
    if (route.includes('$')) {
      fail(`route ${route} holds a parameter, which no static page can back`)
    }
    if (!/^(\/[^/]+)+$/.test(route)) {
      fail(`route ${route} has no page name: it must be /segment, with no trailing slash`)
    }
    routes.push(route)
  }
  if (routes.length === 0) {
    fail(`FileRoutesByTo in ${routeTreePath} holds no route besides /`)
  }
  return routes
}

function pageOf(route: string): string {
  return `${route.slice(1)}.html`
}

function fail(message: string): never {
  console.error(`emit-route-pages: ${message}`)
  process.exit(1)
}

main(process.argv.slice(2))
