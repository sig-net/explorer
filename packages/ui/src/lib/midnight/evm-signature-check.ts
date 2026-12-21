import {
  type SignatureRespondedEvent,
  type SignBidirectionalEvent,
  signBidirectionalEventToSignedEvmTransaction,
  verifyEvmSignatureRespondedEvent,
} from '@sig-net/midnight'

import { checkSignature, type SignatureCheck } from '@/lib/midnight/signature-check'

/** The EVM transaction a valid signature completes. */
export interface SignedEvmTransaction {
  /**
   * The hash the request's transaction has on its EVM chain once signed with this signature. The
   * signature is part of the hashed bytes, so a request has no such hash on its own.
   */
  readonly evmTransactionHash: string
  /** The signed transaction as the raw hex a node's `eth_sendRawTransaction` takes. */
  readonly signedEvmTransaction: string
}

export type EvmSignatureCheck = SignatureCheck<SignedEvmTransaction>

export function checkEvmSignature(
  mpcRootPublicKey: string,
  request: SignBidirectionalEvent,
  response: SignatureRespondedEvent,
): EvmSignatureCheck {
  return checkSignature(mpcRootPublicKey, request, (signingKey) => {
    if (!verifyEvmSignatureRespondedEvent(request, response, signingKey.evmAddress)) {
      return null
    }
    const { hash, serialized } = signBidirectionalEventToSignedEvmTransaction(request, response)
    if (hash === null) {
      throw new Error('a signed transaction has a hash')
    }
    return { evmTransactionHash: hash, signedEvmTransaction: serialized }
  })
}
