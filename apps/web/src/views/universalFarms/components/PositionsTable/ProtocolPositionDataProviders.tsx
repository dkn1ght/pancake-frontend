import { Protocol } from '@pancakeswap/farms'
import { CurrencyAmount } from '@pancakeswap/swap-sdk-core'
import { BigNumber } from 'bignumber.js'
import { usePoolById } from 'hooks/infinity/usePool'
import { usePoolByChainId } from 'hooks/v3/usePools'
import { useCurrencyUsdPrice } from 'hooks/useCurrencyUsdPrice'
import { useTotalPriceUSD } from 'hooks/useTotalPriceUSD'
import { useExtraInfinityPositionInfo, useExtraV3PositionInfo, usePoolInfo } from 'state/farmsV4/hooks'
import { useUnclaimedFarmRewardsUSDByTokenId, useUnclaimedFarmRewardsUSDByPoolId } from 'hooks/infinity/useFarmReward'
import { useHookByPoolId } from 'hooks/infinity/useHooksList'
import { useAccount } from 'wagmi'
import dayjs from 'dayjs'
import { useMemo } from 'react'
import { getPoolId } from '@pancakeswap/infinity-sdk'
import { formatNumber } from '@pancakeswap/utils/formatNumber'
import type { Currency as CoreCurrency } from '@pancakeswap/swap-sdk-core'
import type { Currency } from '@pancakeswap/sdk'
import {
  calculateTickBasedPriceRange,
  calculateBinBasedPriceRange,
  getTickAtLimitStatus,
  calculateTickLimits,
  getTickSpacing,
} from 'views/PoolDetail/utils'
import {
  InfinityBinPositionDetail,
  InfinityCLPositionDetail,
  PositionDetail,
  V2LPDetail,
  StableLPDetail,
  SolanaV3PositionDetail,
} from 'state/farmsV4/state/accountPositions/type'
import { InfinityPoolInfo, type PoolInfo } from 'state/farmsV4/state/type'
import { useV3CakeEarning } from '../../hooks/useCakeEarning'
import {
  InfinityCLPoolPositionAprButton,
  InfinityBinPoolPositionAprButton,
  V3PoolPositionAprButton,
  V2PoolPositionAprButton,
} from '../PoolAprButton'
import { InfinityPositionActions } from '../PositionActions/InfinityPositionActions'
import { V3PositionActions } from '../PositionActions/V3PositionActions'
import { V2PositionActions } from '../PositionActions/V2PositionActions'

// Common data structure that all providers produce
export interface PositionDisplayData {
  currency0: any
  currency1: any
  removed: boolean
  outOfRange: boolean
  pool: PoolInfo | InfinityPoolInfo | null
  totalPriceUSD: number
  aprButton: React.ReactNode
  actions: React.ReactNode
  hookData: any
  chainId: number
  earnings: { display: string } | null
  amount0: any
  amount1: any
  price0Usd: number | undefined
  price1Usd: number | undefined
  priceRangeDisplay: {
    minPriceFormatted: string
    maxPriceFormatted: string
    currentPrice?: string
    minPercentage: string
    maxPercentage: string
    rangePosition: number
    showPercentages: boolean
  } | null
}

interface ProviderProps {
  position: any
  chainId: number
  allInfinityPositions?: any[]
  children: (data: PositionDisplayData) => React.ReactNode
}

// ==================== INFINITY BIN PROVIDER ====================
// Following InfinityBinPositionsTable.tsx pattern
export const InfinityBinPositionDataProvider: React.FC<ProviderProps> = ({
  position,
  chainId,
  allInfinityPositions,
  children,
}) => {
  const { address } = useAccount()
  const binPosition = position as InfinityBinPositionDetail

  const poolId = useMemo(() => {
    if (binPosition.poolKey) {
      return getPoolId(binPosition.poolKey)
    }
    if (binPosition.poolId) {
      return binPosition.poolId
    }
    return undefined
  }, [binPosition])

  // Use usePoolById for BIN pools - this is the correct hook (from InfinityBinPositionsTable)
  const [, binPool] = usePoolById<'Bin'>(poolId as `0x${string}`, chainId)

  // Also get pool info for other data
  const pool = usePoolInfo({
    poolAddress: poolId,
    chainId,
  })

  const hookData = useHookByPoolId(chainId, (pool as InfinityPoolInfo)?.poolId)

  // Calculate amounts from reserveX/reserveY (following InfinityBinPositionsTable pattern)
  const currency0 = binPool?.token0 || (pool && 'token0' in pool ? pool.token0 : undefined)
  const currency1 = binPool?.token1 || (pool && 'token1' in pool ? pool.token1 : undefined)

  const amount0 = useMemo(
    () =>
      binPosition?.reserveX && binPool?.token0
        ? CurrencyAmount.fromRawAmount(binPool.token0, binPosition.reserveX)
        : undefined,
    [binPosition?.reserveX, binPool?.token0],
  )
  const amount1 = useMemo(
    () =>
      binPosition?.reserveY && binPool?.token1
        ? CurrencyAmount.fromRawAmount(binPool.token1, binPosition.reserveY)
        : undefined,
    [binPosition?.reserveY, binPool?.token1],
  )

  // Position status - BIN positions don't have removed/outOfRange in the same way
  const hasLiquidity = amount0?.greaterThan('0') || amount1?.greaterThan('0')
  const removed = !hasLiquidity
  const outOfRange = false // BIN positions don't have out of range concept

  const { data: price0Usd } = useCurrencyUsdPrice(binPool?.token0 ?? undefined, {
    enabled: Boolean(binPool?.token0 && amount0?.greaterThan('0')),
  })
  const { data: price1Usd } = useCurrencyUsdPrice(binPool?.token1 ?? undefined, {
    enabled: Boolean(binPool?.token1 && amount1?.greaterThan('0')),
  })

  // Calculate liquidity USD
  const totalPriceUSD = useMemo(() => {
    if (!amount0 && !amount1) return 0
    let total = 0
    if (amount0 && price0Usd) {
      total += new BigNumber(amount0.toExact()).times(price0Usd).toNumber()
    }
    if (amount1 && price1Usd) {
      total += new BigNumber(amount1.toExact()).times(price1Usd).toNumber()
    }
    return total
  }, [amount0, amount1, price0Usd, price1Usd])

  // Earnings
  const infinityBinEarnings = useUnclaimedFarmRewardsUSDByPoolId({
    chainId,
    poolId,
    address,
    timestamp: dayjs().startOf('hour').unix(),
  })

  const earnings = useMemo(() => {
    const amount = infinityBinEarnings.data?.rewardsAmount
      ? Number(
          infinityBinEarnings.data.rewardsAmount.toFixed(
            Math.min(infinityBinEarnings.data.rewardsAmount.currency.decimals, 18),
          ),
        )
      : 0
    const usd =
      typeof infinityBinEarnings.data?.rewardsUSD === 'number' && infinityBinEarnings.data.rewardsUSD > 0
        ? infinityBinEarnings.data.rewardsUSD
        : null
    const symbol = infinityBinEarnings.data?.rewardsAmount?.currency?.symbol || 'CAKE'
    const display = usd ? `~$${formatNumber(usd)}` : amount > 0 ? `${formatNumber(amount)} ${symbol}` : '-'
    return { display }
  }, [infinityBinEarnings.data])

  // Price range using binPool data (following InfinityBinPositionsTable)
  const priceRangeDisplay = useMemo(() => {
    const binStep = binPool?.binStep
    const activeId = binPool?.activeId

    if (
      binPosition.minBinId === null ||
      binPosition.minBinId === undefined ||
      binPosition.maxBinId === null ||
      binPosition.maxBinId === undefined ||
      !binStep ||
      activeId === undefined
    )
      return null

    return calculateBinBasedPriceRange(
      binPosition.minBinId,
      binPosition.maxBinId,
      binStep,
      activeId,
      currency0,
      currency1,
    )
  }, [binPool, binPosition, currency0, currency1])

  const aprButton = pool ? <InfinityBinPoolPositionAprButton pool={pool as any} userPosition={binPosition} /> : null

  const actions = <InfinityPositionActions pos={binPosition} positionList={allInfinityPositions} />

  const data: PositionDisplayData = {
    currency0,
    currency1,
    removed,
    outOfRange,
    pool: pool as PoolInfo | InfinityPoolInfo | null,
    totalPriceUSD,
    aprButton,
    actions,
    hookData,
    chainId,
    earnings,
    amount0,
    amount1,
    price0Usd,
    price1Usd,
    priceRangeDisplay,
  }

  return <>{children(data)}</>
}

// ==================== INFINITY CL PROVIDER ====================
// Following InfinityCLPositionsTable.tsx pattern
export const InfinityCLPositionDataProvider: React.FC<ProviderProps> = ({
  position,
  chainId,
  allInfinityPositions,
  children,
}) => {
  const { address } = useAccount()
  const clPosition = position as InfinityCLPositionDetail

  const poolId = useMemo(() => {
    if (clPosition.poolKey) {
      return getPoolId(clPosition.poolKey)
    }
    if (clPosition.poolId) {
      return clPosition.poolId
    }
    return undefined
  }, [clPosition])

  // Use usePoolById for CL pools (from InfinityCLPositionsTable)
  const [, clPool] = usePoolById<'CL'>(poolId as `0x${string}`, chainId)

  const pool = usePoolInfo({
    poolAddress: poolId,
    chainId,
  })

  const hookData = useHookByPoolId(chainId, (pool as InfinityPoolInfo)?.poolId)

  // Use useExtraInfinityPositionInfo for CL positions
  const infinityInfo = useExtraInfinityPositionInfo(clPosition)

  const currency0 = infinityInfo.currency0 || (pool && 'token0' in pool ? pool.token0 : undefined)
  const currency1 = infinityInfo.currency1 || (pool && 'token1' in pool ? pool.token1 : undefined)

  const { amount0 } = infinityInfo
  const { amount1 } = infinityInfo

  const removed = infinityInfo.removed || false
  const outOfRange = infinityInfo.outOfRange || false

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

  // Earnings
  const infinityCLEarnings = useUnclaimedFarmRewardsUSDByTokenId({
    chainId,
    tokenId: clPosition.tokenId,
    poolId,
    address,
    timestamp: dayjs().startOf('hour').unix(),
  })

  const earnings = useMemo(() => {
    const amount = infinityCLEarnings.data?.rewardsAmount
      ? Number(
          infinityCLEarnings.data.rewardsAmount.toFixed(
            Math.min(infinityCLEarnings.data.rewardsAmount.currency.decimals, 18),
          ),
        )
      : 0
    const usd =
      typeof infinityCLEarnings.data?.rewardsUSD === 'number' && infinityCLEarnings.data.rewardsUSD > 0
        ? infinityCLEarnings.data.rewardsUSD
        : null
    const symbol = infinityCLEarnings.data?.rewardsAmount?.currency?.symbol || 'CAKE'
    const display = usd ? `~$${formatNumber(usd)}` : amount > 0 ? `${formatNumber(amount)} ${symbol}` : '-'
    return { display }
  }, [infinityCLEarnings.data])

  // Price range using CL pool data
  const priceRangeDisplay = useMemo(() => {
    const poolForCalc = clPool || infinityInfo.pool
    if (!poolForCalc) return null

    const { tickLower, tickUpper, tickSpacing } = clPosition

    if (tickLower === undefined || tickUpper === undefined) return null

    const ticksLimit = calculateTickLimits(tickSpacing)
    const isTickAtLimit = getTickAtLimitStatus(tickLower, tickUpper, ticksLimit)

    return calculateTickBasedPriceRange(tickLower, tickUpper, currency0, currency1, poolForCalc, isTickAtLimit)
  }, [clPool, infinityInfo.pool, clPosition, currency0, currency1])

  const aprButton = pool ? <InfinityCLPoolPositionAprButton pool={pool as any} userPosition={clPosition} /> : null

  const actions = <InfinityPositionActions pos={clPosition} positionList={allInfinityPositions} />

  const data: PositionDisplayData = {
    currency0,
    currency1,
    removed,
    outOfRange,
    pool: pool as PoolInfo | InfinityPoolInfo | null,
    totalPriceUSD,
    aprButton,
    actions,
    hookData,
    chainId,
    earnings,
    amount0,
    amount1,
    price0Usd,
    price1Usd,
    priceRangeDisplay,
  }

  return <>{children(data)}</>
}

// ==================== V3 PROVIDER ====================
// Following V3PositionsTable.tsx pattern
export const V3PositionDataProvider: React.FC<ProviderProps> = ({ position, chainId, children }) => {
  const v3Position = position as PositionDetail

  // Use useExtraV3PositionInfo which handles resolving token addresses to tokens
  const v3Info = useExtraV3PositionInfo(v3Position)

  const { currency0 } = v3Info
  const { currency1 } = v3Info

  // Use usePoolByChainId for V3 pools (following V3PositionsTable pattern)
  const [, v3Pool] = usePoolByChainId(currency0?.wrapped, currency1?.wrapped, v3Position.fee)

  const amount0 = v3Info.position?.amount0
  const amount1 = v3Info.position?.amount1

  const removed = v3Info.removed || false
  const outOfRange = v3Info.outOfRange || false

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

  // Earnings
  const v3Earnings = useV3CakeEarning(v3Position.tokenId ? [v3Position.tokenId] : [], chainId)

  const earnings = useMemo(() => {
    const usd = v3Earnings.earningsBusd && v3Earnings.earningsBusd > 0 ? v3Earnings.earningsBusd : null
    const tokenAmount = v3Earnings.earningsAmount || 0
    const display = usd ? `~$${formatNumber(usd)}` : tokenAmount > 0 ? `${formatNumber(tokenAmount)} CAKE` : '-'
    return { display }
  }, [v3Earnings])

  // Price range using V3 pool
  const priceRangeDisplay = useMemo(() => {
    const poolForCalc = v3Pool || v3Info.pool
    if (!poolForCalc) return null

    const { tickLower, tickUpper, fee } = v3Position

    if (tickLower === undefined || tickUpper === undefined) return null

    const tickSpacing = getTickSpacing(poolForCalc, fee)
    const ticksLimit = calculateTickLimits(tickSpacing)
    const isTickAtLimit = getTickAtLimitStatus(tickLower, tickUpper, ticksLimit)

    return calculateTickBasedPriceRange(tickLower, tickUpper, currency0, currency1, poolForCalc, isTickAtLimit)
  }, [v3Pool, v3Info.pool, v3Position, currency0, currency1])

  // Get pool info for APR button
  const pool = usePoolInfo({
    poolAddress: v3Info.pool?.token0?.wrapped?.address,
    chainId,
  })

  const aprButton = pool ? <V3PoolPositionAprButton pool={pool as PoolInfo} userPosition={v3Position} /> : null

  const actions = (
    <V3PositionActions
      chainId={chainId}
      isStaked={v3Position.isStaked}
      isFarmLive
      removed={removed}
      outOfRange={outOfRange}
      tokenId={v3Position.tokenId}
      modalContent={<div />}
    />
  )

  const data: PositionDisplayData = {
    currency0,
    currency1,
    removed,
    outOfRange,
    pool: pool as PoolInfo | null,
    totalPriceUSD,
    aprButton,
    actions,
    hookData: null,
    chainId,
    earnings,
    amount0,
    amount1,
    price0Usd,
    price1Usd,
    priceRangeDisplay,
  }

  return <>{children(data)}</>
}

// ==================== V2/STABLE PROVIDER ====================
export const V2StablePositionDataProvider: React.FC<ProviderProps & { protocol: Protocol.V2 | Protocol.STABLE }> = ({
  position,
  chainId,
  protocol,
  children,
}) => {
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

  const aprButton = pool ? (
    <V2PoolPositionAprButton pool={pool as PoolInfo} userPosition={isV2 ? v2Position : stablePosition} />
  ) : null

  const actions =
    pool && 'lpAddress' in pool ? (
      <V2PositionActions
        data={isV2 ? v2Position : stablePosition}
        chainId={chainId}
        lpAddress={
          pool.lpAddress || (isV2 ? v2Position.pair.liquidityToken.address : stablePosition.pair.liquidityToken.address)
        }
        pid={pool.pid}
        isStaked={isStaked}
        tvlUsd={pool.tvlUsd}
        poolInfo={pool as any}
        isFarmLive
      />
    ) : null

  const data: PositionDisplayData = {
    currency0,
    currency1,
    removed: false,
    outOfRange: false,
    pool: pool as PoolInfo | null,
    totalPriceUSD,
    aprButton,
    actions,
    hookData: null,
    chainId,
    earnings: null, // V2/Stable earnings handled differently
    amount0,
    amount1,
    price0Usd,
    price1Usd,
    priceRangeDisplay: null, // V2/Stable is full range
  }

  return <>{children(data)}</>
}

// ==================== SOLANA V3 PROVIDER ====================
export const SolanaV3PositionDataProvider: React.FC<ProviderProps> = ({ position, chainId, children }) => {
  const solanaPosition = position as SolanaV3PositionDetail

  const currency0 = solanaPosition.token0
  const currency1 = solanaPosition.token1

  // Solana doesn't use USD price fetching the same way
  const totalPriceUSD = 0

  const data: PositionDisplayData = {
    currency0,
    currency1,
    removed: false,
    outOfRange: false,
    pool: null,
    totalPriceUSD,
    aprButton: null,
    actions: null,
    hookData: null,
    chainId,
    earnings: null,
    amount0: undefined,
    amount1: undefined,
    price0Usd: undefined,
    price1Usd: undefined,
    priceRangeDisplay: null,
  }

  return <>{children(data)}</>
}
