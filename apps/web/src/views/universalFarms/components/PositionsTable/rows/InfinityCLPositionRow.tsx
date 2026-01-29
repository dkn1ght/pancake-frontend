import { usePoolById } from 'hooks/infinity/usePool'
import { useCurrencyUsdPrice } from 'hooks/useCurrencyUsdPrice'
import { useTotalPriceUSD } from 'hooks/useTotalPriceUSD'
import { useExtraInfinityPositionInfo, usePoolInfo } from 'state/farmsV4/hooks'
import { useUnclaimedFarmRewardsUSDByTokenId } from 'hooks/infinity/useFarmReward'
import { useFeesEarnedUSD } from 'hooks/infinity/useFeesEarned'
import { useHookByPoolId } from 'hooks/infinity/useHooksList'
import { useAccount } from 'wagmi'
import dayjs from 'dayjs'
import { useMemo, useState, memo, useCallback } from 'react'
import { getPoolId } from '@pancakeswap/infinity-sdk'
import type { Currency as CoreCurrency } from '@pancakeswap/swap-sdk-core'
import type { Currency } from '@pancakeswap/sdk'
import { calculateTickBasedPriceRange, getTickAtLimitStatus, calculateTickLimits } from 'views/PoolDetail/utils'
import { InfinityCLPositionDetail, InfinityBinPositionDetail } from 'state/farmsV4/state/accountPositions/type'
import { InfinityPoolInfo, type PoolInfo } from 'state/farmsV4/state/type'
import { Protocol } from '@pancakeswap/farms'
import { BigNumber as BN } from 'bignumber.js'
import { formatDollarAmount } from 'views/V3Info/utils/numbers'
import { InfinityCLPoolPositionAprButton } from '../../PoolAprButton'
import { PositionRowDisplay, PositionDisplayData } from '../PositionRowDisplay'
import { useInfinityCLPositionApr } from '../../../hooks/usePositionAPR'

interface InfinityCLPositionRowProps {
  position: InfinityCLPositionDetail
  chainId: number
  allInfinityPositions?: (InfinityCLPositionDetail | InfinityBinPositionDetail)[]
}

export const InfinityCLPositionRow: React.FC<InfinityCLPositionRowProps> = memo(
  ({ position, chainId, allInfinityPositions }) => {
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

    // Get LP fees for Infinity CL
    const infinityCLFees = useFeesEarnedUSD({
      currency0: currency0 as Currency | undefined,
      currency1: currency1 as Currency | undefined,
      tokenId: position.tokenId,
      poolId,
      tickLower: position.tickLower,
      tickUpper: position.tickUpper,
      enabled: !removed,
    })

    const earningsBreakdown = useMemo(() => {
      if (removed) return undefined

      const fee0Amount = infinityCLFees.feeAmount0 ? BN(infinityCLFees.feeAmount0.toExact()).toNumber() : 0
      const fee1Amount = infinityCLFees.feeAmount1 ? BN(infinityCLFees.feeAmount1.toExact()).toNumber() : 0
      const fee0USD = fee0Amount > 0 && price0Usd != null ? BN(fee0Amount).times(price0Usd).toNumber() : 0
      const fee1USD = fee1Amount > 0 && price1Usd != null ? BN(fee1Amount).times(price1Usd).toNumber() : 0

      const rewardsAmount = infinityCLEarnings.data?.rewardsAmount
      const farmRewardsAmount = rewardsAmount
        ? BN(rewardsAmount.toFixed(Math.min(rewardsAmount.currency.decimals, 18))).toNumber()
        : 0

      return {
        fee0Amount: fee0Amount > 0 ? fee0Amount : undefined,
        fee1Amount: fee1Amount > 0 ? fee1Amount : undefined,
        fee0USD: fee0USD > 0 ? fee0USD : undefined,
        fee1USD: fee1USD > 0 ? fee1USD : undefined,
        farmRewardsAmount: farmRewardsAmount > 0 ? farmRewardsAmount : undefined,
        farmRewardsUSD:
          infinityCLEarnings.data?.rewardsUSD && infinityCLEarnings.data.rewardsUSD > 0
            ? infinityCLEarnings.data.rewardsUSD
            : undefined,
        rewardCurrency: rewardsAmount?.currency,
      }
    }, [infinityCLFees, infinityCLEarnings.data, removed, price0Usd, price1Usd])

    const earnings = useMemo(() => {
      const fee0Amt = infinityCLFees.feeAmount0 ? BN(infinityCLFees.feeAmount0.toExact()).toNumber() : 0
      const fee1Amt = infinityCLFees.feeAmount1 ? BN(infinityCLFees.feeAmount1.toExact()).toNumber() : 0
      const lpFeesUSD = (fee0Amt > 0 && price0Usd != null ? BN(fee0Amt).times(price0Usd) : BN(0))
        .plus(fee1Amt > 0 && price1Usd != null ? BN(fee1Amt).times(price1Usd) : BN(0))
        .toNumber()
      const farmRewardsUSD = infinityCLEarnings.data?.rewardsUSD || 0
      const totalUSD = BN(lpFeesUSD).plus(farmRewardsUSD).toNumber()
      const display = totalUSD > 0 ? `~${formatDollarAmount(totalUSD)}` : '$0'
      return { display }
    }, [infinityCLFees, infinityCLEarnings.data, price0Usd, price1Usd])

    // Price range using CL pool data
    const priceRangeDisplay = useMemo(() => {
      const poolForCalc = clPool || infinityInfo.pool
      if (!poolForCalc) return null

      const { tickLower, tickUpper, tickSpacing } = position

      if (tickLower === undefined || tickUpper === undefined) return null

      const ticksLimit = calculateTickLimits(tickSpacing)
      const isTickAtLimit = getTickAtLimitStatus(tickLower, tickUpper, ticksLimit)

      const isFlipped = Boolean(
        currency0?.wrapped?.address &&
          poolForCalc.token1?.address &&
          currency0.wrapped.address.toLowerCase() === poolForCalc.token1.address.toLowerCase(),
      )

      return calculateTickBasedPriceRange(
        tickLower,
        tickUpper,
        currency0,
        currency1,
        poolForCalc,
        isTickAtLimit,
        isFlipped,
      )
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
    const lpApr = useMemo(() => (infinityPool ? BN(aprData.lpApr).toNumber() || 0 : 0), [aprData.lpApr, infinityPool])
    const farmApr = useMemo(
      () => (infinityPool ? BN(aprData.cakeApr?.value ?? '0').toNumber() || 0 : 0),
      [aprData.cakeApr, infinityPool],
    )
    const totalApr = useMemo(() => {
      if (!infinityPool || aprData.denominator.isZero()) return 0
      return aprData.numerator.div(aprData.denominator).toNumber()
    }, [aprData.numerator, aprData.denominator, infinityPool])
    const hasFarm = useMemo(() => Boolean(position.isStaked) || farmApr > 0, [position.isStaked, farmApr])

    const handleToggleExpand = useCallback(() => setExpanded((prev) => !prev), [])

    const aprButton = infinityPool ? (
      <InfinityCLPoolPositionAprButton pool={infinityPool} userPosition={position} textProps={{ bold: true }} />
    ) : null

    const data: PositionDisplayData = useMemo(
      () => ({
        currency0,
        currency1,
        removed,
        outOfRange,
        pool: pool as PoolInfo | InfinityPoolInfo | null,
        totalPriceUSD,
        aprButton,
        hookData,
        chainId,
        earnings,
        earningsBreakdown,
        amount0,
        amount1,
        price0Usd,
        price1Usd,
        priceRangeDisplay,
        lpApr,
        farmApr,
        totalApr,
        hasFarm,
      }),
      [
        currency0,
        currency1,
        removed,
        outOfRange,
        pool,
        totalPriceUSD,
        aprButton,
        hookData,
        chainId,
        earnings,
        earningsBreakdown,
        amount0,
        amount1,
        price0Usd,
        price1Usd,
        priceRangeDisplay,
        lpApr,
        farmApr,
        totalApr,
        hasFarm,
      ],
    )

    return (
      <PositionRowDisplay position={position} data={data} expanded={expanded} onToggleExpand={handleToggleExpand} />
    )
  },
)
