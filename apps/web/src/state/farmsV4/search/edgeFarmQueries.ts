import { ChainId, chainNamesInKebabCase } from '@pancakeswap/chains'
import {
  FarmV4SupportedChainId,
  fetchAllUniversalFarms,
  Protocol,
  supportedChainIdV4,
  UniversalFarmConfig,
} from '@pancakeswap/farms'
import { getCurrencyAddress, Pair } from '@pancakeswap/sdk'
import { InfinityRouter } from '@pancakeswap/smart-router'
import {
  InfinityStableHookFactory,
  isInfinityStableSupported,
  infinityStableHookABI,
} from '@pancakeswap/infinity-stable-sdk'

import { SORT_ORDER } from '@pancakeswap/uikit'
import uniqBy from '@pancakeswap/utils/uniqBy'
import { computePoolAddress, DEPLOYER_ADDRESSES } from '@pancakeswap/v3-sdk'
import { edgeQueries } from 'quoter/utils/edgePoolQueries'
import { getEdgeChainName } from 'quoter/utils/edgeQueries.util'
import { explorerApiClient } from 'state/info/api/client'
import { Address } from 'viem/accounts'
import { erc20Abi } from 'viem'
import chunk from '@pancakeswap/utils/chunk'
import { publicClient } from 'utils/viem'
import { FarmInfo, normalizeAddress, safeGetAddress } from './farm.util'

const DEFAULT_PROTOCOLS: Protocol[] = Object.values(Protocol)
export interface FarmQuery {
  keywords?: string
  chains: FarmV4SupportedChainId[]
  protocols: Protocol[]
  sortBy: string
  sortOrder?: SORT_ORDER
  activeChainId?: ChainId
  symbols?: string[]
  tokens?: string[]
  page?: number
  abort?: boolean
}

function getPoolId(farm: UniversalFarmConfig) {
  if (farm.protocol === 'v3') {
    const deployerAddress = DEPLOYER_ADDRESSES[farm.chainId]
    const id = computePoolAddress({
      deployerAddress: deployerAddress as Address,
      tokenA: farm.token0.wrapped,
      tokenB: farm.token1.wrapped,
      fee: farm.feeAmount,
    })
    return id
  }
  if (farm.protocol === 'v2') {
    const id = Pair.getAddress(farm.token0.wrapped, farm.token1.wrapped)
    return id
  }
  if (farm.protocol === 'stable') {
    return farm.stableSwapAddress
  }
  if (farm.protocol === 'infinityCl' || farm.protocol === 'infinityBin' || farm.protocol === 'infinityStable') {
    return farm.poolId
  }
  throw new Error(`Unsupported protocol: ${farm.protocol}`)
}

export type ChainNameKebab = (typeof chainNamesInKebabCase)[keyof typeof chainNamesInKebabCase]

async function fetchExplorerFarmPools(query: FarmQuery) {
  const { protocols, chains } = query
  const chainIds = chains.length > 0 ? chains : supportedChainIdV4
  const chainNames = chainIds.map((chainId) => getEdgeChainName(chainId))
  const resp = await explorerApiClient.GET('/cached/pools/farming', {
    params: {
      query: {
        protocols: (protocols.length > 0 ? protocols : DEFAULT_PROTOCOLS).filter(
          (p) => p !== Protocol.InfinitySTABLE,
        ) as Array<'v2' | 'v3' | 'stable' | 'infinityBin' | 'infinityCl'>,
        chains: chainNames,
      },
    },
    headers: {
      EXPLORER_API_KEY: process.env.EXPLORER_API_KEY,
    },
  })

  return (resp.data || []) as InfinityRouter.RemotePoolBase[]
}

async function fetchInfinityStablePools(query: FarmQuery): Promise<InfinityRouter.RemotePoolBase[]> {
  const { protocols: _protocols, chains } = query
  const protocols = _protocols.length > 0 ? _protocols : DEFAULT_PROTOCOLS

  // Check if infinityStable protocol is requested
  if (!protocols.includes('infinityStable' as Protocol)) {
    return []
  }

  const chainIds = chains.length > 0 ? chains : supportedChainIdV4
  // Filter to only supported chains (isInfinityStableSupported only supports BSC and BSC_TESTNET)
  const supportedChains: ChainId[] = []
  for (const chainId of chainIds) {
    if (chainId === ChainId.BSC || chainId === ChainId.BSC_TESTNET) {
      if (isInfinityStableSupported(chainId)) {
        supportedChains.push(chainId)
      }
    }
  }

  if (supportedChains.length === 0) {
    return []
  }

  const hookFactory = InfinityStableHookFactory.getInstance()
  const allPools: InfinityRouter.RemotePoolBase[] = []

  // Process each chain in parallel
  await Promise.all(
    supportedChains.map(async (chainId) => {
      try {
        const client = publicClient({ chainId })
        if (!client) {
          console.warn(`No public client available for chainId: ${chainId}`)
          return
        }

        // Get pool addresses from hook factory
        const poolAddresses = await hookFactory.getPools(client, chainId)

        if (poolAddresses.length === 0) {
          return
        }

        // Batch fetch pool data: coins(0), coins(1), fee() for each pool
        const poolDataCalls = poolAddresses.flatMap((address) => [
          {
            address,
            abi: infinityStableHookABI,
            functionName: 'coins' as const,
            args: [0n] as const,
          },
          {
            address,
            abi: infinityStableHookABI,
            functionName: 'coins' as const,
            args: [1n] as const,
          },
          {
            address,
            abi: infinityStableHookABI,
            functionName: 'fee' as const,
            args: [] as const,
          },
        ])

        const poolDataResults = await client.multicall({
          contracts: poolDataCalls,
          allowFailure: true,
        })

        // Extract token addresses and fees
        const tokenAddresses = new Set<Address>()
        const poolInfo: Array<{
          address: Address
          token0Address: Address | null
          token1Address: Address | null
          fee: bigint | null
        }> = []

        for (let i = 0; i < poolAddresses.length; i++) {
          const baseIndex = i * 3
          const token0Result = poolDataResults[baseIndex]
          const token1Result = poolDataResults[baseIndex + 1]
          const feeResult = poolDataResults[baseIndex + 2]

          if (
            token0Result?.status === 'success' &&
            token1Result?.status === 'success' &&
            feeResult?.status === 'success'
          ) {
            const token0Address = token0Result.result as Address
            const token1Address = token1Result.result as Address
            const fee = feeResult.result as bigint

            tokenAddresses.add(token0Address)
            tokenAddresses.add(token1Address)

            poolInfo.push({
              address: poolAddresses[i],
              token0Address,
              token1Address,
              fee,
            })
          }
        }

        if (poolInfo.length === 0) {
          return
        }

        // Batch fetch token info: decimals and symbol for each unique token
        const tokenInfoCalls = Array.from(tokenAddresses).flatMap((address) => [
          {
            address,
            abi: erc20Abi,
            functionName: 'decimals' as const,
            args: [] as const,
          },
          {
            address,
            abi: erc20Abi,
            functionName: 'symbol' as const,
            args: [] as const,
          },
        ])

        const tokenInfoResults = await client.multicall({
          contracts: tokenInfoCalls,
          allowFailure: true,
        })

        // Build token info map
        const tokenInfoMap = new Map<Address, { decimals: number; symbol: string }>()
        const uniqueTokenAddresses = Array.from(tokenAddresses)
        for (let i = 0; i < uniqueTokenAddresses.length; i++) {
          const baseIndex = i * 2
          const decimalsResult = tokenInfoResults[baseIndex]
          const symbolResult = tokenInfoResults[baseIndex + 1]

          if (decimalsResult?.status === 'success' && symbolResult?.status === 'success') {
            tokenInfoMap.set(uniqueTokenAddresses[i], {
              decimals: Number(decimalsResult.result),
              symbol: symbolResult.result as string,
            })
          }
        }

        // Convert to RemotePoolInfinityStable format
        for (const info of poolInfo) {
          if (!info.token0Address || !info.token1Address || !info.fee) {
            continue
          }

          const token0Info = tokenInfoMap.get(info.token0Address)
          const token1Info = tokenInfoMap.get(info.token1Address)

          if (!token0Info || !token1Info) {
            continue
          }

          // Sort tokens by address (lower address = token0)
          const [token0Address, token1Address] =
            info.token0Address.toLowerCase() < info.token1Address.toLowerCase()
              ? [info.token0Address, info.token1Address]
              : [info.token1Address, info.token0Address]

          const [token0InfoSorted, token1InfoSorted] =
            info.token0Address.toLowerCase() < info.token1Address.toLowerCase()
              ? [token0Info, token1Info]
              : [token1Info, token0Info]

          const pool = {
            id: info.address,
            chainId,
            protocol: 'infinityStable' as const,
            token0: {
              id: token0Address,
              decimals: token0InfoSorted.decimals,
              symbol: token0InfoSorted.symbol,
            },
            token1: {
              id: token1Address,
              decimals: token1InfoSorted.decimals,
              symbol: token1InfoSorted.symbol,
            },
            feeTier: Number(info.fee),
            tvlUSD: '0',
            volumeUSD24h: '0',
            apr24h: '0',
          }

          allPools.push(pool)
        }
      } catch (error) {
        console.warn(`Error fetching InfinityStable pools for chainId ${chainId}:`, error)
      }
    }),
  )

  return allPools
}

function toRemotePool(farm: UniversalFarmConfig) {
  const { token0, token1 } = farm
  const poolBase: InfinityRouter.RemotePoolBase = {
    id: getPoolId(farm),
    chainId: farm.chainId,
    tvlUSD: '0',
    apr24h: '0',
    volumeUSD24h: '0',
    protocol: farm.protocol,
    token0: {
      id: getCurrencyAddress(token0),
      decimals: farm.token0.decimals,
      symbol: farm.token0.symbol,
    },
    token1: {
      id: getCurrencyAddress(token1),
      decimals: farm.token1.decimals,
      symbol: farm.token1.symbol,
    },
    // @ts-ignore
    feeTier: farm.feeAmount,
  }
  if (farm.protocol === 'v2') {
    return poolBase as InfinityRouter.RemotePoolV2
  }
  if (farm.protocol === 'v3') {
    return {
      ...poolBase,
      feeTier: farm.feeAmount,
    } as InfinityRouter.RemotePoolV3
  }

  return poolBase
}

async function mergePromiseList<T>(promises: Promise<T[]>[]): Promise<T[]> {
  const results = await Promise.allSettled(promises)
  return results.flatMap((r) => {
    if (r.status === 'fulfilled') return r.value
    return []
  })
}

async function fetchFarms(query: FarmQuery, extend: boolean) {
  const { protocols: _protocols, tokens, symbols, chains, sortBy } = query
  const protocols = _protocols.length > 0 ? _protocols : DEFAULT_PROTOCOLS
  const chainIds = chains.length > 0 ? chains : supportedChainIdV4

  const promises: Promise<InfinityRouter.RemotePoolBase[]>[] = [
    fetchExplorerFarmPools(query),
    fetchAllExplorerPools(query),
  ]

  // Add InfinityStable pools if protocol is requested
  if (protocols.includes('infinityStable' as Protocol) || protocols.length === 0) {
    promises.push(fetchInfinityStablePools(query))
  }

  if (!extend) {
    return mergePromiseList(promises)
  }

  if (tokens && tokens.length > 0) {
    const byTokenAddress = fetchAllExplorerPoolsByAddress(query, true)
    const byPoolAddress = fetchAllExplorerPoolsByAddress(query, false)
    return mergePromiseList([...promises, byTokenAddress, byPoolAddress])
  }

  if (symbols && symbols.length > 0) {
    return fetchAllExplorerPoolsBySymbols(Array.from(chainIds), symbols, protocols, sortBy)
  }
  return mergePromiseList(promises)
}

async function queryFarms(query: FarmQuery, extend: boolean) {
  try {
    const [pools, universalFarms] = await Promise.all([fetchFarms(query, extend), fetchAllUniversalFarms()])

    const farmMaps = universalFarms.reduce((acc, farm) => {
      const id = getPoolId(farm)
      return {
        ...acc,
        [`${farm.chainId}:${id}`]: {
          pid: farm.pid,
          lpAddress: safeGetAddress(farm.lpAddress),
        },
      }
    }, {} as Record<Address, number | undefined>)
    const universalFarmPools = universalFarms.map((x) => toRemotePool(x))

    const all = (extend ? [...pools] : [...pools, ...universalFarmPools])
      .map(normalizeAddress)
      .filter((x) => x) as InfinityRouter.RemotePoolBase[]

    const allPools = uniqBy(all, (p) => `${p.chainId}:${p.id}`)
      .map((pool) => {
        const parsedPool = InfinityRouter.parseRemotePool(pool as InfinityRouter.RemotePool)
        if (!parsedPool) {
          return null
        }

        const farmInfo = farmMaps[`${pool.chainId}:${pool.id}`]
        const pid = farmInfo ? farmInfo.pid : undefined
        const lpAddress = farmInfo ? farmInfo.lpAddress : undefined
        return {
          pool: parsedPool,
          id: pool.id,
          chainId: pool.chainId,
          protocol: pool.protocol,
          tvlUSD: pool.tvlUSD || '0',
          vol24hUsd: pool.volumeUSD24h || '0',
          pid,
          apr24h: Number(pool.apr24h || 0),
          isDynamicFee: pool.isDynamicFee,
          feeTier: pool.feeTier,
          lpAddress: lpAddress || pool.id,
        } as FarmInfo
      })
      .filter((x) => x) as FarmInfo[]
    return allPools
  } catch (ex) {
    console.warn('Error fetching farms:', ex)
    return []
  }
}

function getOrder(sortBy?: FarmQuery['sortBy']): 'tvlUSD' | 'volumeUSD24h' {
  if (sortBy === 'tvlUsd') {
    return 'tvlUSD'
  }
  if (sortBy === 'vol24hUsd') {
    return 'volumeUSD24h'
  }
  return 'volumeUSD24h'
}

async function fetchAllExplorerPools(query: FarmQuery) {
  const { protocols, chains, sortBy } = query
  const chainIds = chains.length > 0 ? chains : supportedChainIdV4
  const poolQuery = {
    baseUrl: `${process.env.NEXT_PUBLIC_EXPLORE_API_ENDPOINT}/cached/pools/list`,
    protocols: (protocols.length > 0 ? protocols : DEFAULT_PROTOCOLS) as Array<
      'v2' | 'v3' | 'stable' | 'infinityBin' | 'infinityCl' | 'infinityStable'
    >,
    chains: chainIds.map((chain) => getEdgeChainName(chain as ChainId)),
    maxPages: 2,
    orderBy: getOrder(sortBy),
  }
  const pools = await edgeQueries.fetchAllPools(poolQuery)
  return pools.map(normalizeAddress).filter((x) => x) as InfinityRouter.RemotePoolBase[]
}

async function fetchAllExplorerPoolsByAddress(query: FarmQuery, isPool: boolean = false) {
  const { protocols, chains, tokens, sortBy } = query
  const chainIds = chains.length > 0 ? chains : supportedChainIdV4
  const protocolList = protocols.length > 0 ? protocols : DEFAULT_PROTOCOLS

  if (!protocolList.length) return []
  const baseUrl = `${process.env.NEXT_PUBLIC_EXPLORE_API_ENDPOINT}/cached/pools/list`
  const chainNames = chainIds.map((chain) => getEdgeChainName(chain as ChainId))

  if (!tokens || !tokens.length) return []

  const chunks = chunk(tokens, 20)
  const allPools = await mergePromiseList(
    chunks.map((addrChunk) => {
      return edgeQueries.fetchAllPools({
        baseUrl,
        protocols: protocolList as Array<'v2' | 'v3' | 'stable' | 'infinityBin' | 'infinityCl' | 'infinityStable'>,
        chains: chainNames,
        pools: isPool ? addrChunk : undefined,
        tokens: !isPool ? addrChunk : undefined,
        maxPages: 1,
        orderBy: getOrder(sortBy),
      })
    }),
  )
  return allPools
    .flat()
    .map(normalizeAddress)
    .filter((x) => x) as InfinityRouter.RemotePoolBase[]
}

async function fetchAllExplorerPoolsBySymbols(
  chains: FarmV4SupportedChainId[],
  symbols: string[],
  protocols: Protocol[],
  sortBy?: FarmQuery['sortBy'],
) {
  if (!protocols.length) return []
  if (!symbols.length) return []

  const baseUrl = `${process.env.NEXT_PUBLIC_EXPLORE_API_ENDPOINT}/cached/pools/list`
  const chainNames = chains.map((chain) => getEdgeChainName(chain as ChainId))

  const chunks = chunk(symbols, 20)
  const allPools = await mergePromiseList(
    chunks.map((symbolChunk) => {
      return edgeQueries.fetchAllPools({
        baseUrl,
        protocols,
        chains: chainNames,
        symbols: symbolChunk,
        maxPages: 3,
        orderBy: getOrder(sortBy),
      })
    }),
  )

  return allPools
    .flat()
    .map(normalizeAddress)
    .filter((x) => x) as InfinityRouter.RemotePoolBase[]
}

export default {
  queryFarms,
}
