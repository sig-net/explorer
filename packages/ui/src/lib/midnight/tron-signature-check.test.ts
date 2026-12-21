import {
  LOCAL_MPC_SECP256K1_PUBLIC_KEY_HEX as ROOT_KEY,
  LOCAL_TRON_TRANSACTION_ID,
} from '@sig-net/explorer-api/testing'
import { expect, test } from 'vitest'

import {
  EVM_SIGNED_REQUEST_FOREIGN_RESPONSE,
  EVM_SIGNED_REQUEST_MPC_ROOT_KEY,
} from './evm-sign-bidirectional-event.fixture'
import { checkTronSignature } from './tron-signature-check'
import {
  LOCAL_TRON_REQUEST as REQUEST,
  LOCAL_TRON_SIGNATURE_RESPONSE as RESPONSE,
  LOCAL_TRON_SIGNED_TRANSACTION_HEX,
  LOCAL_TRON_SIGNING_KEY as SIGNING_KEY,
} from './tron-sign-bidirectional-event.fixture'

test('the MPC`s signature is valid and yields the transaction id the Tron node knows', () => {
  expect(checkTronSignature(ROOT_KEY, REQUEST, RESPONSE)).toEqual({
    status: 'valid',
    signingKey: SIGNING_KEY,
    tronTransactionId: LOCAL_TRON_TRANSACTION_ID,
    signedTronTransaction: LOCAL_TRON_SIGNED_TRANSACTION_HEX,
  })
})

test('a signature by another key is invalid', () => {
  expect(
    checkTronSignature(ROOT_KEY, REQUEST, {
      ...EVM_SIGNED_REQUEST_FOREIGN_RESPONSE,
      requestId: RESPONSE.requestId,
    }),
  ).toEqual({ status: 'invalid', signingKey: SIGNING_KEY })
})

test('under another root key the signature is invalid', () => {
  expect(checkTronSignature(EVM_SIGNED_REQUEST_MPC_ROOT_KEY, REQUEST, RESPONSE)).toMatchObject({
    status: 'invalid',
  })
})

test('the signature is not valid for the same request on another path', () => {
  expect(
    checkTronSignature(ROOT_KEY, { ...REQUEST, path: new Uint8Array(32) }, RESPONSE),
  ).toMatchObject({ status: 'invalid' })
})
