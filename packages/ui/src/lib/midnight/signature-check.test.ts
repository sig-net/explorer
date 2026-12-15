import { expect, test } from 'vitest'

import {
  EVM_SIGNED_REQUEST as REQUEST,
  EVM_SIGNED_REQUEST_MPC_ROOT_KEY as ROOT_KEY,
  EVM_SIGNED_REQUEST_SIGNING_KEY as SIGNING_KEY,
} from './evm-sign-bidirectional-event.fixture'
import { checkSignature } from './signature-check'

const SIGNED = { signedTransaction: '0x01' }

test('a signed transaction makes the signature valid, with the key and the root key it got', () => {
  const calls: [unknown, string][] = []
  const check = checkSignature(` ${ROOT_KEY} `, REQUEST, (signingKey, rootKey) => {
    calls.push([signingKey, rootKey])
    return SIGNED
  })
  expect(check).toEqual({ status: 'valid', signingKey: SIGNING_KEY, ...SIGNED })
  expect(calls).toEqual([[SIGNING_KEY, ROOT_KEY]])
})

test('no signed transaction makes the signature invalid', () => {
  expect(checkSignature(ROOT_KEY, REQUEST, () => null)).toEqual({
    status: 'invalid',
    signingKey: SIGNING_KEY,
  })
})

test('an invalid root key leaves nothing to check against', () => {
  expect(checkSignature('not a key', REQUEST, () => SIGNED)).toEqual({ status: 'no-root-key' })
})

test('a request at another key version is not checked', () => {
  expect(checkSignature(ROOT_KEY, { ...REQUEST, keyVersion: 1n }, () => SIGNED)).toEqual({
    status: 'unsupported-key-version',
    keyVersion: 1n,
  })
})
