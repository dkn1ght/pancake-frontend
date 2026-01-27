import { Skeleton, Text } from '@pancakeswap/uikit'
import { LiquidityDistributionChart } from 'components/LiquidityChart'
import { useMemo } from 'react'
import { useDensityChartData } from 'views/AddLiquidityV3/hooks/useDensityChartData'
import { usePositionPrices } from 'state/farmsV4/state/accountPositions/hooks/usePositionPrices'
import useIsTickAtLimit from 'hooks/v3/useIsTickAtLimit'
import styled from 'styled-components'
import type { LiquidityChartData, V3PositionChartProps } from './types'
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
 * V3 liquidity distribution chart for the expanded position row.
 * Uses the same data source as the Add Liquidity V3 page (useDensityChartData).
 */
export function V3PositionChart({
  currency0,
  currency1,
  feeAmount,
  tickLower,
  tickUpper,
  tickCurrent,
}: V3PositionChartProps) {
  const { isLoading, error, formattedData } = useDensityChartData({
    currencyA: currency0 as Parameters<typeof useDensityChartData>[0]['currencyA'],
    currencyB: currency1 as Parameters<typeof useDensityChartData>[0]['currencyB'],
    feeAmount,
  })

  const tickAtLimit = useIsTickAtLimit(feeAmount, tickLower, tickUpper)
  const isFullRange = tickAtLimit?.LOWER && tickAtLimit?.UPPER

  const { priceLower, priceUpper, priceCurrent } = usePositionPrices({
    currencyA: currency0,
    currencyB: currency1,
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
    console.log('[V3PositionChart]', {
      isLoading,
      chartDataLength: chartData?.length,
      formattedDataLength: formattedData?.length,
      chartData,
      formattedData,
    })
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
