import { Protocol } from '@pancakeswap/farms'
import { getPoolId } from '@pancakeswap/infinity-sdk'
import { Box, ChevronRightIcon, Flex, FlexGap, Text, FeeTier } from '@pancakeswap/uikit'
import { FiatNumberDisplay } from '@pancakeswap/widgets-internal'
import { TokenPairLogo } from 'components/TokenImage'
import { unwrappedToken } from '@pancakeswap/tokens'
import { InfinityFeeTierBreakdown } from 'components/FeeTierBreakdown'
import { RangeTag } from 'components/RangeTag'
import { MerklTag } from 'components/Merkl/MerklTag'
import { IncentraTag } from 'components/Incentra/IncentraTag'
import { useHookByPoolId } from 'hooks/infinity/useHooksList'
import { useUnifiedTokenUsdPrice } from 'hooks/useUnifiedTokenUsdPrice'
import { useTranslation } from '@pancakeswap/localization'
import { BigNumber as BN } from 'bignumber.js'
import { getLiquidityDetailURL } from 'config/constants/liquidity'
import { useRouter } from 'next/router'
import { useCallback, useMemo } from 'react'
import { useExtraInfinityPositionInfo, useExtraV3PositionInfo, usePoolInfo } from 'state/farmsV4/hooks'
import {
  InfinityBinPositionDetail,
  InfinityCLPositionDetail,
  PositionDetail,
  UnifiedPositionDetail,
  V2LPDetail,
  StableLPDetail,
  SolanaV3PositionDetail,
} from 'state/farmsV4/state/accountPositions/type'
import { InfinityPoolInfo, type PoolInfo, V2PoolInfo, StablePoolInfo } from 'state/farmsV4/state/type'
import { isInfinityProtocol } from 'utils/protocols'
import styled from 'styled-components'
import { isSolana } from '@pancakeswap/chains'
import { v2Fee } from 'views/PoolDetail/hooks/useStablePoolFee'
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

const V2_FEE_TIER_BASE = 10_000
const V2_FEE_TIER = Number(v2Fee.multiply(100).toFixed(2))

type PositionListCardProps = {
  position: UnifiedPositionDetail
  poolLength?: number
  allInfinityPositions?: any[]
}

const Card = styled(Box)`
  padding: 16px;
  border-radius: 16px;
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  background: ${({ theme }) => theme.card.background};
  cursor: pointer;
  transition: background 0.2s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.backgroundHover};
  }
`

const CardHeader = styled(Flex)`
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
`

const PoolInfo = styled(Flex)`
  flex-direction: column;
  gap: 8px;
  flex: 1;
`

const CardBody = styled(Flex)`
  flex-direction: column;
  gap: 12px;
`

const InfoRow = styled(Flex)`
  justify-content: space-between;
  align-items: center;
`

const InfoLabel = styled(Text)`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textSubtle};
`

const ActionsRow = styled(Flex)`
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.cardBorder};
  flex-wrap: wrap;
`

export const PositionListCard: React.FC<PositionListCardProps> = ({ position, poolLength, allInfinityPositions }) => {
  const { t } = useTranslation()
  const router = useRouter()
  const {
    currency0,
    currency1,
    removed,
    outOfRange,
    pool,
    totalPriceUSD,
    aprButton,
    actions,
    link,
    hookData,
    chainId,
    feeTier,
    feeTierBase,
  } = usePositionData({
    position,
    poolLength,
    allInfinityPositions,
  })

  const handleCardClick = useCallback(() => {
    if (link) {
      router.push(link)
    }
  }, [link, router])

  return (
    <Card onClick={handleCardClick}>
      <CardHeader>
        <FlexGap alignItems="center" gap="12px" flex="1">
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
                  <Text bold fontSize="16px">
                    {currency0.symbol} / {currency1.symbol}
                  </Text>
                  {'tokenId' in position && position.tokenId && (
                    <Text color="textSubtle" fontSize="12px">
                      #{position.tokenId.toString()}
                    </Text>
                  )}
                </>
              ) : (
                <Text color="textSubtle" fontSize="16px">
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
                  fee={feeTier ?? ('fee' in position ? position.fee : 0)}
                  denominator={feeTierBase ?? ('fee' in position ? 1_000_000 : undefined)}
                />
              )}
              {![Protocol.STABLE, Protocol.V2].includes(position.protocol) && (
                <RangeTag removed={removed} outOfRange={outOfRange} protocol={position.protocol} />
              )}
              <MerklTag poolAddress={pool?.lpAddress} />
              <IncentraTag poolAddress={pool?.lpAddress} />
            </FlexGap>
          </PoolInfo>
        </FlexGap>
        <ChevronRightIcon color="textSubtle" />
      </CardHeader>

      <CardBody>
        <InfoRow>
          <InfoLabel>{t('Deposit')}</InfoLabel>
          <FiatNumberDisplay value={totalPriceUSD} style={{ fontSize: '14px', fontWeight: 600 }} />
        </InfoRow>

        <InfoRow>
          <InfoLabel>{t('APR')}</InfoLabel>
          {aprButton}
        </InfoRow>

        {actions && <ActionsRow onClick={(e) => e.stopPropagation()}>{actions}</ActionsRow>}
      </CardBody>
    </Card>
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
  const v3Info = useExtraV3PositionInfo(position.protocol === Protocol.V3 ? (position as PositionDetail) : undefined)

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

  // Use unified token price hooks for both EVM and Solana
  const { data: currency0Price } = useUnifiedTokenUsdPrice(currency0, Boolean(currency0))
  const { data: currency1Price } = useUnifiedTokenUsdPrice(currency1, Boolean(currency1))

  const totalPriceUSD = useMemo(() => {
    return BN(currency0Price ?? 0)
      .times(amount0?.toExact() ?? 0)
      .plus(BN(currency1Price ?? 0).times(amount1?.toExact() ?? 0))
      .toNumber()
  }, [currency0Price, currency1Price, amount0, amount1])

  const link = useMemo(() => {
    if (position.protocol === Protocol.InfinityCLAMM || position.protocol === Protocol.InfinityBIN) {
      return getLiquidityDetailURL({
        chainId,
        tokenId: 'tokenId' in position ? Number(position.tokenId) : undefined,
        poolId,
        protocol: position.protocol,
      })
    }
    if (position.protocol === Protocol.V3 && 'tokenId' in position) {
      return `/liquidity/${position.tokenId}`
    }
    return undefined
  }, [position, poolId, chainId])

  // Type guards
  const isInfinityPool = (p: PoolInfo | InfinityPoolInfo | null | undefined): p is InfinityPoolInfo => {
    return (
      p !== null &&
      p !== undefined &&
      'poolId' in p &&
      (p.protocol === Protocol.InfinityBIN || p.protocol === Protocol.InfinityCLAMM)
    )
  }

  const isV2OrStablePool = (p: PoolInfo | null | undefined): p is V2PoolInfo | StablePoolInfo => {
    return p !== null && p !== undefined && (p.protocol === Protocol.V2 || p.protocol === Protocol.STABLE)
  }

  const infinityPool = isInfinityPool(pool) ? pool : null
  const v2OrStablePool = isV2OrStablePool(pool) ? pool : null

  const aprButton = useMemo(() => {
    if (!pool) return null

    if (position.protocol === Protocol.V3 && !isSolana(chainId)) {
      return <V3PoolPositionAprButton pool={pool as PoolInfo} userPosition={position as PositionDetail} />
    }

    if (position.protocol === Protocol.InfinityCLAMM && infinityPool) {
      return <InfinityCLPoolPositionAprButton pool={infinityPool} userPosition={position as InfinityCLPositionDetail} />
    }

    if (position.protocol === Protocol.InfinityBIN && infinityPool) {
      return (
        <InfinityBinPoolPositionAprButton pool={infinityPool} userPosition={position as InfinityBinPositionDetail} />
      )
    }

    if ((position.protocol === Protocol.V2 || position.protocol === Protocol.STABLE) && v2OrStablePool) {
      return <V2PoolPositionAprButton pool={v2OrStablePool} userPosition={position as V2LPDetail | StableLPDetail} />
    }

    return <PoolGlobalAprButton pool={pool as PoolInfo} />
  }, [pool, position, chainId, infinityPool, v2OrStablePool])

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

    if (
      position.protocol === Protocol.V2 &&
      v2OrStablePool &&
      'lpAddress' in v2OrStablePool &&
      v2OrStablePool.lpAddress
    ) {
      const v2Position = position as V2LPDetail
      const chainId = getPositionChainId(position)
      return (
        <V2PositionActions
          data={v2Position}
          chainId={chainId}
          lpAddress={v2OrStablePool.lpAddress}
          pid={v2OrStablePool.pid}
          isStaked={v2Position.isStaked}
          tvlUsd={v2OrStablePool.tvlUsd}
          poolInfo={v2OrStablePool}
          isFarmLive
        />
      )
    }

    if (
      position.protocol === Protocol.STABLE &&
      v2OrStablePool &&
      'lpAddress' in v2OrStablePool &&
      v2OrStablePool.lpAddress
    ) {
      const stablePosition = position as StableLPDetail
      const chainId = getPositionChainId(position)
      return (
        <V2PositionActions
          data={stablePosition}
          chainId={chainId}
          lpAddress={v2OrStablePool.lpAddress}
          pid={v2OrStablePool.pid}
          isStaked={stablePosition.isStaked}
          tvlUsd={v2OrStablePool.tvlUsd}
          poolInfo={v2OrStablePool}
          isFarmLive
        />
      )
    }

    return null
  }, [position, allInfinityPositions, removed, outOfRange, chainId, pool, v2OrStablePool])

  const feeTier = useMemo(() => {
    if (position.protocol === Protocol.V2) return V2_FEE_TIER
    if (position.protocol === Protocol.STABLE && 'pair' in position) {
      return Number((position as StableLPDetail).pair.stableTotalFee ?? 0) * V2_FEE_TIER_BASE
    }
    return undefined
  }, [position])
  const feeTierBase =
    position.protocol === Protocol.V2 || position.protocol === Protocol.STABLE ? V2_FEE_TIER_BASE : undefined

  return {
    currency0,
    currency1,
    removed,
    outOfRange,
    pool,
    totalPriceUSD,
    aprButton,
    actions,
    link,
    hookData,
    chainId,
    feeTier,
    feeTierBase,
  }
}
