import {
  getSolidifiedTronReferenceBlock,
  getSolidifiedTronTransactionInfo,
  TronExecutionResult,
  tronReceiptExecutionResult,
} from '@sig-net/midnight'

import type { MidnightNetworkConfig } from '@/lib/midnight/network'

/**
 * What one Tron node's solidified chain says of a transaction, judged by that chain's block time,
 * the clock by which the MPC attests a request unviable.
 */
export type TronTransactionStatus =
  | {
      readonly status: 'solidified'
      readonly outcome: 'succeeded' | 'failed'
      readonly blockNumber: number
      /** The block's timestamp: when the transaction was included, not when it was first sent. */
      readonly includedAt: Date
    }
  /** In no solidified block, and the newest one is older than the expiration: it may still land. */
  | {
      readonly status: 'not-found'
      readonly expiresAt: Date
      readonly solidifiedHeadAt: Date
    }
  /** In no solidified block, and the newest one is at or past the expiration: it never lands. */
  | {
      readonly status: 'expired'
      readonly expiresAt: Date
      readonly solidifiedHeadAt: Date
    }

/** The signed transaction whose fate on Tron is asked about. */
export interface TronTransactionQuery {
  /** The 32-byte transaction id. */
  readonly id: Uint8Array
  /** The request's `expiration`, in milliseconds. */
  readonly expiration: bigint
}

/** The configured Tron node, or null when the configuration has none. */
export function tronNodeUrl(config: Pick<MidnightNetworkConfig, 'tronNodeUrl'>): string | null {
  const url = config.tronNodeUrl.trim()
  return url === '' ? null : url
}

/**
 * Asks one Tron node what became of a signed transaction.
 *
 * @throws {Error} When the node cannot be reached, refuses a call or answers a malformed receipt.
 */
export async function fetchTronTransactionStatus(
  nodeUrl: string,
  { id, expiration }: TronTransactionQuery,
): Promise<TronTransactionStatus> {
  // The head is read first, so a transaction in any block up to it has a receipt when asked.
  const head = await getSolidifiedTronReferenceBlock(nodeUrl)
  const receipt = await getSolidifiedTronTransactionInfo(nodeUrl, id)
  if (receipt !== undefined) {
    return {
      status: 'solidified',
      outcome:
        tronReceiptExecutionResult(receipt) === TronExecutionResult.Succeeded
          ? 'succeeded'
          : 'failed',
      blockNumber: Number(receipt.blockNumber),
      includedAt: new Date(Number(receipt.blockTimestamp)),
    }
  }
  const times = {
    expiresAt: new Date(Number(expiration)),
    solidifiedHeadAt: new Date(Number(head.timestamp)),
  }
  return expiration > head.timestamp
    ? { status: 'not-found', ...times }
    : { status: 'expired', ...times }
}
