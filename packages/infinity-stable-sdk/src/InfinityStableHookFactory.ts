import { Address, PublicClient } from 'viem'
import { ChainId } from '@pancakeswap/chains'
import { infinityStableHookFactoryABI } from './abis/infinityStableHookFactoryABI'
import { HOOK_INFINITY_STABLE_HOOK_FACTORY_ADDRESS } from './constants'
import { isInfinityStableSupported } from './utils'

// Module-level cache for pools data
const poolsCache = new Map<string, { data: any[]; timestamp: number; poolCount: number }>()
// Promise cache to prevent concurrent calls for the same cache key
const pendingRequests = new Map<string, Promise<Address[]>>()

/**
 * Hook Factory for Stable Swap
 * Manages fetching pools from the hook factory contract with caching
 */
export class InfinityStableHookFactory {
  private static instance: InfinityStableHookFactory | null = null

  private readonly CACHE_DURATION = 5 * 60 * 1000 // 5 minutes in milliseconds

  /**
   * Get the singleton instance
   */
  static getInstance(): InfinityStableHookFactory {
    if (!InfinityStableHookFactory.instance) {
      InfinityStableHookFactory.instance = new InfinityStableHookFactory()
    }
    return InfinityStableHookFactory.instance
  }

  /**
   * Get the hook factory address for a specific chain
   */
  static getHookFactoryAddress(chainId: ChainId): Address {
    if (!isInfinityStableSupported(chainId)) {
      throw new Error(`Unsupported chainId: ${chainId}`)
    }
    const address = HOOK_INFINITY_STABLE_HOOK_FACTORY_ADDRESS[chainId as ChainId.BSC | ChainId.BSC_TESTNET]
    if (!address) {
      throw new Error(`Unsupported chainId: ${chainId}`)
    }
    return address
  }

  /**
   * Get all pools from the hook factory contract
   * @param hookFactoryAddress The address of the hook factory contract
   * @param publicClient The viem public client for making contract calls
   * @returns Array of pool addresses
   */
  async getPools(publicClient: PublicClient, chainId: ChainId): Promise<Address[]> {
    if (!isInfinityStableSupported(chainId)) {
      throw new Error(`Unsupported chainId: ${chainId}`)
    }

    const hookFactoryAddress = InfinityStableHookFactory.getHookFactoryAddress(chainId)

    const cacheKey = hookFactoryAddress
    const now = Date.now()

    // Check if cache is valid
    const cachedData = poolsCache.get(cacheKey)
    if (cachedData && now - cachedData.timestamp < this.CACHE_DURATION) {
      // eslint-disable-next-line no-console
      console.log(
        'InfinityStableHookFactory: returning cached pools (cache age:',
        Math.round((now - cachedData.timestamp) / 1000),
        'seconds)',
      )
      return cachedData.data
    }

    // Check if there's already a pending request for this cache key
    const pendingRequest = pendingRequests.get(cacheKey)
    if (pendingRequest) {
      // eslint-disable-next-line no-console
      console.log('InfinityStableHookFactory: waiting for pending request')
      return pendingRequest
    }

    // Create a new request promise
    const requestPromise = InfinityStableHookFactory._fetchPoolsFromContract(
      publicClient,
      hookFactoryAddress,
      cacheKey,
      cachedData,
      now,
    )

    // Store the pending request
    pendingRequests.set(cacheKey, requestPromise)

    try {
      const result = await requestPromise
      return result
    } finally {
      // Remove the pending request when done
      pendingRequests.delete(cacheKey)
    }
  }

  static async _fetchPoolsFromContract(
    publicClient: PublicClient,
    hookFactoryAddress: Address,
    cacheKey: string,
    cachedData: { data: any[]; timestamp: number; poolCount: number } | undefined,
    now: number,
  ): Promise<Address[]> {
    // eslint-disable-next-line no-console
    console.log('InfinityStableHookFactory: cache miss, calling getPools from contract')

    try {
      let poolCount = 0
      try {
        const poolCountResult = await publicClient.readContract({
          address: hookFactoryAddress,
          abi: infinityStableHookFactoryABI,
          functionName: 'pool_count',
        })

        poolCount = Number(poolCountResult?.toString())
      } catch (error) {
        throw new Error(`pool_count() call failed: ${error}`)
      }

      // If we have cached data and pool count hasn't changed, return cached data
      if (cachedData && cachedData.poolCount === poolCount) {
        // Update timestamp to extend cache validity
        const updatedCache = { ...cachedData, timestamp: now }
        poolsCache.set(cacheKey, updatedCache)
        return updatedCache.data
      }
      if (poolCount === 0) {
        // Cache empty result
        const emptyCache = { data: [], timestamp: now, poolCount }
        poolsCache.set(cacheKey, emptyCache)
        return []
      }

      // TODO: optimize this to use a single call
      const pools: Address[] = []
      for (let i = 0; i < poolCount; i++) {
        // eslint-disable-next-line no-await-in-loop
        const pool = await publicClient.readContract({
          address: hookFactoryAddress,
          abi: infinityStableHookFactoryABI,
          functionName: 'pool_list',
          args: [BigInt(i)],
        })
        pools.push(pool as Address)
      }

      // Cache the result with pool count
      const newCache = { data: pools, timestamp: now, poolCount }
      poolsCache.set(cacheKey, newCache)
      return pools
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('InfinityStableHookFactory Error: getPools() call failed', error)
      return []
    }
  }
}
