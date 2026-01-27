import { useTheme } from '@pancakeswap/hooks'
import { Box, Flex, FlexGap, Spinner, Text } from '@pancakeswap/uikit'
import { useTranslation } from '@pancakeswap/localization'
import { useCallback, useMemo, useState } from 'react'
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import styled from 'styled-components'
import { formatNumber } from '@pancakeswap/utils/formatNumber'
import { formatAmount } from '@pancakeswap/utils/formatInfoNumbers'
import { LiquidityChartData } from './useLiquidityChartData'

const ZOOM_INTERVAL = 20
/** In compact mode (e.g. position row) show all data; otherwise start zoomed in. */
const DEFAULT_ZOOM_LEVEL_NON_COMPACT = 7
const DEFAULT_ZOOM_LEVEL_COMPACT = 0

type LiquidityDistributionChartProps = {
  data?: LiquidityChartData[]
  currentPrice?: number
  height?: number
  width?: number | string
  compact?: boolean
  /** Price at lower range boundary (for position charts) */
  priceLower?: number
  /** Price at upper range boundary (for position charts) */
  priceUpper?: number
}

const ChartWrapper = styled(Box)<{ width?: number | string; height?: string }>`
  position: relative;
  width: ${({ width }) => (typeof width === 'number' ? `${width}px` : width || '100%')};
  height: ${({ height }) => height || '300px'};
`

const ControlsWrapper = styled(Flex)`
  position: absolute;
  right: 20px;
  bottom: 70px;
  gap: 8px;
`

const ActionButton = styled.button<{ disabled?: boolean }>`
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  background: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.text};
  font-size: 18px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.backgroundHover};
  }

  &:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }
`

/** Chevron icon pointing down for range indicators */
const ChevronDown = ({ color = 'currentColor' }: { color?: string }) => (
  <svg width="12" height="8" viewBox="0 0 12 8" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M1 1.5L6 6.5L11 1.5" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

/**
 * Format price for X-axis: readable across very small (0.0001) and large (10000+) values.
 */
function formatPriceForAxis(value: number, compact?: boolean): string {
  if (value === undefined || value === null || Number.isNaN(value) || !Number.isFinite(value)) {
    return ''
  }
  const maxDecimals = compact ? 4 : 6
  if (value >= 1e6) return formatNumber(value, { maxDecimalDisplayDigits: 2 })
  if (value >= 1e3) return formatNumber(value, { maxDecimalDisplayDigits: 2 })
  if (value >= 1) return formatNumber(value, { maxDecimalDisplayDigits: maxDecimals })
  if (value >= 0.0001) return formatNumber(value, { maxDecimalDisplayDigits: maxDecimals })
  if (value > 0) return value.toExponential(2)
  return '0'
}

const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: { payload?: LiquidityChartData }[] }) => {
  const { t } = useTranslation()
  const { theme } = useTheme()
  if (!active || !payload?.[0]?.payload) return null

  const d = payload[0].payload

  return (
    <Box
      style={{
        background: theme.colors.backgroundAlt,
        border: `1px solid ${theme.colors.cardBorder}`,
        borderRadius: '12px',
        padding: '12px',
      }}
    >
      <FlexGap flexDirection="column" gap="4px">
        <Text fontSize="12px" color="textSubtle">
          {t('Price')}: {formatPriceForAxis(d.price0)}
        </Text>
        <Text fontSize="12px" color="textSubtle">
          {t('Liquidity')}: {formatAmount(d.activeLiquidity, { precision: 2 }) ?? '-'}
        </Text>
      </FlexGap>
    </Box>
  )
}

export const LiquidityDistributionChart: React.FC<LiquidityDistributionChartProps> = ({
  data,
  currentPrice,
  height = 300,
  width = '100%',
  compact = false,
  priceLower,
  priceUpper,
}) => {
  const { theme } = useTheme()
  const defaultZoom = compact ? DEFAULT_ZOOM_LEVEL_COMPACT : DEFAULT_ZOOM_LEVEL_NON_COMPACT
  const [zoomLevel, setZoomLevel] = useState(defaultZoom)

  const zoomedData = useMemo(() => {
    if (!data?.length) return undefined
    if (zoomLevel <= 0) return data
    const from = ZOOM_INTERVAL * zoomLevel
    const to = data.length - ZOOM_INTERVAL * zoomLevel
    if (from >= to) return data
    return data.slice(from, to)
  }, [data, zoomLevel])

  const zoomInDisabled = useMemo(() => {
    if (!data?.length) return true
    return 2 * ZOOM_INTERVAL * (zoomLevel + 1) + 1 >= data.length
  }, [data, zoomLevel])

  const handleZoomIn = useCallback(() => {
    if (!zoomInDisabled) setZoomLevel((z) => z + 1)
  }, [zoomInDisabled])

  const handleZoomOut = useCallback(() => {
    setZoomLevel((z) => Math.max(0, z - 1))
  }, [])

  const xAxisTickFormatter = useCallback((value: number) => formatPriceForAxis(value, compact), [compact])

  /** Custom ticks for x-axis: show only range boundaries and current price */
  const customXTicks = useMemo(() => {
    if (priceLower !== undefined && priceUpper !== undefined) {
      const ticks = [priceLower, priceUpper]
      if (currentPrice !== undefined && currentPrice > priceLower && currentPrice < priceUpper) {
        ticks.splice(1, 0, currentPrice)
      }
      return ticks
    }
    return undefined
  }, [priceLower, priceUpper, currentPrice])

  /** Custom domain for x-axis: limit to range +/- 10% buffer */
  const xDomain = useMemo((): [number, number] | ['auto', 'auto'] => {
    if (priceLower !== undefined && priceUpper !== undefined) {
      const range = priceUpper - priceLower
      const buffer = range * 0.1
      return [Math.max(0, priceLower - buffer), priceUpper + buffer]
    }
    return ['auto', 'auto']
  }, [priceLower, priceUpper])

  const yDomain = useMemo((): [number, number] | undefined => {
    if (!zoomedData?.length) return undefined
    const max = Math.max(...zoomedData.map((d) => d.activeLiquidity))
    if (!Number.isFinite(max) || max <= 0) return undefined
    return [0, max * 1.1]
  }, [zoomedData])

  if (!data) {
    if (typeof window !== 'undefined') {
      // eslint-disable-next-line no-console
      console.log('[LiquidityDistributionChart] render=spinner (no data)')
    }
    return (
      <Box height={`${height}px`}>
        <Flex justifyContent="center" alignItems="center" height="100%">
          <Spinner />
        </Flex>
      </Box>
    )
  }

  if (!zoomedData?.length) {
    if (typeof window !== 'undefined') {
      // eslint-disable-next-line no-console
      console.log('[LiquidityDistributionChart] render=spinner (no zoomedData)', {
        dataLength: data.length,
        data,
        zoomedData,
      })
    }
    return (
      <Box height={`${height}px`}>
        <Flex justifyContent="center" alignItems="center" height="100%">
          <Spinner />
        </Flex>
      </Box>
    )
  }

  if (typeof window !== 'undefined') {
    // eslint-disable-next-line no-console
    console.log('[LiquidityDistributionChart] render=BarChart', { zoomedLength: zoomedData.length, data, zoomedData })
  }

  const widthValue = typeof width === 'number' ? `${width}px` : width

  return (
    <ChartWrapper height={`${height}px`} width={width}>
      <ResponsiveContainer width={widthValue} height="100%">
        <BarChart
          data={zoomedData}
          margin={{
            top: compact ? 4 : 20,
            right: compact ? 4 : 20,
            left: compact ? 4 : 20,
            bottom: compact ? 28 : 50,
          }}
        >
          <defs>
            <linearGradient id="liquidityGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={theme.colors.secondary} stopOpacity={0.8} />
              <stop offset="100%" stopColor={theme.colors.secondary} stopOpacity={0.2} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="price0"
            type="number"
            scale="linear"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: compact ? 10 : 12, fill: theme.colors.text }}
            tickFormatter={xAxisTickFormatter}
            ticks={customXTicks}
            interval={customXTicks ? 0 : 'preserveStartEnd'}
            minTickGap={customXTicks ? 10 : compact ? 56 : 60}
            tickCount={customXTicks ? undefined : compact ? 5 : undefined}
            allowDataOverflow
            domain={xDomain}
          />
          <YAxis
            dataKey="activeLiquidity"
            domain={yDomain ?? ['auto', 'auto']}
            width={compact ? 0 : 60}
            axisLine={false}
            tickLine={false}
            tick={compact ? false : { fontSize: 12, fill: theme.colors.textSubtle }}
            tickFormatter={
              compact
                ? undefined
                : (value: number) => {
                    if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`
                    if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`
                    return value.toFixed(0)
                  }
            }
            orientation="right"
            tickMargin={compact ? 0 : 10}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: theme.colors.backgroundHover }} />
          <Bar
            dataKey="activeLiquidity"
            fill="url(#liquidityGradient)"
            isAnimationActive={false}
            radius={compact ? 4 : 8}
          >
            {zoomedData.map((entry) => (
              <Cell
                key={`cell-${entry.index}`}
                fill={entry.isCurrent ? theme.colors.secondary : 'url(#liquidityGradient)'}
              />
            ))}
          </Bar>
          {priceLower !== undefined && (
            <ReferenceLine
              x={priceLower}
              stroke={theme.colors.success}
              strokeWidth={2}
              label={({ viewBox }: any) => {
                const x = viewBox?.x ?? 0
                const y = (viewBox?.y ?? 0) - 12
                return (
                  <g>
                    <foreignObject x={x - 6} y={y} width={12} height={12}>
                      <ChevronDown color={theme.colors.success} />
                    </foreignObject>
                  </g>
                )
              }}
            />
          )}
          {priceUpper !== undefined && (
            <ReferenceLine
              x={priceUpper}
              stroke={theme.colors.success}
              strokeWidth={2}
              label={({ viewBox }: any) => {
                const x = viewBox?.x ?? 0
                const y = (viewBox?.y ?? 0) - 12
                return (
                  <g>
                    <foreignObject x={x - 6} y={y} width={12} height={12}>
                      <ChevronDown color={theme.colors.success} />
                    </foreignObject>
                  </g>
                )
              }}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
      {!compact && (
        <ControlsWrapper>
          <ActionButton disabled={zoomLevel === 0} onClick={handleZoomOut}>
            -
          </ActionButton>
          <ActionButton disabled={zoomInDisabled} onClick={handleZoomIn}>
            +
          </ActionButton>
        </ControlsWrapper>
      )}
    </ChartWrapper>
  )
}
