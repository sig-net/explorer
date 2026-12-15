import {
  evmTraceOutputFromTronReceipt,
  getSolidifiedTronTransactionInfo,
  hexToBytes,
} from '@sig-net/midnight'

import type { TransactionOutput } from '@/lib/midnight/transaction-output'

/**
 * {@link fetchTronTransactionOutput}, once per node and transaction: a solidified receipt never
 * changes, so every later call shares the first result. A failed read is forgotten, so the next
 * call retries.
 */
export function loadTronTransactionOutput(
  tronNodeUrl: string,
  transactionId: string,
): Promise<TransactionOutput> {
  const key = JSON.stringify([tronNodeUrl, transactionId])
  let output = outputs.get(key)
  if (output === undefined) {
    output = fetchTronTransactionOutput(tronNodeUrl, transactionId)
    output.catch(() => outputs.delete(key))
    outputs.set(key, output)
  }
  return output
}

const outputs = new Map<string, Promise<TransactionOutput>>()

/**
 * Reads a transaction's receipt from the node's solidity API, the finality the MPC attests from.
 *
 * @throws {Error} When the node cannot be reached, answers a malformed receipt, or holds the
 *   transaction in no solidified block.
 */
async function fetchTronTransactionOutput(
  tronNodeUrl: string,
  transactionId: string,
): Promise<TransactionOutput> {
  const receipt = await getSolidifiedTronTransactionInfo(tronNodeUrl, hexToBytes(transactionId))
  if (receipt === undefined) {
    throw new Error('the Tron node holds the transaction in no solidified block')
  }
  try {
    return { status: 'read', trace: evmTraceOutputFromTronReceipt(receipt.body) }
  } catch (error) {
    return { status: 'unreadable', reason: error instanceof Error ? error.message : String(error) }
  }
}
