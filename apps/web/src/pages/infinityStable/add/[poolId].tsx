import { PoolKey } from '@pancakeswap/infinity-sdk'
import { useTranslation } from '@pancakeswap/localization'
import { Box, Text, Breadcrumbs, FlexGap, Container, SkeletonV2, useMatchBreakpoints } from '@pancakeswap/uikit'
import { NextLinkFromReactRouter } from '@pancakeswap/widgets-internal'
import { LinkText } from 'components/Liquidity/LinkText'
import { CHAIN_QUERY_NAME } from 'config/chains'
import { usePoolKeyByPoolId } from 'hooks/infinity/usePoolKeyByPoolId'
import { useActiveChainId } from 'hooks/useActiveChainId'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { NextPageWithLayout } from 'utils/page.types'
import { CHAIN_IDS } from 'utils/wagmi'
import AddLiquidityV2FormProvider from 'views/AddLiquidity/AddLiquidityV2FormProvider'
import { InfinityPoolInfoHeader } from 'views/AddLiquidityInfinity/components/InfinityPoolInfoHeader'
import InfinityStableAddLiquidityProvider from 'views/StableInfinity/components/InfinityStableAddLiquidityProvider'

const AddInfinityStableLiquidityPage = () => {
  const router = useRouter()
  const { chainId } = useActiveChainId()
  const poolId = router.query.poolId as `0x${string}` | undefined
  const { isLg } = useMatchBreakpoints()
  const { t } = useTranslation()

  const { data: poolKey } = usePoolKeyByPoolId(poolId as `0x${string}`, chainId)

  console.log('AddInfinityStableLiquidityPage poolKey', poolKey)

  // TODO: should handle native token with returned Wrapped token
  const currencyIdA = poolKey?.currency0
  const currencyIdB = poolKey?.currency1

  return (
    <AddLiquidityV2FormProvider>
      <Container mx="auto" my="24px" maxWidth="1200px">
        <Box mb="24px">
          <Breadcrumbs>
            <NextLinkFromReactRouter to="/liquidity/pools">
              <LinkText>{t('Farms')}</LinkText>
            </NextLinkFromReactRouter>
            {chainId && poolId && (
              <NextLinkFromReactRouter to={`/liquidity/pool/${CHAIN_QUERY_NAME[chainId]}/${poolId}`}>
                <LinkText>{t('Pool Detail')}</LinkText>
              </NextLinkFromReactRouter>
            )}
            <FlexGap alignItems="center" gap="4px">
              <Text>{t('Add Liquidity')}</Text>
            </FlexGap>
          </Breadcrumbs>
        </Box>
        <FlexGap flexDirection="column" gap={isLg ? '24px' : '16px'} mt={['16px', '24px', '24px', '24px']}>
          <SkeletonV2 isDataReady={Boolean(poolId && chainId)}>
            <InfinityPoolInfoHeader isStableInfinity poolId={poolId as `0x${string}`} chainId={chainId} />
          </SkeletonV2>
          <SkeletonV2 isDataReady={Boolean(poolId && currencyIdA && currencyIdB)}>
            <InfinityStableAddLiquidityProvider poolKey={poolKey as PoolKey} />
          </SkeletonV2>
        </FlexGap>
      </Container>
    </AddLiquidityV2FormProvider>
  )
}

const Page = dynamic(() => Promise.resolve(AddInfinityStableLiquidityPage), {
  ssr: false,
}) as NextPageWithLayout

Page.chains = CHAIN_IDS

export default Page
