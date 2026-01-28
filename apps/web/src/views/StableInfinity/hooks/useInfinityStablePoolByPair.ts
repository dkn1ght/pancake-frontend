import { ChainId } from '@pancakeswap/chains'
import {
  InfinityStableHookFactory,
  infinityStableHookABI,
  isInfinityStableSupported,
} from '@pancakeswap/infinity-stable-sdk'
import { Token } from '@pancakeswap/swap-sdk-core'
import { useQuery } from '@tanstack/react-query'
import { QUERY_SETTINGS_IMMUTABLE } from 'config/constants'
import { usePublicClient } from 'wagmi'
import { Address, isAddressEqual } from 'viem'
import { usdPriceBatcher } from 'utils/batcher'
import BigNumber from 'bignumber.js'
import { CHAIN_QUERY_NAME } from 'config/chains'

export function useInfinityStablePoolByPair(chainId?: ChainId, token0?: Token, token1?: Token) {
  const publicClient = usePublicClient({ chainId })

  return useQuery({
    queryKey: ['infinity-stable-pool-by-pair', chainId, token0?.address, token1?.address],
    queryFn: async () => {
      if (!chainId || !publicClient || !token0 || !token1) {
        return null
      }

      if (!isInfinityStableSupported(chainId)) {
        return null
      }

      const hookFactory = InfinityStableHookFactory.getInstance()
      const hookAddresses = await hookFactory.getPools(publicClient, chainId)

      if (!hookAddresses?.length) {
        return null
      }

      // Fetch coin addresses for each hook pool
      const coinResults = await publicClient.multicall({
        allowFailure: true,
        contracts: hookAddresses.flatMap((hookAddress) => [
          {
            address: hookAddress,
            abi: infinityStableHookABI,
            functionName: 'coins' as const,
            args: [0n] as const,
          },
          {
            address: hookAddress,
            abi: infinityStableHookABI,
            functionName: 'coins' as const,
            args: [1n] as const,
          },
        ]),
      })

      // Filter to pools matching the token pair
      const matchingPools: Address[] = []
      const token0Addr = token0.address as Address
      const token1Addr = token1.address as Address

      for (let i = 0; i < hookAddresses.length; i++) {
        const coin0 = coinResults[i * 2]
        const coin1 = coinResults[i * 2 + 1]

        if (coin0?.status === 'success' && coin1?.status === 'success') {
          const addr0 = coin0.result as Address
          const addr1 = coin1.result as Address

          const matches =
            (isAddressEqual(addr0, token0Addr) && isAddressEqual(addr1, token1Addr)) ||
            (isAddressEqual(addr0, token1Addr) && isAddressEqual(addr1, token0Addr))

          if (matches) {
            matchingPools.push(hookAddresses[i])
          }
        }
      }

      if (matchingPools.length === 0) {
        return null
      }

      // If only one pool, return it immediately (optimization: no TVL calculation needed)
      if (matchingPools.length === 1) {
        return matchingPools[0]
      }

      // Multiple pools: calculate TVL for each and return highest
      const balanceResults = await publicClient.multicall({
        allowFailure: true,
        contracts: matchingPools.flatMap((hookAddress) => [
          {
            address: hookAddress,
            abi: infinityStableHookABI,
            functionName: 'balances' as const,
            args: [0n] as const,
          },
          {
            address: hookAddress,
            abi: infinityStableHookABI,
            functionName: 'balances' as const,
            args: [1n] as const,
          },
        ]),
      })

      // Fetch USD prices for both tokens
      const [token0Price, token1Price] = await Promise.all([
        usdPriceBatcher.fetch({
          ...token0,
          chainName: CHAIN_QUERY_NAME[chainId],
        }),
        usdPriceBatcher.fetch({
          ...token1,
          chainName: CHAIN_QUERY_NAME[chainId],
        }),
      ])

      // Calculate TVL for each pool
      let highestTVL = new BigNumber(0)
      let bestPool: Address | null = null

      for (let i = 0; i < matchingPools.length; i++) {
        const balance0Result = balanceResults[i * 2]
        const balance1Result = balanceResults[i * 2 + 1]

        if (balance0Result?.status === 'success' && balance1Result?.status === 'success') {
          const balance0 = new BigNumber((balance0Result.result as bigint).toString()).div(
            new BigNumber(10).pow(token0.decimals),
          )
          const balance1 = new BigNumber((balance1Result.result as bigint).toString()).div(
            new BigNumber(10).pow(token1.decimals),
          )

          const tvl = balance0.times(token0Price).plus(balance1.times(token1Price))

          if (tvl.gt(highestTVL)) {
            highestTVL = tvl
            bestPool = matchingPools[i]
          }
        }
      }

      return bestPool
    },
    enabled: !!chainId && !!publicClient && !!token0 && !!token1,
    ...QUERY_SETTINGS_IMMUTABLE,
  })
}
