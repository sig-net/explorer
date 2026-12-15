import {
  LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY as RECEIPT_BODY,
  LOCAL_TRON_TRANSACTION_ID as TRANSACTION_ID,
} from '@sig-net/explorer-api/testing'
import { EvmTraceOutputKind } from '@sig-net/midnight'
import { afterEach, expect, test, vi } from 'vitest'

import { loadTronTransactionOutput } from './tron-transaction-output'

const TRON_NODE_URL = 'https://tron.example'

function stubTronNode(body: string): { requests: () => { url: string; body: string }[] } {
  const requests: { url: string; body: string }[] = []
  vi.stubGlobal('fetch', (url: string, init: { body: string }) => {
    requests.push({ url, body: init.body })
    return Promise.resolve(new Response(body))
  })
  return { requests: () => requests }
}

/** The stack's receipt under another transaction id, so that each test reads past the cache. */
function receiptOf(transactionId: string, receiptResult = 'SUCCESS'): string {
  return RECEIPT_BODY.replaceAll(TRANSACTION_ID, transactionId).replace(
    '"result": "SUCCESS"',
    `"result": "${receiptResult}"`,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('the stack`s receipt yields its return data, read once per node and transaction', async () => {
  const node = stubTronNode(RECEIPT_BODY)
  expect(await loadTronTransactionOutput(TRON_NODE_URL, TRANSACTION_ID)).toEqual({
    status: 'read',
    trace: { kind: EvmTraceOutputKind.Output, returnData: new Uint8Array(32) },
  })
  await loadTronTransactionOutput(TRON_NODE_URL, TRANSACTION_ID)
  expect(node.requests()).toEqual([
    {
      url: `${TRON_NODE_URL}/walletsolidity/gettransactioninfobyid`,
      body: JSON.stringify({ value: TRANSACTION_ID }),
    },
  ])
})

test('a failed receipt is unreadable, with the reason', async () => {
  const transactionId = 'a1'.repeat(32)
  stubTronNode(receiptOf(transactionId, 'REVERT'))
  expect(await loadTronTransactionOutput(TRON_NODE_URL, transactionId)).toEqual({
    status: 'unreadable',
    reason: expect.stringContaining('REVERT'),
  })
})

test('a transaction in no solidified block rejects, and the next call retries', async () => {
  const transactionId = 'b1'.repeat(32)
  stubTronNode('{}')
  await expect(loadTronTransactionOutput(TRON_NODE_URL, transactionId)).rejects.toThrow(
    'no solidified block',
  )
  stubTronNode(receiptOf(transactionId))
  expect(await loadTronTransactionOutput(TRON_NODE_URL, transactionId)).toMatchObject({
    status: 'read',
  })
})
