import {
  buildSignedTronTransaction,
  bytesToHex,
  type SignatureRespondedEvent,
  type SignBidirectionalEvent,
  signBidirectionalEventToUnsignedTronTransaction,
  type TronTriggerSmartContractTxParams,
  verifyTronSignatureRespondedEvent,
} from '@sig-net/midnight'

import { checkSignature, type SignatureCheck } from '@/lib/midnight/signature-check'

/** The Tron transaction a valid signature completes. */
export interface SignedTronTransaction {
  /** The sha256 of the transaction's raw bytes, as hex: the digest the MPC signs. */
  readonly tronTransactionId: string
  /** The signed `Transaction` protobuf as the hex a node's `broadcasthex` takes. */
  readonly signedTronTransaction: string
}

export type TronSignatureCheck = SignatureCheck<SignedTronTransaction>

export function checkTronSignature(
  mpcRootPublicKey: string,
  request: SignBidirectionalEvent<TronTriggerSmartContractTxParams>,
  response: SignatureRespondedEvent,
): TronSignatureCheck {
  return checkSignature(mpcRootPublicKey, request, (_signingKey, rootKey) => {
    if (!verifyTronSignatureRespondedEvent(request, response, rootKey)) {
      return null
    }
    const { raw, txId } = signBidirectionalEventToUnsignedTronTransaction(request, rootKey)
    return {
      tronTransactionId: bytesToHex(txId),
      signedTronTransaction: bytesToHex(buildSignedTronTransaction(raw, response.signature)),
    }
  })
}
