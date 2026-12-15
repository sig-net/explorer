import {
  type AnySignBidirectionalEvent,
  decodeEvmType2SignBidirectionalEvent,
  decodeTronTriggerSmartContractSignBidirectionalEvent,
  isEvmRequest,
  isTronRequest,
  TxParamType,
} from '@sig-net/midnight'

import type { InspectedSignBidirectionalEvent, RequestCell } from './service.ts'

/**
 * Decodes a request record by its `txParamType` tag, with the decoder of that tag's
 * decomposition.
 *
 * @param what - The subject the decoders' error messages name.
 * @throws {Error} When the tag is unknown or the cell is not a decodable record of its tag.
 */
export function decodeRequestCell(cell: RequestCell, what: string): AnySignBidirectionalEvent {
  const tag = cell.value[TX_PARAM_TYPE_ATOM]
  if (tag === undefined) {
    throw new Error(`${what} ends before txParamType`)
  }
  if (tag.length > 1) {
    throw new Error(
      `${what} txParamType atom holds ${String(tag.length)} bytes, expected at most 1`,
    )
  }
  // The state layer trims trailing zeros, so an evmType2 tag (0) is an empty atom.
  const txParamType = tag[0] ?? 0
  switch (txParamType) {
    case TxParamType.evmType2:
      return decodeEvmType2SignBidirectionalEvent(cell, what)
    case TxParamType.tronTriggerSmartContract:
      return decodeTronTriggerSmartContractSignBidirectionalEvent(cell, what)
    default:
      throw new Error(`unsupported txParamType ${String(txParamType)}`)
  }
}

/** The value atom of a request record that holds its `txParamType`, in every decomposition. */
const TX_PARAM_TYPE_ATOM = 4

/** The chains a request record can target, one per decomposition the explorer decodes. */
export const REQUEST_DESTINATIONS = ['evm', 'tron'] as const

export type RequestDestination = (typeof REQUEST_DESTINATIONS)[number]

export function requestDestinationOf(request: AnySignBidirectionalEvent): RequestDestination {
  if (isEvmRequest(request)) {
    return 'evm'
  }
  if (isTronRequest(request)) {
    return 'tron'
  }
  const unknown: never = request
  throw new Error(`unsupported request record ${String(unknown)}`)
}

/**
 * The destination of a lifecycle whose notifications are `signBidirectionalEvents`, by the rule
 * `InspectedSignBidirectionalLifecycle.destination` states.
 */
export function lifecycleDestinationOf(
  signBidirectionalEvents: readonly InspectedSignBidirectionalEvent[],
): RequestDestination | null {
  for (const { inspection } of signBidirectionalEvents) {
    if (!('failed' in inspection) && inspection.request !== null) {
      return requestDestinationOf(inspection.request)
    }
  }
  return null
}
