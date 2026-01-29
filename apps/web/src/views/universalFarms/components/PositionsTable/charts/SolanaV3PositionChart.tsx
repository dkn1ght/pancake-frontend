import { Skeleton, Text } from '@pancakeswap/uikit'
import { useMemo } from 'react'
import { usePriceRange } from 'hooks/solana/usePriceRange'
import { calculateSolanaTickLimits, getTickAtLimitStatus } from 'views/PoolDetail/utils'
import { SolanaV3Pool } from 'state/pools/solana'
import styled from 'styled-components'
import { usePoolChartData } from 'views/PositionSolana/hooks/usePoolChartData'
import { useTranslation } from '@pancakeswap/localization'
import { ChartContainer } from './ChartContainer.styles'
import { CHART_HEIGHT } from './types'
import { PositionChartV2, ChartEntry } from './PositionChartV2'
import { clampTick } from '../../../utils'
import { ErrorText, FullRangeText } from '../../shared/styled'

/** Props for Solana V3 liquidity distribution chart */
export type SolanaV3PositionChartProps = {
  currency0: any
  currency1: any
  feeAmount: any
  tickLower?: number
  tickUpper?: number
  poolInfo?: SolanaV3Pool
}

/**
 * Solana V3 liquidity distribution chart for the expanded position row.
 * Uses the same data source as Solana position detail page (Solana API via usePoolChartData).
 */
export function SolanaV3PositionChart({
  currency0,
  currency1,
  feeAmount,
  tickLower,
  tickUpper,
  poolInfo,
}: SolanaV3PositionChartProps) {
  const { t } = useTranslation()

  // Get tickCurrent from poolInfo
  const tickCurrent = poolInfo?.tickCurrent ?? 0

  // Validate and clamp tick values to prevent TICK invariant errors
  const safeTickLower = useMemo(() => clampTick(tickLower), [tickLower])
  const safeTickUpper = useMemo(() => clampTick(tickUpper), [tickUpper])
  const safeTickCurrent = useMemo(() => clampTick(tickCurrent), [tickCurrent])

  // Fetch tick data from Solana API (same as SolanaV3Position page)
  const poolId = poolInfo?.id
  const { formattedData: chartData, isLoading, error } = usePoolChartData(poolId)

  // Check if full range using Solana tick limits
  const tickAtLimit = useMemo(() => {
    if (safeTickLower === undefined || safeTickUpper === undefined || !poolInfo?.config?.tickSpacing) {
      return { LOWER: false, UPPER: false }
    }
    const tickLimits = calculateSolanaTickLimits(poolInfo.config.tickSpacing)
    return getTickAtLimitStatus(safeTickLower, safeTickUpper, tickLimits)
  }, [safeTickLower, safeTickUpper, poolInfo?.config?.tickSpacing])

  const isFullRange = tickAtLimit.LOWER && tickAtLimit.UPPER

  // Get price range using Solana-specific hook
  const { priceLower, priceUpper, currentPrice } = usePriceRange({
    tickLower: safeTickLower,
    tickUpper: safeTickUpper,
    baseIn: true,
    poolInfo,
  })

  if (error) {
    return (
      <ChartContainer>
        <ErrorText>{t('Chart display error')}</ErrorText>
      </ChartContainer>
    )
  }

  if (isFullRange) {
    return (
      <ChartContainer>
        <FullRangeText>FULL RANGE</FullRangeText>
      </ChartContainer>
    )
  }

  // Show chart immediately if we have data, otherwise show loading skeleton
  if (chartData && chartData.length > 0 && safeTickLower !== undefined && safeTickUpper !== undefined) {
    return (
      <ChartContainer>
        <PositionChartV2
          chartData={chartData}
          tickLower={safeTickLower}
          tickUpper={safeTickUpper}
          tickCurrent={safeTickCurrent}
          priceLower={priceLower?.toSignificant?.(8) ? parseFloat(priceLower.toSignificant(8)) : 0}
          priceUpper={priceUpper?.toSignificant?.(8) ? parseFloat(priceUpper.toSignificant(8)) : 0}
          priceCurrent={currentPrice?.toSignificant?.(8) ? parseFloat(currentPrice.toSignificant(8)) : 0}
          baseIn
          token0Symbol={currency0?.symbol}
          token1Symbol={currency1?.symbol}
          compact
          height={CHART_HEIGHT}
        />
      </ChartContainer>
    )
  }

  return (
    <ChartContainer>
      {isLoading ? <Skeleton height={CHART_HEIGHT} /> : <ErrorText>{t('Chart display error')}</ErrorText>}
    </ChartContainer>
  )
}
