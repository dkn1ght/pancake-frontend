import { Protocol } from '@pancakeswap/farms'
import type {
  PositionDetail,
  InfinityCLPositionDetail,
  InfinityBinPositionDetail,
} from 'state/farmsV4/state/accountPositions/type'
import type { PositionChartByProtocolProps } from './types'
import { InfinityBinPositionChart } from './InfinityBinPositionChart'
import { InfinityCLPositionChart } from './InfinityCLPositionChart'
import { V3PositionChart } from './V3PositionChart'

/**
 * Renders the liquidity distribution chart for the current position's protocol.
 * Only one protocol-specific chart (and thus one data hook) is mounted per row.
 */
export function PositionChartByProtocol({
  protocol,
  position,
  currency0,
  currency1,
  chainId,
  poolId,
}: PositionChartByProtocolProps) {
  if (protocol === Protocol.V3) {
    const p = position as PositionDetail
    return (
      <V3PositionChart
        currency0={currency0}
        currency1={currency1}
        feeAmount={'fee' in p ? p.fee : undefined}
        tickLower={'tickLower' in p ? p.tickLower : undefined}
        tickUpper={'tickUpper' in p ? p.tickUpper : undefined}
      />
    )
  }

  if (protocol === Protocol.InfinityCLAMM) {
    const p = position as InfinityCLPositionDetail
    return (
      <InfinityCLPositionChart
        poolId={poolId}
        chainId={chainId}
        baseCurrency={currency0}
        quoteCurrency={currency1}
        tickLower={'tickLower' in p ? p.tickLower : undefined}
        tickUpper={'tickUpper' in p ? p.tickUpper : undefined}
        tickSpacing={'tickSpacing' in p ? p.tickSpacing : undefined}
      />
    )
  }

  if (protocol === Protocol.InfinityBIN) {
    const p = position as InfinityBinPositionDetail
    return (
      <InfinityBinPositionChart
        poolId={poolId}
        chainId={chainId}
        baseCurrency={currency0}
        quoteCurrency={currency1}
        tickLower={'tickLower' in p ? (p.tickLower as number) : undefined}
        tickUpper={'tickUpper' in p ? (p.tickUpper as number) : undefined}
        tickSpacing={'tickSpacing' in p ? (p.tickSpacing as number) : undefined}
      />
    )
  }

  return null
}
