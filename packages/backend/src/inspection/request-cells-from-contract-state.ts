import type { RequestCellWire } from '@sig-net/explorer-api'

import type { StoredInspection } from '../db/schema.ts'
import { requestCellInContractState } from './request-cell-in-contract-state.ts'
import type { InspectedNotification } from './sign-bidirectional-transaction-inspection.ts'

/**
 * `inspection` with the null cell of each of `notifications` replaced by the request cell its
 * caller's public state holds at the notified requests path under the request id, or by the reason
 * {@link requestCellInContractState} refused that state.
 *
 * @param contractStateAfter - The serialised public state of a contract as the inspected
 *   transaction left it, or null when the transaction holds no action on that contract.
 * @throws When `contractStateAfter` rejects.
 */
export async function withRequestCellsFromContractState(
  inspection: StoredInspection,
  notifications: readonly InspectedNotification[],
  contractStateAfter: (contractAddress: string) => Promise<string | null>,
): Promise<StoredInspection> {
  if ('failed' in inspection) {
    return inspection
  }
  const requests: Record<string, { cell: RequestCellWire | null } | { failed: string }> = {
    ...inspection.requests,
  }
  const states = new Map<string, string | null>()
  for (const { source, requestId, record } of notifications) {
    const eventId = String(source.id)
    const entry = requests[eventId]
    if (entry === undefined || 'failed' in entry || entry.cell !== null) {
      continue
    }
    let state = states.get(record.callerAddress)
    if (state === undefined) {
      state = await contractStateAfter(record.callerAddress)
      states.set(record.callerAddress, state)
    }
    if (state === null) {
      continue
    }
    try {
      requests[eventId] = {
        cell: requestCellInContractState(state, record.requestsPath, requestId),
      }
    } catch (error) {
      requests[eventId] = { failed: error instanceof Error ? error.message : String(error) }
    }
  }
  return { callChains: inspection.callChains, requests }
}
