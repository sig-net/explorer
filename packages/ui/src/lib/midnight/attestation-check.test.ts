import {
  LOCAL_MPC_SECP256K1_PUBLIC_KEY_HEX as LOCAL_ROOT_KEY,
  LOCAL_TRON_OUTPUT_CACHE_OBJECT_HEX,
  LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY,
  LOCAL_TRON_TRANSACTION_ID,
} from '@sig-net/explorer-api/testing'
import { bytesToHex, EvmTraceOutputKind, hexToBytes, OutputKind } from '@sig-net/midnight'
import { expect, test, vi } from 'vitest'

import { type AttestedExecution, checkAttestation, checkAttestedOutput } from './attestation-check'
import {
  EVM_SIGNED_REQUEST_ATTESTATION_BLOCK_HEIGHT,
  EVM_SIGNED_REQUEST_EMPTY_OUTPUT_ATTESTATIONS,
  EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION,
  EVM_SIGNED_REQUEST_FOREIGN_KEY_ATTESTATION,
  EVM_SIGNED_REQUEST_RESPONSE_KEY,
} from './evm-respond-bidirectional-event.fixture'
import {
  EVM_SIGNED_REQUEST,
  EVM_SIGNED_REQUEST_MPC_ROOT_KEY,
} from './evm-sign-bidirectional-event.fixture'
import type { TransactionOutput } from './transaction-output'
import { loadTronTransactionOutput } from './tron-transaction-output'
import {
  LOCAL_TRON_ATTESTATION,
  LOCAL_TRON_CALLER_ADDRESS,
  LOCAL_TRON_REQUEST,
} from './tron-sign-bidirectional-event.fixture'

const EVM_SIGNED_REQUEST_CALLER = bytesToHex(EVM_SIGNED_REQUEST.sender.bytes)

const TRUE_WORD = `0x${'0'.repeat(63)}1`
const FALSE_WORD = `0x${'0'.repeat(64)}`

function traced(returnData: string): AttestedExecution {
  return {
    status: 'evm-traced',
    request: EVM_SIGNED_REQUEST,
    transactionOutput: { status: 'read', trace: { kind: EvmTraceOutputKind.Output, returnData } },
  }
}

function cached(serializedOutput: Uint8Array): AttestedExecution {
  return { status: 'cached', serializedOutput }
}

test('an attestation by the response key is valid for every output kind, with no output consulted', () => {
  for (const attestation of [
    EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION,
    ...Object.values(EVM_SIGNED_REQUEST_EMPTY_OUTPUT_ATTESTATIONS),
  ]) {
    expect(
      checkAttestation(EVM_SIGNED_REQUEST_MPC_ROOT_KEY, EVM_SIGNED_REQUEST_CALLER, attestation),
    ).toEqual({
      status: 'valid',
      responseKey: EVM_SIGNED_REQUEST_RESPONSE_KEY,
      outputKind: attestation.outputKind,
      blockHeight: EVM_SIGNED_REQUEST_ATTESTATION_BLOCK_HEIGHT,
      output: null,
    })
  }
})

test('an attestation by another key, or altered after signing, is invalid', () => {
  expect(
    checkAttestation(
      EVM_SIGNED_REQUEST_MPC_ROOT_KEY,
      EVM_SIGNED_REQUEST_CALLER,
      EVM_SIGNED_REQUEST_FOREIGN_KEY_ATTESTATION,
    ),
  ).toMatchObject({
    status: 'invalid',
    responseKey: EVM_SIGNED_REQUEST_RESPONSE_KEY,
  })
  const failed = EVM_SIGNED_REQUEST_EMPTY_OUTPUT_ATTESTATIONS[OutputKind.failed]
  for (const altered of [
    { ...failed, outputKind: OutputKind.executed },
    { ...failed, blockHeight: EVM_SIGNED_REQUEST_ATTESTATION_BLOCK_HEIGHT + 1n },
    { ...failed, serializedOutputLength: 1n },
    { ...failed, outputHash: EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION.outputHash },
  ]) {
    expect(
      checkAttestation(EVM_SIGNED_REQUEST_MPC_ROOT_KEY, EVM_SIGNED_REQUEST_CALLER, altered),
    ).toMatchObject({ status: 'invalid' })
  }
})

test('an invalid root key checks nothing', () => {
  expect(
    checkAttestation('', EVM_SIGNED_REQUEST_CALLER, EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION),
  ).toEqual({ status: 'no-root-key' })
})

test('the traced return data is the attested output, decoded beside the bytes', () => {
  expect(
    checkAttestedOutput(EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION, traced(TRUE_WORD)),
  ).toEqual({
    status: 'attested',
    source: 'evm-node',
    decodedOutput: { success: true },
    serializedOutput: new Uint8Array([1]),
  })
})

test('the cached bytes are the attested output, which carries no decoded output', () => {
  expect(
    checkAttestedOutput(EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION, cached(new Uint8Array([1]))),
  ).toEqual({
    status: 'attested',
    source: 'mpc-cache',
    decodedOutput: null,
    serializedOutput: new Uint8Array([1]),
  })
})

test('cached bytes of another hash or width are a mismatch', () => {
  expect(
    checkAttestedOutput(EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION, cached(new Uint8Array([0]))),
  ).toEqual({
    status: 'mismatch',
    source: 'mpc-cache',
    reason: 'the MPC cache holds bytes of another hash for this request',
  })
  expect(
    checkAttestedOutput(
      EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION,
      cached(new Uint8Array([1, 1])),
    ),
  ).toEqual({
    status: 'mismatch',
    source: 'mpc-cache',
    reason: 'the MPC cache holds 2 bytes, and the attestation declares 1 for this request',
  })
})

test('a trace that yields another output, no output or no respond output is a mismatch', () => {
  expect(
    checkAttestedOutput(EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION, traced(FALSE_WORD)),
  ).toEqual({
    status: 'mismatch',
    source: 'evm-node',
    reason: 'the trace yields an output of another hash',
  })
  expect(
    checkAttestedOutput(EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION, traced('0x1234')),
  ).toMatchObject({
    status: 'mismatch',
    reason: expect.stringMatching(
      /^the traced return data yields no respond output: .*not whole ABI words/,
    ),
  })
  expect(
    checkAttestedOutput(EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION, {
      status: 'evm-traced',
      request: EVM_SIGNED_REQUEST,
      transactionOutput: { status: 'unreadable', reason: 'the call reverted' },
    }),
  ).toEqual({
    status: 'mismatch',
    source: 'evm-node',
    reason: 'the traced transaction yields no output: the call reverted',
  })
})

test('with no output obtained the check is unavailable, with the reason', () => {
  expect(
    checkAttestedOutput(EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION, {
      status: 'unavailable',
      reason: 'gated',
    }),
  ).toEqual({ status: 'unavailable', reason: 'gated' })
})

function fromTronReceipt(transactionOutput: TransactionOutput): AttestedExecution {
  return { status: 'tron-receipt', request: LOCAL_TRON_REQUEST, transactionOutput }
}

/** The output the stack's receipt yields, read through a Tron node that answers with it. */
async function localTronReceiptOutput(): Promise<TransactionOutput> {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY)))
  try {
    return await loadTronTransactionOutput('https://tron.example', LOCAL_TRON_TRANSACTION_ID)
  } finally {
    vi.unstubAllGlobals()
  }
}

test('the stack`s Tron attestation is by its response key, over an executed output', () => {
  expect(
    checkAttestation(LOCAL_ROOT_KEY, LOCAL_TRON_CALLER_ADDRESS, LOCAL_TRON_ATTESTATION),
  ).toMatchObject({ status: 'valid', outputKind: OutputKind.executed })
})

test('the Tron receipt`s return data is the attested output, read from the tron-node', async () => {
  const execution = fromTronReceipt(await localTronReceiptOutput())
  expect(checkAttestedOutput(LOCAL_TRON_ATTESTATION, execution)).toEqual({
    status: 'attested',
    source: 'tron-node',
    decodedOutput: { success: false },
    serializedOutput: new Uint8Array([0]),
  })
})

test('the stack`s cached Tron output is the attested output', () => {
  expect(
    checkAttestedOutput(
      LOCAL_TRON_ATTESTATION,
      cached(hexToBytes(LOCAL_TRON_OUTPUT_CACHE_OBJECT_HEX)),
    ),
  ).toMatchObject({ status: 'attested', source: 'mpc-cache' })
})

test('a Tron receipt that yields another output or none is a mismatch from the tron-node', () => {
  expect(
    checkAttestedOutput(
      LOCAL_TRON_ATTESTATION,
      fromTronReceipt({
        status: 'read',
        trace: { kind: EvmTraceOutputKind.Output, returnData: hexToBytes(TRUE_WORD) },
      }),
    ),
  ).toEqual({
    status: 'mismatch',
    source: 'tron-node',
    reason: 'the receipt yields an output of another hash',
  })
  expect(
    checkAttestedOutput(
      LOCAL_TRON_ATTESTATION,
      fromTronReceipt({ status: 'unreadable', reason: 'the call reverted (REVERT)' }),
    ),
  ).toEqual({
    status: 'mismatch',
    source: 'tron-node',
    reason: 'the receipt yields no output: the call reverted (REVERT)',
  })
  expect(
    checkAttestedOutput(
      LOCAL_TRON_ATTESTATION,
      fromTronReceipt({
        status: 'read',
        trace: { kind: EvmTraceOutputKind.Output, returnData: hexToBytes('0x1234') },
      }),
    ),
  ).toMatchObject({
    status: 'mismatch',
    source: 'tron-node',
    reason: expect.stringMatching(/^the return data of the receipt yields no respond output: /),
  })
})
