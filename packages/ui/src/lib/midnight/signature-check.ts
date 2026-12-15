import { type AnySignBidirectionalEvent, SIGNET_DEFAULT_KEY_VERSION } from '@sig-net/midnight'

import { deriveRequestSigningKey, type RequestSigningKey } from '@/lib/midnight/request-signing-key'
import { parseMpcRootPublicKey } from '@/lib/midnight/network'

/**
 * Whether a posted signature is by the signing key of one request, and with a valid one, the
 * `TSignedTransaction` it completes.
 */
export type SignatureCheck<TSignedTransaction extends object> =
  /** The configured MPC root public key is not a valid key, so the request has no key to check. */
  | { readonly status: 'no-root-key' }
  /** The request names a key version the MPC serves no bidirectional request at. */
  | { readonly status: 'unsupported-key-version'; readonly keyVersion: bigint }
  /** The signature, over the request's transaction, recovers to another key. */
  | { readonly status: 'invalid'; readonly signingKey: RequestSigningKey }
  | ({ readonly status: 'valid'; readonly signingKey: RequestSigningKey } & TSignedTransaction)

/**
 * Judges a posted signature of `request` with `signedTransaction`, which returns the transaction
 * the signature completes, or null when the signature is not by the request's signing key.
 */
export function checkSignature<TSignedTransaction extends object>(
  mpcRootPublicKey: string,
  request: AnySignBidirectionalEvent,
  signedTransaction: (signingKey: RequestSigningKey, rootKey: string) => TSignedTransaction | null,
): SignatureCheck<TSignedTransaction> {
  const rootKey = parseMpcRootPublicKey(mpcRootPublicKey)
  const signingKey = rootKey === null ? null : deriveRequestSigningKey(rootKey, request)
  if (rootKey === null || signingKey === null) {
    return { status: 'no-root-key' }
  }
  if (request.keyVersion !== SIGNET_DEFAULT_KEY_VERSION) {
    return { status: 'unsupported-key-version', keyVersion: request.keyVersion }
  }
  const signed = signedTransaction(signingKey, rootKey)
  return signed === null
    ? { status: 'invalid', signingKey }
    : { status: 'valid', signingKey, ...signed }
}
