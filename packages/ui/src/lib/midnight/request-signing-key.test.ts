import { LOCAL_MPC_SECP256K1_PUBLIC_KEY_HEX } from '@sig-net/explorer-api/testing'
import { expect, test } from 'vitest'

import { deriveRequestSigningKey } from './request-signing-key'
import {
  EVM_SIGNED_REQUEST,
  EVM_SIGNED_REQUEST_MPC_ROOT_KEY,
  EVM_SIGNED_REQUEST_SIGNING_KEY,
} from './evm-sign-bidirectional-event.fixture'
import { LOCAL_TRON_REQUEST, LOCAL_TRON_SIGNING_KEY } from './tron-sign-bidirectional-event.fixture'

test('an EVM request`s key carries its EVM address and no Tron address', () => {
  const key = deriveRequestSigningKey(EVM_SIGNED_REQUEST_MPC_ROOT_KEY, EVM_SIGNED_REQUEST)
  expect(key).toEqual(EVM_SIGNED_REQUEST_SIGNING_KEY)
  expect(key?.tronAddress).toBeNull()
})

test('a Tron request`s key carries its Tron address in base58', () => {
  const key = deriveRequestSigningKey(LOCAL_MPC_SECP256K1_PUBLIC_KEY_HEX, LOCAL_TRON_REQUEST)
  expect(key).toEqual(LOCAL_TRON_SIGNING_KEY)
  expect(key?.tronAddress).toMatch(/^T[1-9A-HJ-NP-Za-km-z]{33}$/u)
})

test.for(['', 'not a key'])('the root key %j derives nothing', (mpcRootPublicKey) => {
  expect(deriveRequestSigningKey(mpcRootPublicKey, EVM_SIGNED_REQUEST)).toBeNull()
})
