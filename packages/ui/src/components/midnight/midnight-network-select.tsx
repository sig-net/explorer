import { useLocation, useNavigate } from '@tanstack/react-router'
import { MidnightNetwork } from '@sig-net/midnight'
import { MIDNIGHT_NETWORKS } from '@sig-net/explorer-lib'

import { isUnservedNetwork, useMidnight } from '@/components/contexts/MidnightContext'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/** Selects the Midnight network of whichever Midnight page is open. */
export function MidnightNetworkSelect({
  id,
  className,
  'aria-label': ariaLabel,
}: {
  id?: string
  className?: string
  'aria-label'?: string
}) {
  const navigate = useNavigate()
  const { pathname, searchStr } = useLocation()
  const { network, servedNetworks } = useMidnight()

  // The URL owns the selected network and the route layout copies it into the context, so
  // selecting here rewrites the query string of the open page.
  const selectNetwork = (next: MidnightNetwork | null) => {
    if (next !== null && next !== network) {
      const query = new URLSearchParams(searchStr)
      query.set('networkId', next)
      void navigate({ href: `${pathname}?${query.toString()}` })
    }
  }

  return (
    <Select<MidnightNetwork> value={network} onValueChange={selectNetwork}>
      <SelectTrigger id={id} className={className} aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false} className="w-auto">
        {MIDNIGHT_NETWORKS.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
            {isUnservedNetwork(servedNetworks, option) && (
              <span className="text-muted-foreground">(unavailable)</span>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
