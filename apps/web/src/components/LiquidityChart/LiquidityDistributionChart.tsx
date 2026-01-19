import { useTheme } from '@pancakeswap/hooks'
import { Box, Flex, Spinner } from '@pancakeswap/uikit'
import { formatAmount } from '@pancakeswap/utils/formatInfoNumbers'
import { useTranslation } from '@pancakeswap/localization'
import { useCallback, useMemo, useState } from 'react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import styled from 'styled-components'
import { LiquidityChartData } from './useLiquidityChartData'

const ZOOM_INTERVAL = 20
const DEFAULT_ZOOM_LEVEL = 7

type LiquidityDistributionChartProps = {
  data?: LiquidityChartData[]
  currentPrice?: number
  height?: number
  compact?: boolean
}

const ChartContainer = styled(Box)`
  position: relative;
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

const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: any[] }) => {
  const { t } = useTranslation()
  const { theme } = useTheme()
  if (!active || !payload?.[0]?.payload) return null

  const data = payload[0].payload as LiquidityChartData

  return (
    <Box
      style={{
        background: theme.colors.backgroundAlt,
        border: `1px solid ${theme.colors.cardBorder}`,
        borderRadius: '12px',
        padding: '12px',
      }}
    >
      <Flex flexDirection="column" gap="4px">
        <Box fontSize="12px" color="textSubtle">
          {t('Price')}: {formatAmount(data.price0, { precision: 6 })}
        </Box>
        <Box fontSize="12px" color="textSubtle">
          {t('Liquidity')}: {formatAmount(data.activeLiquidity, { precision: 2 })}
        </Box>
      </Flex>
    </Box>
  )
}

export const LiquidityDistributionChart: React.FC<LiquidityDistributionChartProps> = ({
  data,
  currentPrice,
  height = 300,
  compact = false,
}) => {
  const { theme } = useTheme()
  const [zoomLevel, setZoomLevel] = useState(DEFAULT_ZOOM_LEVEL)
  const [activeIndex, setActiveIndex] = useState<number | undefined>()

  const zoomedData = useMemo(() => {
    if (!data?.length) return undefined
    if (zoomLevel <= 0) return data
    return data.slice(ZOOM_INTERVAL * zoomLevel, -ZOOM_INTERVAL * zoomLevel)
  }, [data, zoomLevel])

  const zoomInDisabled = useMemo(() => {
    if (!data?.length) return true
    return 2 * ZOOM_INTERVAL * (zoomLevel + 1) + 1 >= data.length
  }, [data, zoomLevel])

  const handleZoomIn = useCallback(() => {
    if (!zoomInDisabled) {
      setZoomLevel((z) => z + 1)
    }
  }, [zoomInDisabled])

  const handleZoomOut = useCallback(() => {
    setZoomLevel((z) => Math.max(0, z - 1))
  }, [])

  if (!data) {
    return (
      <Box height={`${height}px`}>
        <Flex justifyContent="center" alignItems="center" height="100%">
          <Spinner />
        </Flex>
      </Box>
    )
  }

  return (
    <ChartContainer height={`${height}px`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={zoomedData}
          margin={{
            top: compact ? 10 : 20,
            right: compact ? 10 : 20,
            left: compact ? 10 : 20,
            bottom: compact ? 40 : 60,
          }}
          onMouseMove={(state) => {
            if (state?.activePayload?.[0]?.payload) {
              setActiveIndex(state.activeTooltipIndex)
            }
          }}
          onMouseLeave={() => {
            setActiveIndex(undefined)
          }}
        >
          <XAxis
            dataKey="price0"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: theme.colors.textSubtle }}
            tickFormatter={(value) => formatAmount(value, { precision: 2 }) ?? ''}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: theme.colors.textSubtle }}
            tickFormatter={(value) => {
              if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`
              if (value >= 1000) return `${(value / 1000).toFixed(1)}K`
              return value.toFixed(0)
            }}
            orientation="right"
            width={60}
            tickMargin={10}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'transparent' }} />
          <Bar dataKey="activeLiquidity" isAnimationActive={false} radius={compact ? 8 : 16}>
            {zoomedData?.map((entry, index) => (
              <Cell
                key={`cell-${entry.index}`}
                fill={entry.isCurrent ? theme.colors.secondary : theme.colors.primary}
                fillOpacity={activeIndex === undefined ? 1 : activeIndex === index ? 1 : 0.3}
                style={{ transition: 'fill-opacity 0.2s ease' }}
              />
            ))}
          </Bar>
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
    </ChartContainer>
  )
}
