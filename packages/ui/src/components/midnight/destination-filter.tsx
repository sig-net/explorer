import { REQUEST_DESTINATIONS, type RequestDestination } from '@sig-net/explorer-api'
import { useId } from 'react'

import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { REQUEST_DESTINATION_LABELS } from '@/lib/midnight/request-destination'

/** Narrows the list to the requests of one destination, or to none of them with All. */
export function DestinationFilter({
  destination,
  onChange,
}: {
  destination: RequestDestination | undefined
  onChange: (destination: RequestDestination | undefined) => void
}) {
  const triggerId = useId()
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={triggerId}>Destination</Label>
      <Select<DestinationOption>
        items={DESTINATION_OPTIONS}
        value={destination ?? ALL}
        onValueChange={(next) => {
          if (next !== null) {
            onChange(next === ALL ? undefined : next)
          }
        }}
      >
        <SelectTrigger id={triggerId} aria-label="Destination">
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {DESTINATION_OPTIONS.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** The option of every destination together, which the address bar leaves out. */
const ALL = 'all'

type DestinationOption = RequestDestination | typeof ALL

const DESTINATION_OPTIONS: readonly { value: DestinationOption; label: string }[] = [
  { value: ALL, label: 'All' },
  ...REQUEST_DESTINATIONS.map((value) => ({ value, label: REQUEST_DESTINATION_LABELS[value] })),
]
