import { Protocol, fetchAllUniversalFarms, fetchAllUniversalFarmsMap, getFarmConfigKey } from '@pancakeswap/farms'
import {
  BinPoolManagerAbi,
  CLPoolManagerAbi,
  DYNAMIC_FEE_FLAG,
  PoolKey,
  decodeBinPoolParameters,
  decodeCLPoolParameters,
} from '@pancakeswap/infinity-sdk'
import { infinityStableHookABI } from '@pancakeswap/infinity-stable-sdk'
import { Native } from '@pancakeswap/sdk'
import { Currency, Price, Token } from '@pancakeswap/swap-sdk-core'
import set from 'lodash/set'
import { chainIdToExplorerInfoChainName, explorerApiClient } from 'state/info/api/client'
import { getPoolManagerAddress } from 'utils/addressHelpers'
import { publicClient } from 'utils/viem'
import { Address, Hex, erc20Abi, isAddressEqual, zeroAddress } from 'viem'
import {
  InfinityBinPoolInfo,
  InfinityCLPoolInfo,
  InfinityStablePoolInfo,
  PoolInfo,
  StablePoolInfo,
  V2PoolInfo,
} from '../type'
import { parseFarmPools } from '../utils'
import { ExtendPoolsQuery } from './atom'

/** @TODO: patch isDynamic for Infinity pools */
export const fetchExplorerPoolsList = async (query: Required<ExtendPoolsQuery>, signal?: AbortSignal) => {
  const resp = await explorerApiClient.GET('/cached/pools/list', {
    signal,
    params: {
      query: {
        chains: query.chains.map((chain) => chainIdToExplorerInfoChainName[chain]),
        protocols: query.protocols.filter((p) => p !== Protocol.InfinitySTABLE) as Array<
          'v2' | 'v3' | 'stable' | 'infinityBin' | 'infinityCl'
        >,
        orderBy: query.orderBy,
        pools: query.pools,
        tokens: query.tokens,
        before: query.before,
        after: query.after,
      },
    },
  })

  if (!resp.data) {
    return {
      pools: [],
      endCursor: '',
      startCursor: '',
      hasNextPage: false,
      hasPrevPage: false,
    }
  }

  const { rows, endCursor, startCursor, hasNextPage, hasPrevPage } = resp.data
  const pools = await parseFarmPools(rows)

  return {
    pools,
    endCursor,
    startCursor,
    hasNextPage,
    hasPrevPage,
  }
}

const composeFarmConfig = async (farm: PoolInfo) => {
  if (farm.protocol !== 'stable' && farm.protocol !== 'v2') return farm

  const farmConfig = await fetchAllUniversalFarmsMap()
  if (!farm.lpAddress) {
    return farm
  }
  const localFarm = farmConfig[getFarmConfigKey({ lpAddress: farm.lpAddress, chainId: farm.chainId })] as
    | V2PoolInfo
    | StablePoolInfo
    | undefined

  if (!localFarm) {
    return farm
  }

  set(farm, 'bCakeWrapperAddress', localFarm.bCakeWrapperAddress)

  return farm
}

export const fetchExplorerPoolInfo = async <TPoolType extends PoolInfo>(
  poolAddress: string,
  chainId: number,
  signal?: AbortSignal,
): Promise<TPoolType | null> => {
  const chainName = chainIdToExplorerInfoChainName[chainId]
  const resp = await explorerApiClient.GET('/cached/pools/{chainName}/{id}', {
    signal,
    params: {
      path: {
        chainName,
        id: poolAddress,
      },
    },
  })

  if (!resp.data) {
    return null
  }
  try {
    // @ts-ignore
    resp.data.chainId = chainId
    const farmConfig = await fetchAllUniversalFarms()
    const isFarming = farmConfig.some((farm) => farm.lpAddress?.toLowerCase() === poolAddress.toLowerCase())
    const farm = await parseFarmPools([resp.data], { isFarming })
    const data = await composeFarmConfig(farm[0])

    return data as TPoolType
  } catch (e) {
    console.error(e)
    return null
  }
}

export const queryInfinityPoolInfoOnChain = async (
  poolId: string,
  chainId: number,
): Promise<InfinityCLPoolInfo | InfinityBinPoolInfo | null> => {
  const client = publicClient({ chainId })
  const clPoolManagerAddress = getPoolManagerAddress('CL', chainId)
  const binPoolManagerAddress = getPoolManagerAddress('Bin', chainId)

  if (!client || !clPoolManagerAddress || !binPoolManagerAddress) {
    return null
  }
  const poolIdCalls = [
    {
      abi: CLPoolManagerAbi,
      address: clPoolManagerAddress,
      functionName: 'poolIdToPoolKey',
      args: [poolId],
    } as const,
    {
      abi: BinPoolManagerAbi,
      address: binPoolManagerAddress,
      functionName: 'poolIdToPoolKey',
      args: [poolId],
    } as const,
  ]

  const slot0Calls = [
    {
      abi: CLPoolManagerAbi,
      address: clPoolManagerAddress,
      functionName: 'getSlot0',
      args: [poolId],
    },
    {
      abi: BinPoolManagerAbi,
      address: binPoolManagerAddress,
      functionName: 'getSlot0',
      args: [poolId],
    },
  ]

  const [clPoolKey_, binPoolKey_, clSlot0_, binSlot0_] = await client.multicall({
    allowFailure: false,
    contracts: [...poolIdCalls, ...slot0Calls],
  })

  const clPoolManager = clPoolKey_[3]

  if (!isAddressEqual(clPoolManager, zeroAddress)) {
    const clPoolKey: PoolKey = {
      currency0: clPoolKey_[0],
      currency1: clPoolKey_[1],
      hooks: clPoolKey_[2],
      poolManager: clPoolKey_[3],
      fee: clPoolKey_[4],
      parameters: decodeCLPoolParameters(clPoolKey_[5]),
    }
    return {
      chainId,
      lpAddress: poolId as Hex,
      poolId: poolId as Hex,
      protocol: Protocol.InfinityCLAMM,
      feeTier: clSlot0_[2],
      feeTierBase: 1e6,
      token0: isAddressEqual(clPoolKey.currency0, zeroAddress)
        ? Native.onChain(chainId)
        : new Token(chainId, clPoolKey.currency0, 18, ''),
      token1: new Token(chainId, clPoolKey.currency1, 18, ''),
      // @todo: @Chef-Jerry check if it's farming
      isFarming: false,
      dynamic: clPoolKey.fee === DYNAMIC_FEE_FLAG,
    } satisfies InfinityCLPoolInfo
  }

  const binPoolManager = binPoolKey_[3]
  if (!isAddressEqual(binPoolManager, zeroAddress)) {
    const binPoolKey: PoolKey = {
      currency0: binPoolKey_[0],
      currency1: binPoolKey_[1],
      hooks: binPoolKey_[2],
      poolManager: binPoolKey_[3],
      fee: binPoolKey_[4],
      parameters: decodeBinPoolParameters(binPoolKey_[5]),
    }
    return {
      chainId,
      lpAddress: poolId as Hex,
      poolId: poolId as Hex,
      protocol: Protocol.InfinityBIN,
      feeTier: binSlot0_[2],
      feeTierBase: 1e6,
      token0: isAddressEqual(binPoolKey.currency0, zeroAddress)
        ? Native.onChain(chainId)
        : new Token(chainId, binPoolKey.currency0, 18, ''),
      token1: new Token(chainId, binPoolKey.currency1, 18, ''),
      // @todo: @Chef-Jerry check if it's farming
      isFarming: false,
      dynamic: binPoolKey.fee === DYNAMIC_FEE_FLAG,
      feeAmount: binPoolKey.fee,
    } satisfies InfinityBinPoolInfo
  }

  return null
}

export const fetchStableInfinityPoolInfo = async (
  hookAddress: string,
  chainId: number,
): Promise<InfinityStablePoolInfo | null> => {
  const client = publicClient({ chainId })

  if (!client) {
    return null
  }

  try {
    // Fetch token addresses, fee, amplifier, and balances using multicall
    const [token0Address, token1Address, fee, amplifier, balance0, balance1] = await client.multicall({
      allowFailure: false,
      contracts: [
        {
          address: hookAddress as Address,
          abi: infinityStableHookABI,
          functionName: 'coins' as const,
          args: [0n] as const,
        },
        {
          address: hookAddress as Address,
          abi: infinityStableHookABI,
          functionName: 'coins' as const,
          args: [1n] as const,
        },
        {
          address: hookAddress as Address,
          abi: infinityStableHookABI,
          functionName: 'fee' as const,
          args: [] as const,
        },
        {
          address: hookAddress as Address,
          abi: infinityStableHookABI,
          functionName: 'A' as const,
          args: [] as const,
        },
        {
          address: hookAddress as Address,
          abi: infinityStableHookABI,
          functionName: 'balances' as const,
          args: [0n] as const,
        },
        {
          address: hookAddress as Address,
          abi: infinityStableHookABI,
          functionName: 'balances' as const,
          args: [1n] as const,
        },
      ],
    })

    // Fetch token decimals
    const isToken0Native = isAddressEqual(token0Address as Address, zeroAddress)

    let decimals0: number
    let decimals1: number

    if (isToken0Native) {
      // Native token always has 18 decimals
      decimals0 = 18
      const [token1Decimals] = await client.multicall({
        allowFailure: false,
        contracts: [
          {
            address: token1Address as Address,
            abi: erc20Abi,
            functionName: 'decimals',
          },
        ],
      })
      decimals1 = token1Decimals as number
    } else {
      // Fetch decimals for both ERC20 tokens
      const [token0Decimals, token1Decimals] = await client.multicall({
        allowFailure: false,
        contracts: [
          {
            address: token0Address as Address,
            abi: erc20Abi,
            functionName: 'decimals',
          },
          {
            address: token1Address as Address,
            abi: erc20Abi,
            functionName: 'decimals',
          },
        ],
      })
      decimals0 = token0Decimals as number
      decimals1 = token1Decimals as number
    }

    // Create token instances with correct decimals
    const token0 = isToken0Native
      ? Native.onChain(chainId)
      : new Token(chainId, token0Address as Address, decimals0, '')
    const token1 = new Token(chainId, token1Address as Address, decimals1, '')

    // Calculate token prices using get_p
    let token0Price: Price<Currency, Currency> | undefined
    let token1Price: Price<Currency, Currency> | undefined

    try {
      // Call get_p(0) to get state price from hook (1e18 precision)
      const [p] = await client.multicall({
        allowFailure: false,
        contracts: [
          {
            address: hookAddress as Address,
            abi: infinityStableHookABI,
            functionName: 'get_p',
            args: [0n],
          },
        ],
      })

      // Price construction from get_p result
      // p is the state price scaled by 1e18
      const P = p as bigint
      const S = 10n ** 18n
      const u0 = 10n ** BigInt(decimals0)
      const u1 = 10n ** BigInt(decimals1)

      // token1Price (token1 in terms of token0)
      token1Price = new Price(token1, token0, (S * u1).toString(), (P * u0).toString())

      // token0Price (token0 in terms of token1) - inverse
      token0Price = new Price(token0, token1, (P * u0).toString(), (S * u1).toString())
    } catch (priceError) {
      console.warn('Error calculating token prices:', priceError)
      // Prices remain undefined if calculation fails
    }

    return {
      chainId,
      lpAddress: hookAddress as Hex,
      poolId: hookAddress as Hex,
      protocol: Protocol.InfinitySTABLE,
      token0,
      token1,
      feeTier: Number(fee),
      feeTierBase: 1e6,
      // BasePoolInfo defaults
      isFarming: false,
      liquidity: undefined,
      tvlToken0: undefined,
      tvlToken1: undefined,
      tvlUsd: undefined,
      tvlUsd24h: undefined,
      vol24hUsd: undefined,
      vol48hUsd: undefined,
      vol7dUsd: undefined,
      fee24hUsd: undefined,
      lpFee24hUsd: undefined,
      lpApr: undefined,
      token0Price: token0Price?.toFixed(6) as `${number}` | undefined,
      token1Price: token1Price?.toFixed(6) as `${number}` | undefined,
      totalFeeUSD: undefined,
      isActiveFarm: undefined,
      isDynamicFee: undefined,
      farm: undefined,
    } satisfies InfinityStablePoolInfo
  } catch (error) {
    console.warn('Error fetching stable infinity pool info:', error)
    return null
  }
}
