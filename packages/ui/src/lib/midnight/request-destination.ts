import { REQUEST_DESTINATIONS, type RequestDestination } from '@sig-net/explorer-api'

/** The name the list shows for each destination: Ethereum covers mainnet and Sepolia alike. */
export const REQUEST_DESTINATION_LABELS: Readonly<Record<RequestDestination, string>> = {
  evm: 'Ethereum',
  tron: 'Tron',
}

/** A `destination` query value as a destination, or undefined when it names none. */
export function parseRequestDestinationParam(value: unknown): RequestDestination | undefined {
  return REQUEST_DESTINATIONS.find((destination) => destination === value)
}
