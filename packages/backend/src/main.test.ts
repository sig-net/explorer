import { type ChildProcess, spawn } from 'node:child_process'
import { createServer as createHttpServer, type Server } from 'node:http'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

import { MidnightNetwork } from '@sig-net/midnight'
import { sql } from 'kysely'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { migrateNetworkSchema, wipeNetworkSchema } from './db/migrate.ts'
import { createTestDatabase, type TestDatabase } from './db/testing.ts'
import { runIngestCycle } from './ingest/ingest-cycle.ts'
import { at, SETTINGS, tronChainOf, tronNotification } from './ingest/testing.ts'

const MAIN = fileURLToPath(new URL('./main.ts', import.meta.url))
const TEST_TIMEOUT_MS = 60_000

let database: TestDatabase
let children: ChildProcess[]
const servers: Server[] = []

beforeAll(async () => {
  database = await createTestDatabase()
  children = []
})

afterEach(async () => {
  for (const child of children) {
    child.kill('SIGKILL')
  }
  for (const server of servers.splice(0)) {
    await new Promise((resolve) => server.close(resolve))
  }
})

afterAll(async () => {
  await database.drop()
})

interface RunningMain {
  readonly child: ChildProcess
  /** What the child has written to stdout. */
  stdout(): string
  /** What the child has written to stderr. */
  stderr(): string
  /** The exit code, or the signal that ended the child. */
  readonly exit: Promise<number | NodeJS.Signals | null>
}

/** Starts the backend configured for `undeployed` on `port`, with the rest of `env` and `args`. */
function runMain(
  port: number,
  env: Readonly<Record<string, string>>,
  args: readonly string[] = [],
): RunningMain {
  const child = spawn(process.execPath, [MAIN, ...args], {
    env: {
      PATH: process.env['PATH'],
      EXPLORER_HOST: '127.0.0.1',
      EXPLORER_PORT: String(port),
      EXPLORER_CORS_ORIGINS: '*',
      EXPLORER_MIDNIGHT_NETWORKS: 'undeployed',
      EXPLORER_MIDNIGHT_UNDEPLOYED_SIGNER_CONTRACT_ADDRESS: 'a0'.repeat(32),
      EXPLORER_MIDNIGHT_UNDEPLOYED_RESPONDER_CONTRACT_ADDRESS: 'b0'.repeat(32),
      EXPLORER_MIDNIGHT_UNDEPLOYED_START_BLOCK: '0',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  children.push(child)
  let stdout = ''
  child.stdout?.setEncoding('utf8')
  child.stdout?.on('data', (chunk: string) => {
    stdout += chunk
  })
  let stderr = ''
  child.stderr?.setEncoding('utf8')
  child.stderr?.on('data', (chunk: string) => {
    stderr += chunk
  })
  const exit = new Promise<number | NodeJS.Signals | null>((resolve, reject) => {
    child.once('error', reject)
    child.once('close', (code, signal) => {
      resolve(code ?? signal)
    })
  })
  return { child, stdout: () => stdout, stderr: () => stderr, exit }
}

/** A port of 127.0.0.1 that nothing listened on a moment ago. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close(() => {
        if (address === null || typeof address === 'string') {
          reject(new Error('the system gave no port'))
        } else {
          resolve(address.port)
        }
      })
    })
  })
}

function linesOf(stdout: string): string[] {
  return stdout.split('\n').filter((line) => line !== '')
}

function messagesOf(stdout: string): unknown[] {
  return linesOf(stdout).map((line) => {
    const entry: unknown = JSON.parse(line)
    return typeof entry === 'object' && entry !== null && 'message' in entry ? entry.message : null
  })
}

async function waitFor(
  what: string,
  main: RunningMain,
  holds: () => Promise<boolean>,
): Promise<void> {
  const deadline = Date.now() + 45_000
  while (!(await holds())) {
    if (Date.now() > deadline) {
      throw new Error(`waited 45 s for ${what}: ${main.stdout()}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

/**
 * Stores one notification of `undeployed` whose inspection failed, so that a reinspect run asks the
 * indexer for its caller's state.
 */
async function storeUndeployedNotificationToReinspect(): Promise<void> {
  const network = MidnightNetwork.Undeployed
  await wipeNetworkSchema(database.db, network)
  await migrateNetworkSchema(database.db, network)
  const outcome = await runIngestCycle(
    {
      db: database.db,
      source: tronChainOf(1010, [at(1002, tronNotification(1))], { servesStateOf: [] }),
      inspect: () => ({ failed: 'not inspected' }),
    },
    { ...SETTINGS, network },
  )
  expect(outcome).toMatchObject({ kind: 'stored' })
}

/** The URL with a `key` of an indexer on 127.0.0.1 that answers every request with `body`. */
async function indexerAnswering(status: number, body: string): Promise<string> {
  const server = createHttpServer((_request, response) => {
    response.writeHead(status, { 'content-type': 'application/json' }).end(body)
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') {
    throw new Error('the indexer stub listens on no port')
  }
  return `http://127.0.0.1:${String(address.port)}/api/v4/graphql?key=secret`
}

async function isReady(port: number): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${String(port)}/readyz`)
    await response.body?.cancel()
    return response.status === 200
  } catch {
    return false
  }
}

describe('main', () => {
  it(
    'SIGTERM ends the process cleanly',
    async () => {
      const port = await freePort()
      const indexerPort = await freePort()
      const main = runMain(port, {
        EXPLORER_DATABASE_URL: database.url,
        EXPLORER_MIDNIGHT_UNDEPLOYED_INDEXER_URL: `http://127.0.0.1:${String(indexerPort)}/api/v4/graphql?key=secret`,
      })

      await waitFor('the backend to be ready', main, () => isReady(port))
      expect(messagesOf(main.stdout())).toContain('listening')
      main.child.kill('SIGTERM')

      expect(await main.exit).toBe(0)
      const lines = linesOf(main.stdout())
      for (const line of lines) {
        const entry: unknown = JSON.parse(line)
        expect(entry).toMatchObject({
          time: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/u),
          level: expect.stringMatching(/^(?:info|error)$/u),
          message: expect.any(String),
        })
      }
      const messages = messagesOf(main.stdout())
      expect(messages.at(-1)).toBe('shut down')
      expect(messages).toContain('shutting down')
      expect(main.stdout()).not.toContain('secret')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'a database that does not answer at start exits 1',
    async () => {
      const port = await freePort()
      const databasePort = await freePort()
      const main = runMain(port, {
        EXPLORER_DATABASE_URL: `postgres://explorer:secret@127.0.0.1:${String(databasePort)}/explorer`,
        EXPLORER_MIDNIGHT_UNDEPLOYED_INDEXER_URL: 'http://127.0.0.1:1/api/v4/graphql',
      })

      expect(await main.exit).toBe(1)
      expect(messagesOf(main.stdout())).toContain('the migration failed')
      expect(main.stdout()).not.toContain('secret')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'migrate migrates every configured schema and exits 0 without serving',
    async () => {
      const port = await freePort()
      const env = {
        EXPLORER_DATABASE_URL: database.url,
        EXPLORER_MIDNIGHT_UNDEPLOYED_INDEXER_URL: 'http://127.0.0.1:1/api/v4/graphql?key=secret',
      }

      for (let run = 0; run < 2; run += 1) {
        const main = runMain(port, env, ['migrate'])
        expect(await main.exit).toBe(0)
        expect(main.stdout()).toBe('migrated the schemas midnight_undeployed\n')
        expect(await isReady(port)).toBe(false)
      }
      const { rows } = await sql<{ name: string }>`
        SELECT table_name AS name FROM information_schema.tables
        WHERE table_schema = 'midnight_undeployed' ORDER BY table_name
      `.execute(database.db)
      expect(rows.map(({ name }) => name)).toContain('ingest_state')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'migrate against a database that does not answer exits 1 without its password',
    async () => {
      const databasePort = await freePort()
      const main = runMain(
        await freePort(),
        {
          EXPLORER_DATABASE_URL: `postgres://explorer:secret@127.0.0.1:${String(databasePort)}/explorer`,
          EXPLORER_MIDNIGHT_UNDEPLOYED_INDEXER_URL: 'http://127.0.0.1:1/api/v4/graphql',
        },
        ['migrate'],
      )

      expect(await main.exit).toBe(1)
      expect(main.stderr()).not.toBe('')
      expect(main.stdout() + main.stderr()).not.toContain('secret')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reinspect-network migrates the network, inspects its stored transactions and exits 0',
    async () => {
      const main = runMain(
        await freePort(),
        {
          EXPLORER_DATABASE_URL: database.url,
          EXPLORER_MIDNIGHT_UNDEPLOYED_INDEXER_URL: 'http://127.0.0.1:1/api/v4/graphql?key=secret',
        },
        ['reinspect-network', 'undeployed'],
      )

      expect(await main.exit).toBe(0)
      expect(main.stdout()).toBe(
        'reinspected the schema midnight_undeployed: 0 transactions inspected, 0 changed, 0 notifications left with a null cell\n',
      )
      const { rows } = await sql<{ name: string }>`
        SELECT table_name AS name FROM information_schema.tables
        WHERE table_schema = 'midnight_undeployed' AND table_name = 'transactions'
      `.execute(database.db)
      expect(rows).toHaveLength(1)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reinspect-network leaves a cell null when the indexer holds no state for it and exits 0',
    async () => {
      await storeUndeployedNotificationToReinspect()
      const indexerUrl = await indexerAnswering(200, JSON.stringify({ data: { transactions: [] } }))

      const main = runMain(
        await freePort(),
        {
          EXPLORER_DATABASE_URL: database.url,
          EXPLORER_MIDNIGHT_UNDEPLOYED_INDEXER_URL: indexerUrl,
        },
        ['reinspect-network', 'undeployed'],
      )

      expect(await main.exit).toBe(0)
      expect(main.stdout()).toBe(
        'reinspected the schema midnight_undeployed: 1 transactions inspected, 1 changed, 1 notifications left with a null cell\n',
      )
      await wipeNetworkSchema(database.db, MidnightNetwork.Undeployed)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reinspect-network exits 1 with a message that holds no key when the source rejects',
    async () => {
      await storeUndeployedNotificationToReinspect()
      const indexerUrl = await indexerAnswering(502, 'bad gateway')

      const main = runMain(
        await freePort(),
        {
          EXPLORER_DATABASE_URL: database.url,
          EXPLORER_MIDNIGHT_UNDEPLOYED_INDEXER_URL: indexerUrl,
        },
        ['reinspect-network', 'undeployed'],
      )

      expect(await main.exit).toBe(1)
      expect(main.stderr()).toBe(
        `the source failed after 0 rewritten of 0 inspected transactions: the indexer answered HTTP 502 for ${indexerUrl.replace('?key=secret', '')}\n`,
      )
      expect(main.stdout()).toBe('')
      await wipeNetworkSchema(database.db, MidnightNetwork.Undeployed)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'reinspect-network of a network the configuration does not name exits 1 with nothing opened',
    async () => {
      const databasePort = await freePort()
      const main = runMain(
        await freePort(),
        {
          EXPLORER_DATABASE_URL: `postgres://explorer:secret@127.0.0.1:${String(databasePort)}/explorer`,
          EXPLORER_MIDNIGHT_UNDEPLOYED_INDEXER_URL: 'http://127.0.0.1:1/api/v4/graphql',
        },
        ['reinspect-network', 'preprod'],
      )

      expect(await main.exit).toBe(1)
      expect(main.stderr()).toBe(
        '"preprod" is not a configured network: the configured networks are undeployed\n',
      )
      expect(main.stdout()).toBe('')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'an unknown command prints the usage and exits 1',
    async () => {
      const main = runMain(await freePort(), {}, ['migrate', 'undeployed'])

      expect(await main.exit).toBe(1)
      expect(main.stderr()).toContain('main.ts migrate ')
    },
    TEST_TIMEOUT_MS,
  )
})
