import type { InspectedSignBidirectionalLifecycle } from '@sig-net/explorer-api'
import {
  type AnySignBidirectionalEvent,
  isEvmRequest,
  isTronRequest,
  type RequestIdHex,
} from '@sig-net/midnight'
import { useEffect, useState } from 'react'

import { useMidnight } from '@/components/contexts/MidnightContext'
import {
  type AttestationCheck,
  type AttestedExecution,
  checkAttestation,
  checkAttestedOutput,
} from '@/lib/midnight/attestation-check'
import {
  type EvmTransactionOutput,
  loadEvmTransactionOutput,
} from '@/lib/midnight/evm-transaction-output'
import { evmRpcUrl } from '@/lib/midnight/evm-transaction-status'
import { loadMpcCachedOutput } from '@/lib/midnight/mpc-output-cache'
import type { MidnightNetworkConfig } from '@/lib/midnight/network'
import { checkEvmSignature } from '@/lib/midnight/evm-signature-check'
import { checkTronSignature } from '@/lib/midnight/tron-signature-check'

export type AttestationChecksState =
  | { readonly status: 'loading' }
  /** Without a notification the lifecycle names no requesting contract, so no response key. */
  | { readonly status: 'no-notification' }
  /** Keyed by the respond bidirectional event's source id. */
  | { readonly status: 'checked'; readonly checks: ReadonlyMap<number, AttestationCheck> }

export interface LifecycleVerification {
  /** Source ids of the signature responses that are by a notification's request signing key. */
  readonly validSignatureResponseIds: ReadonlySet<number>
  readonly attestationChecks: AttestationChecksState
}

/** A verification, tagged with the configuration it was made under. */
interface SettledVerification {
  readonly configKey: string
  readonly verification: LifecycleVerification
}

const UNSETTLED: LifecycleVerification = {
  validSignatureResponseIds: new Set(),
  attestationChecks: { status: 'loading' },
}

async function traceFirst(
  rpcUrl: string,
  hashes: readonly string[],
): Promise<EvmTransactionOutput> {
  let failure: unknown = new Error('no valid signature, so no signed transaction to trace')
  // Each valid signature signs the same transaction into a different hash, and one at most is mined.
  for (const hash of hashes) {
    try {
      return await loadEvmTransactionOutput(rpcUrl, hash)
    } catch (error) {
      failure = error
    }
  }
  throw failure
}

/** `load`, run on the first call alone: every call shares that one result. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let loaded: Promise<T> | undefined
  return () => (loaded ??= load())
}

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * The output an attestation is checked against, from the MPC's cache first, then from a trace of
 * the signed transaction on the request's chain. Without either, the reasons for both.
 */
async function recoverExecution(
  config: Pick<
    MidnightNetworkConfig,
    'ethereumMainnetRpcUrl' | 'ethereumSepoliaRpcUrl' | 'mpcOutputCacheUrl'
  >,
  /** The signer the backend indexes, which names the cache's objects, or null when unknown. */
  signerContractAddress: string | null,
  networkId: string,
  requestId: RequestIdHex,
  request: AnySignBidirectionalEvent | undefined,
  signedTransactionHashes: readonly string[],
): Promise<AttestedExecution> {
  const reasons: string[] = []
  if (config.mpcOutputCacheUrl.trim() === '') {
    reasons.push('no MPC output cache URL is configured')
  } else if (signerContractAddress === null) {
    reasons.push('the backend serves no signer address for this network')
  } else {
    try {
      const serializedOutput = await loadMpcCachedOutput(
        {
          cacheUrl: config.mpcOutputCacheUrl,
          networkId,
          signerContractAddress,
        },
        requestId,
      )
      return { status: 'cached', serializedOutput }
    } catch (error) {
      reasons.push(`the MPC output cache gave nothing (${failureMessage(error)})`)
    }
  }
  if (request === undefined) {
    reasons.push('no request record could be read, so no transaction to trace')
    return { status: 'unavailable', reason: reasons.join(', and ') }
  }
  if (isTronRequest(request)) {
    reasons.push('tracing a Tron transaction is not available')
    return { status: 'unavailable', reason: reasons.join(', and ') }
  }
  const rpcUrl = evmRpcUrl(config, request.txParams.chainId)
  if (rpcUrl === null) {
    reasons.push(`no RPC endpoint is configured for chain ${request.txParams.chainId.toString()}`)
    return { status: 'unavailable', reason: reasons.join(', and ') }
  }
  try {
    return {
      status: 'evm-traced',
      request,
      transactionOutput: await traceFirst(rpcUrl, signedTransactionHashes),
    }
  } catch (error) {
    reasons.push(`the EVM node gave no trace (${failureMessage(error)})`)
    return { status: 'unavailable', reason: reasons.join(', and ') }
  }
}

/**
 * Checks an expanded lifecycle's responses against its requests: which signature responses are by a
 * request signing key, and whether each attestation is by the requesting contract's response key.
 * The signature result settles first, as an attestation that declares output bytes waits on them,
 * read from the MPC's cache or recovered by tracing the signed transaction.
 */
export function useLifecycleVerification(
  lifecycle: InspectedSignBidirectionalLifecycle,
): LifecycleVerification {
  const { network, config, servedNetwork } = useMidnight()
  const { mpcRootPublicKey, ethereumMainnetRpcUrl, ethereumSepoliaRpcUrl, mpcOutputCacheUrl } =
    config
  const signerContractAddress = servedNetwork?.config.signerContractAddress ?? null
  const configKey = JSON.stringify([
    network,
    mpcRootPublicKey,
    ethereumMainnetRpcUrl,
    ethereumSepoliaRpcUrl,
    mpcOutputCacheUrl,
    signerContractAddress,
  ])
  const [settled, setSettled] = useState<SettledVerification | null>(null)

  useEffect(() => {
    let current = true
    const settle = (verification: LifecycleVerification) => {
      if (current) {
        setSettled({ configKey, verification })
      }
    }
    const { requestId, signBidirectionalEvents, signatureRespondedEvents } = lifecycle
    const verify = async () => {
      const requests = signBidirectionalEvents.flatMap(({ inspection }) =>
        'failed' in inspection || inspection.request === null ? [] : [inspection.request],
      )
      const evmRequests = requests.filter(isEvmRequest)
      const tronRequests = requests.filter(isTronRequest)
      const signedTransactionHashes = new Map<number, string>()
      const validSignatureResponseIds = new Set<number>()
      for (const { record, source } of signatureRespondedEvents) {
        for (const request of evmRequests) {
          const check = checkEvmSignature(mpcRootPublicKey, request, record)
          if (check.status === 'valid') {
            signedTransactionHashes.set(source.id, check.evmTransactionHash)
            validSignatureResponseIds.add(source.id)
            break
          }
        }
        if (
          tronRequests.some(
            (request) => checkTronSignature(mpcRootPublicKey, request, record).status === 'valid',
          )
        ) {
          validSignatureResponseIds.add(source.id)
        }
      }
      settle({ validSignatureResponseIds, attestationChecks: { status: 'loading' } })

      const callerAddress = signBidirectionalEvents[0]?.record.callerAddress
      if (callerAddress === undefined) {
        settle({ validSignatureResponseIds, attestationChecks: { status: 'no-notification' } })
        return
      }
      const recoverExecutionOnce = once(() =>
        recoverExecution(
          { ethereumMainnetRpcUrl, ethereumSepoliaRpcUrl, mpcOutputCacheUrl },
          signerContractAddress,
          network,
          requestId,
          requests[0],
          [...new Set(signedTransactionHashes.values())],
        ),
      )
      const checks = await Promise.all(
        lifecycle.respondBidirectionalEvents.map(
          async ({ record, source }): Promise<[number, AttestationCheck]> => {
            const check = checkAttestation(mpcRootPublicKey, callerAddress, record)
            // A width of zero declares an empty output, so there is nothing to recover.
            if (check.status !== 'valid' || record.serializedOutputLength === 0n) {
              return [source.id, check]
            }
            const output = checkAttestedOutput(record, await recoverExecutionOnce())
            return [source.id, { ...check, output }]
          },
        ),
      )
      settle({
        validSignatureResponseIds,
        attestationChecks: { status: 'checked', checks: new Map(checks) },
      })
    }
    void verify()
    return () => {
      current = false
    }
  }, [
    configKey,
    network,
    mpcRootPublicKey,
    ethereumMainnetRpcUrl,
    ethereumSepoliaRpcUrl,
    mpcOutputCacheUrl,
    signerContractAddress,
    lifecycle,
  ])

  // A verification made under another configuration is stale. One made for an earlier snapshot of
  // the lifecycle stays true for the events it covers, as an event's validity never changes.
  return settled?.configKey === configKey ? settled.verification : UNSETTLED
}
