import {
  type AnySignBidirectionalEvent,
  decodeEvmType2SignBidirectionalEvent,
  decodeTronTriggerSmartContractSignBidirectionalEvent,
  TxParamType,
} from '@sig-net/midnight'

import type { RequestCell } from './service.ts'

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
