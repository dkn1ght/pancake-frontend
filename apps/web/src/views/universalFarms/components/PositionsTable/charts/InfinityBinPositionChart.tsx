import { Skeleton } from '@pancakeswap/uikit'
import { LiquidityDistributionChart } from 'components/LiquidityChart'
import { useMemo } from 'react'
import { useBinDensityChartData } from 'views/AddLiquidityInfinity/hooks/useDensityChartData'
import type { LiquidityChartData, InfinityBinPositionChartProps } from './types'
import { ChartContainer } from './ChartContainer.styles'
import { CHART_HEIGHT, CHART_WIDTH } from './types'

/**
 * Infinity Bin liquidity distribution chart for the expanded position row.
 * Uses the same data source as the Add Liquidity Infinity Bin page (useBinDensityChartData).
 */
export function InfinityBinPositionChart({
  poolId,
  chainId,
  baseCurrency,
  quoteCurrency,
}: InfinityBinPositionChartProps) {
  const { isLoading, formattedData, activeBinId } = useBinDensityChartData({
    poolId,
    chainId,
    baseCurrency,
    quoteCurrency,
  })

  const chartData = useMemo((): LiquidityChartData[] | undefined => {
    if (!formattedData?.length) return undefined
    return formattedData.map((d, i) => ({
      index: i,
      isCurrent: 'binId' in d && d.binId === activeBinId,
      activeLiquidity: d.activeLiquidity,
      price0: d.price0,
      price1: d.price1,
    }))
  }, [formattedData, activeBinId])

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
