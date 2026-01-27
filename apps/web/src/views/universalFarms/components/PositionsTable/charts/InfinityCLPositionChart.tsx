import { Skeleton } from '@pancakeswap/uikit'
import { LiquidityDistributionChart } from 'components/LiquidityChart'
import { useMemo } from 'react'
import { useCLDensityChartData } from 'views/AddLiquidityInfinity/hooks/useDensityChartData'
import type { LiquidityChartData, InfinityCLPositionChartProps } from './types'
import { ChartContainer } from './ChartContainer.styles'
import { CHART_HEIGHT, CHART_WIDTH } from './types'

/**
 * Infinity CL liquidity distribution chart for the expanded position row.
 * Uses the same data source as the Add Liquidity Infinity CL page (useCLDensityChartData).
 */
export function InfinityCLPositionChart({
  poolId,
  chainId,
  baseCurrency,
  quoteCurrency,
}: InfinityCLPositionChartProps) {
  const { isLoading, formattedData } = useCLDensityChartData({
    poolId,
    chainId,
    baseCurrency,
    quoteCurrency,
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
