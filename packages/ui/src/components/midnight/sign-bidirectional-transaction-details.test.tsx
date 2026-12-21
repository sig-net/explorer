import type {
  InspectedSignBidirectionalEvent,
  SignBidirectionalInspection,
} from '@sig-net/explorer-api'
import { lifecycleFromWire } from '@sig-net/explorer-api'
import {
  LOCAL_MPC_SECP256K1_PUBLIC_KEY_HEX,
  LOCAL_TRON_LIFECYCLE_WIRE,
} from '@sig-net/explorer-api/testing'
import { notificationEvent } from '@sig-net/explorer-lib/testing'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-react'

import '@/index.css'
import { ExplorerApiProvider } from '@/components/contexts/ExplorerApiContext'
import { MidnightProvider } from '@/components/contexts/MidnightContext'
import { ThemeProvider } from '@/components/contexts/ThemeContext'
import { TooltipProvider } from '@/components/ui/tooltip'
import { truncateMiddle } from '@/lib/format'
import { inspectedLifecycle } from '@/lib/midnight/inspected-sign-bidirectional-lifecycle.fixture'
import {
  EVM_SIGNED_REQUEST,
  EVM_SIGNED_REQUEST_ID,
} from '@/lib/midnight/evm-sign-bidirectional-event.fixture'

import {
  LOCAL_TRON_REQUEST,
  LOCAL_TRON_SIGNING_KEY,
} from '@/lib/midnight/tron-sign-bidirectional-event.fixture'

import { SignBidirectionalTransactionDetails } from './sign-bidirectional-transaction-details'
import { WithMidnightConfig } from './with-midnight-config.fixture'

const CALLER = 'ca'.repeat(32)
const SIGNER = '51'.repeat(32)

function inspectedNotification(
  inspection: SignBidirectionalInspection,
): InspectedSignBidirectionalEvent {
  const [event] = inspectedLifecycle(
    [notificationEvent(1, EVM_SIGNED_REQUEST_ID, new Uint8Array(32).fill(0xca), 0)],
    inspection,
  ).signBidirectionalEvents
  if (event === undefined) {
    throw new Error('expected a notification')
  }
  return event
}

function renderDetails(event: InspectedSignBidirectionalEvent, mpcRootPublicKey = '') {
  return render(
    <ThemeProvider>
      <ExplorerApiProvider service={null}>
        <MidnightProvider>
          <WithMidnightConfig
            config={{
              mpcRootPublicKey,
              ethereumMainnetRpcUrl: '',
              ethereumSepoliaRpcUrl: '',
              mpcOutputCacheUrl: '',
              tronNodeUrl: '',
            }}
          >
            <TooltipProvider>
              <SignBidirectionalTransactionDetails event={event} />
            </TooltipProvider>
          </WithMidnightConfig>
        </MidnightProvider>
      </ExplorerApiProvider>
    </ThemeProvider>,
  )
}

test('shows the call chains and the request of an inspection', async () => {
  const screen = await renderDetails(
    inspectedNotification({
      callChains: [
        {
          entryPoint: 'sendDeposit',
          address: CALLER,
          fallible: true,
          calls: [{ entryPoint: 'signBidirectional', address: SIGNER, fallible: true, calls: [] }],
        },
      ],
      request: EVM_SIGNED_REQUEST,
      requestCell: null,
    }),
  )
  await expect.element(screen.getByRole('heading', { name: 'Call Chain' })).toBeVisible()
  await expect.element(screen.getByText('sendDeposit', { exact: true })).toBeVisible()
  await expect.element(screen.getByText('signBidirectional', { exact: true })).toBeVisible()
  await expect
    .element(screen.getByRole('heading', { name: 'Request at Path in Caller' }))
    .toBeVisible()
  const text = screen.container.textContent
  expect(text).toContain('caca...caca')
  expect(text).toContain('5151...5151')
  expect(text).toContain('11155111')
  expect(text).not.toContain('stores no request')
})

test('shows the stack`s Tron request with its signing key, Tron address and Tronscan link', async () => {
  const [event] = lifecycleFromWire(LOCAL_TRON_LIFECYCLE_WIRE).signBidirectionalEvents
  if (event === undefined) {
    throw new Error('expected the Tron lifecycle to hold its notification')
  }
  const screen = await renderDetails(event, LOCAL_MPC_SECP256K1_PUBLIC_KEY_HEX)
  await expect.element(screen.getByText(LOCAL_TRON_SIGNING_KEY.tronAddress ?? '')).toBeVisible()
  const tronscanLink = screen.container.querySelector(
    'a[aria-label="Open signing key address on Tronscan"]',
  )
  expect(tronscanLink?.getAttribute('href')).toBe(
    `https://nile.tronscan.org/#/address/${LOCAL_TRON_SIGNING_KEY.tronAddress ?? ''}`,
  )
  const text = screen.container.textContent
  expect(text).toContain(truncateMiddle(LOCAL_TRON_SIGNING_KEY.publicKey))
  expect(text).toContain(LOCAL_TRON_REQUEST.txParams.expiration.toString())
  expect(text).not.toContain('Etherscan')
})

test('shows the reason of a failed inspection', async () => {
  const screen = await renderDetails(
    inspectedNotification({ failed: 'the transaction did not deserialise' }),
  )
  await expect
    .element(
      screen.getByText('Could not inspect the transaction: the transaction did not deserialise'),
    )
    .toBeVisible()
  expect(screen.getByRole('heading', { name: 'Call Chain' }).elements()).toHaveLength(0)
})
