import { Protocol } from '@pancakeswap/farms'
import {
  ChevronDownIcon,
  Flex,
  FlexGap,
  Text,
  useMatchBreakpoints,
  FeeTier,
  IconButton,
  ChevronUpIcon,
} from '@pancakeswap/uikit'
import { TokenPairLogo } from 'components/TokenImage'
import { InfinityFeeTierBreakdown } from 'components/FeeTierBreakdown'
import { MerklTag } from 'components/Merkl/MerklTag'
import { IncentraTag } from 'components/Incentra/IncentraTag'
import { useTranslation } from '@pancakeswap/localization'
import { formatDollarAmount } from 'views/V3Info/utils/numbers'
import { CurrencyLogo } from '@pancakeswap/widgets-internal'
import { Tooltips } from 'components/Tooltips'
import { formatAmount } from '@pancakeswap/utils/formatInfoNumbers'
import { PriceRangeDisplay } from 'views/PoolDetail/components/ProtocolPositionsTables/PriceRangeDisplay'
import { UnifiedPositionDetail } from 'state/farmsV4/state/accountPositions/type'
import { InfinityPoolInfo, type UnifiedPoolInfo } from 'state/farmsV4/state/type'
import { isInfinityProtocol } from 'utils/protocols'
import styled from 'styled-components'
import { Currency, ERC20Token } from '@pancakeswap/sdk'
import { CurrencyAmount, UnifiedCurrency, UnifiedCurrencyAmount } from '@pancakeswap/swap-sdk-core'
import { HookData } from '@pancakeswap/infinity-sdk'
import { BigNumber as BN } from 'bignumber.js'
import { useRouter } from 'next/router'
import { useMemo, memo } from 'react'
import { useSelectedProtocols } from '../PoolsFilterPanel'
import { ExpandedRowContent } from './ExpandedRowContent'
import { PositionDebugView } from '../PositionItem/PositionDebugView'

// Styled components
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

const CellContentWrapper = styled.div`
  min-height: 70px;
  width: 100%;
  display: flex;
  align-items: center;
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

const PoolLabelColumn = styled(Flex)`
  flex-wrap: wrap;
  gap: 4px;
`

type FarmRewardInfo = {
  amount: number
  amountUSD: number
  currency: Currency | UnifiedCurrency
}

// Data interface
export interface PositionDisplayData {
  currency0: Currency | UnifiedCurrency | undefined
  currency1: Currency | UnifiedCurrency | undefined
  removed: boolean
  outOfRange: boolean
  pool: UnifiedPoolInfo | null
  totalPriceUSD: number
  aprButton: React.ReactNode
  hookData: HookData | undefined
  chainId: number
  earnings: { display: string } | null
  earningsBreakdown?: {
    fee0Amount?: number
    fee1Amount?: number
    fee0USD?: number
    fee1USD?: number
    // Legacy single reward (for backward compatibility)
    farmRewardsAmount?: number
    farmRewardsUSD?: number
    rewardCurrency?: Currency | UnifiedCurrency
    // New: support multiple reward tokens
    farmRewards?: FarmRewardInfo[]
  }
  amount0: CurrencyAmount<ERC20Token | Currency> | UnifiedCurrencyAmount<UnifiedCurrency> | undefined
  amount1: CurrencyAmount<ERC20Token | Currency> | UnifiedCurrencyAmount<UnifiedCurrency> | undefined
  price0Usd: number | undefined
  price1Usd: number | undefined
  priceRangeDisplay: {
    minPriceFormatted: string
    maxPriceFormatted: string
    currentPrice?: string
    minPercentage: string
    maxPercentage: string
    rangePosition: number
    showPercentages: boolean
  } | null
  lpApr?: number
  farmApr?: number
  totalApr?: number
  hasFarm?: boolean
  /** For V2/Stable: fee value for FeeTier (e.g. 25 for 0.25%) */
  feeTier?: number
  /** For V2/Stable: denominator for FeeTier (e.g. 10000) */
  feeTierBase?: number
  /** Expanded row: navigate to pool detail */
  onViewDetails?: () => void
  /** Expanded row: add liquidity */
  onAddLiquidity?: () => void
  /** Expanded row: remove / decrease position */
  onRemoveLiquidity?: () => void
  /** Expanded row: harvest farm rewards (when hasFarm) */
  onHarvest?: () => void
}

// Props interface
interface PositionRowDisplayProps {
  position: UnifiedPositionDetail
  data: PositionDisplayData
  expanded: boolean
  onToggleExpand: () => void
}

/** True when earningsBreakdown has at least one fee or farm reward to show in tooltip */
function hasEarningsBreakdownContent(
  breakdown: PositionDisplayData['earningsBreakdown'],
): breakdown is NonNullable<PositionDisplayData['earningsBreakdown']> {
  if (!breakdown) return false
  return (
    (breakdown.fee0Amount !== undefined && breakdown.fee0Amount > 0) ||
    (breakdown.fee1Amount !== undefined && breakdown.fee1Amount > 0) ||
    (breakdown.farmRewardsAmount !== undefined && breakdown.farmRewardsAmount > 0)
  )
}

// Pure display component
export const PositionRowDisplay: React.FC<PositionRowDisplayProps> = memo(
  ({ position, data, expanded, onToggleExpand }) => {
    const { t } = useTranslation()
    const { isMd } = useMatchBreakpoints()
    const router = useRouter()

    // Read type query parameter directly from URL and map to Protocol enum
    const { type: typeParam } = router.query
    const typeIndex = useMemo(
      () => (typeParam ? Number(Array.isArray(typeParam) ? typeParam[0] : typeParam) : 0),
      [typeParam],
    )
    const selectedProtocols = useSelectedProtocols(typeIndex)

    // Hide earnings column when filtering to only V2 or only StableSwap
    const hideEarningsColumn = useMemo(
      () =>
        selectedProtocols.length === 1 &&
        (selectedProtocols[0] === Protocol.V2 || selectedProtocols[0] === Protocol.STABLE),
      [selectedProtocols],
    )

    const {
      currency0,
      currency1,
      removed,
      outOfRange,
      pool,
      totalPriceUSD,
      aprButton,
      hookData,
      chainId,
      earnings,
      earningsBreakdown,
      amount0,
      amount1,
      price0Usd,
      price1Usd,
      priceRangeDisplay,
      lpApr,
      farmApr,
      totalApr,
      hasFarm,
      feeTier: dataFeeTier,
      feeTierBase: dataFeeTierBase,
      onViewDetails,
      onAddLiquidity,
      onRemoveLiquidity,
      onHarvest,
    } = data

    const showExpandable = !isMd && !removed

    const handleRowClick = (e: React.MouseEvent<HTMLTableRowElement>) => {
      if (!showExpandable) return

      // Check if the click target is an interactive element or inside one
      const target = e.target as HTMLElement
      const isInteractive =
        target.tagName === 'BUTTON' ||
        target.tagName === 'A' ||
        target.closest('button') !== null ||
        target.closest('a') !== null ||
        target.closest('[role="button"]') !== null ||
        target.closest('[data-interactive]') !== null

      if (!isInteractive) {
        onToggleExpand()
      }
    }

    const handleExpandClick = (e: React.MouseEvent) => {
      e.stopPropagation()
      onToggleExpand()
    }

    return (
      <>
        <Row
          $expanded={expanded}
          onClick={showExpandable ? handleRowClick : undefined}
          style={{ cursor: showExpandable ? 'pointer' : 'default' }}
        >
          <Cell>
            <CellContentWrapper>
              <PoolCell>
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
                <PoolLabelColumn>
                  <FlexGap alignItems="center" gap="8px">
                    {currency0 && currency1 ? (
                      <>
                        <PositionDebugView json={data}>
                          <Text bold>
                            {currency0.symbol} / {currency1.symbol}
                          </Text>
                        </PositionDebugView>
                        {'tokenId' in position && position.tokenId && (
                          <Text color="textSubtle" fontSize="12px">
                            (#{position.tokenId.toString()})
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
                        fee={dataFeeTier ?? ('fee' in position ? position.fee : 0)}
                        denominator={dataFeeTierBase ?? ('fee' in position ? 1_000_000 : undefined)}
                      />
                    )}
                    <MerklTag poolAddress={pool?.lpAddress} />
                    <IncentraTag poolAddress={pool?.lpAddress} />
                  </FlexGap>
                </PoolLabelColumn>
              </PoolCell>
            </CellContentWrapper>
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
              <Text fontSize="12px" color="textSubtle" textTransform="uppercase" textAlign="center">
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
                          {amount0 ? formatAmount(BN(amount0.toExact()).toNumber()) : '-'}
                        </Text>
                      </FlexGap>
                      <Text color="textSubtle" fontSize="12px" textAlign="right" width="100%">
                        {amount0 && typeof price0Usd === 'number'
                          ? `~${formatDollarAmount(BN(amount0.toExact()).times(price0Usd).toNumber())}`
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
                          {amount1 ? formatAmount(BN(amount1.toExact()).toNumber()) : '-'}
                        </Text>
                      </FlexGap>
                      <Text color="textSubtle" fontSize="12px" textAlign="right" width="100%">
                        {amount1 && typeof price1Usd === 'number'
                          ? `~${formatDollarAmount(BN(amount1.toExact()).times(price1Usd).toNumber())}`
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
          {!hideEarningsColumn && (
            <Cell align="right">
              {earnings && hasEarningsBreakdownContent(earningsBreakdown) ? (
                <Tooltips
                  content={
                    <FlexGap flexDirection="column" alignItems="flex-start" gap="8px">
                      {earningsBreakdown.fee0Amount !== undefined && earningsBreakdown.fee0Amount > 0 && currency0 && (
                        <FlexGap flexDirection="column" alignItems="flex-start" gap="2px" width="100%">
                          <FlexGap alignItems="center" justifyContent="space-between" width="100%" gap="16px">
                            <FlexGap alignItems="center" gap="8px">
                              <CurrencyLogo currency={currency0} size="16px" mb="-3px" />
                              <Text fontSize="14px" bold>
                                {currency0.symbol}
                              </Text>
                            </FlexGap>
                            <Text fontSize="14px" bold>
                              {formatAmount(earningsBreakdown.fee0Amount)}
                            </Text>
                          </FlexGap>
                          {earningsBreakdown.fee0USD !== undefined && (
                            <Text color="textSubtle" fontSize="12px" textAlign="right" width="100%">
                              {formatDollarAmount(earningsBreakdown.fee0USD)}
                            </Text>
                          )}
                        </FlexGap>
                      )}
                      {earningsBreakdown.fee1Amount !== undefined && earningsBreakdown.fee1Amount > 0 && currency1 && (
                        <FlexGap flexDirection="column" alignItems="flex-start" gap="2px" width="100%">
                          <FlexGap alignItems="center" justifyContent="space-between" width="100%" gap="16px">
                            <FlexGap alignItems="center" gap="8px">
                              <CurrencyLogo currency={currency1} size="16px" mb="-3px" />
                              <Text fontSize="14px" bold>
                                {currency1.symbol}
                              </Text>
                            </FlexGap>
                            <Text fontSize="14px" bold>
                              {formatAmount(earningsBreakdown.fee1Amount)}
                            </Text>
                          </FlexGap>
                          {earningsBreakdown.fee1USD !== undefined && (
                            <Text color="textSubtle" fontSize="12px" textAlign="right" width="100%">
                              {formatDollarAmount(earningsBreakdown.fee1USD)}
                            </Text>
                          )}
                        </FlexGap>
                      )}
                      {earningsBreakdown.farmRewards?.length
                        ? earningsBreakdown.farmRewards.map((reward, idx) => (
                            <FlexGap key={idx} flexDirection="column" alignItems="flex-start" gap="2px" width="100%">
                              <FlexGap alignItems="center" justifyContent="space-between" width="100%" gap="16px">
                                <FlexGap alignItems="center" gap="8px">
                                  <CurrencyLogo currency={reward.currency} size="16px" mb="-3px" />
                                  <Text fontSize="14px" bold>
                                    {reward.currency.symbol}
                                  </Text>
                                </FlexGap>
                                <Text fontSize="14px" bold>
                                  {formatAmount(reward.amount)}
                                </Text>
                              </FlexGap>
                              <Text color="textSubtle" fontSize="12px" textAlign="right" width="100%">
                                {formatDollarAmount(reward.amountUSD)}
                              </Text>
                            </FlexGap>
                          ))
                        : earningsBreakdown.farmRewardsAmount !== undefined &&
                          earningsBreakdown.farmRewardsAmount > 0 &&
                          earningsBreakdown.rewardCurrency && (
                            <FlexGap flexDirection="column" alignItems="flex-start" gap="2px" width="100%">
                              <FlexGap alignItems="center" justifyContent="space-between" width="100%" gap="16px">
                                <FlexGap alignItems="center" gap="8px">
                                  <CurrencyLogo currency={earningsBreakdown.rewardCurrency} size="16px" mb="-3px" />
                                  <Text fontSize="14px" bold>
                                    {earningsBreakdown.rewardCurrency.symbol}
                                  </Text>
                                </FlexGap>
                                <Text fontSize="14px" bold>
                                  {formatAmount(earningsBreakdown.farmRewardsAmount)}
                                </Text>
                              </FlexGap>
                              {earningsBreakdown.farmRewardsUSD !== undefined && (
                                <Text color="textSubtle" fontSize="12px" textAlign="right" width="100%">
                                  {formatDollarAmount(earningsBreakdown.farmRewardsUSD)}
                                </Text>
                              )}
                            </FlexGap>
                          )}
                    </FlexGap>
                  }
                >
                  <Text bold fontSize="14px">
                    {earnings.display}
                  </Text>
                </Tooltips>
              ) : earnings ? (
                <Text bold fontSize="14px">
                  {earnings.display}
                </Text>
              ) : (
                <Text bold fontSize="14px">
                  -
                </Text>
              )}
            </Cell>
          )}
          <Cell align="right">
            <Flex flexDirection="column" alignItems="flex-end" data-interactive>
              {aprButton}
              {/* <Text fontSize="12px" color="textSubtle">
              {t('LP + Farm APR')}
            </Text> */}
            </Flex>
          </Cell>
          <Cell align="right">
            {showExpandable && (
              <div data-interactive>
                <IconButton
                  variant="light"
                  onClick={handleExpandClick}
                  aria-label={expanded ? t('Collapse row') : t('Expand row')}
                >
                  {expanded ? <ChevronUpIcon /> : <ChevronDownIcon />}
                </IconButton>
              </div>
            )}
          </Cell>
        </Row>
        {expanded && showExpandable && (
          <ExpandedRow>
            <ExpandedCell colSpan={6}>
              <ExpandedRowContent
                position={position}
                pool={pool}
                currency0={currency0}
                currency1={currency1}
                amount0={amount0}
                amount1={amount1}
                earnings={earnings}
                earningsBreakdown={earningsBreakdown}
                totalLiquidityUSD={totalPriceUSD}
                lpApr={lpApr ?? 0}
                farmApr={farmApr ?? 0}
                totalApr={totalApr ?? 0}
                price0Usd={price0Usd}
                price1Usd={price1Usd}
                onViewDetails={onViewDetails}
                onAddLiquidity={onAddLiquidity}
                onRemoveLiquidity={onRemoveLiquidity}
                onHarvest={onHarvest}
              />
            </ExpandedCell>
          </ExpandedRow>
        )}
      </>
    )
  },
)
