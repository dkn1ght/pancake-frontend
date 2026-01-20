import { Flex, Text } from '@pancakeswap/uikit'
import { UnifiedPositionDetail, V2LPDetail, StableLPDetail } from 'state/farmsV4/state/accountPositions/type'
import { Protocol } from '@pancakeswap/farms'
import styled from 'styled-components'
import { useTranslation } from '@pancakeswap/localization'
import { PositionTableRow } from './PositionTableRow'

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

type PositionsTableProps = {
  positions: UnifiedPositionDetail[]
  poolLengthMap?: Record<number, number>
  allInfinityPositions?: any[]
}

const TableContainer = styled.div`
  width: 100%;
  overflow-x: auto;
  background: ${({ theme }) => theme.card.background};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-radius: 20px;
`

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  background: ${({ theme }) => theme.card.background};
`

const TableHeader = styled.thead`
  border-bottom: 1px solid ${({ theme }) => theme.colors.cardBorder};
`

const HeaderRow = styled.tr``

const HeaderCell = styled.th<{ align?: 'left' | 'center' | 'right'; width?: string }>`
  padding: 20px 16px;
  text-align: ${({ align }) => align || 'left'};
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.secondary};
  text-transform: uppercase;
  width: ${({ width }) => width || 'auto'};

  &:first-child {
    padding-left: 24px;
  }

  &:last-child {
    padding-right: 24px;
  }
`

const TableBody = styled.tbody``

export const PositionsTable: React.FC<PositionsTableProps> = ({ positions, poolLengthMap, allInfinityPositions }) => {
  const { t } = useTranslation()

  if (!positions.length) {
    return (
      <Flex justifyContent="center" p="40px">
        <Text color="textSubtle">{t('No positions found')}</Text>
      </Flex>
    )
  }

  return (
    <TableContainer>
      <Table>
        <TableHeader>
          <HeaderRow>
            <HeaderCell width="26%">
              {t('Position')} ({positions.length})
            </HeaderCell>
            <HeaderCell align="left" width="22%">
              {t('Price Range (Min/Max)')}
            </HeaderCell>
            <HeaderCell align="right" width="14%">
              {t('Liquidity')}
            </HeaderCell>
            <HeaderCell align="right" width="12%">
              {t('Earnings')}
            </HeaderCell>
            <HeaderCell align="right" width="12%">
              {t('APR')}
            </HeaderCell>
            <HeaderCell align="right" width="10%" />
          </HeaderRow>
        </TableHeader>
        <TableBody>
          {positions.map((position) => {
            const chainId = getPositionChainId(position)
            return (
              <PositionTableRow
                key={`${chainId}-${position.protocol}-${
                  'tokenId' in position
                    ? position.tokenId
                    : 'poolId' in position
                    ? position.poolId
                    : position.pair?.liquidityToken?.address
                }`}
                position={position}
                poolLength={poolLengthMap?.[chainId]}
                allInfinityPositions={allInfinityPositions}
              />
            )
          })}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
