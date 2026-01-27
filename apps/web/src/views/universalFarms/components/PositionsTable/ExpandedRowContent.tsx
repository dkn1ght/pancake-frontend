import { Protocol } from '@pancakeswap/farms'
import { getPoolId } from '@pancakeswap/infinity-sdk'
import { useTranslation } from '@pancakeswap/localization'
import { UnifiedCurrency, Currency as SDKCurrency } from '@pancakeswap/sdk'
import { Currency } from '@pancakeswap/swap-sdk-core'
import { Pool } from '@pancakeswap/v3-sdk'
import {
  AddIcon,
  Box,
  Button,
  Flex,
  FlexGap,
  MinusIcon,
  OpenNewIcon,
  Skeleton,
  SwapVertIcon,
  Text,
} from '@pancakeswap/uikit'
import { formatAmount } from '@pancakeswap/utils/formatInfoNumbers'
import { formatNumber } from '@pancakeswap/utils/formatNumber'
import { displayApr } from '@pancakeswap/utils/displayApr'
import { CurrencyLogo } from 'components/Logo'
import { LiquidityDistributionChart, useLiquidityChartData } from 'components/LiquidityChart'
import { CHAIN_QUERY_NAME } from 'config/chains'
import { PERSIST_CHAIN_KEY } from 'config/constants'
import dayjs from 'dayjs'
import { useFeesEarnedUSD } from 'hooks/infinity/useFeesEarned'
import { $path } from 'next-typesafe-url'
import { NextLinkFromReactRouter } from '@pancakeswap/widgets-internal'
import { getPoolAddLiquidityLink } from 'utils/getPoolLink'
import { useUnclaimedFarmRewardsUSDByPoolId, useUnclaimedFarmRewardsUSDByTokenId } from 'hooks/infinity/useFarmReward'
import { useCurrencyUsdPrice } from 'hooks/useCurrencyUsdPrice'
import { useV3PositionFees } from 'hooks/v3/useV3PositionFees'
import { useMemo, useState } from 'react'
import { useExtraInfinityPositionInfo, useExtraV3PositionInfo } from 'state/farmsV4/hooks'
import {
  InfinityBinPositionDetail,
  InfinityCLPositionDetail,
  PositionDetail,
  UnifiedPositionDetail,
  StableLPDetail,
  V2LPDetail,
} from 'state/farmsV4/state/accountPositions/type'
import type { InfinityPoolInfo, PoolInfo, StablePoolInfo } from 'state/farmsV4/state/type'
import styled from 'styled-components'
import { isInfinityProtocol } from 'utils/protocols'
import { formatDollarAmount } from 'views/V3Info/utils/numbers'
import { BigNumber as BN } from 'bignumber.js'
import { useV3CakeEarning } from 'views/universalFarms/hooks/useCakeEarning'
import {
  useInfinityBinPositionApr,
  useInfinityCLPositionApr,
  useV2PositionApr,
  useV3PositionApr,
} from 'views/universalFarms/hooks/usePositionAPR'
import { useAccount } from 'wagmi'
import { isSolana } from '@pancakeswap/chains'
import { formatAmount as formatCurrencyAmount } from '@pancakeswap/utils/formatFractions'

type ExpandedRowContentProps = {
  position: UnifiedPositionDetail
  pool?: PoolInfo | null
  currency0?: UnifiedCurrency
  currency1?: UnifiedCurrency
  totalLiquidityUSD?: number
  lpApr?: number
  farmApr?: number
  totalApr?: number
  onAddLiquidity?: () => void
  onRemoveLiquidity?: () => void
  onHarvest?: () => void
  onViewDetails?: () => void
}

const Container = styled(Box)`
  padding: 16px 24px;
  background: ${({ theme }) => theme.card.background};
  border-bottom: 1px solid ${({ theme }) => theme.colors.cardBorder};
`

const MainContent = styled(Flex)`
  gap: 6px;
  flex-wrap: wrap;
`

const Column = styled(Box)<{ $hasBorder?: boolean; $flex?: string; $minWidth?: string }>`
  padding: 16px;
  border-right: ${({ $hasBorder, theme }) => ($hasBorder ? `1px solid ${theme.colors.cardBorder}` : 'none')};
  border-radius: 16px;
  flex: ${({ $flex }) => $flex || 'none'};
  min-width: ${({ $minWidth }) => $minWidth || 'auto'};
`

const ColumnHeader = styled(Text)`
  font-size: 16px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text};
  margin-bottom: 8px;
`

const SectionLabel = styled(Text)`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textSubtle};
  letter-spacing: 0.12px;
  margin-bottom: 4px;
`

const TokenRow = styled(Flex)`
  gap: 8px;
  align-items: flex-start;
`

const TokenValue = styled(Text)`
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text};
  letter-spacing: 0.12px;
`

const TokenUsdValue = styled(Text)`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textSubtle};
  letter-spacing: 0.12px;
`

const AprLabel = styled(Text)`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textSubtle};
  letter-spacing: 0.12px;
`

const AprValue = styled(Text)`
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text};
  letter-spacing: 0.12px;
  margin-left: 12px;
`

const CurrentPriceLabel = styled(Text)`
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.secondary};
  letter-spacing: 0.24px;
  text-transform: uppercase;
`

const CurrentPriceValue = styled(Text)`
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text};
  letter-spacing: 0.12px;
`

const CurrentPriceUnit = styled(Text)`
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.primary};
  letter-spacing: 0.12px;
  margin-left: 4px;
`

const ActionButtonsContainer = styled(Flex)`
  gap: 8px;
  justify-content: flex-end;
  margin-top: 26px;
`

const ChartContainer = styled(Box)`
  margin: 8px 0;
  height: 120px;
`

const safeBN = (value: string | number | undefined): number => {
  if (value === undefined || value === null) return 0
  const num = BN(value).toNumber()
  return Number.isNaN(num) ? 0 : num
}

export const ExpandedRowContent: React.FC<ExpandedRowContentProps> = ({
  position,
  pool,
  currency0: propCurrency0,
  currency1: propCurrency1,
  totalLiquidityUSD = 0,
  lpApr = 0,
  farmApr = 0,
  totalApr = 0,
  onAddLiquidity,
  onRemoveLiquidity,
  onHarvest,
  onViewDetails,
}) => {
  const { t } = useTranslation()
  const [inverted, setInverted] = useState(false)
  const { address } = useAccount()

  const {
    chartData,
    chartLoading,
    tokenAmounts,
    currency0: hookCurrency0,
    currency1: hookCurrency1,
    currentPrice,
    chainId,
    poolId,
    tokenId,
    tickLower,
    tickUpper,
    v3Pool,
    removed,
  } = useExpandedData(position)

  const currency0 = propCurrency0 ?? hookCurrency0
  const currency1 = propCurrency1 ?? hookCurrency1

  const { data: price0Usd } = useCurrencyUsdPrice(currency0)
  const { data: price1Usd } = useCurrencyUsdPrice(currency1)

  const amount0Usd = useMemo(() => {
    if (!tokenAmounts?.amount0 || !price0Usd) return 0
    return BN(tokenAmounts.amount0).times(price0Usd).toNumber()
  }, [tokenAmounts?.amount0, price0Usd])

  const amount1Usd = useMemo(() => {
    if (!tokenAmounts?.amount1 || !price1Usd) return 0
    return BN(tokenAmounts.amount1).times(price1Usd).toNumber()
  }, [tokenAmounts?.amount1, price1Usd])

  const showChart = useMemo(() => {
    return (
      position.protocol === Protocol.V3 ||
      position.protocol === Protocol.InfinityCLAMM ||
      position.protocol === Protocol.InfinityBIN
    )
  }, [position.protocol])

  const priceUnit = useMemo(() => {
    if (!currency0 || !currency1) return ''
    return inverted ? `${currency1.symbol} per ${currency0.symbol}` : `${currency0.symbol} per ${currency1.symbol}`
  }, [currency0, currency1, inverted])

  const displayCurrentPrice = useMemo(() => {
    if (!currentPrice) return '-'
    const priceNum = BN(currentPrice).toNumber()
    const price = inverted && priceNum > 0 ? BN(1).div(priceNum).toNumber() : priceNum
    return formatNumber(price, { maxDecimalDisplayDigits: 6 })
  }, [currentPrice, inverted])

  // APR data (passed from parent)
  const hasFarm = ('isStaked' in position && position.isStaked) || (farmApr ?? 0) > 0

  // Fee data
  const feeData = usePositionFeeData({
    position,
    chainId,
    poolId,
    tokenId,
    currency0,
    currency1,
    tickLower,
    tickUpper,
    v3Pool,
    removed,
    address,
    price0Usd,
    price1Usd,
  })

  const totalEarnings = (feeData.lpFeesUSD ?? 0) + (feeData.farmRewardsUSD ?? 0)

  const poolDetailUrl = useMemo(() => {
    if (!pool || !chainId) return undefined
    const id: string | undefined =
      'stableSwapAddress' in pool && pool.stableSwapAddress
        ? pool.stableSwapAddress
        : pool.lpAddress ?? ('poolId' in pool ? (pool as { poolId?: string }).poolId : undefined)
    if (!id) return undefined
    return `/liquidity/pool/${CHAIN_QUERY_NAME[chainId]}/${id}?${PERSIST_CHAIN_KEY}=1`
  }, [pool, chainId])

  const addLiquidityUrl = useMemo(() => {
    if (!pool || !('token0' in pool && pool.token0)) return undefined
    try {
      return getPoolAddLiquidityLink(pool as PoolInfo)
    } catch {
      return undefined
    }
  }, [pool])

  const removeLiquidityUrl = useMemo(() => {
    if (!chainId) return undefined
    if (position.protocol === Protocol.InfinityCLAMM && tokenId != null) {
      return $path({
        route: '/liquidity/position/[[...positionId]]',
        routeParams: { positionId: [Protocol.InfinityCLAMM, Number(tokenId), 'decrease'] },
        // @ts-ignore
        searchParams: { chain: CHAIN_QUERY_NAME[chainId], [PERSIST_CHAIN_KEY]: '1' },
      })
    }
    if (position.protocol === Protocol.InfinityBIN && poolId) {
      return $path({
        route: '/liquidity/position/[[...positionId]]',
        routeParams: { positionId: [Protocol.InfinityBIN, poolId, 'decrease'] },
        // @ts-ignore
        searchParams: { chain: CHAIN_QUERY_NAME[chainId], [PERSIST_CHAIN_KEY]: '1' },
      })
    }
    if (position.protocol === Protocol.V3 && tokenId != null) {
      return `/remove/${tokenId.toString()}?chain=${CHAIN_QUERY_NAME[chainId]}&${PERSIST_CHAIN_KEY}=1`
    }
    return undefined
  }, [chainId, position.protocol, tokenId, poolId])

  const showViewDetails = Boolean(onViewDetails ?? poolDetailUrl)
  const showAddLiquidity = Boolean(onAddLiquidity ?? addLiquidityUrl)
  const showRemoveLiquidity = Boolean(onRemoveLiquidity ?? removeLiquidityUrl)

  return (
    <Container>
      <MainContent>
        {/* Price Range Column - Chart only, no duplicate price range */}
        <Column $hasBorder $flex="1" $minWidth="240px">
          {showChart && (
            <ChartContainer>
              {chartLoading ? (
                <Skeleton height={120} />
              ) : chartData ? (
                <LiquidityDistributionChart data={chartData} height={120} width={600} compact />
              ) : null}
            </ChartContainer>
          )}

          <FlexGap flexDirection="column" gap="0px" mt="8px">
            <CurrentPriceLabel>{t('Current Price')}</CurrentPriceLabel>
            <Flex alignItems="center">
              <CurrentPriceValue>{displayCurrentPrice}</CurrentPriceValue>
              <CurrentPriceUnit>{priceUnit}</CurrentPriceUnit>
              <Box
                as="button"
                ml="4px"
                onClick={() => setInverted(!inverted)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
              >
                <SwapVertIcon color="primary" width="18px" />
              </Box>
            </Flex>
          </FlexGap>
        </Column>

        {/* Liquidity Column */}
        <Column $hasBorder $minWidth="150px">
          <ColumnHeader>${totalLiquidityUSD.toFixed(2)}</ColumnHeader>
          <FlexGap flexDirection="column" gap="4px">
            <SectionLabel>{t('Deposit Ratio:')}</SectionLabel>
            {tokenAmounts ? (
              <FlexGap flexDirection="column" gap="4px">
                <TokenRow>
                  {currency0 && <CurrencyLogo currency={currency0} size="16px" />}
                  <FlexGap flexDirection="column" gap="0px">
                    <TokenValue>
                      {formatAmount(BN(tokenAmounts.amount0).toNumber())} {currency0?.symbol}
                    </TokenValue>
                    <TokenUsdValue>~{formatDollarAmount(amount0Usd)}</TokenUsdValue>
                  </FlexGap>
                </TokenRow>
                <TokenRow>
                  {currency1 && <CurrencyLogo currency={currency1} size="16px" />}
                  <FlexGap flexDirection="column" gap="0px">
                    <TokenValue>
                      {formatAmount(BN(tokenAmounts.amount1).toNumber())} {currency1?.symbol}
                    </TokenValue>
                    <TokenUsdValue>~{formatDollarAmount(amount1Usd)}</TokenUsdValue>
                  </FlexGap>
                </TokenRow>
              </FlexGap>
            ) : (
              <Skeleton height={68} />
            )}
          </FlexGap>
        </Column>

        {/* Earnings Column */}
        <Column $hasBorder $minWidth="130px">
          <ColumnHeader>{formatDollarAmount(totalEarnings)}</ColumnHeader>
          <FlexGap flexDirection="column" gap="12px">
            <FlexGap flexDirection="column" gap="4px">
              <SectionLabel>{t('LP Fees')}</SectionLabel>
              <FlexGap flexDirection="column" gap="4px">
                <TokenRow>
                  {currency0 && <CurrencyLogo currency={currency0} size="16px" />}
                  <FlexGap flexDirection="column" gap="0px">
                    <TokenValue>
                      {feeData.fee0Amount ? formatAmount(feeData.fee0Amount) : '0'} {currency0?.symbol}
                    </TokenValue>
                    <TokenUsdValue>~{formatDollarAmount(feeData.fee0USD ?? 0)}</TokenUsdValue>
                  </FlexGap>
                </TokenRow>
                <TokenRow>
                  {currency1 && <CurrencyLogo currency={currency1} size="16px" />}
                  <FlexGap flexDirection="column" gap="0px">
                    <TokenValue>
                      {feeData.fee1Amount ? formatAmount(feeData.fee1Amount) : '0'} {currency1?.symbol}
                    </TokenValue>
                    <TokenUsdValue>~{formatDollarAmount(feeData.fee1USD ?? 0)}</TokenUsdValue>
                  </FlexGap>
                </TokenRow>
              </FlexGap>
            </FlexGap>
            {hasFarm && feeData.farmRewardsAmount !== undefined && feeData.farmRewardsAmount > 0 && (
              <FlexGap flexDirection="column" gap="4px">
                <SectionLabel>{t('Farm Rewards')}</SectionLabel>
                <FlexGap flexDirection="column" gap="4px">
                  <TokenRow>
                    {feeData.rewardCurrency && <CurrencyLogo currency={feeData.rewardCurrency} size="16px" />}
                    <FlexGap flexDirection="column" gap="0px">
                      <TokenValue>
                        {formatAmount(feeData.farmRewardsAmount)} {feeData.rewardCurrency?.symbol ?? 'CAKE'}
                      </TokenValue>
                      <TokenUsdValue>~{formatDollarAmount(feeData.farmRewardsUSD ?? 0)}</TokenUsdValue>
                    </FlexGap>
                  </TokenRow>
                </FlexGap>
              </FlexGap>
            )}
          </FlexGap>
        </Column>

        {/* APR Column */}
        <Column $minWidth="120px">
          <ColumnHeader>
            {hasFarm && '🌿 '}
            {totalApr > 0 ? displayApr(totalApr) : '-'}
          </ColumnHeader>
          <FlexGap flexDirection="column" gap="4px">
            <Box>
              <AprLabel>{t('LP Fee APR')}</AprLabel>
              <AprValue>{lpApr > 0 ? displayApr(lpApr) : '-'}</AprValue>
            </Box>
            {hasFarm && (
              <Box>
                <AprLabel>{t('Farm APR')}</AprLabel>
                <AprValue>{(farmApr ?? 0) > 0 ? displayApr(farmApr ?? 0) : '-'}</AprValue>
              </Box>
            )}
          </FlexGap>
        </Column>
      </MainContent>

      {/* Action Buttons */}
      <ActionButtonsContainer>
        {showViewDetails && poolDetailUrl && (
          <Button
            variant="primary60"
            scale="md"
            as={NextLinkFromReactRouter}
            to={poolDetailUrl}
            target="_blank"
            rel="noopener noreferrer"
            endIcon={<OpenNewIcon width="18px" color="primary60" />}
          >
            {t('Full Page')}
          </Button>
        )}
        {showRemoveLiquidity && removeLiquidityUrl && (
          <Button
            variant="primary60"
            scale="md"
            as={NextLinkFromReactRouter}
            to={removeLiquidityUrl}
            width="48px"
            p="0"
          >
            <MinusIcon width="24px" color="primary60" />
          </Button>
        )}
        {showAddLiquidity && addLiquidityUrl && (
          <Button variant="primary60" scale="md" as={NextLinkFromReactRouter} to={addLiquidityUrl} width="48px" p="0">
            <AddIcon width="24px" color="primary60" />
          </Button>
        )}
        {onHarvest && hasFarm && (
          <Button variant="primary" scale="md" onClick={onHarvest}>
            {t('Harvest')}
          </Button>
        )}
        {showAddLiquidity && addLiquidityUrl && (
          <Button variant="primary60Outline" scale="md" as={NextLinkFromReactRouter} to={addLiquidityUrl}>
            {t('Add position')}
          </Button>
        )}
      </ActionButtonsContainer>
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

  const poolId = useMemo((): `0x${string}` | undefined => {
    if (position.protocol === Protocol.InfinityCLAMM || position.protocol === Protocol.InfinityBIN) {
      const { poolKey } = position as InfinityCLPositionDetail | InfinityBinPositionDetail
      if (poolKey) {
        return getPoolId(poolKey)
      }
    }
    return undefined
  }, [position])

  const tokenId = useMemo(() => {
    if ('tokenId' in position) return position.tokenId
    return undefined
  }, [position])

  const tickLower = useMemo(() => {
    if (position.protocol === Protocol.InfinityCLAMM) {
      return (position as InfinityCLPositionDetail).tickLower
    }
    if (position.protocol === Protocol.V3) {
      return (position as PositionDetail).tickLower
    }
    return undefined
  }, [position])

  const tickUpper = useMemo(() => {
    if (position.protocol === Protocol.InfinityCLAMM) {
      return (position as InfinityCLPositionDetail).tickUpper
    }
    if (position.protocol === Protocol.V3) {
      return (position as PositionDetail).tickUpper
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

  const currentPrice = useMemo(() => {
    const info = infinityInfo.pool ? infinityInfo : v3Info
    if (!info.pool?.token0Price) return null
    return info.pool.token0Price.toSignificant(8)
  }, [infinityInfo, v3Info])

  const tokenAmounts = useMemo(() => {
    const amount0 = infinityInfo.amount0 || v3Info.position?.amount0
    const amount1 = infinityInfo.amount1 || v3Info.position?.amount1

    if (!amount0 || !amount1 || !currency0 || !currency1) return null

    return {
      token0Symbol: currency0.symbol,
      token1Symbol: currency1.symbol,
      amount0: amount0.toSignificant(6),
      amount1: amount1.toSignificant(6),
    }
  }, [
    infinityInfo.amount0,
    infinityInfo.amount1,
    v3Info.position?.amount0,
    v3Info.position?.amount1,
    currency0,
    currency1,
  ])

  const removed = infinityInfo.removed || v3Info.removed

  return {
    chartData: chartDataResult.data,
    chartLoading: chartDataResult.isLoading,
    chartError: chartDataResult.error,
    tokenAmounts,
    currency0,
    currency1,
    currentPrice,
    chainId,
    poolId,
    tokenId,
    tickLower,
    tickUpper,
    v3Pool: v3Info.pool ?? undefined,
    removed,
  }
}

function usePositionFeeData({
  position,
  chainId,
  poolId,
  tokenId,
  currency0,
  currency1,
  tickLower,
  tickUpper,
  v3Pool,
  removed,
  address,
  price0Usd,
  price1Usd,
}: {
  position: UnifiedPositionDetail
  chainId: number
  poolId?: `0x${string}`
  tokenId?: bigint
  currency0?: UnifiedCurrency
  currency1?: UnifiedCurrency
  tickLower?: number
  tickUpper?: number
  v3Pool?: Pool
  removed?: boolean
  address?: string
  price0Usd?: number
  price1Usd?: number
}) {
  // V3 LP fees
  const [v3FeeValue0, v3FeeValue1] = useV3PositionFees(
    position.protocol === Protocol.V3 ? v3Pool : undefined,
    position.protocol === Protocol.V3 ? tokenId : undefined,
    false,
    position.protocol === Protocol.V3 && !removed,
  )

  // V3 CAKE earnings
  const v3CakeEarnings = useV3CakeEarning(position.protocol === Protocol.V3 && tokenId ? [tokenId] : [], chainId)

  // Infinity CL fees
  const infinityCLFees = useFeesEarnedUSD({
    currency0: position.protocol === Protocol.InfinityCLAMM ? (currency0 as Currency | undefined) : undefined,
    currency1: position.protocol === Protocol.InfinityCLAMM ? (currency1 as Currency | undefined) : undefined,
    tokenId: position.protocol === Protocol.InfinityCLAMM ? tokenId : undefined,
    poolId: position.protocol === Protocol.InfinityCLAMM ? poolId : undefined,
    tickLower: position.protocol === Protocol.InfinityCLAMM ? tickLower : undefined,
    tickUpper: position.protocol === Protocol.InfinityCLAMM ? tickUpper : undefined,
    enabled: position.protocol === Protocol.InfinityCLAMM && !removed,
  })

  // Infinity CL farm rewards
  const infinityCLRewards = useUnclaimedFarmRewardsUSDByTokenId({
    chainId: position.protocol === Protocol.InfinityCLAMM ? chainId : undefined,
    tokenId: position.protocol === Protocol.InfinityCLAMM ? tokenId : undefined,
    poolId: position.protocol === Protocol.InfinityCLAMM ? poolId : undefined,
    address: address as `0x${string}` | undefined,
    timestamp: dayjs().startOf('hour').unix(),
  })

  // Infinity BIN farm rewards
  const infinityBinRewards = useUnclaimedFarmRewardsUSDByPoolId({
    chainId: position.protocol === Protocol.InfinityBIN ? chainId : undefined,
    poolId: position.protocol === Protocol.InfinityBIN ? poolId : undefined,
    address: address as `0x${string}` | undefined,
    timestamp: dayjs().startOf('hour').unix(),
  })

  return useMemo(() => {
    if (position.protocol === Protocol.V3) {
      const fee0Amount = v3FeeValue0 ? safeBN(formatCurrencyAmount(v3FeeValue0)) : 0
      const fee1Amount = v3FeeValue1 ? safeBN(formatCurrencyAmount(v3FeeValue1)) : 0
      const fee0USD = fee0Amount && price0Usd ? BN(fee0Amount).times(price0Usd).toNumber() : 0
      const fee1USD = fee1Amount && price1Usd ? BN(fee1Amount).times(price1Usd).toNumber() : 0

      return {
        fee0Amount,
        fee1Amount,
        fee0USD,
        fee1USD,
        lpFeesUSD: BN(fee0USD).plus(fee1USD).toNumber(),
        farmRewardsAmount: v3CakeEarnings.earningsAmount,
        farmRewardsUSD: v3CakeEarnings.earningsBusd,
        rewardCurrency: undefined,
      }
    }

    if (position.protocol === Protocol.InfinityCLAMM) {
      const fee0Amount = infinityCLFees.feeAmount0 ? safeBN(infinityCLFees.feeAmount0.toExact()) : 0
      const fee1Amount = infinityCLFees.feeAmount1 ? safeBN(infinityCLFees.feeAmount1.toExact()) : 0
      const fee0USD = fee0Amount && price0Usd != null ? BN(fee0Amount).times(price0Usd).toNumber() : 0
      const fee1USD = fee1Amount && price1Usd != null ? BN(fee1Amount).times(price1Usd).toNumber() : 0
      const lpFeesUSD = BN(fee0USD).plus(fee1USD).toNumber()

      const rewardsAmount = infinityCLRewards.data?.rewardsAmount
      const farmRewardsAmount = rewardsAmount
        ? safeBN(rewardsAmount.toFixed(Math.min(rewardsAmount.currency.decimals, 18)))
        : 0

      return {
        fee0Amount,
        fee1Amount,
        fee0USD,
        fee1USD,
        lpFeesUSD,
        farmRewardsAmount,
        farmRewardsUSD: infinityCLRewards.data?.rewardsUSD ?? 0,
        rewardCurrency: rewardsAmount?.currency,
      }
    }

    if (position.protocol === Protocol.InfinityBIN) {
      const rewardsAmount = infinityBinRewards.data?.rewardsAmount
      const farmRewardsAmount = rewardsAmount
        ? safeBN(rewardsAmount.toFixed(Math.min(rewardsAmount.currency.decimals, 18)))
        : 0

      return {
        fee0Amount: 0,
        fee1Amount: 0,
        fee0USD: 0,
        fee1USD: 0,
        lpFeesUSD: 0,
        farmRewardsAmount,
        farmRewardsUSD: infinityBinRewards.data?.rewardsUSD ?? 0,
        rewardCurrency: rewardsAmount?.currency,
      }
    }

    return {
      fee0Amount: 0,
      fee1Amount: 0,
      fee0USD: 0,
      fee1USD: 0,
      lpFeesUSD: 0,
      farmRewardsAmount: 0,
      farmRewardsUSD: 0,
      rewardCurrency: undefined,
    }
  }, [
    position,
    chainId,
    poolId,
    tokenId,
    currency0,
    currency1,
    tickLower,
    tickUpper,
    v3Pool,
    removed,
    address,
    price0Usd,
    price1Usd,
    v3FeeValue0,
    v3FeeValue1,
    v3CakeEarnings,
    infinityCLFees,
    infinityCLRewards.data,
    infinityBinRewards.data,
  ])
}
