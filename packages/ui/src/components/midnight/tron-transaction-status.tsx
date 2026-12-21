import { hexToBytes } from '@sig-net/midnight'
import { CircleAlert, CircleCheck, CircleHelp, CircleX } from 'lucide-react'
import { useCallback } from 'react'

import { useMidnight } from '@/components/contexts/MidnightContext'
import { DetailLine, DetailList } from '@/components/detail-list'
import { NodeLookup } from '@/components/midnight/node-lookup'
import { Badge } from '@/components/ui/badge'
import { formatDuration, formatLocalTimestamp, formatUrlHost } from '@/lib/format'
import {
  fetchTronTransactionStatus,
  type TronTransactionStatus as TronTransactionStatusReport,
  tronNodeUrl,
} from '@/lib/midnight/tron-transaction-status'

/** What the network's configured Tron node reports about a signed Tron transaction. */
export function TronTransactionStatus({
  transactionId,
  expiration,
}: {
  /** The transaction id, as hex with no `0x`. */
  transactionId: string
  /** The request's `expiration`, in milliseconds. */
  expiration: bigint
}) {
  const { config } = useMidnight()
  const nodeUrl = tronNodeUrl(config)
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="font-bold">On Chain:</span>
      {nodeUrl === null ? (
        <span className="text-muted-foreground">no Tron node configured for this network</span>
      ) : (
        <Lookup nodeUrl={nodeUrl} transactionId={transactionId} expiration={expiration} />
      )}
    </div>
  )
}

const SUCCESS = 'text-success-600 dark:text-success-400'
const WARNING = 'text-warning-600 dark:text-warning-400'

function Lookup({
  nodeUrl,
  transactionId,
  expiration,
}: {
  nodeUrl: string
  transactionId: string
  expiration: bigint
}) {
  const lookup = useCallback(
    () => fetchTronTransactionStatus(nodeUrl, { id: hexToBytes(transactionId), expiration }),
    [nodeUrl, transactionId, expiration],
  )
  return (
    <NodeLookup
      lookup={lookup}
      about={
        <div className="flex max-w-xs flex-col gap-1">
          <p>
            Best effort: this is what one Tron node ({formatUrlHost(nodeUrl)}) reports from its
            solidified blocks, the finality the MPC attests from.
          </p>
          <ul className="list-disc pl-4">
            <li>
              Not found and expired are judged by the time of the node&apos;s newest solidified
              block, the clock by which the MPC attests a request unviable, never by this
              device&apos;s clock.
            </li>
            <li>
              Could not check does not mean not submitted. The node was unreachable or refused the
              call: set another Tron node in the configuration and check again.
            </li>
            <li>
              Included is the timestamp of the block that holds the transaction. The chain does not
              record when a transaction was first sent to a node.
            </li>
          </ul>
        </div>
      }
      renderReport={(report, checkedAt) => <Report report={report} checkedAt={checkedAt} />}
    />
  )
}

function Report({ report, checkedAt }: { report: TronTransactionStatusReport; checkedAt: number }) {
  switch (report.status) {
    case 'solidified':
      return (
        <div className="basis-full">
          <DetailList>
            <DetailLine label="Status">
              {report.outcome === 'succeeded' ? (
                <Badge variant="outline" className={`border-current ${SUCCESS}`}>
                  <CircleCheck />
                  Success
                </Badge>
              ) : (
                <Badge variant="destructive">
                  <CircleX />
                  Failed
                </Badge>
              )}
            </DetailLine>
            <DetailLine label="Block">
              <span className="flex flex-wrap items-center gap-1 tabular-nums">
                {report.blockNumber}
                <Badge variant="outline">Solidified</Badge>
              </span>
            </DetailLine>
            <DetailLine label="Included">
              <span className="tabular-nums">
                {formatDuration(checkedAt - report.includedAt.getTime())} ago (
                {formatLocalTimestamp(report.includedAt)})
              </span>
            </DetailLine>
          </DetailList>
        </div>
      )
    case 'not-found':
      return (
        <>
          <span className="text-muted-foreground inline-flex items-center gap-1">
            <CircleHelp className="size-4" />
            in no solidified block yet
          </span>
          <p className="text-muted-foreground basis-full">
            It can still land until it expires at {formatLocalTimestamp(report.expiresAt)}. The
            newest solidified block is from {formatLocalTimestamp(report.solidifiedHeadAt)}.
          </p>
        </>
      )
    case 'expired':
      return (
        <>
          <span className={`inline-flex items-center gap-1 ${WARNING}`}>
            <CircleAlert className="size-4" />
            expired in no solidified block
          </span>
          <p className="text-muted-foreground basis-full">
            It expired at {formatLocalTimestamp(report.expiresAt)}, and the newest solidified block,
            from {formatLocalTimestamp(report.solidifiedHeadAt)}, is past that, so it can never
            land.
          </p>
        </>
      )
    default: {
      const exhaustive: never = report
      throw new Error(`unhandled Tron transaction status ${String(exhaustive)}`)
    }
  }
}
