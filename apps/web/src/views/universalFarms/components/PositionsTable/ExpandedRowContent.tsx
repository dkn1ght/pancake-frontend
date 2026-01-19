import { Protocol } from '@pancakeswap/farms'
import { getPoolId } from '@pancakeswap/infinity-sdk'
import { Box, Flex, Grid, Skeleton, Text } from '@pancakeswap/uikit'
import { LiquidityDistributionChart, useLiquidityChartData } from 'components/LiquidityChart'
import { useTranslation } from '@pancakeswap/localization'
import { useCallback, useMemo } from 'react'
import { useExtraInfinityPositionInfo, useExtraV3PositionInfo } from 'state/farmsV4/hooks'
import {
  InfinityBinPositionDetail,
  InfinityCLPositionDetail,
  PositionDetail,
  UnifiedPositionDetail,
  SolanaV3PositionDetail,
} from 'state/farmsV4/state/accountPositions/type'
import { PoolInfo } from 'state/farmsV4/state/type'
import { isInfinityProtocol } from 'utils/protocols'
import styled from 'styled-components'
import { formatNumber } from '@pancakeswap/utils/formatNumber'
import { isSolana } from '@pancakeswap/chains'

type ExpandedRowContentProps = {
  position: UnifiedPositionDetail
  pool?: PoolInfo | null
}

const Container = styled(Box)`
  padding: 24px;
  background: ${({ theme }) => theme.colors.background};
`

const Section = styled(Box)`
  margin-bottom: 24px;

  &:last-child {
    margin-bottom: 0;
  }
`

const SectionTitle = styled(Text)`
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
  color: ${({ theme }) => theme.colors.text};
`

const InfoGrid = styled(Grid)`
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
`

const InfoItem = styled(Box)`
  display: flex;
  flex-direction: column;
  gap: 4px;
`

const InfoLabel = styled(Text)`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textSubtle};
`

const InfoValue = styled(Text)`
  font-size: 14px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text};
`

const ErrorMessage = styled(Text)`
  color: ${({ theme }) => theme.colors.failure};
  font-size: 12px;
  padding: 12px;
  background: ${({ theme }) => theme.colors.backgroundAlt};
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.failure};
`

const SkeletonWrapper = styled(Box)`
  padding: 12px 0;
`

export const ExpandedRowContent: React.FC<ExpandedRowContentProps> = ({ position, pool }) => {
  const { t } = useTranslation()
  const { chartData, chartLoading, chartError, priceRange, priceRangeLoading, tokenAmounts, tokenAmountsLoading } =
    useExpandedData(position)

  const showChart = useMemo(() => {
    return (
      position.protocol === Protocol.V3 ||
      position.protocol === Protocol.InfinityCLAMM ||
      position.protocol === Protocol.InfinityBIN
    )
  }, [position.protocol])

  return (
    <Container>
      <Section>
        <SectionTitle>{t('Price Range')}</SectionTitle>
        {priceRangeLoading ? (
          <InfoGrid>
            <InfoItem>
              <Skeleton height={20} width={100} />
            </InfoItem>
            <InfoItem>
              <Skeleton height={20} width={100} />
            </InfoItem>
            <InfoItem>
              <Skeleton height={20} width={100} />
            </InfoItem>
          </InfoGrid>
        ) : priceRange ? (
          <InfoGrid>
            <InfoItem>
              <InfoLabel>{t('Min Price')}</InfoLabel>
              <InfoValue>{priceRange.min}</InfoValue>
            </InfoItem>
            <InfoItem>
              <InfoLabel>{t('Max Price')}</InfoLabel>
              <InfoValue>{priceRange.max}</InfoValue>
            </InfoItem>
            <InfoItem>
              <InfoLabel>{t('Current Price')}</InfoLabel>
              <InfoValue>{priceRange.current}</InfoValue>
            </InfoItem>
          </InfoGrid>
        ) : (
          <Text color="textSubtle" fontSize="12px">
            {t('Price range data not available')}
          </Text>
        )}
      </Section>

      {showChart && (
        <Section>
          <SectionTitle>{t('Liquidity Distribution')}</SectionTitle>
          {chartLoading ? (
            <SkeletonWrapper>
              <Skeleton height={250} />
            </SkeletonWrapper>
          ) : chartError ? (
            <ErrorMessage>{t('Failed to load chart data')}</ErrorMessage>
          ) : chartData ? (
            <LiquidityDistributionChart data={chartData} height={250} compact />
          ) : null}
        </Section>
      )}

      <Section>
        <SectionTitle>{t('Position Details')}</SectionTitle>
        {tokenAmountsLoading ? (
          <InfoGrid>
            <InfoItem>
              <Skeleton height={20} width={120} />
            </InfoItem>
            <InfoItem>
              <Skeleton height={20} width={120} />
            </InfoItem>
          </InfoGrid>
        ) : tokenAmounts ? (
          <InfoGrid>
            <InfoItem>
              <InfoLabel>{tokenAmounts.token0Symbol}</InfoLabel>
              <InfoValue>{tokenAmounts.amount0}</InfoValue>
            </InfoItem>
            <InfoItem>
              <InfoLabel>{tokenAmounts.token1Symbol}</InfoLabel>
              <InfoValue>{tokenAmounts.amount1}</InfoValue>
            </InfoItem>
          </InfoGrid>
        ) : (
          <Text color="textSubtle" fontSize="12px">
            {t('Token amounts not available')}
          </Text>
        )}
      </Section>
    </Container>
  )
}

function getPositionChainId(position: UnifiedPositionDetail): number {
  if ('chainId' in position) {
    return position.chainId
  }
  return 0
}

function useExpandedData(position: UnifiedPositionDetail) {
  const chainId = getPositionChainId(position)
  const infinityInfo = useExtraInfinityPositionInfo(
    isInfinityProtocol(position.protocol) ? (position as InfinityCLPositionDetail) : undefined,
  )
  const v3Info = useExtraV3PositionInfo(
    position.protocol === Protocol.V3 && !isSolana(chainId) ? (position as PositionDetail) : undefined,
  )

  const poolId = useMemo(() => {
    if (position.protocol === Protocol.InfinityCLAMM || position.protocol === Protocol.InfinityBIN) {
      const { poolKey } = position as InfinityCLPositionDetail | InfinityBinPositionDetail
      if (poolKey) {
        return getPoolId(poolKey)
      }
    }
    return undefined
  }, [position])

  const currency0 = infinityInfo.currency0 || v3Info.currency0
  const currency1 = infinityInfo.currency1 || v3Info.currency1

  const chartDataResult = useLiquidityChartData({
    protocol: position.protocol,
    chainId,
    poolId,
    currencyA: currency0,
    currencyB: currency1,
    feeAmount: 'fee' in position ? position.fee : undefined,
  })

  const priceRangeLoading = useMemo(() => {
    if (isInfinityProtocol(position.protocol)) {
      return !infinityInfo.pool && !infinityInfo.priceLower && !infinityInfo.priceUpper
    }
    if (position.protocol === Protocol.V3 && !isSolana(chainId)) {
      return !v3Info.pool && !v3Info.priceLower && !v3Info.priceUpper
    }
    return false
  }, [
    position.protocol,
    chainId,
    infinityInfo.pool,
    infinityInfo.priceLower,
    infinityInfo.priceUpper,
    v3Info.pool,
    v3Info.priceLower,
    v3Info.priceUpper,
  ])

  const priceRange = useMemo(() => {
    const info = infinityInfo.priceLower ? infinityInfo : v3Info
    if (!info.priceLower || !info.priceUpper) return null

    return {
      min: formatNumber(parseFloat(info.priceLower.toSignificant(6))),
      max: formatNumber(parseFloat(info.priceUpper.toSignificant(6))),
      current: info.pool?.token0Price ? formatNumber(parseFloat(info.pool.token0Price.toSignificant(6))) : '-',
    }
  }, [
    infinityInfo.priceLower,
    infinityInfo.priceUpper,
    infinityInfo.pool,
    v3Info.priceLower,
    v3Info.priceUpper,
    v3Info.pool,
  ])

  const tokenAmountsLoading = useMemo(() => {
    const amount0 = infinityInfo.amount0 || v3Info.position?.amount0
    const amount1 = infinityInfo.amount1 || v3Info.position?.amount1
    return !amount0 || !amount1 || !currency0 || !currency1
  }, [
    infinityInfo.amount0,
    infinityInfo.amount1,
    v3Info.position?.amount0,
    v3Info.position?.amount1,
    currency0,
    currency1,
  ])

  const tokenAmounts = useMemo(() => {
    const amount0 = infinityInfo.amount0 || v3Info.position?.amount0
    const amount1 = infinityInfo.amount1 || v3Info.position?.amount1

    if (!amount0 || !amount1 || !currency0 || !currency1) return null

    return {
      token0Symbol: currency0.symbol,
      token1Symbol: currency1.symbol,
      amount0: formatNumber(parseFloat(amount0.toSignificant(6))),
      amount1: formatNumber(parseFloat(amount1.toSignificant(6))),
    }
  }, [
    infinityInfo.amount0,
    infinityInfo.amount1,
    v3Info.position?.amount0,
    v3Info.position?.amount1,
    currency0,
    currency1,
  ])

  return {
    chartData: chartDataResult.data,
    chartLoading: chartDataResult.isLoading,
    chartError: chartDataResult.error,
    priceRange,
    priceRangeLoading,
    tokenAmounts,
    tokenAmountsLoading,
  }
}
