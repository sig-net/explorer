import {
  LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY,
  LOCAL_TRON_TRANSACTION_ID,
} from '@sig-net/explorer-api/testing'
import { hexToBytes } from '@sig-net/midnight'
import { afterEach, expect, test, vi } from 'vitest'

import { fetchTronTransactionStatus, tronNodeUrl } from './tron-transaction-status'

const NODE_URL = 'https://tron.example'

// The receipt's block, 44, has the time 1797320846434: the head is six blocks of three seconds later.
const RECEIPT_BLOCK_TIME = 1_797_320_846_434n
const HEAD_TIME = RECEIPT_BLOCK_TIME + 18_000n
const HEAD_BLOCK = {
  blockID: `0000000000000032${'ab'.repeat(24)}`,
  block_header: { raw_data: { number: 50, timestamp: Number(HEAD_TIME) } },
}

const RECEIPT: unknown = JSON.parse(LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY)
const FAILED_RECEIPT: unknown = JSON.parse(
  LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY.replace('"result": "SUCCESS"', '"result": "REVERT"'),
)

/** Answers the node's solidity routes with these bodies, as a java-tron node does. */
function stubTronNode(receipt: unknown): void {
  vi.stubGlobal('fetch', (url: string) => {
    if (url === `${NODE_URL}/walletsolidity/getnowblock`) {
      return Promise.resolve(Response.json(HEAD_BLOCK))
    }
    if (url === `${NODE_URL}/walletsolidity/gettransactioninfobyid`) {
      return Promise.resolve(Response.json(receipt))
    }
    return Promise.resolve(new Response('', { status: 404 }))
  })
}

const QUERY = { id: hexToBytes(LOCAL_TRON_TRANSACTION_ID), expiration: HEAD_TIME + 60_000n }

afterEach(() => {
  vi.unstubAllGlobals()
})

test('a transaction in a solidified block that succeeded is solidified and succeeded', async () => {
  stubTronNode(RECEIPT)
  await expect(fetchTronTransactionStatus(NODE_URL, QUERY)).resolves.toEqual({
    status: 'solidified',
    outcome: 'succeeded',
    blockNumber: 44,
    includedAt: new Date(Number(RECEIPT_BLOCK_TIME)),
  })
})

test('a transaction in a solidified block that reverted is solidified and failed', async () => {
  stubTronNode(FAILED_RECEIPT)
  await expect(fetchTronTransactionStatus(NODE_URL, QUERY)).resolves.toEqual({
    status: 'solidified',
    outcome: 'failed',
    blockNumber: 44,
    includedAt: new Date(Number(RECEIPT_BLOCK_TIME)),
  })
})

test('a transaction in no solidified block before its expiration is not found', async () => {
  stubTronNode({})
  await expect(fetchTronTransactionStatus(NODE_URL, QUERY)).resolves.toEqual({
    status: 'not-found',
    expiresAt: new Date(Number(QUERY.expiration)),
    solidifiedHeadAt: new Date(Number(HEAD_TIME)),
  })
})

test.for([
  ['at', HEAD_TIME],
  ['before', HEAD_TIME - 1n],
] as const)(
  'a transaction in no solidified block expired once its expiration is %s the head',
  async ([, expiration]) => {
    stubTronNode({})
    await expect(fetchTronTransactionStatus(NODE_URL, { ...QUERY, expiration })).resolves.toEqual({
      status: 'expired',
      expiresAt: new Date(Number(expiration)),
      solidifiedHeadAt: new Date(Number(HEAD_TIME)),
    })
  },
)

test('a node that cannot be reached rejects', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
  await expect(fetchTronTransactionStatus(NODE_URL, QUERY)).rejects.toThrow('Failed to fetch')
})

test('a node that answers an HTTP failure rejects with its status', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('busy', { status: 503 })))
  await expect(fetchTronTransactionStatus(NODE_URL, QUERY)).rejects.toThrow('503')
})

test('no node is configured while the URL is blank', () => {
  expect(tronNodeUrl({ tronNodeUrl: '' })).toBeNull()
  expect(tronNodeUrl({ tronNodeUrl: '  ' })).toBeNull()
  expect(tronNodeUrl({ tronNodeUrl: ' https://nile.trongrid.io ' })).toBe(
    'https://nile.trongrid.io',
  )
})
