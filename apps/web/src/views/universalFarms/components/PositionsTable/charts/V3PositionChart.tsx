import { Skeleton } from '@pancakeswap/uikit'
import { LiquidityDistributionChart } from 'components/LiquidityChart'
import { useMemo } from 'react'
import { useDensityChartData } from 'views/AddLiquidityV3/hooks/useDensityChartData'
import type { LiquidityChartData, V3PositionChartProps } from './types'
import { ChartContainer } from './ChartContainer.styles'
import { CHART_HEIGHT, CHART_WIDTH } from './types'

/**
 * V3 liquidity distribution chart for the expanded position row.
 * Uses the same data source as the Add Liquidity V3 page (useDensityChartData).
 */
export function V3PositionChart({ currency0, currency1, feeAmount }: V3PositionChartProps) {
  const { isLoading, error, formattedData } = useDensityChartData({
    currencyA: currency0 as Parameters<typeof useDensityChartData>[0]['currencyA'],
    currencyB: currency1 as Parameters<typeof useDensityChartData>[0]['currencyB'],
    feeAmount,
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

  return (
    <ChartContainer>
      {isLoading ? (
        <Skeleton height={CHART_HEIGHT} />
      ) : chartData ? (
        <LiquidityDistributionChart data={chartData} height={CHART_HEIGHT} width={CHART_WIDTH} compact />
      ) : null}
    </ChartContainer>
  )
}
