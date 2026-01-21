import { usePoolById } from 'hooks/infinity/usePool'
import { useCurrencyUsdPrice } from 'hooks/useCurrencyUsdPrice'
import { useTotalPriceUSD } from 'hooks/useTotalPriceUSD'
import { useExtraInfinityPositionInfo, usePoolInfo } from 'state/farmsV4/hooks'
import { useUnclaimedFarmRewardsUSDByTokenId } from 'hooks/infinity/useFarmReward'
import { useHookByPoolId } from 'hooks/infinity/useHooksList'
import { useAccount } from 'wagmi'
import dayjs from 'dayjs'
import { useMemo, useState } from 'react'
import { getPoolId } from '@pancakeswap/infinity-sdk'
import { formatNumber } from '@pancakeswap/utils/formatNumber'
import type { Currency as CoreCurrency } from '@pancakeswap/swap-sdk-core'
import type { Currency } from '@pancakeswap/sdk'
import { calculateTickBasedPriceRange, getTickAtLimitStatus, calculateTickLimits } from 'views/PoolDetail/utils'
import { InfinityCLPositionDetail } from 'state/farmsV4/state/accountPositions/type'
import { InfinityPoolInfo, type PoolInfo } from 'state/farmsV4/state/type'
import { Protocol } from '@pancakeswap/farms'
import { InfinityCLPoolPositionAprButton } from '../../PoolAprButton'
import { InfinityPositionActions } from '../../PositionActions/InfinityPositionActions'
import { PositionRowDisplay, PositionDisplayData } from '../PositionRowDisplay'
import { useInfinityCLPositionApr } from '../../../hooks/usePositionAPR'

interface InfinityCLPositionRowProps {
  position: InfinityCLPositionDetail
  chainId: number
  allInfinityPositions?: any[]
}

export const InfinityCLPositionRow: React.FC<InfinityCLPositionRowProps> = ({
  position,
  chainId,
  allInfinityPositions,
}) => {
  const [expanded, setExpanded] = useState(false)
  const { address } = useAccount()

  const poolId = useMemo(() => {
    if (position.poolKey) {
      return getPoolId(position.poolKey)
    }
    if (position.poolId) {
      return position.poolId
    }
    return undefined
  }, [position])

  // Use usePoolById for CL pools
  const [, clPool] = usePoolById<'CL'>(poolId as `0x${string}`, chainId)

  const pool = usePoolInfo({
    poolAddress: poolId,
    chainId,
  })

  const hookData = useHookByPoolId(chainId, (pool as InfinityPoolInfo)?.poolId)

  // Use useExtraInfinityPositionInfo for CL positions
  const infinityInfo = useExtraInfinityPositionInfo(position)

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
    tokenId: position.tokenId,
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

    const { tickLower, tickUpper, tickSpacing } = position

    if (tickLower === undefined || tickUpper === undefined) return null

    const ticksLimit = calculateTickLimits(tickSpacing)
    const isTickAtLimit = getTickAtLimitStatus(tickLower, tickUpper, ticksLimit)

    return calculateTickBasedPriceRange(tickLower, tickUpper, currency0, currency1, poolForCalc, isTickAtLimit)
  }, [clPool, infinityInfo.pool, position, currency0, currency1])

  // Type guard to check if pool is InfinityPoolInfo
  const isInfinityPool = (p: PoolInfo | InfinityPoolInfo | null | undefined): p is InfinityPoolInfo => {
    return (
      p !== null &&
      p !== undefined &&
      'poolId' in p &&
      (p.protocol === Protocol.InfinityBIN || p.protocol === Protocol.InfinityCLAMM)
    )
  }

  const infinityPool = isInfinityPool(pool) ? pool : null

  // Calculate APR
  const aprData = useInfinityCLPositionApr(infinityPool || ({} as InfinityPoolInfo), position)
  const lpApr = useMemo(() => (infinityPool ? parseFloat(aprData.lpApr) || 0 : 0), [aprData.lpApr, infinityPool])
  const farmApr = useMemo(
    () => (infinityPool ? parseFloat(aprData.cakeApr?.value ?? '0') || 0 : 0),
    [aprData.cakeApr, infinityPool],
  )
  const totalApr = useMemo(() => {
    if (!infinityPool || aprData.denominator.isZero()) return 0
    return aprData.numerator.div(aprData.denominator).toNumber()
  }, [aprData.numerator, aprData.denominator, infinityPool])
  const hasFarm = useMemo(() => Boolean(position.isStaked) || farmApr > 0, [position.isStaked, farmApr])

  const aprButton = infinityPool ? (
    <InfinityCLPoolPositionAprButton pool={infinityPool} userPosition={position} />
  ) : null

  const actions = <InfinityPositionActions pos={position} positionList={allInfinityPositions} />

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
    lpApr,
    farmApr,
    totalApr,
    hasFarm,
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
