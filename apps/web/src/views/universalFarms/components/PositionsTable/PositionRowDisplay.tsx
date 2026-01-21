import { Protocol } from '@pancakeswap/farms'
import { ChevronDownIcon, ChevronUpIcon, Flex, FlexGap, Text, useMatchBreakpoints, FeeTier } from '@pancakeswap/uikit'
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
import { InfinityPoolInfo, type PoolInfo } from 'state/farmsV4/state/type'
import { isInfinityProtocol } from 'utils/protocols'
import styled from 'styled-components'
import { Currency, ERC20Token } from '@pancakeswap/sdk'
import { CurrencyAmount } from '@pancakeswap/swap-sdk-core'
import { HookData } from '@pancakeswap/infinity-sdk'
import { ExpandedRowContent } from './ExpandedRowContent'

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

// Data interface
export interface PositionDisplayData {
  currency0: Currency | undefined
  currency1: Currency | undefined
  removed: boolean
  outOfRange: boolean
  pool: PoolInfo | InfinityPoolInfo | null
  totalPriceUSD: number
  aprButton: React.ReactNode
  actions: React.ReactNode
  hookData: HookData | undefined
  chainId: number
  earnings: { display: string } | null
  amount0: CurrencyAmount<ERC20Token | Currency> | undefined
  amount1: CurrencyAmount<ERC20Token | Currency> | undefined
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
}

// Props interface
interface PositionRowDisplayProps {
  position: UnifiedPositionDetail
  data: PositionDisplayData
  expanded: boolean
  onToggleExpand: () => void
}

// Pure display component
export const PositionRowDisplay: React.FC<PositionRowDisplayProps> = ({ position, data, expanded, onToggleExpand }) => {
  const { t } = useTranslation()
  const { isMd } = useMatchBreakpoints()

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
    lpApr,
    farmApr,
    totalApr,
    hasFarm,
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
              {/* <Text fontSize="12px" color="textSubtle">
                {t('LP + Farm Fees')}
              </Text> */}
            </Flex>
          ) : (
            <Text fontSize="12px" color="textSubtle">
              -
            </Text>
          )}
        </Cell>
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
              <ExpandButton
                onClick={handleExpandClick}
                type="button"
                aria-label={expanded ? t('Collapse row') : t('Expand row')}
              >
                {expanded ? <ChevronUpIcon width="20px" /> : <ChevronDownIcon width="20px" />}
              </ExpandButton>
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
              totalLiquidityUSD={totalPriceUSD}
              lpApr={lpApr ?? 0}
              farmApr={farmApr ?? 0}
              totalApr={totalApr ?? 0}
            />
          </ExpandedCell>
        </ExpandedRow>
      )}
    </>
  )
}
