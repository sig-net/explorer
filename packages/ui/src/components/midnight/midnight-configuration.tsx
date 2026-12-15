import { Settings } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { DetailLine, DetailList } from '@/components/detail-list'
import { MidnightNetworkSelect } from '@/components/midnight/midnight-network-select'
import { type ServedNetworks, useMidnight } from '@/components/contexts/MidnightContext'
import { Separator } from '@/components/ui/separator'
import { MidnightNetwork } from '@sig-net/midnight'
import { type MidnightNetworkConfig, parseMpcRootPublicKey } from '@/lib/midnight/network'

interface ConfigField {
  key: keyof MidnightNetworkConfig
  label: string
  /** Names what is wrong with a non-empty value, or null when it is acceptable. */
  problem?: (value: string) => string | null
}

const CONFIG_FIELDS: readonly ConfigField[] = [
  {
    key: 'mpcRootPublicKey',
    label: 'MPC Root Public Key',
    problem: (value) =>
      parseMpcRootPublicKey(value) === null
        ? 'Expected a secp256k1 public key: SEC1 hex or secp256k1:<base58>.'
        : null,
  },
  { key: 'ethereumMainnetRpcUrl', label: 'Ethereum Mainnet RPC URL' },
  { key: 'ethereumSepoliaRpcUrl', label: 'Ethereum Sepolia RPC URL' },
  { key: 'mpcOutputCacheUrl', label: 'MPC Output Cache URL' },
  { key: 'tronNodeUrl', label: 'Tron Node URL' },
]

export function MidnightConfiguration() {
  const {
    network,
    config,
    isDefaultConfig,
    servedNetworks,
    servedNetwork,
    setConfig,
    resetDefaults,
  } = useMidnight()

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={<Button variant="ghost" size="icon" aria-label="Midnight configuration" />}
            />
          }
        >
          <Settings />
        </TooltipTrigger>
        <TooltipContent>Midnight configuration</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-96">
        <PopoverHeader>
          <PopoverTitle>Midnight configuration</PopoverTitle>
        </PopoverHeader>
        <div className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="midnight-network">Network</Label>
            <MidnightNetworkSelect id="midnight-network" className="w-full" />
          </div>
          <section aria-labelledby="midnight-served-config" className="flex flex-col gap-2">
            <h3 id="midnight-served-config" className="text-sm font-medium">
              Indexed by the backend
            </h3>
            {servedNetwork === null ? (
              <p className="text-muted-foreground text-sm">
                {unservedText(servedNetworks, network)}
              </p>
            ) : (
              <div className="text-sm">
                <DetailList>
                  <DetailLine label="Signer">
                    <span className="font-mono break-all">
                      {servedNetwork.config.signerContractAddress}
                    </span>
                  </DetailLine>
                  <DetailLine label="Responder">
                    <span className="font-mono break-all">
                      {servedNetwork.config.responderContractAddress}
                    </span>
                  </DetailLine>
                  <DetailLine label="Starting block">
                    {String(servedNetwork.config.startBlock)}
                  </DetailLine>
                  <DetailLine label="Source URL">
                    <span className="break-all">{servedNetwork.config.sourceUrl}</span>
                  </DetailLine>
                </DetailList>
              </div>
            )}
          </section>
          <Separator />
          {CONFIG_FIELDS.map(({ key, label, problem }) => {
            const message = config[key] === '' ? null : (problem?.(config[key]) ?? null)
            return (
              <div key={key} className="flex flex-col gap-2">
                <Label htmlFor={`midnight-${key}`}>{label}</Label>
                <Input
                  id={`midnight-${key}`}
                  value={config[key]}
                  aria-invalid={message !== null}
                  aria-describedby={message === null ? undefined : `midnight-${key}-problem`}
                  onChange={(event) => setConfig({ [key]: event.target.value })}
                />
                {message !== null && (
                  <p id={`midnight-${key}-problem`} className="text-destructive text-xs">
                    {message}
                  </p>
                )}
              </div>
            )
          })}
          <Button variant="outline" disabled={isDefaultConfig} onClick={resetDefaults}>
            Reset Defaults
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Why the backend's configuration of `network` is not shown. */
function unservedText(servedNetworks: ServedNetworks, network: MidnightNetwork): string {
  if (servedNetworks.status === 'no-backend') {
    return 'No explorer backend is configured.'
  }
  if (servedNetworks.status === 'loading') {
    return 'Loading'
  }
  if (servedNetworks.status === 'loaded') {
    return `This backend does not index ${network}`
  }
  return `The explorer backend could not list its networks: ${servedNetworks.error}`
}
