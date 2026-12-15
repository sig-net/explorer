import {
  SIGNET_DEFAULT_KEY_VERSION,
  signBidirectionalEventToSignedEvmTransaction,
  type SignatureRespondedEvent,
  type SignBidirectionalEvent,
  verifyEvmSignatureRespondedEvent,
} from '@sig-net/midnight'

import { deriveRequestSigningKey, type RequestSigningKey } from '@/lib/midnight/request-signing-key'

/** Whether a posted signature is by the signing key of one request. */
export type SignatureCheck =
  /** The configured MPC root public key is not a valid key, so the request has no key to check. */
  | { readonly status: 'no-root-key' }
  /** The request names a key version the MPC serves no bidirectional request at. */
  | { readonly status: 'unsupported-key-version'; readonly keyVersion: bigint }
  /** The signature, over the request's transaction, recovers to another key. */
  | { readonly status: 'invalid'; readonly signingKey: RequestSigningKey }
  | {
      readonly status: 'valid'
      readonly signingKey: RequestSigningKey
      /**
       * The hash the request's transaction has on its EVM chain once signed with this signature. The
       * signature is part of the hashed bytes, so a request has no such hash on its own.
       */
      readonly evmTransactionHash: string
      /** The signed transaction as the raw hex a node's `eth_sendRawTransaction` takes. */
      readonly signedEvmTransaction: string
    }

export function checkSignature(
  mpcRootPublicKey: string,
  request: SignBidirectionalEvent,
  response: SignatureRespondedEvent,
): SignatureCheck {
  const signingKey = deriveRequestSigningKey(mpcRootPublicKey, request)
  if (signingKey === null) {
    return { status: 'no-root-key' }
  }
  if (request.keyVersion !== SIGNET_DEFAULT_KEY_VERSION) {
    return { status: 'unsupported-key-version', keyVersion: request.keyVersion }
  }
  if (!verifyEvmSignatureRespondedEvent(request, response, signingKey.evmAddress)) {
    return { status: 'invalid', signingKey }
  }
  const { hash, serialized } = signBidirectionalEventToSignedEvmTransaction(request, response)
  if (hash === null) {
    throw new Error('a signed transaction has a hash')
  }
  return {
    status: 'valid',
    signingKey,
    evmTransactionHash: hash,
    signedEvmTransaction: serialized,
  }
}
