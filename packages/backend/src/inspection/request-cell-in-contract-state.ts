import { type AlignedValue, ContractState } from '@midnightntwrk/ledger-v9'
import { decodeRequestCell, type RequestCellWire } from '@sig-net/explorer-api'
import {
  bytesToHex,
  hexToBytes,
  type RequestIdHex,
  requestIdBytes,
  signetFieldNodeByPath,
} from '@sig-net/midnight'

/**
 * The request cell that the map at `requestsPath` of a contract's public state holds under
 * `requestId`, in its wire form, or null when the map holds no entry under the id.
 *
 * @param stateHex - The contract's serialised state, as the source's `contractStateAfter` serves it.
 * @throws {Error} When the state does not deserialise, the path leads to no map, the entry is no
 *   cell, or {@link decodeRequestCell} refuses the cell.
 */
export function requestCellInContractState(
  stateHex: string,
  requestsPath: readonly number[],
  requestId: RequestIdHex,
): RequestCellWire | null {
  const state = ContractState.deserialize(hexToBytes(stateHex))
  const requests = signetFieldNodeByPath(state.data, requestsPath).asMap()
  if (requests === undefined) {
    throw new Error(`the contract state holds no map at [${requestsPath.join(', ')}]`)
  }
  const entry = requests.get(requestIdKey(requestId))
  if (entry === undefined) {
    return null
  }
  const cell = entry.asCell()
  if (cell === undefined) {
    throw new Error(`the contract state holds no cell under the request id ${requestId}`)
  }
  decodeRequestCell(cell, 'the request record in the contract state')
  return { value: cell.value.map((atom) => bytesToHex(atom)), alignment: cell.alignment }
}

/**
 * The map key a Compact `Bytes<32>` request id is stored under: one atom, its trailing zero bytes
 * trimmed, as the SDK's private `requestIdType` builds it.
 */
function requestIdKey(requestId: RequestIdHex): AlignedValue {
  const bytes = requestIdBytes(requestId)
  let end = bytes.length
  while (end > 0 && bytes[end - 1] === 0) {
    end -= 1
  }
  return {
    value: [bytes.slice(0, end)],
    alignment: [{ tag: 'atom', value: { tag: 'bytes', length: 32 } }],
  }
}
