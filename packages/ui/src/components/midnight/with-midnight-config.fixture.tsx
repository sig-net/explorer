import { type ReactNode, useEffect } from 'react'

import { useMidnight } from '@/components/contexts/MidnightContext'
import type { MidnightNetworkConfig } from '@/lib/midnight/network'

/**
 * Renders `children` once the selected network's configuration is `config`, so no check runs, and
 * no node is asked, under the default configuration first.
 */
export function WithMidnightConfig({
  config,
  children,
}: {
  config: MidnightNetworkConfig
  children: ReactNode
}) {
  const { config: current, setConfig } = useMidnight()
  const configured =
    current.mpcRootPublicKey === config.mpcRootPublicKey &&
    current.ethereumMainnetRpcUrl === config.ethereumMainnetRpcUrl &&
    current.ethereumSepoliaRpcUrl === config.ethereumSepoliaRpcUrl &&
    current.mpcOutputCacheUrl === config.mpcOutputCacheUrl &&
    current.tronNodeUrl === config.tronNodeUrl
  useEffect(() => {
    if (!configured) {
      setConfig(config)
    }
  }, [configured, setConfig, config])
  return configured ? children : null
}
