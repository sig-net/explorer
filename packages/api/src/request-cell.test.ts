import { bytesToHex, calculateRequestId, hexToBytes, isEvmRequest } from '@sig-net/midnight'
import { describe, expect, it } from 'vitest'

import { decodeRequestCell } from './request-cell.ts'
import { PREPROD_REQUEST_CELL_WIRE, PREPROD_REQUEST_ID } from './request-cell.fixture.ts'
import type { RequestCell } from './service.ts'

const WHAT = 'the test record'

describe('decodeRequestCell', () => {
  it('decodes the preprod evmType2 cell to the record its request id hashes', () => {
    const request = decodeRequestCell(preprodCellWithTag(''), WHAT)

    expect(isEvmRequest(request)).toBe(true)
    expect(bytesToHex(calculateRequestId(request))).toBe(PREPROD_REQUEST_ID)
  })

  it('reads a one byte zero tag as evmType2', () => {
    const request = decodeRequestCell(preprodCellWithTag('00'), WHAT)

    expect(isEvmRequest(request)).toBe(true)
  })

  it('hands a tag of 1 to the Tron decoder', () => {
    expect(() => decodeRequestCell(preprodCellWithTag('01'), WHAT)).toThrow(
      "the test record's calldata-word region holds a non-Bytes<32> atom",
    )
  })

  it('refuses a tag atom longer than one byte', () => {
    expect(() => decodeRequestCell(preprodCellWithTag('0000'), WHAT)).toThrow(
      'the test record txParamType atom holds 2 bytes, expected at most 1',
    )
  })

  it('refuses an unknown tag', () => {
    expect(() => decodeRequestCell(preprodCellWithTag('02'), WHAT)).toThrow(
      'unsupported txParamType 2',
    )
  })

  it('refuses a cell that ends before the tag', () => {
    const cell = preprodCellWithTag('')
    expect(() =>
      decodeRequestCell({ value: cell.value.slice(0, 4), alignment: cell.alignment }, WHAT),
    ).toThrow('the test record ends before txParamType')
  })
})

/** The preprod request cell with its tag atom set to `tagHex`. */
function preprodCellWithTag(tagHex: string): RequestCell {
  return {
    value: PREPROD_REQUEST_CELL_WIRE.value.map((atom, index) =>
      hexToBytes(index === 4 ? tagHex : atom),
    ),
    alignment: PREPROD_REQUEST_CELL_WIRE.alignment,
  }
}
