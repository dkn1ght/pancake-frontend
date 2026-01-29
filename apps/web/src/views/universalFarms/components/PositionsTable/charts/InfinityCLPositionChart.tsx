import { Skeleton, Text } from '@pancakeswap/uikit'
import { useMemo, useState, useEffect } from 'react'
import { usePositionPrices } from 'state/farmsV4/state/accountPositions/hooks/usePositionPrices'
import useIsTickAtLimit from 'hooks/infinity/useIsTickAtLimit'
import { usePoolById } from 'hooks/infinity/usePool'
import styled from 'styled-components'
import { useInfinityCLPoolTickData } from 'views/V3Info/hooks'
import { useTranslation } from '@pancakeswap/localization'
import type { InfinityCLPositionChartProps } from './types'
import { ChartContainer } from './ChartContainer.styles'
import { CHART_HEIGHT } from './types'
import { PositionChartV2, ChartEntry } from './PositionChartV2'

const FullRangeText = styled(Text)`
  font-size: 14px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textSubtle};
  text-align: center;
  padding: 40px 0;
`

const ErrorText = styled(Text)`
  font-size: 14px;
  color: ${({ theme }) => theme.colors.failure};
  text-align: center;
  padding: 40px 0;
`

/**
 * Infinity CL liquidity distribution chart for the expanded position row.
 * Uses the same data source as PoolDetail page (Explorer API via useInfinityCLPoolTickData).
 */
export function InfinityCLPositionChart({
  poolId,
  chainId,
  baseCurrency,
  quoteCurrency,
  tickLower,
  tickUpper,
  tickCurrent: propTickCurrent,
  tickSpacing,
}: InfinityCLPositionChartProps) {
  const { t } = useTranslation()
  const [hasError, setHasError] = useState(false)

  // Get pool to fetch tickCurrent
  const [, pool] = usePoolById<'CL'>(poolId, chainId)

  // Use tickCurrent from pool if available, otherwise fall back to prop
  const tickCurrent = useMemo(() => {
    if (pool?.tickCurrent !== undefined) {
      return pool.tickCurrent
    }
    return propTickCurrent
  }, [pool?.tickCurrent, propTickCurrent])

  // Validate and clamp tick values to prevent TICK invariant errors
  const MIN_SAFE_TICK = -887272
  const MAX_SAFE_TICK = 887272

  const safeTickLower = useMemo(() => {
    if (tickLower === undefined || !Number.isFinite(tickLower)) return 0
    return Math.max(MIN_SAFE_TICK, Math.min(MAX_SAFE_TICK, tickLower))
  }, [tickLower])

  const safeTickUpper = useMemo(() => {
    if (tickUpper === undefined || !Number.isFinite(tickUpper)) return 0
    return Math.max(MIN_SAFE_TICK, Math.min(MAX_SAFE_TICK, tickUpper))
  }, [tickUpper])

  const safeTickCurrent = useMemo(() => {
    if (tickCurrent === undefined || !Number.isFinite(tickCurrent)) return 0
    return Math.max(MIN_SAFE_TICK, Math.min(MAX_SAFE_TICK, tickCurrent))
  }, [tickCurrent])

  // Fetch tick data from Explorer API (same as PoolDetail page)
  const poolTickData = useInfinityCLPoolTickData(poolId, tickSpacing)

  const tickAtLimit = useIsTickAtLimit(safeTickLower, safeTickUpper, tickSpacing)
  const isFullRange = tickAtLimit?.LOWER && tickAtLimit?.UPPER

  const { priceLower, priceUpper, priceCurrent } = usePositionPrices({
    currencyA: baseCurrency,
    currencyB: quoteCurrency,
    tickLower: safeTickLower,
    tickUpper: safeTickUpper,
    tickCurrent: safeTickCurrent,
  })

  // Transform tick data from Explorer API to ChartEntry format with error handling
  const chartData = useMemo((): ChartEntry[] | undefined => {
    try {
      if (!poolTickData?.ticksProcessed?.length) return undefined
      return poolTickData.ticksProcessed.map((tick) => ({
        liquidity: parseFloat(tick.liquidityActive.toString()),
        price0: parseFloat(tick.price0),
        price1: parseFloat(tick.price1),
        tick: tick.tickIdx,
      }))
    } catch (error) {
      console.error('[InfinityCLPositionChart] Error processing tick data:', error)
      setHasError(true)
      return undefined
    }
  }, [poolTickData])

  // Reset error state when data changes
  useEffect(() => {
    if (poolTickData && hasError) {
      setHasError(false)
    }
  }, [poolTickData, hasError])

  const isLoading = !poolTickData

  if (typeof window !== 'undefined') {
    // eslint-disable-next-line no-console
    console.log('[InfinityCLPositionChart]', { isLoading, chartDataLength: chartData?.length, chartData, poolTickData })
  }

  if (hasError) {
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

  return (
    <ChartContainer>
      {isLoading ? (
        <Skeleton height={CHART_HEIGHT} />
      ) : chartData &&
        chartData.length > 0 &&
        safeTickLower !== undefined &&
        safeTickUpper !== undefined &&
        safeTickCurrent !== undefined ? (
        <PositionChartV2
          chartData={chartData}
          tickLower={safeTickLower}
          tickUpper={safeTickUpper}
          tickCurrent={safeTickCurrent}
          priceLower={priceLower?.toSignificant(8) ? parseFloat(priceLower.toSignificant(8)) : 0}
          priceUpper={priceUpper?.toSignificant(8) ? parseFloat(priceUpper.toSignificant(8)) : 0}
          priceCurrent={priceCurrent?.toSignificant(8) ? parseFloat(priceCurrent.toSignificant(8)) : 0}
          baseIn
          token0Symbol={baseCurrency?.symbol}
          token1Symbol={quoteCurrency?.symbol}
          compact
          height={CHART_HEIGHT}
        />
      ) : (
        <ErrorText>{t('Chart display error')}</ErrorText>
      )}
    </ChartContainer>
  )
}
