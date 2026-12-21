import type { InspectedSignBidirectionalEvent } from '@sig-net/explorer-api'
import { isTronRequest, type SignatureRespondedEvent } from '@sig-net/midnight'
import { CircleCheck, CircleX } from 'lucide-react'

import { useMidnight } from '@/components/contexts/MidnightContext'
import { CopyButton } from '@/components/copy-button'
import { CopyableHex } from '@/components/copyable-hex'
import { ExternalLinkButton } from '@/components/external-link-button'
import { EvmTransactionStatus } from '@/components/midnight/evm-transaction-status'
import { TronTransactionStatus } from '@/components/midnight/tron-transaction-status'
import { etherscanTransactionUrl } from '@/lib/midnight/evm-block-explorer'
import { checkEvmSignature } from '@/lib/midnight/evm-signature-check'
import type { RequestSigningKey } from '@/lib/midnight/request-signing-key'
import type { SignatureCheck as SignatureCheckResult } from '@/lib/midnight/signature-check'
import { tronscanTransactionUrl } from '@/lib/midnight/tron-block-explorer'
import { checkTronSignature } from '@/lib/midnight/tron-signature-check'
import { truncateMiddle } from '@/lib/format'

/**
 * Whether a posted signature is by the signing key of each sign bidirectional notification of its
 * lifecycle, numbered as the notification tabs are.
 */
export function SignatureCheck({
  notifications,
  response,
}: {
  notifications: readonly InspectedSignBidirectionalEvent[]
  response: SignatureRespondedEvent
}) {
  return (
    <>
      <h4 className="font-bold">Signature Check</h4>
      {notifications.length === 0 ? (
        <p className="text-muted-foreground">No sign bidirectional notification to check against</p>
      ) : (
        <ol className="list-decimal pl-5">
          {notifications.map((notification) => (
            <li key={notification.source.id}>
              <NotificationSignatureCheck notification={notification} response={response} />
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

function NotificationSignatureCheck({
  notification,
  response,
}: {
  notification: InspectedSignBidirectionalEvent
  response: SignatureRespondedEvent
}) {
  const { network, config } = useMidnight()
  const { inspection } = notification

  if ('failed' in inspection) {
    return (
      <span className="text-destructive">
        could not inspect its transaction: {inspection.failed}
      </span>
    )
  }
  const { request } = inspection
  if (request === null) {
    return <span className="text-muted-foreground">its transaction stores no request</span>
  }
  if (isTronRequest(request)) {
    const check = checkTronSignature(config.mpcRootPublicKey, request, response)
    if (check.status !== 'valid') {
      return <UnsignedVerdict check={check} />
    }
    return (
      <>
        <ValidVerdict signingKey={check.signingKey} />
        <span className="flex flex-wrap items-center gap-1">
          <span className="font-bold">Tron Txn ID:</span>
          <CopyableHex value={check.tronTransactionId} label="Tron transaction id" />
          <ExternalLinkButton
            href={tronscanTransactionUrl(network, check.tronTransactionId)}
            label="Open transaction on Tronscan"
          />
        </span>
        <span className="flex flex-wrap items-center gap-1">
          <span className="font-bold">Signed Txn:</span>
          <span className="font-mono">{truncateMiddle(check.signedTronTransaction)}</span>
          <CopyButton value={check.signedTronTransaction} label="signed Tron transaction" />
        </span>
        <TronTransactionStatus
          transactionId={check.tronTransactionId}
          expiration={request.txParams.expiration}
        />
      </>
    )
  }
  const check = checkEvmSignature(config.mpcRootPublicKey, request, response)
  if (check.status !== 'valid') {
    return <UnsignedVerdict check={check} />
  }
  return (
    <>
      <ValidVerdict signingKey={check.signingKey} />
      <span className="flex flex-wrap items-center gap-1">
        <span className="font-bold">EVM Txn Hash:</span>
        <CopyableHex value={check.evmTransactionHash} label="EVM transaction hash" />
        <ExternalLinkButton
          href={etherscanTransactionUrl(network, check.evmTransactionHash)}
          label="Open transaction on Etherscan"
        />
      </span>
      <span className="flex flex-wrap items-center gap-1">
        <span className="font-bold">Signed Txn:</span>
        <span className="font-mono">{truncateMiddle(check.signedEvmTransaction)}</span>
        <CopyButton value={check.signedEvmTransaction} label="signed EVM transaction" />
      </span>
      <EvmTransactionStatus
        chainId={request.txParams.chainId}
        signedTransaction={check.signedEvmTransaction}
        transaction={{
          hash: check.evmTransactionHash,
          from: check.signingKey.evmAddress,
          nonce: request.txParams.nonce,
          gasLimit: request.txParams.gasLimit,
          maxFeePerGas: request.txParams.maxFeePerGas,
          value: request.txParams.value,
        }}
      />
    </>
  )
}

/** The verdict of a check that found no valid signature, or could not look. */
function UnsignedVerdict({
  check,
}: {
  check: Exclude<SignatureCheckResult<object>, { status: 'valid' }>
}) {
  if (check.status === 'no-root-key') {
    return (
      <span className="text-muted-foreground">
        needs a valid MPC root public key in the configuration
      </span>
    )
  }
  if (check.status === 'unsupported-key-version') {
    return (
      <span className="text-muted-foreground">
        requested at key version {String(check.keyVersion)}, which the MPC does not sign at
      </span>
    )
  }
  return (
    <span className="text-destructive inline-flex flex-wrap items-center gap-1">
      not valid for key
      <CopyableHex value={check.signingKey.publicKey} label="signing key" />
      <CircleX className="size-4" />
    </span>
  )
}

function ValidVerdict({ signingKey }: { signingKey: RequestSigningKey }) {
  return (
    <span className="text-success-600 dark:text-success-400 inline-flex flex-wrap items-center gap-1">
      valid for key
      <CopyableHex value={signingKey.publicKey} label="signing key" />
      <CircleCheck className="size-4" />
    </span>
  )
}
