import {
  LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY,
  LOCAL_TRON_TRANSACTION_ID,
} from '@sig-net/explorer-api/testing'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-react'

import '@/index.css'
import { ExplorerApiProvider } from '@/components/contexts/ExplorerApiContext'
import { MidnightProvider } from '@/components/contexts/MidnightContext'
import { ThemeProvider } from '@/components/contexts/ThemeContext'
import { TooltipProvider } from '@/components/ui/tooltip'
import { formatLocalTimestamp } from '@/lib/format'

import { TronTransactionStatus } from './tron-transaction-status'
import { WithMidnightConfig } from './with-midnight-config.fixture'

const NODE_URL = 'https://tron.example'

// The receipt's block, 44, has the time 1797320846434: the head is six blocks of three seconds later.
const HEAD_TIME = 1_797_320_846_434 + 18_000
const HEAD_BLOCK = {
  blockID: `0000000000000032${'ab'.repeat(24)}`,
  block_header: { raw_data: { number: 50, timestamp: HEAD_TIME } },
}
const FAILED_RECEIPT_BODY = LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY.replace(
  '"result": "SUCCESS"',
  '"result": "REVERT"',
)

/** Answers the node's solidity routes as a java-tron node does, and counts the receipt reads. */
function stubTronNode(receiptBody: string): { receiptReads: () => number } {
  let receiptReads = 0
  vi.stubGlobal('fetch', (url: string) => {
    if (url === `${NODE_URL}/walletsolidity/getnowblock`) {
      return Promise.resolve(Response.json(HEAD_BLOCK))
    }
    if (url === `${NODE_URL}/walletsolidity/gettransactioninfobyid`) {
      receiptReads += 1
      return Promise.resolve(new Response(receiptBody))
    }
    return Promise.resolve(new Response('', { status: 404 }))
  })
  return { receiptReads: () => receiptReads }
}

function renderStatus(expiration: number, tronNodeUrl = NODE_URL) {
  return render(
    <ThemeProvider>
      <ExplorerApiProvider service={null}>
        <MidnightProvider>
          <WithMidnightConfig
            config={{
              mpcRootPublicKey: '',
              ethereumMainnetRpcUrl: '',
              ethereumSepoliaRpcUrl: '',
              mpcOutputCacheUrl: '',
              tronNodeUrl,
            }}
          >
            <TooltipProvider>
              <TronTransactionStatus
                transactionId={LOCAL_TRON_TRANSACTION_ID}
                expiration={BigInt(expiration)}
              />
            </TooltipProvider>
          </WithMidnightConfig>
        </MidnightProvider>
      </ExplorerApiProvider>
    </ThemeProvider>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('a transaction in a solidified block shows its outcome, block and time, and is read again on asking', async () => {
  const node = stubTronNode(LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY)
  const screen = await renderStatus(HEAD_TIME + 60_000)
  await expect.element(screen.getByText('Success', { exact: true })).toBeVisible()
  await expect.element(screen.getByText('Solidified', { exact: true })).toBeVisible()
  const text = screen.container.textContent
  expect(text).toContain('44')
  expect(text).toContain(formatLocalTimestamp(new Date(1_797_320_846_434)))
  expect(node.receiptReads()).toBe(1)
  await screen.getByRole('button', { name: 'Check the chain again' }).click()
  await expect.poll(() => node.receiptReads()).toBe(2)
  await expect.element(screen.getByText('Success', { exact: true })).toBeVisible()
})

test('a transaction that failed in a solidified block shows as failed', async () => {
  stubTronNode(FAILED_RECEIPT_BODY)
  const screen = await renderStatus(HEAD_TIME + 60_000)
  await expect.element(screen.getByText('Failed', { exact: true })).toBeVisible()
  expect(screen.container.textContent).not.toContain('Success')
})

test('a transaction in no solidified block before its expiration can still land', async () => {
  stubTronNode('{}')
  const expiration = HEAD_TIME + 60_000
  const screen = await renderStatus(expiration)
  await expect.element(screen.getByText('in no solidified block yet')).toBeVisible()
  expect(screen.container.textContent).toContain(
    `It can still land until it expires at ${formatLocalTimestamp(new Date(expiration))}.`,
  )
})

test('a transaction in no solidified block past its expiration has expired', async () => {
  stubTronNode('{}')
  const screen = await renderStatus(HEAD_TIME - 1)
  await expect.element(screen.getByText('expired in no solidified block')).toBeVisible()
  expect(screen.container.textContent).toContain('so it can never land')
})

test('a node that cannot be reached says it could not check', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
  const screen = await renderStatus(HEAD_TIME)
  await expect.element(screen.getByText('could not check: Failed to fetch')).toBeVisible()
})

test('a network with no Tron node asks nothing and says so', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
  vi.stubGlobal('fetch', fetch)
  const screen = await renderStatus(HEAD_TIME, '')
  await expect.element(screen.getByText('no Tron node configured for this network')).toBeVisible()
  expect(fetch).not.toHaveBeenCalled()
})
