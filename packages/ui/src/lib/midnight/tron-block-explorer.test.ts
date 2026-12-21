import { LOCAL_TRON_TRANSACTION_ID } from '@sig-net/explorer-api/testing'
import { MidnightNetwork } from '@sig-net/midnight'
import { expect, test } from 'vitest'

import { tronscanAddressUrl, tronscanTransactionUrl } from './tron-block-explorer'

const ADDRESS = 'TJCnKsPa7y5okkXvQAidZBzqx3QyQ6sxMW'

test.for([
  [MidnightNetwork.Mainnet, `https://tronscan.org/#/address/${ADDRESS}`],
  [MidnightNetwork.Preview, `https://nile.tronscan.org/#/address/${ADDRESS}`],
  [MidnightNetwork.Preprod, `https://nile.tronscan.org/#/address/${ADDRESS}`],
  [MidnightNetwork.Undeployed, `https://nile.tronscan.org/#/address/${ADDRESS}`],
] as const)('%s opens %s', ([network, url]) => {
  expect(tronscanAddressUrl(network, ADDRESS)).toBe(url)
})

test.for([
  [MidnightNetwork.Mainnet, `https://tronscan.org/#/transaction/${LOCAL_TRON_TRANSACTION_ID}`],
  [MidnightNetwork.Preprod, `https://nile.tronscan.org/#/transaction/${LOCAL_TRON_TRANSACTION_ID}`],
] as const)('a transaction on %s opens %s', ([network, url]) => {
  expect(tronscanTransactionUrl(network, LOCAL_TRON_TRANSACTION_ID)).toBe(url)
})
