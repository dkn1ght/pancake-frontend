import { Skeleton, Text } from '@pancakeswap/uikit'
import { LiquidityDistributionChart } from 'components/LiquidityChart'
import { useMemo } from 'react'
import { useCLDensityChartData } from 'views/AddLiquidityInfinity/hooks/useDensityChartData'
import { usePositionPrices } from 'state/farmsV4/state/accountPositions/hooks/usePositionPrices'
import useIsTickAtLimit from 'hooks/infinity/useIsTickAtLimit'
import styled from 'styled-components'
import type { LiquidityChartData, InfinityCLPositionChartProps } from './types'
import { ChartContainer } from './ChartContainer.styles'
import { CHART_HEIGHT, CHART_WIDTH } from './types'

const FullRangeText = styled(Text)`
  font-size: 14px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textSubtle};
  text-align: center;
  padding: 40px 0;
`

/**
 * Infinity CL liquidity distribution chart for the expanded position row.
 * Uses the same data source as the Add Liquidity Infinity CL page (useCLDensityChartData).
 */
export function InfinityCLPositionChart({
  poolId,
  chainId,
  baseCurrency,
  quoteCurrency,
  tickLower,
  tickUpper,
  tickCurrent,
  tickSpacing,
}: InfinityCLPositionChartProps) {
  const { isLoading, formattedData } = useCLDensityChartData({
    poolId,
    chainId,
    baseCurrency,
    quoteCurrency,
  })

  const tickAtLimit = useIsTickAtLimit(tickLower, tickUpper, tickSpacing)
  const isFullRange = tickAtLimit?.LOWER && tickAtLimit?.UPPER

  const { priceLower, priceUpper, priceCurrent } = usePositionPrices({
    currencyA: baseCurrency,
    currencyB: quoteCurrency,
    tickLower,
    tickUpper,
    tickCurrent,
  })

  const chartData = useMemo((): LiquidityChartData[] | undefined => {
    if (!formattedData?.length) return undefined
    return formattedData.map((d, i) => ({
      index: i,
      isCurrent: false,
      activeLiquidity: d.activeLiquidity,
      price0: d.price0,
      price1: d.price0 ? 1 / d.price0 : 0,
    }))
  }, [formattedData])

  if (typeof window !== 'undefined') {
    // eslint-disable-next-line no-console
    console.log('[InfinityCLPositionChart]', { isLoading, chartDataLength: chartData?.length, chartData })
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
      ) : chartData ? (
        <LiquidityDistributionChart
          data={chartData}
          height={CHART_HEIGHT}
          width={CHART_WIDTH}
          compact
          currentPrice={priceCurrent?.toSignificant(8) ? parseFloat(priceCurrent.toSignificant(8)) : undefined}
          priceLower={priceLower?.toSignificant(8) ? parseFloat(priceLower.toSignificant(8)) : undefined}
          priceUpper={priceUpper?.toSignificant(8) ? parseFloat(priceUpper.toSignificant(8)) : undefined}
        />
      ) : null}
    </ChartContainer>
  )
}
