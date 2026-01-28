import { useQuery } from '@tanstack/react-query'
import { ChainId } from '@pancakeswap/chains'
import {
  InfinityStableHookFactory,
  infinityStableHookABI,
  isInfinityStableSupported,
} from '@pancakeswap/infinity-stable-sdk'
import { Native } from '@pancakeswap/sdk'
import { Token } from '@pancakeswap/swap-sdk-core'
import { QUERY_SETTINGS_IMMUTABLE } from 'config/constants'
import { useActiveChainId } from 'hooks/useActiveChainId'
import { usePublicClient } from 'wagmi'
import { Address, erc20Abi, isAddressEqual, zeroAddress } from 'viem'

export function useStableInfinitySupportedTokens(chainId?: ChainId, token?: Token) {
  const { chainId: activeChainId } = useActiveChainId()
  const finalChainId = chainId ?? activeChainId
  const publicClient = usePublicClient({ chainId: finalChainId })

  return useQuery({
    queryKey: ['stable-infinity-supported-tokens', finalChainId, token?.address],
    queryFn: async () => {
      if (!finalChainId || !publicClient) {
        return token ? [] : { baseTokens: [], quoteTokens: [] }
      }

      if (!isInfinityStableSupported(finalChainId as unknown as ChainId)) {
        return token ? [] : { baseTokens: [], quoteTokens: [] }
      }

      const hookFactory = InfinityStableHookFactory.getInstance()
      const hookAddresses = await hookFactory.getPools(publicClient, finalChainId as unknown as ChainId)

      if (!hookAddresses?.length) {
        return token ? [] : { baseTokens: [], quoteTokens: [] }
      }

      // Fetch coin addresses for each hook pool (coin0 and coin1)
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

      const tokenMap = new Map<Address, Token>()
      const matchingTokenAddresses = new Set<Address>()

      // Build a list of all unique token addresses and track pairs containing the base token
      for (let i = 0; i < hookAddresses.length; i++) {
        const coin0 = coinResults[i * 2]
        const coin1 = coinResults[i * 2 + 1]

        if (coin0?.status === 'success' && coin1?.status === 'success') {
          const addr0 = coin0.result as Address
          const addr1 = coin1.result as Address

          // If filtering by token, only add the OTHER token in pairs that contain the base token
          if (token) {
            const tokenAddr = token.address as Address
            if (isAddressEqual(addr0, tokenAddr)) {
              matchingTokenAddresses.add(addr1)
            } else if (isAddressEqual(addr1, tokenAddr)) {
              matchingTokenAddresses.add(addr0)
            }
          }
        }
      }

      // If filtering by token, collect and return only matching tokens
      if (token) {
        // Set wrapped native in token map
        tokenMap.set(zeroAddress, Native.onChain(finalChainId).wrapped as unknown as Token)

        const nonNativeAddresses = Array.from(matchingTokenAddresses).filter(
          (addr) => !isAddressEqual(addr, zeroAddress),
        )

        if (nonNativeAddresses.length) {
          const metaResults = await publicClient.multicall({
            allowFailure: true,
            contracts: nonNativeAddresses.flatMap((address) => [
              { address, abi: erc20Abi, functionName: 'decimals' as const },
              { address, abi: erc20Abi, functionName: 'symbol' as const },
              { address, abi: erc20Abi, functionName: 'name' as const },
            ]),
          })

          for (let i = 0; i < nonNativeAddresses.length; i++) {
            const address = nonNativeAddresses[i]!
            const decimalsRes = metaResults[i * 3]
            const symbolRes = metaResults[i * 3 + 1]
            const nameRes = metaResults[i * 3 + 2]

            const decimals =
              decimalsRes?.status === 'success' && typeof decimalsRes.result === 'number' ? decimalsRes.result : 18
            const symbol =
              symbolRes?.status === 'success' && typeof symbolRes.result === 'string' ? symbolRes.result : ''
            const name = nameRes?.status === 'success' && typeof nameRes.result === 'string' ? nameRes.result : ''

            tokenMap.set(address, new Token(finalChainId, address, decimals, symbol, name))
          }
        }

        return Array.from(matchingTokenAddresses)
          .map((addr) => tokenMap.get(addr))
          .filter((t): t is Token => Boolean(t))
      }

      // If no token filter, return all tokens separated into base and quote
      const baseAddresses = new Set<Address>()
      const quoteAddresses = new Set<Address>()

      for (let i = 0; i < hookAddresses.length; i++) {
        const coin0 = coinResults[i * 2]
        const coin1 = coinResults[i * 2 + 1]
        if (coin0?.status === 'success' && coin0.result) baseAddresses.add(coin0.result as Address)
        if (coin1?.status === 'success' && coin1.result) quoteAddresses.add(coin1.result as Address)
      }

      const allTokenAddresses = Array.from(new Set([...baseAddresses, ...quoteAddresses])).filter(
        (addr) => !isAddressEqual(addr, zeroAddress),
      )

      // Resolve tokens (native is represented as zeroAddress by the hook)
      tokenMap.set(zeroAddress, Native.onChain(finalChainId).wrapped as unknown as Token)

      if (allTokenAddresses.length) {
        const metaResults = await publicClient.multicall({
          allowFailure: true,
          contracts: allTokenAddresses.flatMap((address) => [
            { address, abi: erc20Abi, functionName: 'decimals' as const },
            { address, abi: erc20Abi, functionName: 'symbol' as const },
            { address, abi: erc20Abi, functionName: 'name' as const },
          ]),
        })

        for (let i = 0; i < allTokenAddresses.length; i++) {
          const address = allTokenAddresses[i]!
          const decimalsRes = metaResults[i * 3]
          const symbolRes = metaResults[i * 3 + 1]
          const nameRes = metaResults[i * 3 + 2]

          const decimals =
            decimalsRes?.status === 'success' && typeof decimalsRes.result === 'number' ? decimalsRes.result : 18
          const symbol = symbolRes?.status === 'success' && typeof symbolRes.result === 'string' ? symbolRes.result : ''
          const name = nameRes?.status === 'success' && typeof nameRes.result === 'string' ? nameRes.result : ''

          tokenMap.set(address, new Token(finalChainId, address, decimals, symbol, name))
        }
      }

      const toTokenList = (addresses: Set<Address>) =>
        Array.from(addresses)
          .map((addr) => tokenMap.get(addr))
          .filter((t): t is Token => Boolean(t))

      return {
        baseTokens: toTokenList(baseAddresses),
        quoteTokens: toTokenList(quoteAddresses),
      }
    },
    enabled: !!finalChainId && !!publicClient,
    ...QUERY_SETTINGS_IMMUTABLE,
  })
}
