import { Protocol } from '@pancakeswap/farms'
import { getPoolId } from '@pancakeswap/infinity-sdk'
import { ChevronDownIcon, ChevronUpIcon, Flex, FlexGap, Text, useMatchBreakpoints, FeeTier } from '@pancakeswap/uikit'
import { TokenPairLogo } from 'components/TokenImage'
import { unwrappedToken } from '@pancakeswap/tokens'
import { InfinityFeeTierBreakdown } from 'components/FeeTierBreakdown'
import { RangeTag } from 'components/RangeTag'
import { MerklTag } from 'components/Merkl/MerklTag'
import { IncentraTag } from 'components/Incentra/IncentraTag'
import { useHookByPoolId } from 'hooks/infinity/useHooksList'
import { useTotalPriceUSD } from 'hooks/useTotalPriceUSD'
import { useCurrencyUsdPrice } from 'hooks/useCurrencyUsdPrice'
import { useTranslation } from '@pancakeswap/localization'
import { useCallback, useMemo, useState } from 'react'
import { useExtraInfinityPositionInfo, useExtraV3PositionInfo, usePoolInfo } from 'state/farmsV4/hooks'
import { useUnclaimedFarmRewardsUSDByTokenId, useUnclaimedFarmRewardsUSDByPoolId } from 'hooks/infinity/useFarmReward'
import { useAccount } from 'wagmi'
import dayjs from 'dayjs'
import { Address } from 'viem'
import { formatNumber } from '@pancakeswap/utils/formatNumber'
import { formatDollarAmount } from 'views/V3Info/utils/numbers'
import type { UnifiedCurrency, UnifiedCurrencyAmount, Currency as CoreCurrency } from '@pancakeswap/swap-sdk-core'
import type { Currency } from '@pancakeswap/sdk'
import { CurrencyLogo } from '@pancakeswap/widgets-internal'
import { Tooltips } from 'components/Tooltips'
import { formatAmount } from '@pancakeswap/utils/formatInfoNumbers'
import { PriceRangeDisplay } from 'views/PoolDetail/components/ProtocolPositionsTables/PriceRangeDisplay'
import {
  calculateTickBasedPriceRange,
  calculateBinBasedPriceRange,
  getTickAtLimitStatus,
  calculateTickLimits,
  getTickSpacing,
} from 'views/PoolDetail/utils'
import {
  InfinityBinPositionDetail,
  InfinityCLPositionDetail,
  PositionDetail,
  UnifiedPositionDetail,
  V2LPDetail,
  StableLPDetail,
  SolanaV3PositionDetail,
} from 'state/farmsV4/state/accountPositions/type'
import { InfinityPoolInfo, type PoolInfo } from 'state/farmsV4/state/type'
import { isInfinityProtocol } from 'utils/protocols'
import styled from 'styled-components'
import { isSolana } from '@pancakeswap/chains'
import { useV3CakeEarning } from '../../hooks/useCakeEarning'
import { ExpandedRowContent } from './ExpandedRowContent'
import {
  InfinityCLPoolPositionAprButton,
  InfinityBinPoolPositionAprButton,
  V3PoolPositionAprButton,
  V2PoolPositionAprButton,
  PoolGlobalAprButton,
} from '../PoolAprButton'
import { InfinityPositionActions } from '../PositionActions/InfinityPositionActions'
import { V3PositionActions } from '../PositionActions/V3PositionActions'
import { V2PositionActions } from '../PositionActions/V2PositionActions'

type PositionTableRowProps = {
  position: UnifiedPositionDetail
  poolLength?: number
  allInfinityPositions?: any[]
}

const Row = styled.tr<{ $expanded?: boolean }>`
  border-bottom: 1px solid ${({ theme }) => theme.colors.cardBorder};
  transition: background 0.2s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.backgroundHover};
  }

  ${({ $expanded, theme }) =>
    $expanded &&
    `
    background: ${theme.colors.backgroundAlt};
  `}
`

const Cell = styled.td<{ align?: 'left' | 'center' | 'right' }>`
  padding: 8px;
  text-align: ${({ align }) => align || 'left'};
  vertical-align: middle;

  &:first-child {
    padding-left: 24px;
  }

  &:last-child {
    padding-right: 24px;
  }
`

const ExpandedRow = styled.tr`
  background: ${({ theme }) => theme.colors.backgroundAlt};
  border-bottom: 1px solid ${({ theme }) => theme.colors.cardBorder};
`

const ExpandedCell = styled.td`
  padding: 0;
  border-top: 1px solid ${({ theme }) => theme.colors.cardBorder};
`

const PoolCell = styled(Flex)`
  align-items: center;
  gap: 12px;
`

const PoolInfo = styled(Flex)`
  flex-direction: column;
  gap: 4px;
`

const ExpandButton = styled.button`
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
  display: flex;
  align-items: center;
  color: ${({ theme }) => theme.colors.text};
  transition: transform 0.2s;

  &:hover {
    transform: scale(1.1);
  }
`

const formatPositionAmount = (amount?: UnifiedCurrencyAmount<UnifiedCurrency>) => {
  if (!amount || amount.toSignificant() === '0') return '0'
  return amount.toSignificant(6)
}

const displayTokenReserve = (amount?: UnifiedCurrencyAmount<UnifiedCurrency>) => {
  const symbol = amount?.currency.symbol ?? '-'
  return `${formatNumber(formatPositionAmount(amount))} ${symbol}`
}

export const PositionTableRow: React.FC<PositionTableRowProps> = ({ position, poolLength, allInfinityPositions }) => {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const { isMd } = useMatchBreakpoints()

  const toggleExpanded = useCallback(() => {
    setExpanded((prev) => !prev)
  }, [])

  const {
    currency0,
    currency1,
    removed,
    outOfRange,
    pool,
    totalPriceUSD,
    aprButton,
    actions,
    hookData,
    chainId,
    earnings,
    amount0,
    amount1,
    price0Usd,
    price1Usd,
    priceRangeDisplay,
  } = usePositionData({
    position,
    poolLength,
    allInfinityPositions,
  })

  const showExpandable = !isMd && !removed

  const handleExpandClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      toggleExpanded()
    },
    [toggleExpanded],
  )

  const handlePoolCellClick = useCallback(() => {
    if (showExpandable) {
      toggleExpanded()
    }
  }, [showExpandable, toggleExpanded])

  return (
    <>
      <Row $expanded={expanded}>
        <Cell>
          <PoolCell onClick={showExpandable ? handlePoolCellClick : undefined}>
            {currency0 && currency1 ? (
              <TokenPairLogo
                width={40}
                height={40}
                variant="inverted"
                primaryToken={currency0}
                secondaryToken={currency1}
                withChainLogo
              />
            ) : null}
            <PoolInfo>
              <FlexGap alignItems="center" gap="8px">
                {currency0 && currency1 ? (
                  <>
                    <Text bold>
                      {currency0.symbol} / {currency1.symbol}
                    </Text>
                    {'tokenId' in position && position.tokenId && (
                      <Text color="textSubtle" fontSize="12px">
                        #{position.tokenId.toString()}
                      </Text>
                    )}
                  </>
                ) : (
                  <Text color="textSubtle" fontSize="14px">
                    {t('Loading')}...
                  </Text>
                )}
              </FlexGap>
              <FlexGap alignItems="center" gap="4px" flexWrap="wrap">
                {isInfinityProtocol(position.protocol) ? (
                  <InfinityFeeTierBreakdown
                    poolId={(pool as InfinityPoolInfo)?.poolId}
                    chainId={chainId}
                    hookData={hookData}
                    infoIconVisible={false}
                  />
                ) : (
                  <FeeTier
                    type={position.protocol}
                    fee={'fee' in position ? position.fee : 0}
                    denominator={'fee' in position ? 1_000_000 : undefined}
                  />
                )}
                <MerklTag poolAddress={pool?.lpAddress} />
                <IncentraTag poolAddress={pool?.lpAddress} />
              </FlexGap>
            </PoolInfo>
          </PoolCell>
        </Cell>
        <Cell align="left">
          {priceRangeDisplay ? (
            <PriceRangeDisplay
              minPrice={priceRangeDisplay.minPriceFormatted}
              maxPrice={priceRangeDisplay.maxPriceFormatted}
              currentPrice={priceRangeDisplay.currentPrice}
              minPercentage={priceRangeDisplay.minPercentage}
              maxPercentage={priceRangeDisplay.maxPercentage}
              rangePosition={priceRangeDisplay.rangePosition}
              outOfRange={outOfRange}
              removed={removed}
              showPercentages={priceRangeDisplay.showPercentages}
              maxWidth="180px"
            />
          ) : [Protocol.V2, Protocol.STABLE].includes(position.protocol) ? (
            <Text fontSize="12px" color="textSubtle" textTransform="uppercase">
              {t('Full Range')}
            </Text>
          ) : (
            <Text fontSize="12px" color="textSubtle">
              -
            </Text>
          )}
        </Cell>
        <Cell align="right">
          <Flex flexDirection="column" alignItems="flex-end">
            <Tooltips
              content={
                <FlexGap flexDirection="column" alignItems="flex-start" gap="8px">
                  <FlexGap flexDirection="column" alignItems="flex-start" gap="2px" width="100%">
                    <FlexGap alignItems="center" justifyContent="space-between" width="100%" gap="16px">
                      <FlexGap alignItems="center" gap="8px">
                        {currency0 && <CurrencyLogo currency={currency0} size="16px" />}
                        <Text fontSize="14px" bold>
                          {currency0?.symbol ?? '-'}
                        </Text>
                      </FlexGap>
                      <Text fontSize="14px" bold>
                        {amount0 ? formatAmount(parseFloat(amount0.toExact())) : '-'}
                      </Text>
                    </FlexGap>
                    <Text color="textSubtle" fontSize="12px" textAlign="right" width="100%">
                      {amount0 && typeof price0Usd === 'number'
                        ? `~${formatDollarAmount(parseFloat(amount0.toExact()) * price0Usd)}`
                        : '$0.00'}
                    </Text>
                  </FlexGap>
                  <FlexGap flexDirection="column" alignItems="flex-start" gap="2px" width="100%">
                    <FlexGap alignItems="center" justifyContent="space-between" width="100%" gap="16px">
                      <FlexGap alignItems="center" gap="8px">
                        {currency1 && <CurrencyLogo currency={currency1} size="16px" />}
                        <Text fontSize="14px" bold>
                          {currency1?.symbol ?? '-'}
                        </Text>
                      </FlexGap>
                      <Text fontSize="14px" bold>
                        {amount1 ? formatAmount(parseFloat(amount1.toExact())) : '-'}
                      </Text>
                    </FlexGap>
                    <Text color="textSubtle" fontSize="12px" textAlign="right" width="100%">
                      {amount1 && typeof price1Usd === 'number'
                        ? `~${formatDollarAmount(parseFloat(amount1.toExact()) * price1Usd)}`
                        : '$0.00'}
                    </Text>
                  </FlexGap>
                </FlexGap>
              }
            >
              <Text bold fontSize="14px">
                ${totalPriceUSD.toFixed(2)}
              </Text>
            </Tooltips>
          </Flex>
        </Cell>
        <Cell align="right">
          {earnings ? (
            <Flex flexDirection="column" alignItems="flex-end">
              <Text fontSize="12px" color="textSubtle">
                {earnings.display}
              </Text>
              <Text fontSize="12px" color="textSubtle">
                {t('LP + Farm Fees')}
              </Text>
            </Flex>
          ) : (
            <Text fontSize="12px" color="textSubtle">
              -
            </Text>
          )}
        </Cell>
        <Cell align="right">
          <Flex flexDirection="column" alignItems="flex-end">
            {aprButton}
            <Text fontSize="12px" color="textSubtle">
              {t('LP + Farm APR')}
            </Text>
          </Flex>
        </Cell>
        <Cell align="right">
          {showExpandable && (
            <ExpandButton
              onClick={handleExpandClick}
              type="button"
              aria-label={expanded ? t('Collapse row') : t('Expand row')}
            >
              {expanded ? <ChevronUpIcon width="20px" /> : <ChevronDownIcon width="20px" />}
            </ExpandButton>
          )}
        </Cell>
      </Row>
      {expanded && showExpandable && (
        <ExpandedRow>
          <ExpandedCell colSpan={6}>
            <ExpandedRowContent
              position={position}
              pool={pool}
              currency0={currency0 as any}
              currency1={currency1 as any}
              totalLiquidityUSD={totalPriceUSD}
              lpApr={0}
              farmApr={0}
              totalApr={0}
            />
          </ExpandedCell>
        </ExpandedRow>
      )}
    </>
  )
}

function getPositionChainId(position: UnifiedPositionDetail): number {
  if ('chainId' in position) {
    return position.chainId
  }
  if (position.protocol === Protocol.V2 && 'pair' in position) {
    return (position as V2LPDetail).pair.chainId
  }
  if (position.protocol === Protocol.STABLE && 'pair' in position) {
    return (position as StableLPDetail).pair.liquidityToken.chainId
  }
  return 0
}

function usePositionData({
  position,
  poolLength,
  allInfinityPositions,
}: {
  position: UnifiedPositionDetail
  poolLength?: number
  allInfinityPositions?: any[]
}) {
  const chainId = getPositionChainId(position)
  const infinityInfo = useExtraInfinityPositionInfo(
    isInfinityProtocol(position.protocol) ? (position as InfinityCLPositionDetail) : undefined,
  )
  const v3Info = useExtraV3PositionInfo(
    position.protocol === Protocol.V3 && !isSolana(chainId) ? (position as PositionDetail) : undefined,
  )

  const currency0 = useMemo(() => {
    if (infinityInfo.currency0) return infinityInfo.currency0
    if (v3Info.currency0) return v3Info.currency0
    if (isSolana(chainId) && 'token0' in position) {
      return (position as SolanaV3PositionDetail).token0
    }
    if (position.protocol === Protocol.V2 && 'pair' in position) {
      return unwrappedToken((position as V2LPDetail).pair.token0)
    }
    if (position.protocol === Protocol.STABLE && 'pair' in position) {
      return (position as StableLPDetail).pair.token0
    }
    return undefined
  }, [infinityInfo.currency0, v3Info.currency0, position, chainId])

  const currency1 = useMemo(() => {
    if (infinityInfo.currency1) return infinityInfo.currency1
    if (v3Info.currency1) return v3Info.currency1
    if (isSolana(chainId) && 'token1' in position) {
      return (position as SolanaV3PositionDetail).token1
    }
    if (position.protocol === Protocol.V2 && 'pair' in position) {
      return unwrappedToken((position as V2LPDetail).pair.token1)
    }
    if (position.protocol === Protocol.STABLE && 'pair' in position) {
      return (position as StableLPDetail).pair.token1
    }
    return undefined
  }, [infinityInfo.currency1, v3Info.currency1, position, chainId])

  const removed = infinityInfo.removed || v3Info.removed || false
  const outOfRange = infinityInfo.outOfRange || v3Info.outOfRange || false

  const poolId = useMemo(() => {
    if (position.protocol === Protocol.InfinityCLAMM || position.protocol === Protocol.InfinityBIN) {
      const { poolKey } = position as InfinityCLPositionDetail | InfinityBinPositionDetail
      if (poolKey) {
        return getPoolId(poolKey)
      }
      if ('poolId' in position && position.poolId) {
        return position.poolId
      }
    }
    if (position.protocol === Protocol.V2 && 'pair' in position) {
      return (position as V2LPDetail).pair.liquidityToken.address
    }
    if (position.protocol === Protocol.STABLE && 'pair' in position) {
      return (position as StableLPDetail).pair.stableSwapAddress
    }
    return undefined
  }, [position])

  const pool = usePoolInfo({
    poolAddress: poolId,
    chainId,
  })

  const resolvedCurrency0 = useMemo(() => {
    if (currency0) return currency0
    if (pool && 'token0' in pool) return pool.token0
    return undefined
  }, [currency0, pool])

  const resolvedCurrency1 = useMemo(() => {
    if (currency1) return currency1
    if (pool && 'token1' in pool) return pool.token1
    return undefined
  }, [currency1, pool])

  const hookData = useHookByPoolId(
    chainId,
    isInfinityProtocol(position.protocol) ? (pool as InfinityPoolInfo)?.poolId : undefined,
  )

  const amount0 = useMemo(() => {
    if (infinityInfo.amount0) return infinityInfo.amount0
    if (v3Info.position?.amount0) return v3Info.position.amount0
    if (position.protocol === Protocol.V2 && 'nativeDeposited0' in position) {
      const v2Pos = position as V2LPDetail
      return v2Pos.isStaked ? v2Pos.farmingDeposited0 : v2Pos.nativeDeposited0
    }
    if (position.protocol === Protocol.STABLE && 'nativeDeposited0' in position) {
      const stablePos = position as StableLPDetail
      return stablePos.isStaked ? stablePos.farmingDeposited0 : stablePos.nativeDeposited0
    }
    return undefined
  }, [infinityInfo.amount0, v3Info.position?.amount0, position])

  const amount1 = useMemo(() => {
    if (infinityInfo.amount1) return infinityInfo.amount1
    if (v3Info.position?.amount1) return v3Info.position.amount1
    if (position.protocol === Protocol.V2 && 'nativeDeposited1' in position) {
      const v2Pos = position as V2LPDetail
      return v2Pos.isStaked ? v2Pos.farmingDeposited1 : v2Pos.nativeDeposited1
    }
    if (position.protocol === Protocol.STABLE && 'nativeDeposited1' in position) {
      const stablePos = position as StableLPDetail
      return stablePos.isStaked ? stablePos.farmingDeposited1 : stablePos.nativeDeposited1
    }
    return undefined
  }, [infinityInfo.amount1, v3Info.position?.amount1, position])

  const shouldFetchUsdPrice = !isSolana(chainId)

  const totalPriceUSD = useTotalPriceUSD({
    currency0: shouldFetchUsdPrice ? (resolvedCurrency0 as unknown as CoreCurrency) : undefined,
    currency1: shouldFetchUsdPrice ? (resolvedCurrency1 as unknown as CoreCurrency) : undefined,
    amount0,
    amount1,
  })

  const aprButton = useMemo(() => {
    if (!pool) return null

    if (position.protocol === Protocol.V3 && !isSolana(chainId)) {
      return <V3PoolPositionAprButton pool={pool as PoolInfo} userPosition={position as PositionDetail} />
    }

    if (position.protocol === Protocol.InfinityCLAMM) {
      return <InfinityCLPoolPositionAprButton pool={pool as any} userPosition={position as InfinityCLPositionDetail} />
    }

    if (position.protocol === Protocol.InfinityBIN) {
      return (
        <InfinityBinPoolPositionAprButton pool={pool as any} userPosition={position as InfinityBinPositionDetail} />
      )
    }

    if (position.protocol === Protocol.V2 || position.protocol === Protocol.STABLE) {
      return <V2PoolPositionAprButton pool={pool as PoolInfo} userPosition={position as V2LPDetail | StableLPDetail} />
    }

    return <PoolGlobalAprButton pool={pool as PoolInfo} />
  }, [pool, position, chainId])

  const actions = useMemo(() => {
    if (isInfinityProtocol(position.protocol)) {
      return (
        <InfinityPositionActions
          pos={position as InfinityCLPositionDetail | InfinityBinPositionDetail}
          positionList={allInfinityPositions}
        />
      )
    }

    if (position.protocol === Protocol.V3 && !isSolana(chainId)) {
      const v3Position = position as PositionDetail
      return (
        <V3PositionActions
          chainId={chainId}
          isStaked={v3Position.isStaked}
          isFarmLive
          removed={removed}
          outOfRange={outOfRange}
          tokenId={v3Position.tokenId}
          modalContent={<div />}
        />
      )
    }

    if (position.protocol === Protocol.V2 && pool && 'lpAddress' in pool) {
      const v2Position = position as V2LPDetail
      const chainId = getPositionChainId(position)
      return (
        <V2PositionActions
          data={v2Position}
          chainId={chainId}
          lpAddress={pool.lpAddress || v2Position.pair.liquidityToken.address}
          pid={pool.pid}
          isStaked={v2Position.isStaked}
          tvlUsd={pool.tvlUsd}
          poolInfo={pool as any}
          isFarmLive
        />
      )
    }

    if (position.protocol === Protocol.STABLE && pool && 'lpAddress' in pool) {
      const stablePosition = position as StableLPDetail
      const chainId = getPositionChainId(position)
      return (
        <V2PositionActions
          data={stablePosition}
          chainId={chainId}
          lpAddress={pool.lpAddress || stablePosition.pair.liquidityToken.address}
          pid={pool.pid}
          isStaked={stablePosition.isStaked}
          tvlUsd={pool.tvlUsd}
          poolInfo={pool as any}
          isFarmLive
        />
      )
    }

    return null
  }, [position, allInfinityPositions, removed, outOfRange, chainId, pool])

  const { address } = useAccount()

  const tokenId = useMemo(() => {
    if ('tokenId' in position) return position.tokenId
    return undefined
  }, [position])

  const v3Earnings = useV3CakeEarning(
    position.protocol === Protocol.V3 && !isSolana(chainId) && tokenId ? [tokenId] : [],
    chainId,
  )

  const infinityCLEarnings = useUnclaimedFarmRewardsUSDByTokenId({
    chainId,
    tokenId: position.protocol === Protocol.InfinityCLAMM ? tokenId : undefined,
    poolId: position.protocol === Protocol.InfinityCLAMM ? poolId : undefined,
    address,
    timestamp: dayjs().startOf('hour').unix(),
  })

  const infinityBinEarnings = useUnclaimedFarmRewardsUSDByPoolId({
    chainId,
    poolId: position.protocol === Protocol.InfinityBIN ? poolId : undefined,
    address,
    timestamp: dayjs().startOf('hour').unix(),
  })

  const earnings = useMemo(() => {
    if (position.protocol === Protocol.V3 && !isSolana(chainId)) {
      const usd = v3Earnings.earningsBusd && v3Earnings.earningsBusd > 0 ? v3Earnings.earningsBusd : null
      const tokenAmount = v3Earnings.earningsAmount || 0
      const display = usd ? `~$${formatNumber(usd)}` : tokenAmount > 0 ? `${formatNumber(tokenAmount)} CAKE` : '-'
      return { display }
    }
    if (position.protocol === Protocol.InfinityCLAMM) {
      const amount = infinityCLEarnings.data?.rewardsAmount
        ? Number(
            infinityCLEarnings.data.rewardsAmount.toFixed(
              Math.min(infinityCLEarnings.data.rewardsAmount.currency.decimals, 18),
            ),
          )
        : 0
      const usd =
        typeof infinityCLEarnings.data?.rewardsUSD === 'number' && infinityCLEarnings.data.rewardsUSD > 0
          ? infinityCLEarnings.data.rewardsUSD
          : null
      const symbol = infinityCLEarnings.data?.rewardsAmount?.currency?.symbol || 'CAKE'
      const display = usd ? `~$${formatNumber(usd)}` : amount > 0 ? `${formatNumber(amount)} ${symbol}` : '-'
      return { display }
    }
    if (position.protocol === Protocol.InfinityBIN) {
      const amount = infinityBinEarnings.data?.rewardsAmount
        ? Number(
            infinityBinEarnings.data.rewardsAmount.toFixed(
              Math.min(infinityBinEarnings.data.rewardsAmount.currency.decimals, 18),
            ),
          )
        : 0
      const usd =
        typeof infinityBinEarnings.data?.rewardsUSD === 'number' && infinityBinEarnings.data.rewardsUSD > 0
          ? infinityBinEarnings.data.rewardsUSD
          : null
      const symbol = infinityBinEarnings.data?.rewardsAmount?.currency?.symbol || 'CAKE'
      const display = usd ? `~$${formatNumber(usd)}` : amount > 0 ? `${formatNumber(amount)} ${symbol}` : '-'
      return { display }
    }
    return null
  }, [position.protocol, chainId, v3Earnings, infinityCLEarnings.data, infinityBinEarnings.data])

  const evmCurrency0 = shouldFetchUsdPrice ? (resolvedCurrency0 as unknown as Currency) : undefined
  const evmCurrency1 = shouldFetchUsdPrice ? (resolvedCurrency1 as unknown as Currency) : undefined
  const { data: price0Usd } = useCurrencyUsdPrice(evmCurrency0, {
    enabled: Boolean(evmCurrency0),
  })
  const { data: price1Usd } = useCurrencyUsdPrice(evmCurrency1, {
    enabled: Boolean(evmCurrency1),
  })

  const priceRangeDisplay = useMemo(() => {
    if ([Protocol.STABLE, Protocol.V2].includes(position.protocol)) {
      return null
    }

    if (position.protocol === Protocol.InfinityBIN) {
      const binPosition = position as InfinityBinPositionDetail
      const binStep = binPosition.poolKey?.parameters?.binStep
      if (!binPosition.minBinId || !binPosition.maxBinId || !binStep) return null

      const priceRangeData = calculateBinBasedPriceRange(
        binPosition.minBinId,
        binPosition.maxBinId,
        binStep,
        binPosition.activeId,
        currency0,
        currency1,
      )

      return priceRangeData
    }

    if (position.protocol === Protocol.InfinityCLAMM || position.protocol === Protocol.V3) {
      const info = infinityInfo.priceLower ? infinityInfo : v3Info
      if (!info.pool) return null

      const tickLower = isInfinityProtocol(position.protocol)
        ? (position as InfinityCLPositionDetail).tickLower
        : (position as PositionDetail).tickLower
      const tickUpper = isInfinityProtocol(position.protocol)
        ? (position as InfinityCLPositionDetail).tickUpper
        : (position as PositionDetail).tickUpper

      if (tickLower === undefined || tickUpper === undefined) return null

      const tickSpacing = getTickSpacing(info.pool, 'fee' in position ? position.fee : undefined)
      const ticksLimit = calculateTickLimits(tickSpacing)
      const isTickAtLimit = getTickAtLimitStatus(tickLower, tickUpper, ticksLimit)

      const priceRangeData = calculateTickBasedPriceRange(
        tickLower,
        tickUpper,
        currency0,
        currency1,
        info.pool,
        isTickAtLimit,
      )

      return priceRangeData
    }

    return null
  }, [position, infinityInfo, v3Info, pool, currency0, currency1])

  return {
    currency0: resolvedCurrency0,
    currency1: resolvedCurrency1,
    removed,
    outOfRange,
    pool,
    totalPriceUSD,
    aprButton,
    actions,
    hookData,
    chainId,
    earnings,
    amount0,
    amount1,
    price0Usd,
    price1Usd,
    priceRangeDisplay,
  }
}
