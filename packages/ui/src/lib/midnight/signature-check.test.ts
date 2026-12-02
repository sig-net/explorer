import { expect, test } from 'vitest'

import {
  SIGNED_REQUEST as REQUEST,
  SIGNED_REQUEST_EVM_TRANSACTION_HASH as EVM_TRANSACTION_HASH,
  SIGNED_REQUEST_FOREIGN_RESPONSE as FOREIGN_RESPONSE,
  SIGNED_REQUEST_MPC_RESPONSE as MPC_RESPONSE,
  SIGNED_REQUEST_MPC_ROOT_KEY as REQUEST_ROOT_KEY,
  SIGNED_REQUEST_SIGNING_KEY as SIGNING_KEY,
} from './sign-bidirectional-event.fixture'
import { checkSignature } from './signature-check'

test('the signature by the request signing key is valid and yields the signed transaction', () => {
  expect(checkSignature(REQUEST_ROOT_KEY, REQUEST, MPC_RESPONSE)).toEqual({
    status: 'valid',
    signingKey: SIGNING_KEY,
    evmTransactionHash: EVM_TRANSACTION_HASH,
    // Its Keccak-256 is the hash above.
    signedEvmTransaction:
      '0x02f8b483aa36a780843b9aca008506fc23ac00830186a094575547b4b43a10086c8e812588c43b57a640628980b844a9059cbb00000000000000000000000043b14b01223465fecb212c83f96dba6e167ad7db00000000000000000000000000000000000000000000000000000000000f4240c001a0614f87206925ec1f11c103077862da20a7d82753e4779ce7318030e7f03e8643a04578f2f6c22319c394b9de3295650b55286a6058706d826d4ca2d6146e89e9d5',
  })
})

test('a signature by another key is invalid', () => {
  expect(checkSignature(REQUEST_ROOT_KEY, REQUEST, FOREIGN_RESPONSE)).toEqual({
    status: 'invalid',
    signingKey: SIGNING_KEY,
  })
})

test('the signature is not valid for the same request on another path', () => {
  const check = checkSignature(
    REQUEST_ROOT_KEY,
    { ...REQUEST, path: new Uint8Array(32) },
    MPC_RESPONSE,
  )
  expect(check.status).toBe('invalid')
})

test('an invalid root key leaves nothing to check against', () => {
  expect(checkSignature('not a key', REQUEST, MPC_RESPONSE)).toEqual({ status: 'no-root-key' })
})

test('a request at another key version is not checked', () => {
  expect(checkSignature(REQUEST_ROOT_KEY, { ...REQUEST, keyVersion: 1n }, MPC_RESPONSE)).toEqual({
    status: 'unsupported-key-version',
    keyVersion: 1n,
  })
})
