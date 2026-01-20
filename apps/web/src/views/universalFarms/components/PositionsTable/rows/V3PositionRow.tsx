import { usePoolByChainId } from 'hooks/v3/usePools'
import { useCurrencyUsdPrice } from 'hooks/useCurrencyUsdPrice'
import { useTotalPriceUSD } from 'hooks/useTotalPriceUSD'
import { useExtraV3PositionInfo, usePoolInfo } from 'state/farmsV4/hooks'
import { useAccount } from 'wagmi'
import { useMemo, useState } from 'react'
import { formatNumber } from '@pancakeswap/utils/formatNumber'
import type { Currency as CoreCurrency } from '@pancakeswap/swap-sdk-core'
import type { Currency } from '@pancakeswap/sdk'
import {
  calculateTickBasedPriceRange,
  getTickAtLimitStatus,
  calculateTickLimits,
  getTickSpacing,
} from 'views/PoolDetail/utils'
import { PositionDetail } from 'state/farmsV4/state/accountPositions/type'
import { type PoolInfo } from 'state/farmsV4/state/type'
import { useV3CakeEarning } from '../../../hooks/useCakeEarning'
import { V3PoolPositionAprButton } from '../../PoolAprButton'
import { V3PositionActions } from '../../PositionActions/V3PositionActions'
import { PositionRowDisplay, PositionDisplayData } from '../PositionRowDisplay'

interface V3PositionRowProps {
  position: PositionDetail
  chainId: number
}

export const V3PositionRow: React.FC<V3PositionRowProps> = ({ position, chainId }) => {
  const [expanded, setExpanded] = useState(false)

  // Use useExtraV3PositionInfo which handles resolving token addresses to tokens
  const v3Info = useExtraV3PositionInfo(position)

  const { currency0 } = v3Info
  const { currency1 } = v3Info

  // Use usePoolByChainId for V3 pools
  const [, v3Pool] = usePoolByChainId(currency0?.wrapped, currency1?.wrapped, position.fee)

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
  const v3Earnings = useV3CakeEarning(position.tokenId ? [position.tokenId] : [], chainId)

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

    const { tickLower, tickUpper, fee } = position

    if (tickLower === undefined || tickUpper === undefined) return null

    const tickSpacing = getTickSpacing(poolForCalc, fee)
    const ticksLimit = calculateTickLimits(tickSpacing)
    const isTickAtLimit = getTickAtLimitStatus(tickLower, tickUpper, ticksLimit)

    return calculateTickBasedPriceRange(tickLower, tickUpper, currency0, currency1, poolForCalc, isTickAtLimit)
  }, [v3Pool, v3Info.pool, position, currency0, currency1])

  // Get pool info for APR button
  const pool = usePoolInfo({
    poolAddress: v3Info.pool?.token0?.wrapped?.address,
    chainId,
  })

  const aprButton = pool ? <V3PoolPositionAprButton pool={pool as PoolInfo} userPosition={position} /> : null

  const actions = (
    <V3PositionActions
      chainId={chainId}
      isStaked={position.isStaked}
      isFarmLive
      removed={removed}
      outOfRange={outOfRange}
      tokenId={position.tokenId}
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

  return (
    <PositionRowDisplay
      position={position}
      data={data}
      expanded={expanded}
      onToggleExpand={() => setExpanded((prev) => !prev)}
    />
  )
}
