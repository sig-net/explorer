import { decodeSignetContractEvent } from '@sig-net/explorer-lib'
import { type MidnightNetwork, SignetEventName } from '@sig-net/midnight'
import { sql } from 'kysely'

import type { ExplorerDatabase } from '../db/database.ts'
import {
  type NetworkDatabase,
  networkDb,
  type StoredInspection,
  storedRequestDestination,
} from '../db/schema.ts'
import type { InspectedNotification } from '../inspection/sign-bidirectional-transaction-inspection.ts'
import { type MidnightSource, UnservedContractStateError } from '../source/port.ts'
import {
  type InspectTransaction,
  recomputeRequests,
  recordedErrorText,
  storableInspectionOf,
} from './ingest-cycle.ts'

/**
 * Inspects again, oldest first, each stored transaction of `network` that holds raw bytes, with its
 * stored sign bidirectional events, and rewrites its inspection and the `requests` rows of the ids
 * its events declare, each transaction in a database transaction of its own. A notification the
 * new inspection leaves with a null cell keeps the cell its stored entry holds. A caller's state the
 * source does not serve leaves the cell null. Events, callers, the cursor and raw bytes stay as
 * they are.
 *
 * @throws {Error} When the source fails to answer, naming how many transactions were rewritten
 *   before: those stay rewritten, and a second run takes up the rest.
 */
export async function reinspectNetwork(
  deps: ReinspectNetworkDependencies,
  network: MidnightNetwork,
): Promise<ReinspectNetworkOutcome> {
  const tables = networkDb(deps.db, network)
  let inspected = 0
  let changed = 0
  let nullCells = 0
  let after: TransactionKey | null = null
  for (;;) {
    const page = await storedTransactionsAfter(tables, after)
    for (const transaction of page) {
      let inspection: StoredInspection
      try {
        inspection = await freshInspectionOf(tables, transaction, deps)
      } catch (error) {
        throw new Error(
          `the source failed after ${String(changed)} rewritten of ${String(inspected)} inspected transactions: ${recordedErrorText(error)}`,
          { cause: error },
        )
      }
      const written = await writeInspection(tables, network, transaction, inspection)
      inspected += 1
      changed += written.changed ? 1 : 0
      nullCells += nullCellsOf(written.inspection)
    }
    const last = page.at(-1)
    if (last === undefined || page.length < TRANSACTIONS_PER_PAGE) {
      return { inspected, changed, nullCells }
    }
    after = last
  }
}

export interface ReinspectNetworkDependencies {
  /** Holds the migrated schema of the network. */
  readonly db: ExplorerDatabase
  /** Reads the callers' states, as the ingest's source of the network does. */
  readonly source: MidnightSource
  readonly inspect: InspectTransaction
}

export interface ReinspectNetworkOutcome {
  /** The stored transactions that hold raw bytes. */
  readonly inspected: number
  /** Those whose stored inspection the run rewrote. */
  readonly changed: number
  /** The notifications whose stored entry holds a null cell after the run. */
  readonly nullCells: number
}

const TRANSACTIONS_PER_PAGE = 100

interface TransactionKey {
  readonly block_height: number
  readonly hash: Buffer
}

interface StoredTransaction extends TransactionKey {
  readonly block_hash: Buffer
  readonly block_time: Date
  readonly raw: Buffer
}

async function storedTransactionsAfter(
  tables: NetworkDatabase,
  after: TransactionKey | null,
): Promise<StoredTransaction[]> {
  let query = tables
    .selectFrom('transactions')
    .select(['hash', 'block_height', 'block_hash', 'block_time', 'raw'])
    .where('raw', 'is not', null)
    .$narrowType<{ raw: Buffer }>()
    .orderBy('block_height')
    .orderBy('hash')
    .limit(TRANSACTIONS_PER_PAGE)
  if (after !== null) {
    query = query.where((eb) =>
      eb(eb.refTuple('block_height', 'hash'), '>', eb.tuple(after.block_height, after.hash)),
    )
  }
  return query.execute()
}

/**
 * The inspection of `transaction`'s raw bytes, completed from the callers' states the source serves.
 *
 * @throws When the source fails to answer.
 */
async function freshInspectionOf(
  tables: NetworkDatabase,
  transaction: StoredTransaction,
  { source, inspect }: ReinspectNetworkDependencies,
): Promise<StoredInspection> {
  const hash = transaction.hash.toString('hex')
  const events = await tables
    .selectFrom('events')
    .select(['id', 'contract_roles', 'name', 'payload'])
    .where('transaction_hash', '=', transaction.hash)
    .orderBy('id')
    .execute()
  const notifications: InspectedNotification[] = []
  for (const event of events) {
    const decoded = decodeSignetContractEvent(
      {
        id: event.id,
        name: event.name,
        payload: new Uint8Array(event.payload),
        transactionHash: hash,
        blockHeight: transaction.block_height,
        blockHash: transaction.block_hash.toString('hex'),
        blockTimestamp: transaction.block_time,
      },
      event.contract_roles,
    )
    if (decoded.kind === 'decoded' && decoded.name === SignetEventName.SignBidirectionalEvent) {
      notifications.push(decoded)
    }
  }
  return storableInspectionOf(
    transaction.raw.toString('hex'),
    notifications,
    inspect,
    (contractAddress) =>
      source.contractStateAfter(hash, contractAddress).catch((error: unknown) => {
        if (error instanceof UnservedContractStateError) {
          return null
        }
        throw error
      }),
  )
}

/**
 * Stores `fresh`, keeping the stored cells it would lose, and recomputes the `requests` rows of
 * the ids the transaction's events declare: all of them when the stored inspection changes, else
 * those whose stored destination disagrees with the stored inspections.
 */
async function writeInspection(
  tables: NetworkDatabase,
  network: MidnightNetwork,
  transaction: StoredTransaction,
  fresh: StoredInspection,
): Promise<{ readonly changed: boolean; readonly inspection: StoredInspection }> {
  return tables.transaction().execute(async (database) => {
    // The ingest's storing transaction locks this row first, so the two never recompute the same
    // `requests` row from snapshots that miss each other's commit.
    await database.selectFrom('ingest_state').select('singleton').forUpdate().execute()
    const stored = await database
      .selectFrom('transactions')
      .select('inspection')
      .where('hash', '=', transaction.hash)
      .executeTakeFirstOrThrow()
    const inspection = keepingStoredCells(fresh, stored.inspection)
    const json = JSON.stringify(inspection)
    const updated = await database
      .updateTable('transactions')
      .set({ inspection: json })
      .where('hash', '=', transaction.hash)
      .where(sql<boolean>`inspection IS DISTINCT FROM ${json}::jsonb`)
      .executeTakeFirst()
    const changed = updated.numUpdatedRows > 0n
    let declared = database
      .selectFrom('events')
      .select('events.request_id')
      .distinct()
      .where('events.transaction_hash', '=', transaction.hash)
      .where('events.request_id', 'is not', null)
      .$narrowType<{ request_id: string }>()
    if (!changed) {
      declared = declared
        .innerJoin('requests', 'requests.request_id', 'events.request_id')
        .where(
          (eb) =>
            sql<boolean>`${eb.ref('requests.destination')} IS DISTINCT FROM ${storedRequestDestination(network, eb.ref('requests.request_id'))}`,
        )
    }
    const requestIds = (await declared.execute()).map(({ request_id }) => request_id)
    if (requestIds.length > 0) {
      await recomputeRequests(database, network, requestIds)
    }
    return { changed, inspection }
  })
}

/** `fresh`, with the stored cell of each notification `fresh` gives a null cell. */
function keepingStoredCells(
  fresh: StoredInspection,
  stored: StoredInspection | null,
): StoredInspection {
  if ('failed' in fresh || stored === null || 'failed' in stored) {
    return fresh
  }
  const requests = Object.fromEntries(
    Object.entries(fresh.requests).map(([eventId, entry]) => {
      const kept = stored.requests[eventId]
      return 'cell' in entry && entry.cell === null && kept !== undefined && 'cell' in kept
        ? [eventId, kept]
        : [eventId, entry]
    }),
  )
  return { callChains: fresh.callChains, requests }
}

function nullCellsOf(inspection: StoredInspection): number {
  return 'failed' in inspection
    ? 0
    : Object.values(inspection.requests).filter((entry) => 'cell' in entry && entry.cell === null)
        .length
}
