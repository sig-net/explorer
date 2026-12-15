import type {
  ExplorerNetwork,
  ExplorerService,
  InspectedSignBidirectionalLifecycle,
} from '@sig-net/explorer-api'
import { notificationEvent, responseEvent } from '@sig-net/explorer-lib/testing'
import { lifecycleFromWire } from '@sig-net/explorer-api'
import {
  createInMemoryExplorerService,
  EXPLORER_SEED_CASES,
  explorerSeed,
  LOCAL_MPC_SECP256K1_PUBLIC_KEY_HEX,
  LOCAL_TRON_LIFECYCLE_WIRE,
  LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY,
  LOCAL_TRON_TRANSACTION_ID,
} from '@sig-net/explorer-api/testing'
import { MIDNIGHT_NETWORKS } from '@sig-net/explorer-lib'
import { bytesToHex, MidnightNetwork, SignetEventName } from '@sig-net/midnight'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'

import '@/index.css'
import { ExplorerApiProvider } from '@/components/contexts/ExplorerApiContext'
import { MidnightProvider } from '@/components/contexts/MidnightContext'
import { ThemeProvider } from '@/components/contexts/ThemeContext'
import { TooltipProvider } from '@/components/ui/tooltip'
import { truncateMiddle } from '@/lib/format'
import { DEFAULT_MIDNIGHT_NETWORK, type MidnightNetworkConfig } from '@/lib/midnight/network'
import { inspectedLifecycle } from '@/lib/midnight/inspected-sign-bidirectional-lifecycle.fixture'
import {
  EVM_SIGNED_REQUEST,
  EVM_SIGNED_REQUEST_TRANSACTION_HASH,
  EVM_SIGNED_REQUEST_ID,
  EVM_SIGNED_REQUEST_MPC_RESPONSE,
  EVM_SIGNED_REQUEST_MPC_ROOT_KEY,
  EVM_SIGNED_REQUEST_SIGNING_KEY,
} from '@/lib/midnight/evm-sign-bidirectional-event.fixture'
import { EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION } from '@/lib/midnight/evm-respond-bidirectional-event.fixture'
import {
  LOCAL_TRON_REQUEST,
  LOCAL_TRON_SIGNED_TRANSACTION_HEX,
  LOCAL_TRON_SIGNING_KEY,
} from '@/lib/midnight/tron-sign-bidirectional-event.fixture'

import { SignBidirectionalLifecycleTable } from './sign-bidirectional-lifecycle-table'
import { WithMidnightConfig } from './with-midnight-config.fixture'

const REQUEST = new Uint8Array(32).fill(0xaa)
const CALLER = new Uint8Array(32).fill(0x11)

const LOADING_TITLE = 'Loading Sig Network events'
const MISSING_NOTIFICATION =
  /No Sign Bidirectional Event on the configured Signet signer declares this request id/

/** A lifecycle found by its attestation alone, as the newest-first read finds an old request. */
function attestedOnly(): InspectedSignBidirectionalLifecycle {
  return inspectedLifecycle(
    [responseEvent(1, SignetEventName.RespondBidirectionalEvent, REQUEST, 0)],
    { failed: 'not inspected' },
  )
}

/** A lifecycle with its notification, so its row names a caller. */
function notified(): InspectedSignBidirectionalLifecycle {
  return inspectedLifecycle([notificationEvent(1, REQUEST, CALLER, 0)], {
    failed: 'not inspected',
  })
}

/**
 * {@link EVM_SIGNED_REQUEST}, notified with `inspection` and answered by the MPC's signature over it.
 */
function signed(
  inspection: Parameters<typeof inspectedLifecycle>[1],
): InspectedSignBidirectionalLifecycle {
  const lifecycle = inspectedLifecycle(
    [
      notificationEvent(1, EVM_SIGNED_REQUEST_ID, CALLER, 0),
      responseEvent(2, SignetEventName.SignatureRespondedEvent, EVM_SIGNED_REQUEST_ID, 1),
    ],
    inspection,
  )
  return {
    ...lifecycle,
    signatureRespondedEvents: lifecycle.signatureRespondedEvents.map((event) => ({
      ...event,
      record: EVM_SIGNED_REQUEST_MPC_RESPONSE,
    })),
  }
}

/** The root key that signed {@link EVM_SIGNED_REQUEST}, and no EVM or Tron node or MPC output cache. */
const EVM_SIGNED_REQUEST_CONFIG: MidnightNetworkConfig = {
  mpcRootPublicKey: EVM_SIGNED_REQUEST_MPC_ROOT_KEY,
  ethereumMainnetRpcUrl: '',
  ethereumSepoliaRpcUrl: '',
  mpcOutputCacheUrl: '',
  tronNodeUrl: '',
}

interface RowsOptions {
  readonly onExcludeCaller?: (caller: string) => void
  readonly config?: MidnightNetworkConfig
  readonly service?: ExplorerService | null
}

/** A row's link button builds its href through the router, so rows render inside one. */
function renderWithRows(
  lifecycles: readonly InspectedSignBidirectionalLifecycle[],
  {
    onExcludeCaller = () => undefined,
    config = EVM_SIGNED_REQUEST_CONFIG,
    service = null,
  }: RowsOptions = {},
) {
  const routeTree = createRootRoute({
    component: () => (
      <ThemeProvider>
        <ExplorerApiProvider service={service}>
          <MidnightProvider>
            <WithMidnightConfig config={config}>
              <TooltipProvider>
                <SignBidirectionalLifecycleTable
                  lifecycles={lifecycles}
                  emptyText="No requests match the search"
                  expandSoleRow
                  loading={false}
                  filterPanel={null}
                  activeFilterCount={0}
                  onExcludeCaller={onExcludeCaller}
                  onLoadMore={null}
                />
              </TooltipProvider>
            </WithMidnightConfig>
          </MidnightProvider>
        </ExplorerApiProvider>
      </ThemeProvider>
    ),
  })
  const router = createRouter({ routeTree, history: createMemoryHistory() })
  return render(<RouterProvider router={router} />)
}

test('an empty body shows the load while the events are read, and the empty text once they are', async () => {
  const screen = await render(
    <SignBidirectionalLifecycleTable
      lifecycles={[]}
      emptyText="No requests yet"
      expandSoleRow
      loading
      filterPanel={null}
      activeFilterCount={0}
      onExcludeCaller={() => undefined}
      onLoadMore={null}
    />,
  )
  await expect.element(screen.getByText(LOADING_TITLE)).toBeVisible()
  await expect.element(screen.getByRole('status', { name: 'Loading' })).toBeVisible()
  expect(screen.getByText('No requests yet').elements()).toHaveLength(0)

  await screen.rerender(
    <SignBidirectionalLifecycleTable
      lifecycles={[]}
      emptyText="No requests yet"
      expandSoleRow
      loading={false}
      filterPanel={null}
      activeFilterCount={0}
      onExcludeCaller={() => undefined}
      onLoadMore={null}
    />,
  )
  await expect.element(screen.getByText('No requests yet')).toBeVisible()
  expect(screen.getByText(LOADING_TITLE).elements()).toHaveLength(0)
  expect(screen.getByRole('status', { name: 'Loading' }).elements()).toHaveLength(0)
})

test('a lifecycle without its notification shows that as a verdict and the signature as pending', async () => {
  const screen = await renderWithRows([attestedOnly()])
  await expect
    .element(screen.getByRole('heading', { name: 'Signature Responded Event' }))
    .toBeVisible()
  const text = screen.container.textContent
  expect(text).toContain('no notification')
  expect(text).toContain('unknown')
  expect(text).toMatch(MISSING_NOTIFICATION)
  expect(
    screen.getByRole('button', { name: 'About the missing notification' }).elements(),
  ).toHaveLength(3)
  await expect.element(screen.getByRole('button', { name: 'Pending' })).toBeVisible()
  await expect.element(screen.getByRole('img', { name: 'Pending' })).toBeVisible()
})

test('the filter button opens the filter panel under the header and shows as pressed', async () => {
  const screen = await render(
    <SignBidirectionalLifecycleTable
      lifecycles={[]}
      emptyText="No requests yet"
      expandSoleRow={false}
      loading={false}
      filterPanel={<p>the filters</p>}
      activeFilterCount={0}
      onExcludeCaller={() => undefined}
      onLoadMore={null}
    />,
  )
  const button = screen.getByRole('button', { name: 'Filters' })
  await expect.element(button).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByText('the filters').elements()).toHaveLength(0)
  await button.hover()
  await expect.element(screen.getByText('Show more filters')).toBeVisible()
  await button.click()
  await expect.element(button).toHaveAttribute('aria-pressed', 'true')
  await expect.element(screen.getByText('the filters')).toBeVisible()
  await expect.element(screen.getByText('No requests yet')).toBeVisible()
  await button.click()
  await expect.element(button).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByText('the filters').elements()).toHaveLength(0)
})

test('the hide button beside a caller hands that caller over, and says what it does on hover', async () => {
  const onExcludeCaller = vi.fn<(caller: string) => void>()
  const screen = await renderWithRows([notified()], { onExcludeCaller })
  const button = screen.getByRole('button', { name: 'Hide all requests from this caller' })
  await button.hover()
  await expect.element(screen.getByText('Hide all requests from this caller')).toBeVisible()
  await button.click()
  expect(onExcludeCaller).toHaveBeenCalledWith('11'.repeat(32))
})

test('the filter button carries the number of active filters while there are any', async () => {
  const screen = await render(
    <SignBidirectionalLifecycleTable
      lifecycles={[]}
      emptyText="No requests yet"
      expandSoleRow={false}
      loading={false}
      filterPanel={null}
      activeFilterCount={3}
      onExcludeCaller={() => undefined}
      onLoadMore={null}
    />,
  )
  await expect.element(screen.getByText('3active filters')).toBeVisible()
  await screen.getByRole('button', { name: 'Filters' }).hover()
  await expect.element(screen.getByText('3 filters active')).toBeVisible()

  await screen.rerender(
    <SignBidirectionalLifecycleTable
      lifecycles={[]}
      emptyText="No requests yet"
      expandSoleRow={false}
      loading={false}
      filterPanel={null}
      activeFilterCount={0}
      onExcludeCaller={() => undefined}
      onLoadMore={null}
    />,
  )
  expect(screen.getByText('active filters').elements()).toHaveLength(0)
})

test('the destination cell names Ethereum, Tron, or nothing for a request whose record was not read', async () => {
  const { lifecycles } = await createInMemoryExplorerService(explorerSeed).lifecycles(
    MidnightNetwork.Preprod,
  )
  const seeded = (requestId: string) => {
    const lifecycle = lifecycles.find((candidate) => candidate.requestId === requestId)
    if (lifecycle === undefined) {
      throw new Error(`expected the seed to hold ${requestId}`)
    }
    return lifecycle
  }
  const screen = await renderWithRows([
    seeded(EXPLORER_SEED_CASES.completeRequestId),
    seeded(EXPLORER_SEED_CASES.tronRequestId),
    seeded(EXPLORER_SEED_CASES.notInspectedRequestId),
  ])
  await expect.element(screen.getByText('Tron', { exact: true })).toBeInTheDocument()
  const column = [...document.querySelectorAll('thead tr:first-child > th')].findIndex(
    (header) => header.textContent === 'Destination',
  )
  const cells = [...document.querySelectorAll('tbody tr')].map(
    (row) => row.children[column]?.textContent,
  )
  expect(cells).toEqual(['Ethereum', 'Tron', ''])
})

test('a pending response explains the wait in the terms of its destination', async () => {
  const screen = await renderWithRows([
    { ...notified(), destination: 'evm' },
    { ...notified(), destination: 'tron' },
    { ...notified(), destination: null },
  ])
  const pending = screen.getByRole('button', { name: 'Pending' }).elements()
  // Each row holds a pending signature and then a pending response.
  expect(pending).toHaveLength(6)
  for (const [index, explanation] of [
    [1, 'which takes up to 15 minutes on an EVM chain.'],
    [3, 'once the foreign transaction is solidified on Tron.'],
    [5, 'once the foreign transaction is final on its destination chain, which can take minutes.'],
  ] as const) {
    const button = pending[index]
    if (button === undefined) {
      throw new Error(`expected a pending button at ${index}`)
    }
    await userEvent.hover(button)
    await expect.element(screen.getByText(explanation, { exact: false })).toBeVisible()
    await userEvent.unhover(button)
  }
})

test('verifies a signature against the request the lifecycle carries', async () => {
  const screen = await renderWithRows([
    signed({ callChains: [], request: EVM_SIGNED_REQUEST, requestCell: null }),
  ])
  await expect.element(screen.getByText('EVM Txn Hash:')).toBeVisible()
  const text = screen.container.textContent
  expect(text).toContain(`valid for key${truncateMiddle(EVM_SIGNED_REQUEST_SIGNING_KEY.publicKey)}`)
  expect(text).not.toContain('not valid for key')
  expect(text).toContain(`EVM Txn Hash:${truncateMiddle(EVM_SIGNED_REQUEST_TRANSACTION_HASH)}`)
})

test('a failed inspection leaves the signature unverified and says why', async () => {
  const screen = await renderWithRows([signed({ failed: 'the transaction did not deserialise' })])
  await expect
    .element(
      screen.getByText('could not inspect its transaction: the transaction did not deserialise'),
    )
    .toBeVisible()
  expect(screen.container.textContent).not.toContain('valid for key')
})

test("reads the MPC output cache with the server's signer address", async () => {
  const serverSigner = 'cd'.repeat(32)
  const served: ExplorerNetwork[] = MIDNIGHT_NETWORKS.map((network) => ({
    network,
    config: {
      signerContractAddress: serverSigner,
      responderContractAddress: 'ce'.repeat(32),
      startBlock: 0,
      sourceUrl: 'https://indexer.example/api/v4/graphql',
    },
    sync: {
      state: 'synced',
      processedBlock: 1,
      processedBlockTime: null,
      tipBlock: 1,
      lastSuccessAt: null,
      error: null,
    },
  }))
  const service: ExplorerService = {
    ...createInMemoryExplorerService({ networks: [] }),
    networks: () => Promise.resolve(served),
  }
  const requested: string[] = []
  vi.stubGlobal('fetch', (url: string) => {
    requested.push(url)
    return Promise.resolve(new Response(new Uint8Array([1])))
  })
  try {
    const lifecycle = inspectedLifecycle(
      [
        notificationEvent(1, EVM_SIGNED_REQUEST_ID, EVM_SIGNED_REQUEST.sender.bytes, 0),
        responseEvent(2, SignetEventName.RespondBidirectionalEvent, EVM_SIGNED_REQUEST_ID, 1),
      ],
      { callChains: [], request: EVM_SIGNED_REQUEST, requestCell: null },
    )
    await renderWithRows(
      [
        {
          ...lifecycle,
          respondBidirectionalEvents: lifecycle.respondBidirectionalEvents.map((event) => ({
            ...event,
            record: EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION,
          })),
        },
      ],
      {
        config: {
          ...EVM_SIGNED_REQUEST_CONFIG,
          mpcRootPublicKey: EVM_SIGNED_REQUEST_MPC_ROOT_KEY,
          mpcOutputCacheUrl: 'https://cache.example/v1/',
        },
        service,
      },
    )
    await expect
      .poll(() => requested)
      .toContain(
        `https://cache.example/v1/${DEFAULT_MIDNIGHT_NETWORK}/${serverSigner}/${bytesToHex(EVM_SIGNED_REQUEST_ID)}.bin`,
      )
  } finally {
    vi.unstubAllGlobals()
  }
})

/** The stack's Tron lifecycle, checked under the stack's MPC key against the Tron node at `nodeUrl`. */
async function renderLocalTronLifecycle(nodeUrl: string) {
  return renderWithRows([lifecycleFromWire(LOCAL_TRON_LIFECYCLE_WIRE)], {
    config: {
      ...EVM_SIGNED_REQUEST_CONFIG,
      mpcRootPublicKey: LOCAL_MPC_SECP256K1_PUBLIC_KEY_HEX,
      tronNodeUrl: nodeUrl,
    },
  })
}

/**
 * Answers the solidity routes of a Tron node at `nodeUrl` as java-tron does: the newest solidified
 * block at `headTime`, and `receiptBody` for every receipt.
 */
function stubTronNode(nodeUrl: string, headTime: bigint, receiptBody: string): void {
  vi.stubGlobal('fetch', (url: string) => {
    if (url === `${nodeUrl}/walletsolidity/getnowblock`) {
      return Promise.resolve(
        Response.json({
          blockID: `0000000000000032${'ab'.repeat(24)}`,
          block_header: { raw_data: { number: 50, timestamp: Number(headTime) } },
        }),
      )
    }
    if (url === `${nodeUrl}/walletsolidity/gettransactioninfobyid`) {
      return Promise.resolve(new Response(receiptBody))
    }
    return Promise.resolve(new Response('', { status: 404 }))
  })
}

const LOCAL_TRON_EXPIRATION = LOCAL_TRON_REQUEST.txParams.expiration

test('the stack`s Tron lifecycle passes every check, its output read from the Tron receipt', async () => {
  const nodeUrl = 'https://tron-succeeded.example'
  stubTronNode(nodeUrl, LOCAL_TRON_EXPIRATION - 1n, LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY)
  try {
    const screen = await renderLocalTronLifecycle(nodeUrl)
    await expect.element(screen.getByText('Success', { exact: true })).toBeVisible()
    await expect
      .element(screen.getByText(/the solidified receipt of the transaction on the Tron node/u))
      .toBeVisible()
    const text = screen.container.textContent
    expect(text).toContain(`valid for key${truncateMiddle(LOCAL_TRON_SIGNING_KEY.publicKey)}`)
    expect(text).not.toContain('not valid for key')
    expect(text).toContain(`Tron Txn ID:${truncateMiddle(LOCAL_TRON_TRANSACTION_ID)}`)
    expect(text).toContain(truncateMiddle(LOCAL_TRON_SIGNED_TRANSACTION_HEX))
    expect(text).toContain('valid for response key')
    expect(text).not.toContain('not valid for response key')
    expect(text).toContain('The MPC attests that the foreign transaction executed')
    expect(
      screen.container
        .querySelector('a[aria-label="Open transaction on Tronscan"]')
        ?.getAttribute('href'),
    ).toBe(`https://nile.tronscan.org/#/transaction/${LOCAL_TRON_TRANSACTION_ID}`)
  } finally {
    vi.unstubAllGlobals()
  }
})

test('a failed Tron transaction shows as failed, and its receipt yields no output', async () => {
  const nodeUrl = 'https://tron-failed.example'
  stubTronNode(
    nodeUrl,
    LOCAL_TRON_EXPIRATION - 1n,
    LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY.replace('"result": "SUCCESS"', '"result": "REVERT"'),
  )
  try {
    const screen = await renderLocalTronLifecycle(nodeUrl)
    await expect.element(screen.getByText('Failed', { exact: true })).toBeVisible()
    await expect
      .element(
        screen.getByText(
          'the output from the solidified receipt of the transaction on the Tron node is not the attested one',
        ),
      )
      .toBeVisible()
    expect(screen.container.textContent).toContain('the receipt yields no output')
  } finally {
    vi.unstubAllGlobals()
  }
})

test('a Tron transaction in no solidified block past its expiration shows as expired', async () => {
  const nodeUrl = 'https://tron-expired.example'
  stubTronNode(nodeUrl, LOCAL_TRON_EXPIRATION + 1n, '{}')
  try {
    const screen = await renderLocalTronLifecycle(nodeUrl)
    await expect.element(screen.getByText('expired in no solidified block')).toBeVisible()
    await expect.element(screen.getByText('attested bytes not obtained')).toBeVisible()
    expect(screen.container.textContent).toContain('the Tron node gave no receipt')
  } finally {
    vi.unstubAllGlobals()
  }
})
