import type { RequestDestination } from '@sig-net/explorer-api'
import { OutputKind } from '@sig-net/midnight'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-react'

import '@/index.css'
import { ThemeProvider } from '@/components/contexts/ThemeContext'
import { TooltipProvider } from '@/components/ui/tooltip'
import { truncateMiddle } from '@/lib/format'
import type { AttestationCheck as AttestationCheckResult } from '@/lib/midnight/attestation-check'

import { AttestationCheck } from './attestation-check'

const RESPONSE_KEY = `0x04${'ab'.repeat(64)}`

function renderCheck(
  check: AttestationCheckResult,
  destination: RequestDestination | null = 'evm',
) {
  return render(
    <ThemeProvider>
      <TooltipProvider>
        <AttestationCheck
          checks={{ status: 'checked', checks: new Map([[7, check]]) }}
          eventId={7}
          destination={destination}
        />
      </TooltipProvider>
    </ThemeProvider>,
  )
}

test('a valid executed attestation shows its verdict, bytes, source and decoded output', async () => {
  const screen = await renderCheck({
    status: 'valid',
    responseKey: RESPONSE_KEY,
    outputKind: OutputKind.executed,
    blockHeight: 9_000_000n,
    output: {
      status: 'attested',
      source: 'evm-node',
      decodedOutput: { success: true },
      serializedOutput: new Uint8Array([1]),
    },
  })
  await expect
    .element(
      screen.getByText(
        'The MPC attests that the foreign transaction executed, finalised in target block 9000000.',
      ),
    )
    .toBeVisible()
  await expect.element(screen.getByText(truncateMiddle(RESPONSE_KEY))).toBeVisible()
  await expect.element(screen.getByText('01', { exact: true })).toBeVisible()
  await expect.element(screen.getByText('Recovered Output', { exact: true })).toBeVisible()
  const text = screen.container.textContent
  expect(text).toContain('valid for response key')
  expect(text).not.toContain('not valid for response key')
  expect(text).toContain('Output Source:a trace of the transaction on the EVM node')
})

test('an output read from a Tron receipt names the Tron node as its source', async () => {
  const screen = await renderCheck(
    {
      status: 'valid',
      responseKey: RESPONSE_KEY,
      outputKind: OutputKind.executed,
      blockHeight: 44n,
      output: {
        status: 'attested',
        source: 'tron-node',
        decodedOutput: { success: false },
        serializedOutput: new Uint8Array([0]),
      },
    },
    'tron',
  )
  await expect.element(screen.getByText('00', { exact: true })).toBeVisible()
  expect(screen.container.textContent).toContain(
    'Output Source:the solidified receipt of the transaction on the Tron node',
  )
})

test.for([
  [
    OutputKind.failed,
    'The MPC attests that the foreign transaction reverted, finalised in target block 12, so there is no output.',
  ],
  [
    OutputKind.unviable,
    "The MPC attests that another transaction, finalised in target block 12, took the request's nonce, so the requested transaction cannot execute and there is no output.",
  ],
] as const)(
  'a valid attestation of output kind %s over an empty output shows its verdict and no source',
  async ([outputKind, verdict]) => {
    const screen = await renderCheck({
      status: 'valid',
      responseKey: RESPONSE_KEY,
      outputKind,
      blockHeight: 12n,
      output: null,
    })
    await expect.element(screen.getByText(verdict, { exact: true })).toBeVisible()
    await expect.element(screen.getByText('none', { exact: true })).toBeVisible()
    const text = screen.container.textContent
    expect(text).not.toContain('Output Source:')
    expect(text).not.toContain('Recovered Output')
  },
)

test.for([
  [
    'tron',
    OutputKind.unviable,
    'The MPC attests that the requested transaction is in no finalised block and that finalised target block 12 is past its expiration, so it cannot execute and there is no output.',
  ],
  [
    'tron',
    OutputKind.failed,
    'The MPC attests that the foreign transaction failed, finalised in target block 12, so there is no output.',
  ],
  [
    null,
    OutputKind.unviable,
    'The MPC attests that the requested transaction cannot execute, settled by finalised target block 12, so there is no output.',
  ],
] as const)(
  'a valid attestation of a %s request of output kind %s reads by that destination',
  async ([destination, outputKind, verdict]) => {
    const screen = await renderCheck(
      { status: 'valid', responseKey: RESPONSE_KEY, outputKind, blockHeight: 12n, output: null },
      destination,
    )
    await expect.element(screen.getByText(verdict, { exact: true })).toBeVisible()
    expect(screen.container.textContent).not.toContain('nonce')
  },
)

test('a valid attestation whose obtained output is not the attested one says so', async () => {
  const screen = await renderCheck({
    status: 'valid',
    responseKey: RESPONSE_KEY,
    outputKind: OutputKind.executed,
    blockHeight: 12n,
    output: { status: 'mismatch', source: 'mpc-cache', reason: 'the MPC cache holds 2 bytes' },
  })
  await expect.element(screen.getByText('the MPC cache holds 2 bytes')).toBeVisible()
  const text = screen.container.textContent
  expect(text).toContain('valid for response key')
  expect(text).toContain('the output from the MPC output cache is not the attested one')
  expect(text).not.toContain('Attested Bytes')
})

test('a valid attestation with no output obtained says why', async () => {
  const screen = await renderCheck({
    status: 'valid',
    responseKey: RESPONSE_KEY,
    outputKind: OutputKind.executed,
    blockHeight: 12n,
    output: { status: 'unavailable', reason: 'gated' },
  })
  await expect.element(screen.getByText(/could not be obtained: gated/u)).toBeVisible()
  expect(screen.container.textContent).toContain('attested bytes not obtained')
  expect(screen.container.textContent).toContain('debug_traceTransaction')
})

test('a Tron attestation with no output obtained points at the Tron node', async () => {
  const screen = await renderCheck(
    {
      status: 'valid',
      responseKey: RESPONSE_KEY,
      outputKind: OutputKind.executed,
      blockHeight: 12n,
      output: { status: 'unavailable', reason: 'no Tron node is configured for this network' },
    },
    'tron',
  )
  await expect.element(screen.getByText(/set a Tron node in the configuration/u)).toBeVisible()
  expect(screen.container.textContent).not.toContain('debug_traceTransaction')
})

test('an invalid attestation shows the reason', async () => {
  const screen = await renderCheck({
    status: 'invalid',
    responseKey: RESPONSE_KEY,
    reason: 'the attestation is not over the traced output',
  })
  await expect
    .element(screen.getByText('the attestation is not over the traced output'))
    .toBeVisible()
  expect(screen.container.textContent).toContain('not valid for response key')
})

test('an event with no check yet shows no verdict', async () => {
  const screen = await render(
    <TooltipProvider>
      <AttestationCheck checks={{ status: 'loading' }} eventId={7} destination="evm" />
    </TooltipProvider>,
  )
  await expect.element(screen.getByText('Attestation Check')).toBeVisible()
  expect(screen.container.textContent).not.toContain('valid for response key')
})
