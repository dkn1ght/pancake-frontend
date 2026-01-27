import { Skeleton, Text } from '@pancakeswap/uikit'
import { LiquidityDistributionChart } from 'components/LiquidityChart'
import { useMemo } from 'react'
import { useSolanaDensityChartData } from 'views/AddLiquidityV3/hooks/useSolanaDensityChartData'
import { usePriceRange } from 'hooks/solana/usePriceRange'
import { calculateSolanaTickLimits, getTickAtLimitStatus } from 'views/PoolDetail/utils'
import { SolanaV3Pool } from 'state/pools/solana'
import styled from 'styled-components'
import type { LiquidityChartData } from './types'
import { ChartContainer } from './ChartContainer.styles'
import { CHART_HEIGHT, CHART_WIDTH } from './types'

const FullRangeText = styled(Text)`
  font-size: 14px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textSubtle};
  text-align: center;
  padding: 40px 0;
`

/** Props for Solana V3 liquidity distribution chart */
export type SolanaV3PositionChartProps = {
  currency0: Parameters<typeof useSolanaDensityChartData>[0]['currencyA']
  currency1: Parameters<typeof useSolanaDensityChartData>[0]['currencyB']
  feeAmount: Parameters<typeof useSolanaDensityChartData>[0]['feeAmount']
  tickLower?: number
  tickUpper?: number
  poolInfo?: SolanaV3Pool
}

/**
 * Solana V3 liquidity distribution chart for the expanded position row.
 * Uses the Solana-specific data source (useSolanaDensityChartData).
 */
export function SolanaV3PositionChart({
  currency0,
  currency1,
  feeAmount,
  tickLower,
  tickUpper,
  poolInfo,
}: SolanaV3PositionChartProps) {
  const { isLoading, error, formattedData } = useSolanaDensityChartData({
    currencyA: currency0,
    currencyB: currency1,
    feeAmount,
  })

  // Check if full range using Solana tick limits
  const tickAtLimit = useMemo(() => {
    if (tickLower === undefined || tickUpper === undefined || !poolInfo?.config?.tickSpacing) {
      return { LOWER: false, UPPER: false }
    }
    const tickLimits = calculateSolanaTickLimits(poolInfo.config.tickSpacing)
    return getTickAtLimitStatus(tickLower, tickUpper, tickLimits)
  }, [tickLower, tickUpper, poolInfo?.config?.tickSpacing])

  const isFullRange = tickAtLimit.LOWER && tickAtLimit.UPPER

  // Get price range using Solana-specific hook
  const { priceLower, priceUpper, currentPrice } = usePriceRange({
    tickLower: tickLower ?? 0,
    tickUpper: tickUpper ?? 0,
    baseIn: true,
    poolInfo,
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
    console.log('[SolanaV3PositionChart]', {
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
          currentPrice={currentPrice?.toSignificant?.(8) ? parseFloat(currentPrice.toSignificant(8)) : undefined}
          priceLower={priceLower?.toSignificant?.(8) ? parseFloat(priceLower.toSignificant(8)) : undefined}
          priceUpper={priceUpper?.toSignificant?.(8) ? parseFloat(priceUpper.toSignificant(8)) : undefined}
        />
      ) : null}
    </ChartContainer>
  )
}
