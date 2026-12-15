import { MidnightNetwork } from '@sig-net/midnight'

/** The Tronscan page of a Tron transaction, on the Tron network paired with `network`. */
export function tronscanTransactionUrl(network: MidnightNetwork, transactionId: string): string {
  return `${tronscanOrigin(network)}/#/transaction/${transactionId}`
}

/** The Tronscan page of a Tron address in base58, on the Tron network paired with `network`. */
export function tronscanAddressUrl(network: MidnightNetwork, base58Address: string): string {
  return `${tronscanOrigin(network)}/#/address/${base58Address}`
}

/** Tronscan for Midnight mainnet, Nile's Tronscan for every other Midnight network. */
function tronscanOrigin(network: MidnightNetwork): string {
  return network === MidnightNetwork.Mainnet ? 'https://tronscan.org' : 'https://nile.tronscan.org'
}
