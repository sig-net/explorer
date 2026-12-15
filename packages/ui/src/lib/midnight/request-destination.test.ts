import { REQUEST_DESTINATIONS } from '@sig-net/explorer-api'
import { expect, test } from 'vitest'

import { REQUEST_DESTINATION_LABELS, parseRequestDestinationParam } from './request-destination'

test('reads each destination the backend answers by', () => {
  for (const destination of REQUEST_DESTINATIONS) {
    expect(parseRequestDestinationParam(destination)).toBe(destination)
  }
})

test('reads a value that names no destination as none', () => {
  for (const value of [undefined, null, '', 'all', 'EVM', 'ethereum', 'tron ', 1, ['tron']]) {
    expect(parseRequestDestinationParam(value)).toBeUndefined()
  }
})

test('labels Ethereum and Tron', () => {
  expect(REQUEST_DESTINATION_LABELS).toEqual({ evm: 'Ethereum', tron: 'Tron' })
})
