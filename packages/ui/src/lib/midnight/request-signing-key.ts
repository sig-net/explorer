import {
  type AnySignBidirectionalEvent,
  deriveSignBidirectionalEventSignerEvmAddress,
  deriveSignBidirectionalEventSignerTronAddress,
  deriveSignBidirectionalEventSigningKey,
  formatSecp256k1PublicKey,
  isTronRequest,
} from '@sig-net/midnight'

import { parseMpcRootPublicKey } from '@/lib/midnight/network'

/** The key the MPC signs a request's transaction with. */
export interface RequestSigningKey {
  /** Uncompressed SEC1 hex with a `0x` prefix. */
  readonly publicKey: string
  readonly evmAddress: string
  /** For a Tron request, the base58 address its transaction is sent from, else null. */
  readonly tronAddress: string | null
}

/** A request's signing key, or null while the configured MPC root public key is not a valid key. */
export function deriveRequestSigningKey(
  mpcRootPublicKey: string,
  request: AnySignBidirectionalEvent,
): RequestSigningKey | null {
  const rootKey = parseMpcRootPublicKey(mpcRootPublicKey)
  return rootKey === null
    ? null
    : {
        publicKey: formatSecp256k1PublicKey(
          deriveSignBidirectionalEventSigningKey(rootKey, request),
        ),
        evmAddress: deriveSignBidirectionalEventSignerEvmAddress(rootKey, request),
        tronAddress: isTronRequest(request)
          ? deriveSignBidirectionalEventSignerTronAddress(rootKey, request).base58
          : null,
      }
}
