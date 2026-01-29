import { memo } from 'react'
import { Protocol } from '@pancakeswap/farms'
import { isSolana } from '@pancakeswap/chains'
import {
  UnifiedPositionDetail,
  V2LPDetail,
  StableLPDetail,
  PositionDetail,
  InfinityBinPositionDetail,
  InfinityCLPositionDetail,
  SolanaV3PositionDetail,
} from 'state/farmsV4/state/accountPositions/type'
import { InfinityBinPositionRow } from './rows/InfinityBinPositionRow'
import { InfinityCLPositionRow } from './rows/InfinityCLPositionRow'
import { V3PositionRow } from './rows/V3PositionRow'
import { V2StablePositionRow } from './rows/V2StablePositionRow'
import { SolanaV3PositionRow } from './rows/SolanaV3PositionRow'
import { getPositionChainId } from '../../utils'

type PositionTableRowProps = {
  position: UnifiedPositionDetail
  poolLength?: number
  allInfinityPositions?: any[]
}

// Simple router component
export const PositionTableRow: React.FC<PositionTableRowProps> = memo(({ position, allInfinityPositions }) => {
  const chainId = getPositionChainId(position)

  // Route to the correct protocol-specific row component
  switch (position.protocol) {
    case Protocol.InfinityBIN:
      return (
        <InfinityBinPositionRow
          position={position as InfinityBinPositionDetail}
          chainId={chainId}
          allInfinityPositions={allInfinityPositions}
        />
      )

    case Protocol.InfinityCLAMM:
      return (
        <InfinityCLPositionRow
          position={position as InfinityCLPositionDetail}
          chainId={chainId}
          allInfinityPositions={allInfinityPositions}
        />
      )

    case Protocol.V3:
      // Route Solana V3 positions to the Solana-specific row component
      if (isSolana(chainId)) {
        return <SolanaV3PositionRow position={position as SolanaV3PositionDetail} chainId={chainId} />
      }
      return <V3PositionRow position={position as PositionDetail} chainId={chainId} />

    case Protocol.V2:
    case Protocol.STABLE:
      return (
        <V2StablePositionRow
          position={position as V2LPDetail | StableLPDetail}
          chainId={chainId}
          protocol={position.protocol}
        />
      )

    default:
      return null
  }
})
