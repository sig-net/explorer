import { expect, test } from 'vitest'

import { EVM_SIGNED_REQUEST } from './evm-sign-bidirectional-event.fixture'
import { signBidirectionalEventJson } from './sign-bidirectional-event-json'
import { LOCAL_TRON_REQUEST } from './tron-sign-bidirectional-event.fixture'

test('a padded text field renders as its text', () => {
  expect(signBidirectionalEventJson(EVM_SIGNED_REQUEST).executionDest).toBe('eip155:1')
})

test('a field whose bytes are not text renders as hex, padding included', () => {
  const executionDest = new Uint8Array(32)
  executionDest.set([0xff, 0xfe, 0x00, 0x41])
  expect(signBidirectionalEventJson({ ...EVM_SIGNED_REQUEST, executionDest }).executionDest).toBe(
    `fffe0041${'00'.repeat(28)}`,
  )
})

test('a Tron record renders its Tron transaction fields', () => {
  const json = signBidirectionalEventJson(LOCAL_TRON_REQUEST)
  expect(json).toMatchObject({ txParamType: 1, executionDest: 'tron:728126428' })
  expect(json.txParams).toEqual({
    refBlockBytes: '0022',
    refBlockHash: '897640d084c59308',
    timestamp: 1797319634037,
    expiration: 1797323234037,
    feeLimit: 100000000,
    contractAddress: '412ccb1d5f4a31767eb7375f7609abbbe8b84ee8bb',
    callValue: 0,
    calldata: {
      selector: 'a9059cbb',
      noWords: 2,
      words: [
        '00000000000000000000000060e86da0ff4f76b9932b080f8be7c4aab3f6b04c',
        '00000000000000000000000000000000000000000000000000000000000f4240',
      ],
    },
  })
})
