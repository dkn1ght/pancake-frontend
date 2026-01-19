import { Flex, Text } from '@pancakeswap/uikit'
import { UnifiedPositionDetail, V2LPDetail, StableLPDetail } from 'state/farmsV4/state/accountPositions/type'
import { Protocol } from '@pancakeswap/farms'
import { useTranslation } from '@pancakeswap/localization'
import styled from 'styled-components'
import { PositionListCard } from './PositionListCard'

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

type PositionsListProps = {
  positions: UnifiedPositionDetail[]
  poolLengthMap?: Record<number, number>
  allInfinityPositions?: any[]
}

const ListContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`

export const PositionsList: React.FC<PositionsListProps> = ({ positions, poolLengthMap, allInfinityPositions }) => {
  const { t } = useTranslation()

  if (!positions.length) {
    return (
      <Flex justifyContent="center" p="40px">
        <Text color="textSubtle">{t('No positions found')}</Text>
      </Flex>
    )
  }

  return (
    <ListContainer>
      {positions.map((position) => {
        const chainId = getPositionChainId(position)
        return (
          <PositionListCard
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
    </ListContainer>
  )
}
