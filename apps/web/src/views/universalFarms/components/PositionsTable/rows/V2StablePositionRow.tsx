import { Protocol } from '@pancakeswap/farms'
import { BigNumber as BN } from 'bignumber.js'
import { useCurrencyUsdPrice } from 'hooks/useCurrencyUsdPrice'
import { useTotalPriceUSD } from 'hooks/useTotalPriceUSD'
import { usePoolInfo } from 'state/farmsV4/hooks'
import { useState, useMemo } from 'react'
import type { Currency as CoreCurrency } from '@pancakeswap/swap-sdk-core'
import type { Currency } from '@pancakeswap/sdk'
import { V2LPDetail, StableLPDetail } from 'state/farmsV4/state/accountPositions/type'
import { type PoolInfo, V2PoolInfo, StablePoolInfo } from 'state/farmsV4/state/type'
import { v2Fee } from 'views/PoolDetail/hooks/useStablePoolFee'
import { V2PoolPositionAprButton } from '../../PoolAprButton'
import { V2PositionActions } from '../../PositionActions/V2PositionActions'
import { PositionRowDisplay, PositionDisplayData } from '../PositionRowDisplay'
import { useV2PositionApr } from '../../../hooks/usePositionAPR'

const V2_FEE_TIER_BASE = 10_000
/** V2 fee 0.25% as value for FeeTier: 25 / 10000 * 100 = 0.25% */
const V2_FEE_TIER = Number(v2Fee.multiply(100).toFixed(2))

interface V2StablePositionRowProps {
  position: V2LPDetail | StableLPDetail
  chainId: number
  protocol: Protocol.V2 | Protocol.STABLE
}

export const V2StablePositionRow: React.FC<V2StablePositionRowProps> = ({ position, chainId, protocol }) => {
  const [expanded, setExpanded] = useState(false)

  const isV2 = protocol === Protocol.V2
  const v2Position = position as V2LPDetail
  const stablePosition = position as StableLPDetail

  const pair = isV2 ? v2Position.pair : stablePosition.pair

  // V2/Stable pairs have token0/token1 as Token types
  const currency0 = pair.token0
  const currency1 = pair.token1

  const poolAddress = isV2 ? pair.liquidityToken.address : stablePosition.pair.stableSwapAddress

  const pool = usePoolInfo({
    poolAddress,
    chainId,
  })

  const amount0 = isV2
    ? v2Position.isStaked
      ? v2Position.farmingDeposited0
      : v2Position.nativeDeposited0
    : stablePosition.isStaked
    ? stablePosition.farmingDeposited0
    : stablePosition.nativeDeposited0

  const amount1 = isV2
    ? v2Position.isStaked
      ? v2Position.farmingDeposited1
      : v2Position.nativeDeposited1
    : stablePosition.isStaked
    ? stablePosition.farmingDeposited1
    : stablePosition.nativeDeposited1

  const evmCurrency0 = currency0 as unknown as Currency
  const evmCurrency1 = currency1 as unknown as Currency
  const { data: price0Usd } = useCurrencyUsdPrice(evmCurrency0, { enabled: Boolean(evmCurrency0) })
  const { data: price1Usd } = useCurrencyUsdPrice(evmCurrency1, { enabled: Boolean(evmCurrency1) })

  const totalPriceUSD = useTotalPriceUSD({
    currency0: currency0 as unknown as CoreCurrency,
    currency1: currency1 as unknown as CoreCurrency,
    amount0,
    amount1,
  })

  const isStaked = isV2 ? v2Position.isStaked : stablePosition.isStaked

  // Type guard to check if pool is V2PoolInfo or StablePoolInfo
  const isV2OrStablePool = (p: PoolInfo | null | undefined): p is V2PoolInfo | StablePoolInfo => {
    return p !== null && p !== undefined && (p.protocol === Protocol.V2 || p.protocol === Protocol.STABLE)
  }

  const v2OrStablePool = isV2OrStablePool(pool) ? pool : null

  const feeTier = useMemo(() => {
    if (isV2) return V2_FEE_TIER
    return Number((stablePosition.pair as { stableTotalFee?: number }).stableTotalFee ?? 0) * V2_FEE_TIER_BASE
  }, [isV2, stablePosition.pair])
  const feeTierBase = V2_FEE_TIER_BASE

  // Calculate APR
  const aprData = useV2PositionApr(v2OrStablePool || ({} as PoolInfo), isV2 ? v2Position : stablePosition)
  const lpApr = useMemo(() => (v2OrStablePool ? aprData.lpApr || 0 : 0), [aprData.lpApr, v2OrStablePool])
  const farmApr = useMemo(
    () => (v2OrStablePool ? BN(aprData.cakeApr?.value ?? '0').toNumber() || 0 : 0),
    [aprData.cakeApr, v2OrStablePool],
  )
  const totalApr = useMemo(() => {
    if (!v2OrStablePool || aprData.denominator.isZero()) return 0
    return aprData.numerator.div(aprData.denominator).toNumber()
  }, [aprData.numerator, aprData.denominator, v2OrStablePool])
  const hasFarm = useMemo(() => Boolean(isStaked) || farmApr > 0, [isStaked, farmApr])

  const aprButton = v2OrStablePool ? (
    <V2PoolPositionAprButton
      pool={v2OrStablePool}
      userPosition={isV2 ? v2Position : stablePosition}
      textProps={{ bold: true }}
    />
  ) : null

  const actions =
    v2OrStablePool && 'lpAddress' in v2OrStablePool ? (
      <V2PositionActions
        data={isV2 ? v2Position : stablePosition}
        chainId={chainId}
        lpAddress={
          v2OrStablePool.lpAddress ||
          (isV2 ? v2Position.pair.liquidityToken.address : stablePosition.pair.liquidityToken.address)
        }
        pid={v2OrStablePool.pid}
        isStaked={isStaked}
        tvlUsd={v2OrStablePool.tvlUsd}
        poolInfo={v2OrStablePool}
        isFarmLive
      />
    ) : null

  const data: PositionDisplayData = {
    currency0,
    currency1,
    // V2/Stable positions currently treated as always active; removed/outOfRange not yet derived from backend
    removed: false,
    outOfRange: false,
    pool: pool as PoolInfo | null,
    totalPriceUSD,
    aprButton,
    actions,
    hookData: undefined,
    chainId,
    // V2/Stable earnings not shown in table; by design until earnings API/UX is defined for these protocols
    earnings: null,
    amount0,
    amount1,
    price0Usd,
    price1Usd,
    // V2/Stable is full range; no discrete price range to display
    priceRangeDisplay: null,
    lpApr,
    farmApr,
    totalApr,
    hasFarm,
    feeTier,
    feeTierBase,
  }

  return (
    <PositionRowDisplay
      position={position}
      data={data}
      expanded={expanded}
      onToggleExpand={() => setExpanded((prev) => !prev)}
    />
  )
}
