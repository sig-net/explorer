import {
  type AnySignBidirectionalEvent,
  asciiUnpadded,
  bytesToHex,
  type EvmCalldata,
  type EvmType2TxParams,
  isTronRequest,
  type Maybe,
  type TronTriggerSmartContractTxParams,
} from '@sig-net/midnight'

/** A Compact unsigned integer as JSON: a number while it is exactly representable, else a string. */
export type JsonInteger = number | string

/** An {@link AnySignBidirectionalEvent} as plain JSON: bytes as hex, text fields as text. */
export interface SignBidirectionalEventJson {
  keyVersion: JsonInteger
  sender: string
  path: string
  algo: number
  txParamType: number
  txParams: EvmType2TxParamsJson | TronTriggerSmartContractTxParamsJson
  executionDest: string
  signatureDest: number
  params: string
  outputDeserializationSchema: string
  respondSerializationSchema: string
}

export interface EvmType2TxParamsJson {
  chainId: JsonInteger
  nonce: JsonInteger
  maxPriorityFeePerGas: JsonInteger
  maxFeePerGas: JsonInteger
  gasLimit: JsonInteger
  to: string
  value: JsonInteger
  calldata: EvmCalldataJson | null
  accessListEntryCount: JsonInteger
  accessList: { address: string; storageKeyCount: JsonInteger; storageKeys: string[] }[]
}

export interface TronTriggerSmartContractTxParamsJson {
  refBlockBytes: string
  refBlockHash: string
  /** Milliseconds since the epoch. */
  timestamp: JsonInteger
  /** Milliseconds since the epoch. */
  expiration: JsonInteger
  feeLimit: JsonInteger
  /** The 21 bytes, `41` first. */
  contractAddress: string
  callValue: JsonInteger
  calldata: EvmCalldataJson | null
}

export interface EvmCalldataJson {
  selector: string
  noWords: JsonInteger
  words: string[]
}

export function jsonInteger(value: bigint): JsonInteger {
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value.toString()
}

/** The decoder's stand-in for a byte sequence that is not UTF-8. */
const REPLACEMENT_CHARACTER = '\uFFFD'

/** A zero-padded text field as its text, or as hex when its bytes are not text. */
function textOrHex(bytes: Uint8Array): string {
  const text = asciiUnpadded(bytes)
  return text.includes(REPLACEMENT_CHARACTER) ? bytesToHex(bytes) : text
}

function evmCalldataJson(calldata: Maybe<EvmCalldata>): EvmCalldataJson | null {
  return calldata.is_some
    ? {
        selector: bytesToHex(calldata.value.selector),
        noWords: jsonInteger(calldata.value.noWords),
        words: calldata.value.words.map(bytesToHex),
      }
    : null
}

function evmType2TxParamsJson(txParams: EvmType2TxParams): EvmType2TxParamsJson {
  return {
    chainId: jsonInteger(txParams.chainId),
    nonce: jsonInteger(txParams.nonce),
    maxPriorityFeePerGas: jsonInteger(txParams.maxPriorityFeePerGas),
    maxFeePerGas: jsonInteger(txParams.maxFeePerGas),
    gasLimit: jsonInteger(txParams.gasLimit),
    to: bytesToHex(txParams.to),
    value: jsonInteger(txParams.value),
    calldata: evmCalldataJson(txParams.calldata),
    accessListEntryCount: jsonInteger(txParams.accessListEntryCount),
    accessList: txParams.accessList.map((entry) => ({
      address: bytesToHex(entry.address),
      storageKeyCount: jsonInteger(entry.storageKeyCount),
      storageKeys: entry.storageKeys.map(bytesToHex),
    })),
  }
}

function tronTriggerSmartContractTxParamsJson(
  txParams: TronTriggerSmartContractTxParams,
): TronTriggerSmartContractTxParamsJson {
  return {
    refBlockBytes: bytesToHex(txParams.refBlockBytes),
    refBlockHash: bytesToHex(txParams.refBlockHash),
    timestamp: jsonInteger(txParams.timestamp),
    expiration: jsonInteger(txParams.expiration),
    feeLimit: jsonInteger(txParams.feeLimit),
    contractAddress: bytesToHex(txParams.contractAddress),
    callValue: jsonInteger(txParams.callValue),
    calldata: evmCalldataJson(txParams.calldata),
  }
}

export function signBidirectionalEventJson(
  event: AnySignBidirectionalEvent,
): SignBidirectionalEventJson {
  return {
    keyVersion: jsonInteger(event.keyVersion),
    sender: bytesToHex(event.sender.bytes),
    path: bytesToHex(event.path),
    algo: event.algo,
    txParamType: event.txParamType,
    txParams: isTronRequest(event)
      ? tronTriggerSmartContractTxParamsJson(event.txParams)
      : evmType2TxParamsJson(event.txParams),
    executionDest: textOrHex(event.executionDest),
    signatureDest: event.signatureDest,
    params: bytesToHex(event.params),
    outputDeserializationSchema: textOrHex(event.outputDeserializationSchema),
    respondSerializationSchema: textOrHex(event.respondSerializationSchema),
  }
}
