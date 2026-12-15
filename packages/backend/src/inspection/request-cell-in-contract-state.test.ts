import { decodeRequestCell } from '@sig-net/explorer-api'
import { LOCAL_TRON_REQUEST_ID } from '@sig-net/explorer-api/testing'
import {
  calculateRequestId,
  hexToBytes,
  isTronRequest,
  parseRequestIdHex,
  requestIdHex,
} from '@sig-net/midnight'
import { describe, expect, it } from 'vitest'

import { requestCellInContractState } from './request-cell-in-contract-state.ts'
import {
  LOCAL_TRON_VAULT_REQUESTS_PATH,
  LOCAL_TRON_VAULT_STATE_AFTER_SIGN_BIDIRECTIONAL_HEX,
} from './sign-bidirectional-transaction-inspection.fixture.ts'

const LOCAL_TRON_REQUEST_ID_HEX = parseRequestIdHex(LOCAL_TRON_REQUEST_ID)

describe('requestCellInContractState', () => {
  it('finds the Tron request record the vault holds under its id', () => {
    const cell = requestCellInContractState(
      LOCAL_TRON_VAULT_STATE_AFTER_SIGN_BIDIRECTIONAL_HEX,
      LOCAL_TRON_VAULT_REQUESTS_PATH,
      LOCAL_TRON_REQUEST_ID_HEX,
    )
    if (cell === null) {
      throw new Error('the state holds no cell under the request id')
    }
    const record = decodeRequestCell(
      { value: cell.value.map((atom) => hexToBytes(atom)), alignment: cell.alignment },
      'the cell read from the state',
    )
    expect(isTronRequest(record)).toBe(true)
    expect(requestIdHex(calculateRequestId(record))).toBe(LOCAL_TRON_REQUEST_ID_HEX)
  })

  it('answers null under an id the map does not hold', () => {
    expect(
      requestCellInContractState(
        LOCAL_TRON_VAULT_STATE_AFTER_SIGN_BIDIRECTIONAL_HEX,
        LOCAL_TRON_VAULT_REQUESTS_PATH,
        parseRequestIdHex('a1'.repeat(32)),
      ),
    ).toBeNull()
  })

  it('throws on bytes that are no contract state', () => {
    expect(() =>
      requestCellInContractState(
        'deadbeef',
        LOCAL_TRON_VAULT_REQUESTS_PATH,
        LOCAL_TRON_REQUEST_ID_HEX,
      ),
    ).toThrow('Unable to deserialize ContractState')
  })

  it('throws on a path that leads to no map', () => {
    expect(() =>
      requestCellInContractState(
        LOCAL_TRON_VAULT_STATE_AFTER_SIGN_BIDIRECTIONAL_HEX,
        [2],
        LOCAL_TRON_REQUEST_ID_HEX,
      ),
    ).toThrow('the contract state holds no map at [2]')
    expect(() =>
      requestCellInContractState(
        LOCAL_TRON_VAULT_STATE_AFTER_SIGN_BIDIRECTIONAL_HEX,
        [2, 99],
        LOCAL_TRON_REQUEST_ID_HEX,
      ),
    ).toThrow('out of range')
  })

  it('throws on a cell under the id that is no request record', () => {
    // The vault keeps a second map under request ids at [2, 1], whose cells are not request records.
    expect(() =>
      requestCellInContractState(
        LOCAL_TRON_VAULT_STATE_AFTER_SIGN_BIDIRECTIONAL_HEX,
        [2, 1],
        LOCAL_TRON_REQUEST_ID_HEX,
      ),
    ).toThrow('the request record in the contract state ends before txParamType')
  })
})
