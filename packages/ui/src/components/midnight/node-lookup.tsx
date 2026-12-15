import { CircleHelp, RefreshCw } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'

import { InfoTooltip } from '@/components/info-tooltip'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/**
 * One node's answer to `lookup`, with a button that asks again and the reason when the node gives
 * none. `about` is the tooltip that says what the answer is worth.
 */
export function NodeLookup<TReport>({
  lookup,
  about,
  renderReport,
}: {
  /** Memoised by the caller: a new function is a new question, and is asked at once. */
  lookup: () => Promise<TReport>
  about: ReactNode
  /** `checkedAt` is when the node answered, in epoch milliseconds. */
  renderReport: (report: TReport, checkedAt: number) => ReactNode
}) {
  const [attempt, setAttempt] = useState(0)
  const state = useNodeLookup(lookup, attempt)
  return (
    <>
      <InfoTooltip label="About the on chain status">{about}</InfoTooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Check the chain again"
              disabled={state.status === 'loading'}
              onClick={() => setAttempt((previous) => previous + 1)}
            />
          }
        >
          <RefreshCw />
        </TooltipTrigger>
        <TooltipContent>Check again</TooltipContent>
      </Tooltip>
      {state.status === 'loading' && <Spinner aria-label="Checking the chain" />}
      {state.status === 'loaded' && renderReport(state.report, state.checkedAt)}
      {state.status === 'error' && (
        <span className="text-muted-foreground inline-flex items-center gap-1">
          <CircleHelp className="size-4" />
          could not check: {state.error}
        </span>
      )}
    </>
  )
}

type NodeLookupState<TReport> =
  | { readonly status: 'loading' }
  | { readonly status: 'loaded'; readonly report: TReport; readonly checkedAt: number }
  | { readonly status: 'error'; readonly error: string }

/** A settled lookup, tagged with what it was made for. */
interface SettledLookup<TReport> {
  readonly lookup: () => Promise<TReport>
  readonly attempt: number
  readonly state: NodeLookupState<TReport>
}

/** The answer to `lookup`, asked again whenever `attempt` changes. */
function useNodeLookup<TReport>(
  lookup: () => Promise<TReport>,
  attempt: number,
): NodeLookupState<TReport> {
  const [settled, setSettled] = useState<SettledLookup<TReport> | null>(null)

  useEffect(() => {
    let current = true
    const settle = (state: NodeLookupState<TReport>) => {
      if (current) {
        setSettled({ lookup, attempt, state })
      }
    }
    lookup().then(
      (report) => settle({ status: 'loaded', report, checkedAt: Date.now() }),
      (error: unknown) =>
        settle({ status: 'error', error: error instanceof Error ? error.message : String(error) }),
    )
    return () => {
      current = false
    }
  }, [lookup, attempt])

  // A result settled for another question is stale, so the current one is still loading.
  return settled?.lookup === lookup && settled.attempt === attempt
    ? settled.state
    : { status: 'loading' }
}
