import { lifecycleFromWire } from '@sig-net/explorer-api'
import { LOCAL_TRON_LIFECYCLE_WIRE } from '@sig-net/explorer-api/testing'
import {
  isTronRequest,
  type RespondBidirectionalEvent,
  type SignatureRespondedEvent,
  type SignBidirectionalEvent,
  type TronTriggerSmartContractTxParams,
} from '@sig-net/midnight'

import type { RequestSigningKey } from '@/lib/midnight/request-signing-key'

const LIFECYCLE = lifecycleFromWire(LOCAL_TRON_LIFECYCLE_WIRE)
const NOTIFICATION = onlyEvent(LIFECYCLE.signBidirectionalEvents)

/** The Tron request of the local stack's Tron vault deposit, as its notification's inspection decoded it. */
export const LOCAL_TRON_REQUEST: SignBidirectionalEvent<TronTriggerSmartContractTxParams> =
  localTronRequest()

/** The requesting contract of {@link LOCAL_TRON_REQUEST}, as its notification names it. */
export const LOCAL_TRON_CALLER_ADDRESS: string = NOTIFICATION.record.callerAddress

/** The MPC's signature of {@link LOCAL_TRON_REQUEST}'s transaction. */
export const LOCAL_TRON_SIGNATURE_RESPONSE: SignatureRespondedEvent = onlyRecord(
  LIFECYCLE.signatureRespondedEvents,
)

/** The MPC's attestation of {@link LOCAL_TRON_REQUEST}'s execution, over the one byte `00`. */
export const LOCAL_TRON_ATTESTATION: RespondBidirectionalEvent = onlyRecord(
  LIFECYCLE.respondBidirectionalEvents,
)

/**
 * The key the local stack's MPC root public key derives for {@link LOCAL_TRON_REQUEST}. Its
 * EVM address is the sender of the token transfer in the transaction's receipt.
 */
export const LOCAL_TRON_SIGNING_KEY: RequestSigningKey = {
  publicKey:
    '0x04f4542b76d8de0eb7c63b4fe68a98bdd1dbbd6478383bbed3ab27187e7ba8379435288a1d7722960b2008c06aadf105d4cc0b7b7fd8a387764801faafc0d7a707',
  evmAddress: '0x664c93328bA1FA31FE1749DE8Ddeb9034aafBe0F',
  tronAddress: 'TKJ7f9cSd4sv5b27gcPHa6MSi7qa9EcJTy',
}

/** {@link LOCAL_TRON_REQUEST}'s transaction signed with {@link LOCAL_TRON_SIGNATURE_RESPONSE}. */
export const LOCAL_TRON_SIGNED_TRANSACTION_HEX =
  '0ad3010a0200222208897640d084c5930840f5b5c0c6a7345aae01081f12a9010a31747970652e676f6f676c65617069732e636f6d2f70726f746f636f6c2e54726967676572536d617274436f6e747261637412740a1541664c93328ba1fa31fe1749de8ddeb9034aafbe0f1215412ccb1d5f4a31767eb7375f7609abbbe8b84ee8bb2244a9059cbb00000000000000000000000060e86da0ff4f76b9932b080f8be7c4aab3f6b04c00000000000000000000000000000000000000000000000000000000000f424070f5d8e4c4a734900180c2d72f12413595ee81b6c6e108a57c1cf23b29a473159a92ada8c2120a0d5af6c22ca45fec79ec77228a8c223071f504d117ca91192eabf79f8cf0e00b0fddef6e29be195301'

function localTronRequest(): SignBidirectionalEvent<TronTriggerSmartContractTxParams> {
  const { inspection } = NOTIFICATION
  if ('failed' in inspection || inspection.request === null) {
    throw new Error('the local Tron notification carries no request')
  }
  if (!isTronRequest(inspection.request)) {
    throw new Error('the local Tron notification carries an EVM request')
  }
  return inspection.request
}

function onlyEvent<TEvent>(events: readonly TEvent[]): TEvent {
  const [event, ...others] = events
  if (event === undefined || others.length > 0) {
    throw new Error('the local Tron lifecycle holds one event of each kind')
  }
  return event
}

function onlyRecord<TRecord>(events: readonly { readonly record: TRecord }[]): TRecord {
  return onlyEvent(events).record
}
