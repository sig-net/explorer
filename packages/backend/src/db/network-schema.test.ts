import {
  EXPLORER_SYNC_STATES,
  lifecycleDestinationOf,
  lifecycleFromWire,
  lifecycleToWire,
  lifecycleWireSchema,
  type RequestCellWire,
} from '@sig-net/explorer-api'
import {
  createInMemoryExplorerService,
  explorerSeed,
  LOCAL_TRON_LIFECYCLE_WIRE,
  PREPROD_REQUEST_CELL_WIRE,
} from '@sig-net/explorer-api/testing'
import { MIDNIGHT_NETWORKS, type SignetContractEvent } from '@sig-net/explorer-lib'
import { notificationEvent, responseEvent } from '@sig-net/explorer-lib/testing'
import { MidnightNetwork, parseRequestIdHex, SignetEventName } from '@sig-net/midnight'
import { type RawBuilder, sql } from 'kysely'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { migrateNetworkSchema, wipeNetworkSchema } from './migrate.ts'
import { networkDb, networkSchemaName, type StoredInspection } from './schema.ts'
import {
  createTestDatabase,
  seedNetworkEvents,
  seedNetworkTransactionsAndEvents,
  storedInspectionsOfSeed,
  type TestDatabase,
} from './testing.ts'

const PREPROD = MidnightNetwork.Preprod
const PREVIEW = MidnightNetwork.Preview

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase()
})

afterAll(async () => {
  await database.drop()
})

beforeEach(async () => {
  for (const network of MIDNIGHT_NETWORKS) {
    await wipeNetworkSchema(database.db, network)
  }
})

function table(network: MidnightNetwork, name: string): RawBuilder<unknown> {
  return sql.id(networkSchemaName(network), name)
}

async function schemaNames(): Promise<string[]> {
  const { rows } = await sql<{ nspname: string }>`
    SELECT nspname FROM pg_namespace WHERE nspname LIKE 'midnight%' ORDER BY nspname
  `.execute(database.db)
  return rows.map((row) => row.nspname)
}

/** Every relation, column and index of the network's schema, with what the migrations recorded. */
async function schemaSnapshot(network: MidnightNetwork): Promise<unknown> {
  const schema = networkSchemaName(network)
  const columns = await sql`
    SELECT table_name, column_name, data_type FROM information_schema.columns
    WHERE table_schema = ${schema} ORDER BY table_name, ordinal_position
  `.execute(database.db)
  const indexes = await sql`
    SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = ${schema} ORDER BY indexname
  `.execute(database.db)
  const migrations = await sql`
    SELECT name, applied_at FROM ${table(network, 'migrations')} ORDER BY name
  `.execute(database.db)
  return { columns: columns.rows, indexes: indexes.rows, migrations: migrations.rows }
}

/** The same event, emitted by `transactionHash` in the block of `block`. */
function inTransactionOf(
  event: SignetContractEvent,
  block: SignetContractEvent,
): SignetContractEvent {
  const { transactionHash, blockHeight, blockHash, blockTimestamp } = block.source
  return {
    ...event,
    source: { ...event.source, transactionHash, blockHeight, blockHash, blockTimestamp },
  }
}

describe('a network schema', () => {
  it('migrating twice changes nothing', async () => {
    await Promise.all([
      migrateNetworkSchema(database.db, PREPROD),
      migrateNetworkSchema(database.db, PREPROD),
    ])
    const first = await schemaSnapshot(PREPROD)

    await migrateNetworkSchema(database.db, PREPROD)

    expect(await schemaSnapshot(PREPROD)).toEqual(first)
    expect(first).toMatchObject({
      migrations: [{ name: '0001_network_tables.sql' }, { name: '0002_request_destination.sql' }],
    })
  })

  it('two networks get separate schemas', async () => {
    await Promise.all([
      migrateNetworkSchema(database.db, PREPROD),
      migrateNetworkSchema(database.db, PREVIEW),
    ])
    await seedNetworkEvents(
      database.db,
      PREPROD,
      [responseEvent(1, SignetEventName.SignatureRespondedEvent, new Uint8Array(32).fill(1), 1)],
      new Map(),
    )

    expect(await schemaNames()).toEqual(['midnight_preprod', 'midnight_preview'])
    const preprod = await networkDb(database.db, PREPROD)
      .selectFrom('events')
      .select('id')
      .execute()
    const preview = await networkDb(database.db, PREVIEW)
      .selectFrom('events')
      .select('id')
      .execute()
    expect(preprod).toEqual([{ id: 1 }])
    expect(preview).toEqual([])
  })

  it('wiping one network leaves the other untouched', async () => {
    await migrateNetworkSchema(database.db, PREPROD)
    await migrateNetworkSchema(database.db, PREVIEW)
    const event = responseEvent(
      1,
      SignetEventName.SignatureRespondedEvent,
      new Uint8Array(32).fill(1),
      1,
    )
    await seedNetworkEvents(database.db, PREPROD, [event], new Map())
    await seedNetworkEvents(database.db, PREVIEW, [event], new Map())
    const previewBefore = await schemaSnapshot(PREVIEW)

    await wipeNetworkSchema(database.db, PREPROD)

    expect(await schemaNames()).toEqual(['midnight_preview'])
    expect(await schemaSnapshot(PREVIEW)).toEqual(previewBefore)
    const preview = await networkDb(database.db, PREVIEW)
      .selectFrom('lifecycle')
      .select('request_id')
      .execute()
    expect(preview).toEqual([{ request_id: '01'.repeat(32) }])
    const extensions = await sql`
      SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'
    `.execute(database.db)
    expect(extensions.rows).toHaveLength(1)
  })
})

describe('the migration 0002_request_destination.sql', () => {
  it('fills the destination of the requests stored before it', async () => {
    const tronCell = LOCAL_TRON_LIFECYCLE_WIRE.events.flatMap((event) =>
      'inspection' in event && 'requestCell' in event.inspection && event.inspection.requestCell
        ? [event.inspection.requestCell]
        : [],
    )[0]
    if (tronCell === undefined) {
      throw new Error('the Tron lifecycle fixture holds no request cell')
    }
    const caller = new Uint8Array(32).fill(0xc0)
    const requestIdOf = (byte: string): string => byte.repeat(32)
    const notifications = [
      notificationEvent(1, Buffer.from(requestIdOf('a1'), 'hex'), caller, 1),
      notificationEvent(2, Buffer.from(requestIdOf('a2'), 'hex'), caller, 2),
      notificationEvent(3, Buffer.from(requestIdOf('a3'), 'hex'), caller, 3),
      notificationEvent(4, Buffer.from(requestIdOf('a4'), 'hex'), caller, 4),
      notificationEvent(5, Buffer.from(requestIdOf('a5'), 'hex'), caller, 5),
      notificationEvent(6, Buffer.from(requestIdOf('a5'), 'hex'), caller, 6),
    ]
    const inspections: [number, StoredInspection][] = [
      [1, { callChains: [], requests: { '1': { cell: PREPROD_REQUEST_CELL_WIRE } } }],
      [2, { callChains: [], requests: { '2': { cell: tronCell } } }],
      [3, { failed: 'the indexer serves no transaction of this hash' }],
      [4, { callChains: [], requests: { '4': { cell: null } } }],
      [5, { callChains: [], requests: { '5': { failed: 'the cell does not decode' } } }],
      [6, { callChains: [], requests: { '6': { cell: tronCell } } }],
    ]
    await migrateNetworkSchema(database.db, PREPROD, '0001_network_tables.sql')
    await seedNetworkTransactionsAndEvents(
      database.db,
      PREPROD,
      notifications,
      new Map(
        inspections.map(([id, inspection]) => [
          notifications[id - 1]?.source.transactionHash ?? '',
          inspection,
        ]),
      ),
    )
    await sql`
      INSERT INTO ${table(PREPROD, 'requests')} (request_id, first_event_id)
      SELECT request_id, min(id) FROM ${table(PREPROD, 'events')} GROUP BY request_id
    `.execute(database.db)

    await migrateNetworkSchema(database.db, PREPROD)

    const rows = await networkDb(database.db, PREPROD)
      .selectFrom('lifecycle')
      .select(['request_id', 'destination'])
      .orderBy('first_event_id')
      .execute()
    expect(rows.map((row) => [row.request_id, row.destination])).toEqual([
      [requestIdOf('a1'), 'evm'],
      [requestIdOf('a2'), 'tron'],
      [requestIdOf('a3'), null],
      [requestIdOf('a4'), null],
      [requestIdOf('a5'), 'tron'],
    ])
  })

  it('agrees with the API on a 00 tag atom and on a cell of an unknown tag', async () => {
    const cellTagged = (tag: string): RequestCellWire => ({
      ...PREPROD_REQUEST_CELL_WIRE,
      value: PREPROD_REQUEST_CELL_WIRE.value.map((atom, index) => (index === 4 ? tag : atom)),
    })
    const caller = new Uint8Array(32).fill(0xc0)
    const requestIdOf = (byte: string): string => byte.repeat(32)
    const notifications = [
      notificationEvent(1, Buffer.from(requestIdOf('b1'), 'hex'), caller, 1),
      notificationEvent(2, Buffer.from(requestIdOf('b2'), 'hex'), caller, 2),
      notificationEvent(3, Buffer.from(requestIdOf('b2'), 'hex'), caller, 3),
      notificationEvent(4, Buffer.from(requestIdOf('b3'), 'hex'), caller, 4),
    ]
    const cells = [cellTagged('00'), cellTagged('ff'), PREPROD_REQUEST_CELL_WIRE, cellTagged('ff')]
    await migrateNetworkSchema(database.db, PREPROD)
    await seedNetworkEvents(
      database.db,
      PREPROD,
      notifications,
      new Map(
        notifications.map(({ source }, index) => [
          source.transactionHash,
          { callChains: [], requests: { [String(source.id)]: { cell: cells[index] ?? null } } },
        ]),
      ),
    )

    const rows = await networkDb(database.db, PREPROD)
      .selectFrom('lifecycle')
      .selectAll()
      .orderBy('first_event_id')
      .execute()

    expect(rows.map((row) => [row.request_id, row.destination])).toEqual([
      [requestIdOf('b1'), 'evm'],
      [requestIdOf('b2'), 'evm'],
      [requestIdOf('b3'), null],
    ])
    for (const row of rows) {
      const lifecycle = lifecycleFromWire(
        lifecycleWireSchema.parse({
          requestId: row.request_id,
          firstEventId: row.first_event_id,
          destination: row.destination,
          events: row.events,
        }),
      )
      expect(lifecycleDestinationOf(lifecycle.signBidirectionalEvents)).toBe(row.destination)
    }
  })

  it('the store refuses a destination outside the closed set', async () => {
    await migrateNetworkSchema(database.db, PREPROD)
    await seedNetworkEvents(
      database.db,
      PREPROD,
      [notificationEvent(1, Buffer.from('a1'.repeat(32), 'hex'), new Uint8Array(32), 1)],
      new Map(),
    )

    await expect(
      sql`UPDATE ${table(PREPROD, 'requests')} SET destination = 'solana'`.execute(database.db),
    ).rejects.toThrow(/requests_destination_known/)
  })
})

describe('the ingest state', () => {
  it('the store refuses an unknown sync state', async () => {
    await migrateNetworkSchema(database.db, PREPROD)
    const withState = (state: string): Promise<unknown> =>
      sql`
        INSERT INTO ${table(PREPROD, 'ingest_state')}
          (genesis_hash, signer_address, responder_address, start_block, state)
        VALUES ('\\x00', '\\x01', '\\x02', 0, ${state})
      `.execute(database.db)
    const { rows } = await sql<{ definition: string }>`
      SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
      WHERE conname = 'ingest_state_state_known'
        AND connamespace = ${networkSchemaName(PREPROD)}::regnamespace
    `.execute(database.db)
    const admitted = rows.flatMap((row) =>
      [...row.definition.matchAll(/'([^']*)'::text/g)].map((match) => match[1]),
    )

    expect(rows).toHaveLength(1)
    expect(admitted).toEqual([...EXPLORER_SYNC_STATES])
    await expect(withState('paused')).rejects.toThrow('ingest_state_state_known')
    for (const state of EXPLORER_SYNC_STATES) {
      await withState(state)
      await sql`DELETE FROM ${table(PREPROD, 'ingest_state')}`.execute(database.db)
    }
  })
})

describe('the callers of a request', () => {
  it('the store keeps every caller of a request', async () => {
    const requestId = 'a1'.repeat(32)
    const firstCaller = 'c0'.repeat(32)
    const secondCaller = 'c1'.repeat(32)
    await migrateNetworkSchema(database.db, PREPROD)
    await seedNetworkEvents(
      database.db,
      PREPROD,
      [
        notificationEvent(1, Buffer.from(requestId, 'hex'), Buffer.from(firstCaller, 'hex'), 1),
        notificationEvent(2, Buffer.from(requestId, 'hex'), Buffer.from(secondCaller, 'hex'), 2),
      ],
      new Map(),
    )
    const db = networkDb(database.db, PREPROD)

    const requests = await db.selectFrom('requests').select('request_id').execute()
    const requestsOf = async (fragment: string): Promise<string[]> => {
      const rows = await db
        .selectFrom('request_callers')
        .select('request_id')
        .where('caller', 'like', `%${fragment}%`)
        .execute()
      return rows.map((row) => row.request_id)
    }
    const callers = await db
      .selectFrom('request_callers')
      .select('caller')
      .distinct()
      .orderBy('caller')
      .execute()

    expect(requests).toEqual([{ request_id: requestId }])
    expect(await requestsOf('c0c0c0')).toEqual([requestId])
    expect(await requestsOf('c1c1c1')).toEqual([requestId])
    expect(callers).toEqual([{ caller: firstCaller }, { caller: secondCaller }])
  })

  it('a caller search reads no table in full', { timeout: 120_000 }, async () => {
    await migrateNetworkSchema(database.db, PREPROD)
    await sql`
      INSERT INTO ${table(PREPROD, 'transactions')} (hash, block_height, block_hash, block_time)
      SELECT
        decode(lpad(to_hex(n), 64, '0'), 'hex'),
        n,
        decode(lpad(to_hex(n), 64, 'b'), 'hex'),
        timestamptz '2026-09-07T12:00:00Z' + n * interval '6 seconds'
      FROM generate_series(1, 20000) AS n
    `.execute(database.db)
    await sql`
      INSERT INTO ${table(PREPROD, 'events')}
        (id, transaction_hash, contract_roles, name, payload, request_id)
      SELECT
        n,
        decode(lpad(to_hex(n), 64, '0'), 'hex'),
        ARRAY['signer'],
        'SignBidirectionalEvent',
        '\\x00',
        'aa' || lpad(to_hex(n), 62, '0')
      FROM generate_series(1, 20000) AS n
    `.execute(database.db)
    await sql`
      INSERT INTO ${table(PREPROD, 'requests')} (request_id, first_event_id)
      SELECT 'aa' || lpad(to_hex(n), 62, '0'), n
      FROM generate_series(1, 20000) AS n
    `.execute(database.db)
    // Request n has one of 1,000 callers, and every third request one of two others as well.
    await sql`
      INSERT INTO ${table(PREPROD, 'request_callers')} (request_id, caller)
      SELECT 'aa' || lpad(to_hex(n), 62, '0'), md5('first ' || n % 1000) || md5('caller ' || n % 1000)
      FROM generate_series(1, 20000) AS n
      UNION ALL
      SELECT 'aa' || lpad(to_hex(n), 62, '0'), md5('second ' || (n / 3) % 2) || repeat('d', 32)
      FROM generate_series(3, 20000, 3) AS n
    `.execute(database.db)
    // VACUUM writes the statistics the planner costs a GIN index from.
    await sql`VACUUM (ANALYZE)`.execute(database.db)
    const callersOfNewest = await networkDb(database.db, PREPROD)
      .selectFrom('request_callers')
      .select('caller')
      .where('request_id', '=', 'aa' + (19923).toString(16).padStart(62, '0'))
      .orderBy('caller')
      .execute()
    const [firstCaller, secondCaller] = callersOfNewest
      .map((row) => row.caller)
      .toSorted((a, b) => Number(a.endsWith('d')) - Number(b.endsWith('d')))
    if (firstCaller === undefined || secondCaller === undefined) {
      throw new Error('request 19923 has fewer than two callers')
    }

    // The first caller of request 19923 is the one of the 20 requests 923, 1923, and so on.
    const matching = networkDb(database.db, PREPROD)
      .selectFrom('lifecycle')
      .selectAll()
      .where((eb) =>
        eb.exists(
          eb
            .selectFrom('request_callers')
            .select('request_callers.caller')
            .whereRef('request_callers.request_id', '=', 'lifecycle.request_id')
            .where('request_callers.caller', 'like', `%${firstCaller.slice(20, 44)}%`),
        ),
      )
      .orderBy('first_event_id', 'desc')
      .limit(50)
    // Seven of those 20 requests have the second caller of request 19923, and 18923 has none.
    const withoutOneCaller = matching.where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom('request_callers')
            .select('request_callers.caller')
            .whereRef('request_callers.request_id', '=', 'lifecycle.request_id')
            .where('request_callers.caller', '=', secondCaller),
        ),
      ),
    )

    for (const [query, newest, count] of [
      [matching, 19923, 20],
      [withoutOneCaller, 18923, 13],
    ] as const) {
      const rows = await query.execute()
      const plan = (await query.explain()).map((line) => line['QUERY PLAN']).join('\n')
      expect(rows).toHaveLength(count)
      expect(rows[0]?.first_event_id).toBe(newest)
      expect(rows.every((row) => row.events.length === 1)).toBe(true)
      expect(plan).toContain('request_callers_caller_trgm')
      expect(plan).not.toContain('Seq Scan')
    }
  })
})

describe('the lifecycle view', () => {
  it('a lifecycle view row satisfies the wire schema', async () => {
    const seed = explorerSeed.networks.find((network) => network.network === PREPROD)
    if (seed === undefined) {
      throw new Error('the seed of the api package holds no preprod network')
    }
    const service = createInMemoryExplorerService(explorerSeed)
    const expected = (await service.lifecycles(PREPROD)).lifecycles
    await migrateNetworkSchema(database.db, PREPROD)
    await seedNetworkEvents(database.db, PREPROD, seed.events, storedInspectionsOfSeed(seed))

    const rows = await networkDb(database.db, PREPROD)
      .selectFrom('lifecycle')
      .selectAll()
      .orderBy('first_event_id', 'desc')
      .execute()

    expect(expected.length).toBeGreaterThan(0)
    expect(rows.map((row) => row.request_id)).toEqual(expected.map(({ requestId }) => requestId))
    for (const row of rows) {
      const lifecycle = await service.lifecycle(PREPROD, parseRequestIdHex(row.request_id))
      if (lifecycle === null) {
        throw new Error(`the seed holds no request ${row.request_id}`)
      }
      const served: unknown = {
        requestId: row.request_id,
        firstEventId: row.first_event_id,
        destination: row.destination,
        events: row.events,
      }
      expect(served).toEqual(lifecycleToWire(lifecycle))
      const parsed = lifecycleWireSchema.parse(served)
      expect(lifecycleFromWire(parsed)).toEqual(lifecycle)
    }
  })

  it('the view gives each request of one transaction its own record', async () => {
    const firstRequestId = 'a1'.repeat(32)
    const secondRequestId = 'a2'.repeat(32)
    const caller = new Uint8Array(32).fill(0xc0)
    const first = notificationEvent(1, Buffer.from(firstRequestId, 'hex'), caller, 1)
    const second = inTransactionOf(
      notificationEvent(2, Buffer.from(secondRequestId, 'hex'), caller, 1),
      first,
    )
    const secondCell: RequestCellWire = {
      ...PREPROD_REQUEST_CELL_WIRE,
      value: PREPROD_REQUEST_CELL_WIRE.value.map((atom, index) => (index === 0 ? '02' : atom)),
    }
    await migrateNetworkSchema(database.db, PREPROD)
    await seedNetworkEvents(
      database.db,
      PREPROD,
      [first, second],
      new Map([
        [
          first.source.transactionHash,
          {
            callChains: [],
            requests: { '1': { cell: PREPROD_REQUEST_CELL_WIRE }, '2': { cell: secondCell } },
          },
        ],
      ]),
    )

    const rows = await networkDb(database.db, PREPROD)
      .selectFrom('lifecycle')
      .select(['request_id', 'events'])
      .orderBy('first_event_id')
      .execute()

    expect(secondCell).not.toEqual(PREPROD_REQUEST_CELL_WIRE)
    expect(rows.map((row) => [row.request_id, row.events])).toEqual([
      [
        firstRequestId,
        [
          expect.objectContaining({
            id: 1,
            transactionHash: first.source.transactionHash,
            inspection: { callChains: [], requestCell: PREPROD_REQUEST_CELL_WIRE },
          }),
        ],
      ],
      [
        secondRequestId,
        [
          expect.objectContaining({
            id: 2,
            transactionHash: first.source.transactionHash,
            inspection: { callChains: [], requestCell: secondCell },
          }),
        ],
      ],
    ])
  })

  it('the view keeps a failed notification beside a read one', async () => {
    const caller = new Uint8Array(32).fill(0xc0)
    const read = notificationEvent(1, new Uint8Array(32).fill(0xa1), caller, 1)
    const [failed, absent] = [2, 3].map((id) =>
      inTransactionOf(notificationEvent(id, new Uint8Array(32).fill(0xa0 + id), caller, 1), read),
    )
    if (failed === undefined || absent === undefined) {
      throw new Error('two more notifications were built')
    }
    await migrateNetworkSchema(database.db, PREPROD)
    await seedNetworkEvents(
      database.db,
      PREPROD,
      [read, failed, absent],
      new Map([
        [
          read.source.transactionHash,
          {
            callChains: [],
            requests: {
              '1': { cell: PREPROD_REQUEST_CELL_WIRE },
              '2': { failed: 'the transcript holds no request record' },
            },
          },
        ],
      ]),
    )

    const rows = await networkDb(database.db, PREPROD)
      .selectFrom('lifecycle')
      .select('events')
      .orderBy('first_event_id')
      .execute()

    expect(
      rows.flatMap((row) =>
        row.events.map((event) => [event.id, 'inspection' in event ? event.inspection : null]),
      ),
    ).toEqual([
      [1, { callChains: [], requestCell: PREPROD_REQUEST_CELL_WIRE }],
      [2, { failed: 'the transcript holds no request record' }],
      [3, { failed: 'not inspected' }],
    ])
    for (const row of rows) {
      expect(() => lifecycleWireSchema.shape.events.parse(row.events)).not.toThrow()
    }
  })

  it('the view lists a response that has no request', async () => {
    const requestId = 'b1'.repeat(32)
    const response = responseEvent(
      7,
      SignetEventName.RespondBidirectionalEvent,
      Buffer.from(requestId, 'hex'),
      7,
    )
    await migrateNetworkSchema(database.db, PREPROD)
    await seedNetworkEvents(database.db, PREPROD, [response], new Map())

    const rows = await networkDb(database.db, PREPROD).selectFrom('lifecycle').selectAll().execute()

    expect(rows).toEqual([
      {
        request_id: requestId,
        first_event_id: 7,
        first_requested_at: null,
        first_signature_at: null,
        first_response_at: response.source.blockTimestamp,
        sign_bidirectional_count: 0,
        signature_responded_count: 0,
        respond_bidirectional_count: 1,
        destination: null,
        events: [
          {
            id: 7,
            name: SignetEventName.RespondBidirectionalEvent,
            payload: Buffer.from(response.source.payload).toString('hex'),
            transactionHash: response.source.transactionHash,
            blockHeight: response.source.blockHeight,
            blockHash: response.source.blockHash,
            blockTime: response.source.blockTimestamp.toISOString(),
            roles: ['responder'],
          },
        ],
      },
    ])
  })

  it('the list query reads no table in full', { timeout: 120_000 }, async () => {
    await migrateNetworkSchema(database.db, PREPROD)
    await sql`
      INSERT INTO ${table(PREPROD, 'transactions')} (hash, block_height, block_hash, block_time)
      SELECT
        decode(lpad(to_hex(n), 64, '0'), 'hex'),
        n,
        decode(lpad(to_hex(n), 64, 'b'), 'hex'),
        timestamptz '2026-09-07T12:00:00Z' + n * interval '6 seconds'
      FROM generate_series(1, 60000) AS n
    `.execute(database.db)
    await sql`
      INSERT INTO ${table(PREPROD, 'events')}
        (id, transaction_hash, contract_roles, name, payload, request_id)
      SELECT
        n,
        decode(lpad(to_hex(n), 64, '0'), 'hex'),
        ARRAY[CASE n % 3 WHEN 1 THEN 'signer' ELSE 'responder' END],
        CASE n % 3
          WHEN 1 THEN 'SignBidirectionalEvent'
          WHEN 2 THEN 'SignatureRespondedEvent'
          ELSE 'RespondBidirectionalEvent'
        END,
        '\\x00',
        'aa' || lpad(to_hex((n + 2) / 3), 62, '0')
      FROM generate_series(1, 60000) AS n
    `.execute(database.db)
    await sql`
      INSERT INTO ${table(PREPROD, 'requests')} (request_id, first_event_id)
      SELECT 'aa' || lpad(to_hex(n), 62, '0'), n * 3 - 2
      FROM generate_series(1, 20000) AS n
    `.execute(database.db)
    await sql`ANALYZE`.execute(database.db)

    const newest = networkDb(database.db, PREPROD)
      .selectFrom('lifecycle')
      .selectAll()
      .orderBy('first_event_id', 'desc')
      .limit(50)
    const rows = await newest.execute()
    const plan = (await newest.explain()).map((line) => line['QUERY PLAN']).join('\n')

    expect(rows).toHaveLength(50)
    expect(rows[0]?.first_event_id).toBe(59998)
    expect(rows.every((row) => row.events.length === 3)).toBe(true)
    expect(plan).toContain('Index Scan')
    expect(plan).not.toContain('Seq Scan')
  })
})
