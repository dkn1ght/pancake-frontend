import { INFINITY_STABLE_SUPPORTED_CHAINS, type InfinitySupportedChains } from '@pancakeswap/infinity-sdk'
import { infinityStableHookABI } from '@pancakeswap/infinity-stable-sdk'
import { useQuery } from '@tanstack/react-query'
import { type Address, type Hex } from 'viem'
import { useIsFarmSearchContext } from 'views/universalFarms/hooks/useFarmSearchContext'
import { usePublicClient } from 'wagmi'

export const useCurrenciesByHookAddress = (hookAddress: Hex | Address | undefined, chainId: number | undefined) => {
  const publicClient = usePublicClient({ chainId })
  const isFarmContext = useIsFarmSearchContext()
  return useQuery({
    queryKey: ['currenciesByHookAddress', chainId, hookAddress],
    queryFn: async () => {
      if (!publicClient || !hookAddress) return null

      const [currency0, currency1] = await Promise.all([
        publicClient.readContract({
          address: hookAddress as Address,
          abi: infinityStableHookABI,
          functionName: 'coins',
          args: [0n],
        }),
        publicClient.readContract({
          address: hookAddress as Address,
          abi: infinityStableHookABI,
          functionName: 'coins',
          args: [1n],
        }),
      ])

      return {
        currency0: currency0 as Address,
        currency1: currency1 as Address,
      }
    },
    enabled:
      !isFarmContext &&
      !!chainId &&
      !!hookAddress &&
      INFINITY_STABLE_SUPPORTED_CHAINS.includes(chainId as InfinitySupportedChains) &&
      !!publicClient,
  })
}
