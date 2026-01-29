import { Protocol } from '@pancakeswap/farms'
import { useMemo } from 'react'
import { UnifiedPositionDetail } from 'state/farmsV4/state/accountPositions/type'
import { UnifiedPoolInfo } from 'state/farmsV4/state/type'
import { Address } from 'viem'
import { V3PositionActions } from 'views/universalFarms/components/PositionActions/V3PositionActions'
import { V2PositionActions } from 'views/universalFarms/components/PositionActions/V2PositionActions'
import { InfinityPositionActions } from 'views/universalFarms/components/PositionActions/InfinityPositionActions'
import { SolanaV3PositionActions } from 'views/universalFarms/components/PositionActions/SolanaV3PositionActions'
import { V3UnstakeModalContent } from 'views/universalFarms/components/PositionActions/V3UnstakeModalContent'
import { useExtraV3PositionInfo } from 'state/farmsV4/hooks'
import { CHAIN_QUERY_NAME } from 'config/chains'
import { PERSIST_CHAIN_KEY } from 'config/constants'
import { PriceRange } from 'views/universalFarms/components'
import { Box } from '@pancakeswap/uikit'
import { isSolana } from '@pancakeswap/chains'

type PositionActionButtonsProps = {
  position: UnifiedPositionDetail
  pool?: UnifiedPoolInfo | null
  chainId: number
  isFarmLive?: boolean
  isStaked?: boolean
  removed?: boolean
  outOfRange?: boolean
  totalLiquidityUSD?: number
  amount0?: any
  amount1?: any
}

export function PositionActionButtons({
  position,
  pool,
  chainId,
  isFarmLive,
  isStaked,
  removed: removedProp,
  outOfRange: outOfRangeProp,
  totalLiquidityUSD,
  amount0,
  amount1,
}: PositionActionButtonsProps) {
  const { protocol } = position

  // For V3 positions, we need extra info
  const v3ExtraInfo = useExtraV3PositionInfo(protocol === Protocol.V3 ? (position as any) : undefined)

  const removed = removedProp ?? v3ExtraInfo?.removed ?? false
  const outOfRange = outOfRangeProp ?? v3ExtraInfo?.outOfRange ?? false

  // Prepare V3 modal content (must be called before early returns to satisfy React Hooks rules)
  const evmPosition = protocol === Protocol.V3 && !isSolana(chainId) ? (position as any) : null
  const tokenId = evmPosition?.tokenId ? BigInt(evmPosition.tokenId) : undefined
  const { quote, base, priceUpper, priceLower, tickAtLimit } = v3ExtraInfo || {}

  const v3ModalContent = useMemo(() => {
    if (protocol !== Protocol.V3 || isSolana(chainId) || !pool || !tokenId || !evmPosition) return null

    const desc =
      base && quote ? (
        <Box mt="8px">
          <PriceRange
            base={base}
            quote={quote}
            priceLower={priceUpper}
            priceUpper={priceLower}
            tickAtLimit={tickAtLimit}
          />
        </Box>
      ) : null

    return (
      <V3UnstakeModalContent
        chainId={chainId}
        userPosition={evmPosition}
        link={`/liquidity/${tokenId}?chain=${CHAIN_QUERY_NAME[chainId]}&${PERSIST_CHAIN_KEY}=1`}
        pool={pool as any}
        totalPriceUSD={totalLiquidityUSD ?? 0}
        desc={desc}
        amount0={amount0}
        amount1={amount1}
        currency0={pool.token0}
        currency1={pool.token1}
        removed={removed}
        outOfRange={outOfRange}
        fee={evmPosition.fee}
        feeTierBase={1_000_000}
        protocol={evmPosition.protocol}
        isStaked={isStaked ?? false}
        tokenId={tokenId}
        detailMode={false}
      />
    )
  }, [
    protocol,
    chainId,
    pool,
    tokenId,
    evmPosition,
    base,
    quote,
    priceUpper,
    priceLower,
    tickAtLimit,
    totalLiquidityUSD,
    amount0,
    amount1,
    removed,
    outOfRange,
    isStaked,
  ])

  // Solana V3 (check chainId first as Solana positions also use Protocol.V3)
  if (protocol === Protocol.V3 && isSolana(chainId)) {
    return <SolanaV3PositionActions position={position as any} poolInfo={pool as any} removed={removed} />
  }

  // V3 Protocol (EVM chains)
  if (protocol === Protocol.V3) {
    return (
      <V3PositionActions
        chainId={chainId}
        isStaked={isStaked}
        isFarmLive={isFarmLive}
        removed={removed}
        outOfRange={outOfRange}
        tokenId={tokenId}
        modalContent={v3ModalContent}
        detailMode
      />
    )
  }

  // V2 and StableSwap Protocols
  if (protocol === Protocol.V2 || protocol === Protocol.STABLE) {
    // Get lpAddress from pool (V2 uses lpAddress, StableSwap uses stableSwapAddress)
    const v2Pool = pool as any
    const lpAddress = (v2Pool?.lpAddress ?? v2Pool?.stableSwapAddress) as Address | undefined
    const pid = pool?.pid

    return (
      <V2PositionActions
        data={position as any}
        chainId={chainId}
        lpAddress={lpAddress!}
        pid={pid}
        isStaked={isStaked}
        tvlUsd={totalLiquidityUSD}
        poolInfo={pool as any}
        isFarmLive={isFarmLive}
      />
    )
  }

  // Infinity Protocols
  if (protocol === Protocol.InfinityCLAMM || protocol === Protocol.InfinityBIN) {
    return <InfinityPositionActions pos={position as any} chainId={chainId} showPositionFees />
  }

  // If no matching protocol, return null
  return null
}
