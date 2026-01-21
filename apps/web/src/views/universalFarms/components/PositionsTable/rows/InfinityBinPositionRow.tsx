import { CurrencyAmount } from '@pancakeswap/swap-sdk-core'
import { BigNumber } from 'bignumber.js'
import { usePoolById } from 'hooks/infinity/usePool'
import { useCurrencyUsdPrice } from 'hooks/useCurrencyUsdPrice'
import { usePoolInfo } from 'state/farmsV4/hooks'
import { useUnclaimedFarmRewardsUSDByPoolId } from 'hooks/infinity/useFarmReward'
import { useHookByPoolId } from 'hooks/infinity/useHooksList'
import { useAccount } from 'wagmi'
import dayjs from 'dayjs'
import { useMemo, useState } from 'react'
import { getPoolId } from '@pancakeswap/infinity-sdk'
import { formatNumber } from '@pancakeswap/utils/formatNumber'
import { calculateBinBasedPriceRange } from 'views/PoolDetail/utils'
import { InfinityBinPositionDetail } from 'state/farmsV4/state/accountPositions/type'
import { InfinityPoolInfo, type PoolInfo } from 'state/farmsV4/state/type'
import { Protocol } from '@pancakeswap/farms'
import { BIG_ZERO } from '@pancakeswap/utils/bigNumber'
import { InfinityBinPoolPositionAprButton } from '../../PoolAprButton'
import { InfinityPositionActions } from '../../PositionActions/InfinityPositionActions'
import { PositionRowDisplay, PositionDisplayData } from '../PositionRowDisplay'
import { useInfinityBinPositionApr } from '../../../hooks/usePositionAPR'

interface InfinityBinPositionRowProps {
  position: InfinityBinPositionDetail
  chainId: number
  allInfinityPositions?: any[]
}

export const InfinityBinPositionRow: React.FC<InfinityBinPositionRowProps> = ({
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

  // Use usePoolById for BIN pools - this gets binStep and activeId
  const [, binPool] = usePoolById<'Bin'>(poolId as `0x${string}`, chainId)

  // Also get pool info for other data
  const pool = usePoolInfo({
    poolAddress: poolId,
    chainId,
  })

  const hookData = useHookByPoolId(chainId, (pool as InfinityPoolInfo)?.poolId)

  // Calculate amounts from reserveX/reserveY
  const currency0 = binPool?.token0 || (pool && 'token0' in pool ? pool.token0 : undefined)
  const currency1 = binPool?.token1 || (pool && 'token1' in pool ? pool.token1 : undefined)

  const amount0 = useMemo(
    () =>
      position?.reserveX && binPool?.token0
        ? CurrencyAmount.fromRawAmount(binPool.token0, position.reserveX)
        : undefined,
    [position?.reserveX, binPool?.token0],
  )
  const amount1 = useMemo(
    () =>
      position?.reserveY && binPool?.token1
        ? CurrencyAmount.fromRawAmount(binPool.token1, position.reserveY)
        : undefined,
    [position?.reserveY, binPool?.token1],
  )

  // Position status
  const hasLiquidity = amount0?.greaterThan('0') || amount1?.greaterThan('0')
  const removed = !hasLiquidity
  const outOfRange = false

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

  // Price range using binPool data
  const priceRangeDisplay = useMemo(() => {
    const binStep = binPool?.binStep
    const activeId = binPool?.activeId

    if (
      position.minBinId === null ||
      position.minBinId === undefined ||
      position.maxBinId === null ||
      position.maxBinId === undefined ||
      !binStep ||
      activeId === undefined
    )
      return null

    return calculateBinBasedPriceRange(position.minBinId, position.maxBinId, binStep, activeId, currency0, currency1)
  }, [binPool, position, currency0, currency1])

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
  const aprData = useInfinityBinPositionApr(infinityPool || ({} as InfinityPoolInfo), position)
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
    <InfinityBinPoolPositionAprButton pool={infinityPool} userPosition={position} />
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
