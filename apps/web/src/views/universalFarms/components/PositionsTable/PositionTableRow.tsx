import { Protocol } from '@pancakeswap/farms'
import { ChevronDownIcon, ChevronUpIcon, Flex, FlexGap, Text, useMatchBreakpoints, FeeTier } from '@pancakeswap/uikit'
import { TokenPairLogo } from 'components/TokenImage'
import { InfinityFeeTierBreakdown } from 'components/FeeTierBreakdown'
import { MerklTag } from 'components/Merkl/MerklTag'
import { IncentraTag } from 'components/Incentra/IncentraTag'
import { useTranslation } from '@pancakeswap/localization'
import { useCallback, useState } from 'react'
import { formatNumber } from '@pancakeswap/utils/formatNumber'
import { formatDollarAmount } from 'views/V3Info/utils/numbers'
import { CurrencyLogo } from '@pancakeswap/widgets-internal'
import { Tooltips } from 'components/Tooltips'
import { formatAmount } from '@pancakeswap/utils/formatInfoNumbers'
import { PriceRangeDisplay } from 'views/PoolDetail/components/ProtocolPositionsTables/PriceRangeDisplay'
import {
  InfinityBinPositionDetail,
  InfinityCLPositionDetail,
  PositionDetail,
  UnifiedPositionDetail,
  V2LPDetail,
  StableLPDetail,
} from 'state/farmsV4/state/accountPositions/type'
import { InfinityPoolInfo } from 'state/farmsV4/state/type'
import { isInfinityProtocol } from 'utils/protocols'
import styled from 'styled-components'
import { isSolana } from '@pancakeswap/chains'
import { ExpandedRowContent } from './ExpandedRowContent'
import {
  InfinityBinPositionDataProvider,
  InfinityCLPositionDataProvider,
  V3PositionDataProvider,
  V2StablePositionDataProvider,
  SolanaV3PositionDataProvider,
  PositionDisplayData,
} from './ProtocolPositionDataProviders'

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

// Helper to get chainId from position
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

// Shared display component that renders the row content
const PositionRowDisplay: React.FC<{
  position: UnifiedPositionDetail
  data: PositionDisplayData
  expanded: boolean
  showExpandable: boolean
  onExpandClick: (e: React.MouseEvent) => void
  onPoolCellClick: () => void
}> = ({ position, data, expanded, showExpandable, onExpandClick, onPoolCellClick }) => {
  const { t } = useTranslation()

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
    amount0,
    amount1,
    price0Usd,
    price1Usd,
    priceRangeDisplay,
  } = data

  return (
    <>
      <Row $expanded={expanded}>
        <Cell>
          <PoolCell onClick={showExpandable ? onPoolCellClick : undefined}>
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
              onClick={onExpandClick}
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

export const PositionTableRow: React.FC<PositionTableRowProps> = ({ position, poolLength, allInfinityPositions }) => {
  const [expanded, setExpanded] = useState(false)
  const { isMd } = useMatchBreakpoints()

  const chainId = getPositionChainId(position)
  const removed = false // Will be computed by provider
  const showExpandable = !isMd && !removed

  const toggleExpanded = useCallback(() => {
    setExpanded((prev) => !prev)
  }, [])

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

  // Render the appropriate protocol-specific provider
  const renderWithProvider = (data: PositionDisplayData) => (
    <PositionRowDisplay
      position={position}
      data={data}
      expanded={expanded}
      showExpandable={!isMd && !data.removed}
      onExpandClick={handleExpandClick}
      onPoolCellClick={handlePoolCellClick}
    />
  )

  // Route to the correct provider based on protocol
  if (position.protocol === Protocol.InfinityBIN) {
    return (
      <InfinityBinPositionDataProvider
        position={position}
        chainId={chainId}
        allInfinityPositions={allInfinityPositions}
      >
        {renderWithProvider}
      </InfinityBinPositionDataProvider>
    )
  }

  if (position.protocol === Protocol.InfinityCLAMM) {
    return (
      <InfinityCLPositionDataProvider position={position} chainId={chainId} allInfinityPositions={allInfinityPositions}>
        {renderWithProvider}
      </InfinityCLPositionDataProvider>
    )
  }

  if (position.protocol === Protocol.V3) {
    if (isSolana(chainId)) {
      return (
        <SolanaV3PositionDataProvider position={position} chainId={chainId}>
          {renderWithProvider}
        </SolanaV3PositionDataProvider>
      )
    }
    return (
      <V3PositionDataProvider position={position} chainId={chainId}>
        {renderWithProvider}
      </V3PositionDataProvider>
    )
  }

  if (position.protocol === Protocol.V2 || position.protocol === Protocol.STABLE) {
    return (
      <V2StablePositionDataProvider position={position} chainId={chainId} protocol={position.protocol}>
        {renderWithProvider}
      </V2StablePositionDataProvider>
    )
  }

  // Fallback - should not happen
  return null
}
