import { LOCAL_TRON_REQUEST_ID } from '@sig-net/explorer-api/testing'
import { MIDNIGHT_NETWORKS } from '@sig-net/explorer-lib'
import { responseEvent } from '@sig-net/explorer-lib/testing'
import {
  calculateRequestId,
  hexToBytes,
  isTronRequest,
  parseRequestIdHex,
  requestIdHex,
  SignetEventName,
} from '@sig-net/midnight'
import { sql } from 'kysely'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { migrateNetworkSchema, wipeNetworkSchema } from '../db/migrate.ts'
import { networkDb, networkSchemaName, type StoredInspection } from '../db/schema.ts'
import { createTestDatabase, type TestDatabase } from '../db/testing.ts'
import { requestCellInContractState } from '../inspection/request-cell-in-contract-state.ts'
import { inspectTransactionForStorage } from '../inspection/sign-bidirectional-transaction-inspection.ts'
import {
  LOCAL_TRON_SIGN_BIDIRECTIONAL_TRANSACTION_HASH,
  LOCAL_TRON_VAULT_ADDRESS_HEX,
  LOCAL_TRON_VAULT_REQUESTS_PATH,
  LOCAL_TRON_VAULT_STATE_AFTER_SIGN_BIDIRECTIONAL_HEX,
} from '../inspection/sign-bidirectional-transaction-inspection.fixture.ts'
import { createPostgresExplorerService } from '../service/postgres-explorer-service.ts'
import { createIndexerSource } from '../source/indexer/indexer-source.ts'
import type { InMemoryMidnightSource } from '../source/in-memory.ts'
import type { MidnightSource } from '../source/port.ts'
import {
  type IngestCycleSettings,
  type InspectTransaction,
  runIngestCycle,
} from './ingest-cycle.ts'
import { reinspectNetwork } from './reinspect-network.ts'
import {
  at,
  chainOf,
  inspectedWithoutCells,
  type PlacedEvent,
  SETTINGS,
  tronChainOf,
  tronNotification,
} from './testing.ts'

const NETWORK = SETTINGS.network
const TEST_TIMEOUT_MS = 60_000

const LOCAL_TRON_REQUEST_ID_HEX = parseRequestIdHex(LOCAL_TRON_REQUEST_ID)
const LOCAL_TRON_REQUEST_CELL = requestCellInContractState(
  LOCAL_TRON_VAULT_STATE_AFTER_SIGN_BIDIRECTIONAL_HEX,
  LOCAL_TRON_VAULT_REQUESTS_PATH,
  LOCAL_TRON_REQUEST_ID_HEX,
)
/** What an inspection that could not read a Tron request stored. */
const FAILED_BEFORE: InspectTransaction = () => ({ failed: 'the request cell does not decode' })

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase()
})

afterAll(async () => {
  await database.drop()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

beforeEach(async () => {
  for (const network of MIDNIGHT_NETWORKS) {
    await wipeNetworkSchema(database.db, network)
  }
  await migrateNetworkSchema(database.db, NETWORK)
})

const TRON_NOTIFIED: PlacedEvent = at(
  1002,
  tronNotification(1),
  LOCAL_TRON_SIGN_BIDIRECTIONAL_TRANSACTION_HASH,
)
const TRON_SIGNED: PlacedEvent = at(
  1007,
  responseEvent(
    2,
    SignetEventName.SignatureRespondedEvent,
    hexToBytes(LOCAL_TRON_REQUEST_ID_HEX),
    0,
  ),
)

/** A chain to block 1010 with the Tron transaction of the fixtures in block 1002. */
function tronChain(
  placed: readonly PlacedEvent[],
  { holdsState }: { readonly holdsState: boolean },
): InMemoryMidnightSource {
  return tronChainOf(1010, placed, {
    servesStateOf: holdsState ? [LOCAL_TRON_SIGN_BIDIRECTIONAL_TRANSACTION_HASH] : [],
  })
}

const INDEXER_TOKEN = 'secret-project-id'

const contractStatesRequestSchema = z.object({ variables: z.object({ hash: z.string() }) })

/**
 * The indexer adaptor over an indexer that answers the contract states query for a transaction
 * hash with `contractStatesOf`, or with HTTP 502 when it gives null.
 */
function indexerSource(
  contractStatesOf: (hash: string) => readonly unknown[] | null,
): MidnightSource {
  vi.stubGlobal('fetch', (_input: unknown, init?: RequestInit) => {
    if (typeof init?.body !== 'string') {
      throw new Error('the adaptor sent no JSON body')
    }
    const { variables } = contractStatesRequestSchema.parse(JSON.parse(init.body))
    const transactions = contractStatesOf(variables.hash)
    return Promise.resolve(
      transactions === null
        ? new Response('bad gateway', { status: 502 })
        : Response.json({ data: { transactions } }),
    )
  })
  return createIndexerSource({
    queryUrl: `https://indexer.test/api/v0?project_id=${INDEXER_TOKEN}`,
    signerContractAddress: SETTINGS.signerContractAddress,
    responderContractAddress: SETTINGS.responderContractAddress,
  })
}

async function ingest(
  source: MidnightSource,
  inspect: InspectTransaction,
  settings: Partial<IngestCycleSettings> = {},
): Promise<void> {
  expect(
    await runIngestCycle({ db: database.db, source, inspect }, { ...SETTINGS, ...settings }),
  ).toMatchObject({ kind: 'stored' })
}

function reinspect(source: MidnightSource, inspect = inspectTransactionForStorage) {
  return reinspectNetwork({ db: database.db, source, inspect }, NETWORK)
}

async function transactionsOf() {
  return networkDb(database.db, NETWORK)
    .selectFrom('transactions')
    .selectAll()
    .orderBy('block_height')
    .orderBy('hash')
    .execute()
}

async function inspectionsOf(): Promise<(StoredInspection | null)[]> {
  return (await transactionsOf()).map(({ inspection }) => inspection)
}

async function requestsOf() {
  return networkDb(database.db, NETWORK)
    .selectFrom('requests')
    .selectAll()
    .orderBy('request_id')
    .execute()
}

/** Everything the run may not touch: the events, the callers, the cursor and the raw bytes. */
async function untouchedOf() {
  const tables = networkDb(database.db, NETWORK)
  return {
    events: await tables.selectFrom('events').selectAll().orderBy('id').execute(),
    callers: await tables.selectFrom('request_callers').selectAll().orderBy('caller').execute(),
    state: await tables.selectFrom('ingest_state').selectAll().execute(),
    raw: (await transactionsOf()).map(({ raw }) => raw),
  }
}

/** How many of the test database's sessions wait on a lock. */
async function sessionsWaitingOnALock(): Promise<number> {
  const { rows } = await sql<{ waiting: number }>`
    SELECT count(*)::int AS waiting FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock'
  `.execute(database.db)
  return rows[0]?.waiting ?? 0
}

async function waitFor(what: string, holds: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + 20_000
  while (!(await holds())) {
    if (Date.now() > deadline) {
      throw new Error(`waited 20 s for ${what}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

describe('reinspectNetwork', () => {
  it('makes a Tron request stored as a failed inspection a Tron lifecycle', async () => {
    const source = tronChain([TRON_NOTIFIED], { holdsState: true })
    await ingest(source, FAILED_BEFORE)
    expect(await requestsOf()).toMatchObject([{ destination: null }])
    const before = await untouchedOf()

    expect(await reinspect(source)).toEqual({ inspected: 1, changed: 1, nullCells: 0 })

    expect(LOCAL_TRON_REQUEST_CELL).not.toBeNull()
    expect(await inspectionsOf()).toMatchObject([
      {
        callChains: [{ entryPoint: 'sendDeposit', address: LOCAL_TRON_VAULT_ADDRESS_HEX }],
        requests: { '1': { cell: LOCAL_TRON_REQUEST_CELL } },
      },
    ])
    expect(await requestsOf()).toMatchObject([
      { request_id: LOCAL_TRON_REQUEST_ID_HEX, destination: 'tron', sign_bidirectional_count: 1 },
    ])
    const service = createPostgresExplorerService(database.db, [
      {
        network: NETWORK,
        config: {
          signerContractAddress: SETTINGS.signerContractAddress,
          responderContractAddress: SETTINGS.responderContractAddress,
          startBlock: SETTINGS.startBlock,
          sourceUrl: 'https://indexer.example/api/v0',
        },
      },
    ])
    const lifecycle = await service.lifecycle(NETWORK, LOCAL_TRON_REQUEST_ID_HEX)
    const served = lifecycle?.signBidirectionalEvents[0]?.inspection
    if (served === undefined || 'failed' in served || served.request === null) {
      throw new Error('the notification is served without a request record')
    }
    expect(isTronRequest(served.request)).toBe(true)
    expect(requestIdHex(calculateRequestId(served.request))).toBe(LOCAL_TRON_REQUEST_ID_HEX)
    expect(await untouchedOf()).toEqual(before)
  })

  it('a second run changes nothing', async () => {
    const source = tronChain([TRON_NOTIFIED], { holdsState: true })
    await ingest(source, FAILED_BEFORE)
    await reinspect(source)
    const transactions = await transactionsOf()
    const requests = await requestsOf()

    expect(await reinspect(source)).toEqual({ inspected: 1, changed: 0, nullCells: 0 })

    expect(await transactionsOf()).toEqual(transactions)
    expect(await requestsOf()).toEqual(requests)
  })

  it('leaves a null cell the source holds no state for, and counts it', async () => {
    const source = tronChain([TRON_NOTIFIED], { holdsState: false })
    await ingest(source, FAILED_BEFORE)

    expect(await reinspect(source)).toEqual({ inspected: 1, changed: 1, nullCells: 1 })

    expect(await inspectionsOf()).toMatchObject([{ requests: { '1': { cell: null } } }])
    expect(await requestsOf()).toMatchObject([{ destination: null }])
  })

  it(
    'a state the indexer no longer serves never fails the run: its cell stays null and is counted',
    async () => {
      const unheld = LOCAL_TRON_SIGN_BIDIRECTIONAL_TRANSACTION_HASH
      const withNullState = 'f3'.repeat(32)
      const served = 'f4'.repeat(32)
      const placed = [
        at(1002, tronNotification(1), unheld),
        at(1003, tronNotification(2), withNullState),
        at(1004, tronNotification(3), served),
      ]
      await ingest(tronChainOf(1010, placed, { servesStateOf: [] }), FAILED_BEFORE)
      const source = indexerSource((hash) => {
        const vault = { address: LOCAL_TRON_VAULT_ADDRESS_HEX }
        switch (hash) {
          case withNullState:
            return [{ contractActions: [{ ...vault, state: null }] }]
          case served:
            return [
              {
                contractActions: [
                  { ...vault, state: LOCAL_TRON_VAULT_STATE_AFTER_SIGN_BIDIRECTIONAL_HEX },
                ],
              },
            ]
          default:
            return []
        }
      })

      expect(await reinspect(source)).toEqual({ inspected: 3, changed: 3, nullCells: 2 })

      expect(await inspectionsOf()).toMatchObject([
        { requests: { '1': { cell: null } } },
        { requests: { '2': { cell: null } } },
        { requests: { '3': { cell: LOCAL_TRON_REQUEST_CELL } } },
      ])
      expect(await requestsOf()).toMatchObject([
        { request_id: LOCAL_TRON_REQUEST_ID_HEX, destination: 'tron', sign_bidirectional_count: 3 },
      ])
    },
    TEST_TIMEOUT_MS,
  )

  it('an indexer that fails to answer fails the run with a message that holds no token', async () => {
    await ingest(tronChain([TRON_NOTIFIED], { holdsState: false }), FAILED_BEFORE)

    const run = reinspect(indexerSource(() => null))

    await expect(run).rejects.toThrow(
      'the source failed after 0 rewritten of 0 inspected transactions: the indexer answered HTTP 502 for https://indexer.test/api/v0',
    )
    await expect(run).rejects.not.toThrow(INDEXER_TOKEN)
    expect(await inspectionsOf()).toEqual([{ failed: 'the request cell does not decode' }])
  })

  it('repairs a destination its stored inspections contradict', async () => {
    const source = tronChain([TRON_NOTIFIED], { holdsState: true })
    await ingest(source, inspectTransactionForStorage)
    await networkDb(database.db, NETWORK)
      .updateTable('requests')
      .set({ destination: null })
      .execute()

    expect(await reinspect(source)).toEqual({ inspected: 1, changed: 0, nullCells: 0 })

    expect(await requestsOf()).toMatchObject([{ destination: 'tron' }])
  })

  it('keeps a stored cell that a state read no longer gives', async () => {
    await ingest(tronChain([TRON_NOTIFIED], { holdsState: true }), inspectTransactionForStorage)
    const transactions = await transactionsOf()
    expect(await requestsOf()).toMatchObject([{ destination: 'tron' }])

    expect(await reinspect(tronChain([TRON_NOTIFIED], { holdsState: false }))).toEqual({
      inspected: 1,
      changed: 0,
      nullCells: 0,
    })

    expect(await transactionsOf()).toEqual(transactions)
    expect(await requestsOf()).toMatchObject([{ destination: 'tron' }])
  })

  it(
    'a source that rejects fails the run and leaves every transaction whole',
    async () => {
      const failing = 'f2'.repeat(32)
      const placed = [
        at(1002, tronNotification(1), 'f1'.repeat(32)),
        at(1003, tronNotification(2), failing),
      ]
      const chain = chainOf(1010, placed)
      await ingest(chain, FAILED_BEFORE)
      const before = await untouchedOf()
      const source: MidnightSource = {
        ...chain,
        contractStateAfter: (transactionHash, contractAddress) =>
          transactionHash === failing
            ? Promise.reject(new Error('the indexer answered 502'))
            : chain.contractStateAfter(transactionHash, contractAddress),
      }

      await expect(reinspect(source, inspectedWithoutCells)).rejects.toThrow(
        'the source failed after 1 rewritten of 1 inspected transactions: the indexer answered 502',
      )

      expect(await inspectionsOf()).toEqual([
        { callChains: [], requests: { '1': { cell: null } } },
        { failed: 'the request cell does not decode' },
      ])
      expect(await requestsOf()).toMatchObject([{ sign_bidirectional_count: 2, destination: null }])
      expect(await untouchedOf()).toEqual(before)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'an ingest cycle that stores a later event during a run leaves the request every event and its destination',
    async () => {
      const source = tronChain([TRON_NOTIFIED, TRON_SIGNED], { holdsState: true })
      await ingest(source, FAILED_BEFORE, { maxRange: 5 })
      expect(await requestsOf()).toMatchObject([{ signature_responded_count: 0 }])

      // A third session holds the request's row, so that the cycle and the run both reach it.
      let release = (): void => {}
      const released = new Promise<void>((resolve) => {
        release = resolve
      })
      let holding = (): void => {}
      const held = new Promise<void>((resolve) => {
        holding = resolve
      })
      const holder = database.db.transaction().execute(async (transaction) => {
        await sql`
          SELECT 1 FROM ${sql.id(networkSchemaName(NETWORK), 'requests')} FOR UPDATE
        `.execute(transaction)
        holding()
        await released
      })
      await held
      const cycle = ingest(source, FAILED_BEFORE, { maxRange: 5 })
      await waitFor('the cycle to wait', async () => (await sessionsWaitingOnALock()) === 1)
      const run = reinspect(source)
      await waitFor('the run to wait', async () => (await sessionsWaitingOnALock()) === 2)
      release()
      await Promise.all([holder, cycle, run])

      expect(await requestsOf()).toMatchObject([
        {
          request_id: LOCAL_TRON_REQUEST_ID_HEX,
          sign_bidirectional_count: 1,
          signature_responded_count: 1,
          destination: 'tron',
        },
      ])
    },
    TEST_TIMEOUT_MS,
  )
})
