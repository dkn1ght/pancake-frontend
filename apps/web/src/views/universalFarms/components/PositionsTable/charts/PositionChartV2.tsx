import { AutoColumn, AutoRow, Box, FlexGap, Text } from '@pancakeswap/uikit'
import styled, { useTheme } from 'styled-components'
import useResolvedTheme from 'hooks/useTheme'
import { formatAmount } from '@pancakeswap/utils/formatInfoNumbers'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bar, BarChart, ResponsiveContainer, XAxis, ReferenceLine, ReferenceArea, Label, YAxis } from 'recharts'
import { formatNumber } from '@pancakeswap/utils/formatNumber'
import { useTranslation } from '@pancakeswap/localization'

export interface ChartEntry {
  liquidity: number
  price0: number
  price1: number
  tick: number
}

interface PositionChartV2Props {
  chartData: ChartEntry[]
  tickLower: number
  tickUpper: number
  tickCurrent: number
  priceLower: number
  priceUpper: number
  priceCurrent: number
  baseIn?: boolean
  token0Symbol?: string
  token1Symbol?: string
  compact?: boolean
  height?: number
}

/**
 * Generic position chart component based on Solana PositionChart design.
 * Features: RangeBar with price labels, ReferenceArea for shaded range, color-coded range indicator.
 */
const ErrorText = styled(Text)`
  font-size: 14px;
  color: ${({ theme }) => theme.colors.failure};
  text-align: center;
  padding: 40px 0;
`

export const PositionChartV2: React.FC<PositionChartV2Props> = ({
  chartData,
  tickLower,
  tickUpper,
  tickCurrent,
  priceLower,
  priceUpper,
  priceCurrent,
  baseIn = true,
  token0Symbol,
  token1Symbol,
  compact = false,
  height = 200,
}) => {
  const { t } = useTranslation()
  const [renderError, setRenderError] = useState(false)

  // Reset error state when data changes
  useEffect(() => {
    if (renderError) {
      setRenderError(false)
    }
  }, [chartData, tickLower, tickUpper, tickCurrent])
  const theme = useTheme()
  const { isDark } = useResolvedTheme()

  // Filter data to position range +/- 20% margin
  const formattedData = useMemo(() => {
    try {
      if (!chartData || chartData.length === 0) return []

      let filteredData = chartData

      const maxRange = chartData.length
      const currentRange = tickUpper - tickLower

      if (maxRange / currentRange >= 2) {
        const margin = currentRange * 0.2
        const minTick = tickLower - margin
        const maxTick = tickUpper + margin

        filteredData = chartData.filter((item) => {
          return item.tick >= minTick && item.tick <= maxTick
        })
      }

      return filteredData.sort((a, b) => (baseIn ? a.tick - b.tick : b.tick - a.tick))
    } catch (error) {
      console.error('[PositionChartV2] Error filtering chart data:', error)
      setRenderError(true)
      return []
    }
  }, [chartData, tickLower, tickUpper, baseIn])

  // Find x-axis positions for price boundaries and current price
  const [xLower, xCurrent, xUpper] = useMemo(() => {
    const dLower = formattedData.find((item) => item.tick === tickLower)
    let dCurrent = formattedData.find((item) => item.tick === tickCurrent)
    const dUpper = formattedData.find((item) => item.tick === tickUpper)

    // Try to find the closest tick for current if exact match not found
    if (!dCurrent && formattedData.length) {
      const closestData = formattedData.reduce((acc, item) => {
        if (item.tick < tickCurrent) {
          return item.tick > acc.tick ? item : acc
        }
        if (item.tick > tickCurrent) {
          return Math.abs(item.tick - tickCurrent) < Math.abs(acc.tick - tickCurrent) ? item : acc
        }
        return acc
      }, formattedData[0])
      dCurrent = closestData
    }

    return [
      baseIn ? dLower?.price0 : dUpper?.price1,
      baseIn ? dCurrent?.price0 : dCurrent?.price1,
      baseIn ? dUpper?.price0 : dLower?.price1,
    ]
  }, [formattedData, tickCurrent, tickLower, tickUpper, baseIn])

  // Format current price for display
  const formattedCurrentPrice = useMemo(() => {
    if (!priceCurrent) return undefined
    return Number(priceCurrent) < 1
      ? formatNumber(priceCurrent, { maximumDecimalTrailingZeroes: 4 })
      : formatNumber(priceCurrent, { maxDecimalDisplayDigits: 2 })
  }, [priceCurrent])

  // Determine range color (green if in range, red if out of range)
  const rangeColor = useMemo(() => {
    return tickCurrent >= tickLower && tickCurrent <= tickUpper ? theme.colors.success : theme.colors.failure
  }, [tickCurrent, tickLower, tickUpper, theme.colors.success, theme.colors.failure])

  // Calculate max Y value for domain
  const maxY = useMemo(() => {
    let max = 0
    for (const item of formattedData) {
      if (item.liquidity > max) {
        max = item.liquidity
      }
    }
    return max
  }, [formattedData])

  // State to track x-axis pixel positions for RangeBar
  const [x1, setX1] = useState<number | undefined>(undefined)
  const [x2, setX2] = useState<number | undefined>(undefined)
  const [x0, setX0] = useState<number | undefined>(undefined)

  console.log('[PositionChartV2] [%s] formattedData', formattedData, `${token0Symbol}/${token1Symbol}`)

  if (renderError) {
    return <ErrorText>{t('Chart display error')}</ErrorText>
  }

  if (!formattedData.length) {
    return null
  }

  return (
    <Box width="100%">
      {!compact && (
        <RangeBar
          x0={x0}
          x1={x1}
          x2={x2}
          priceLower={priceLower}
          priceUpper={priceUpper}
          rangeColor={rangeColor}
          baseIn={baseIn}
        />
      )}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={formattedData}
          barCategoryGap={0}
          barGap={0}
          margin={{
            top: compact ? 10 : 20,
            right: 0,
            left: 0,
            bottom: compact ? 4 : 8,
          }}
        >
          <defs>
            <linearGradient id="liquidityGradient" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="5%"
                stopColor={isDark ? 'rgba(168, 129, 252, 0.8)' : 'rgba(118, 69, 217, 0.8)'}
                stopOpacity={0.8}
              />
              <stop
                offset="95%"
                stopColor={isDark ? 'rgba(168, 129, 252, 0.3)' : 'rgba(118, 69, 217, 0.3)'}
                stopOpacity={0.8}
              />
            </linearGradient>
          </defs>

          <XAxis
            dataKey={baseIn ? 'price0' : 'price1'}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: compact ? 10 : 12, fill: theme.colors.textSubtle }}
            tickFormatter={(value) => formatAmount(value, { precision: 2 }) ?? ''}
          />
          <YAxis hide axisLine={false} tickLine={false} domain={[0, maxY]} />

          {/* Current price line with label */}
          {xCurrent && (
            <>
              <ReferenceLine x={xCurrent} stroke={theme.colors.secondary} strokeWidth={2}>
                <Label
                  value={formattedCurrentPrice ?? ''}
                  position="top"
                  style={{ fill: theme.colors.secondary, fontSize: compact ? '10px' : '12px', fontWeight: 'bold' }}
                />
              </ReferenceLine>
              <ReferenceLine
                x={xCurrent}
                stroke={theme.colors.secondary}
                strokeWidth={1}
                shape={(props) => <ComputeX x={props.x1} onEffect={setX0} baseIn={baseIn} />}
              />
            </>
          )}

          {/* Shaded area between range boundaries */}
          {xLower && xUpper && <ReferenceArea x1={xLower} x2={xUpper} fill={rangeColor} fillOpacity={0.1} />}

          {/* Invisible reference lines to compute x-axis positions for RangeBar */}
          {xLower && xUpper && !compact && (
            <>
              <ReferenceLine
                segment={[
                  { x: xLower, y: maxY },
                  { x: xUpper, y: maxY },
                ]}
                stroke={rangeColor}
                position="start"
                strokeWidth={0}
                shape={(props) => <ComputeX x={props.x1} onEffect={setX1} baseIn={baseIn} />}
              />
              <ReferenceLine
                segment={[
                  { x: xLower, y: maxY },
                  { x: xUpper, y: maxY },
                ]}
                stroke={rangeColor}
                position="end"
                strokeWidth={0}
                shape={(props) => <ComputeX x={props.x2} onEffect={setX2} baseIn={baseIn} />}
              />
            </>
          )}

          {/* Range boundary lines */}
          {xLower && <ReferenceLine position="start" x={xLower} stroke={rangeColor} strokeWidth={2} />}
          {xUpper && <ReferenceLine position="end" x={xUpper} stroke={rangeColor} strokeWidth={2} />}

          <Bar dataKey="liquidity" fill="url(#liquidityGradient)" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
      {/* Current price legend - hide in compact mode */}
      {!compact && token0Symbol && token1Symbol && (
        <AutoRow justifyContent="space-between" mt="8px">
          <FlexGap alignItems="center" gap="4px">
            <Box
              style={{
                width: '7px',
                height: '7px',
                background: theme.colors.secondary,
                borderRadius: '10px',
              }}
            />
            <Text fontSize="12px" lineHeight={1.5}>
              {t('Current Price')}
            </Text>
          </FlexGap>
          <FlexGap alignItems="center" gap="4px">
            <Text fontSize="12px" lineHeight={1.5} fontWeight={600}>
              {formattedCurrentPrice}
            </Text>
            <Text fontSize="12px" lineHeight={1.5} color="textSubtle">
              {t('%subA% per %subB%', {
                subA: token1Symbol,
                subB: token0Symbol,
              })}
            </Text>
          </FlexGap>
        </AutoRow>
      )}
    </Box>
  )
}

// Helper component to compute x-axis pixel positions
const ComputeX = ({ x, onEffect, baseIn }) => {
  useEffect(() => {
    onEffect(x)
  }, [x, baseIn, onEffect])
  return null
}

// Range bar component showing min/max prices and position indicator
const RangeBar = ({ x0, x1, x2, priceLower, priceUpper, rangeColor, baseIn }) => {
  return (
    <AutoColumn width="100%" py="8px" gap="4px">
      <PriceRangeLabel x1={x1} x2={x2} priceLower={priceLower} priceUpper={priceUpper} baseIn={baseIn} />
      <Box width="100%" position="relative">
        <TrackerBar />
        {typeof x1 !== 'undefined' && typeof x2 !== 'undefined' ? (
          <PriceRangeBar left={x1} right={x2} rangeColor={rangeColor} />
        ) : null}
        {typeof x0 !== 'undefined' ? <CurrentPin left={x0} /> : null}
      </Box>
    </AutoColumn>
  )
}

// Price range label component
const PriceRangeLabel = ({ x1, x2, priceLower, priceUpper, baseIn }) => {
  const leftRef = useRef<HTMLDivElement>(null)
  const rightRef = useRef<HTMLDivElement>(null)
  const [leftWidth, setLeftWidth] = useState<number | undefined>(undefined)
  const [rightWidth, setRightWidth] = useState<number | undefined>(undefined)

  const displayMinPrice = useMemo(() => {
    const price = baseIn ? priceLower : priceUpper
    if (!price) return '0'
    return Number(price) < 1
      ? formatNumber(price, { maximumDecimalTrailingZeroes: 4 })
      : formatNumber(price, { maxDecimalDisplayDigits: 4 })
  }, [priceLower, priceUpper, baseIn])

  const displayMaxPrice = useMemo(() => {
    const price = baseIn ? priceUpper : priceLower
    if (!price) return '∞'
    return Number(price) < 1
      ? formatNumber(price, { maximumDecimalTrailingZeroes: 4 })
      : formatNumber(price, { maxDecimalDisplayDigits: 4 })
  }, [priceLower, priceUpper, baseIn])

  const intersected = useMemo(() => {
    if (!leftWidth || !rightWidth || !x1 || !x2) return false
    return rightWidth + leftWidth > x2 - x1
  }, [leftWidth, rightWidth, x1, x2])

  useEffect(() => {
    if (leftRef.current && rightRef.current) {
      setLeftWidth(leftRef.current?.clientWidth)
      setRightWidth(rightRef.current?.clientWidth)
    }
  }, [x1, x2])

  if (!x1 || !x2) return null

  return (
    <Box width="100%" position="relative" height="30px">
      <PriceRangeContainer left={x1} right={x2}>
        <AutoRow justifyContent="space-between" flexWrap="nowrap">
          <AutoColumn alignItems="flex-start">
            <Transform distance={-(leftWidth ?? 0) / 2} enabled={intersected}>
              <Text fontSize="12px" lineHeight={1.5} fontWeight={600} ref={leftRef}>
                {displayMinPrice}
              </Text>
            </Transform>
          </AutoColumn>

          <AutoColumn alignItems="flex-end">
            <Transform distance={(rightWidth ?? 0) / 2} enabled={intersected}>
              <Text fontSize="12px" lineHeight={1.5} fontWeight={600} ref={rightRef}>
                {displayMaxPrice}
              </Text>
            </Transform>
          </AutoColumn>
        </AutoRow>
      </PriceRangeContainer>
    </Box>
  )
}

// Styled components
const TrackerBar = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 5px;
  border-radius: 8px;
  background: ${({ theme }) => theme.colors.disabled};
  border: 0.5px solid ${({ theme }) => theme.colors.inputSecondary};
`

const CurrentPin = styled.div<{ left: number }>`
  position: absolute;
  top: -2px;
  left: ${({ left }) => left - 2.5}px;
  width: 5px;
  height: 12px;
  border-radius: 16px;
  background: ${({ theme }) => theme.colors.secondary};

  &:before {
    background-image: url(data:image/svg+xml,%3Csvg%20width%3D%227%22%20height%3D%227%22%20viewBox%3D%220%200%207%207%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M1.14844%202.4598C0.803786%201.79417%201.28689%201%202.03646%201H4.96209C5.71165%201%206.19476%201.79417%205.85011%202.4598L4.38729%205.28495C4.01435%206.00522%202.98419%206.00522%202.61125%205.28495L1.14844%202.4598Z%22%20fill%3D%22%237645D9%22%20stroke%3D%22white%22%2F%3E%3C%2Fsvg%3E);
    background-size: cover;
    background-repeat: no-repeat;
    content: '';
    position: absolute;
    top: -5px;
    left: -1px;
    width: 7px;
    height: 6px;
  }
`

const PriceRangeBar = styled.div<{ left: number; right: number; rangeColor: string }>`
  position: absolute;
  top: 0;
  left: ${({ left }) => left}px;
  width: ${({ right, left }) => right - left}px;
  height: 5px;
  border-radius: 8px;
  background: ${({ rangeColor }) => rangeColor};
`

const PriceRangeContainer = styled.div<{ left: number; right: number }>`
  position: absolute;
  height: 30px;
  top: 0;
  left: ${({ left }) => left}px;
  width: ${({ right, left }) => right - left}px;
`

const Transform = styled.div<{ distance: number; enabled: boolean }>`
  ${({ distance, enabled }) =>
    enabled &&
    `
    transform: translateX(${distance}px);
  `}
`
