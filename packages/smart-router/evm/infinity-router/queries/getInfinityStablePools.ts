import { Currency, CurrencyAmount, Native } from '@pancakeswap/sdk'
import {
  decodeHooksRegistration,
  getPoolId,
  INFI_CL_POOL_MANAGER_ADDRESSES,
  isInfinitySupported,
} from '@pancakeswap/infinity-sdk'
import { InfinityStableHookFactory } from '@pancakeswap/infinity-stable-sdk'
import { Address } from 'viem'
import { GetInfinityCandidatePoolsParams } from '../types'
import { getPairCombinations } from '../../v3-router/functions'
import { createOnChainPoolFactory } from '../../v3-router/providers'
import { InfinityStablePool, PoolType } from '../../v3-router/types'
import { PoolMeta } from '../../v3-router/providers/poolProviders/internalTypes'
import { infinityStableHookABI } from './abi'

export async function getInfinityStableCandidatePools({
  currencyA,
  currencyB,
  clientProvider,
}: Omit<GetInfinityCandidatePoolsParams, 'gasLimit'>) {
  if (!currencyA || !currencyB) {
    throw new Error(`Invalid currencyA ${currencyA} or currencyB ${currencyB}`)
  }
  const native = Native.onChain(currencyA?.chainId)
  const wnative = native.wrapped
  const pairs = await getPairCombinations(currencyA, currencyB)
  const pairsWithNative = [...pairs]
  for (const pair of pairs) {
    const index = pair.findIndex((c) => c.wrapped.equals(wnative))
    if (index >= 0) {
      const pairWithNative = [...pair]
      pairWithNative[index] = native
      pairsWithNative.push(pairWithNative as [Currency, Currency])
    }
  }
  return getInfinityStablePools(pairsWithNative, clientProvider)
}

const getInfinityStablePools = createOnChainPoolFactory<InfinityStablePool, PoolMeta>({
  abi: infinityStableHookABI,
  getPossiblePoolMetas: async ([currencyA, currencyB], client) => {
    const { chainId } = currencyA
    if (!isInfinitySupported(chainId))
      throw new Error(`Failed to get stable infinity pools. Stable Infinity not supported on chain ${chainId}`)

    if (!client) {
      throw new Error(`No client provided for getInfinitySSPools on chain ${chainId}`)
    }

    // Get hook addresses from HookFactory contract
    const mockHookFactoryAddress = '0x515Fa220d115f69EDEb5f7544705C3f4437A7a84' as Address
    const hookFactory = InfinityStableHookFactory.getInstance()

    const ssHookAddresses: Address[] = await hookFactory.getPools(mockHookFactoryAddress, client)

    const ssHookAddressesMetas = ssHookAddresses.map((hookAddress) => {
      return {
        currencyA,
        currencyB,
        id: hookAddress,
      }
    })

    return ssHookAddressesMetas
  },
  buildPoolInfoCalls: ({ id: address }) => [
    {
      address,
      functionName: 'balances',
      args: [0],
    },
    {
      address,
      functionName: 'balances',
      args: [1],
    },
    {
      address,
      functionName: 'fee',
      args: [],
    },
  ],
  buildPool: ({ currencyA, currencyB, id }, [balance0, balance1, fee]) => {
    if (!balance0 || !balance1 || !fee) {
      return null
    }

    const [currency0, currency1] = currencyA.wrapped.sortsBefore(currencyB.wrapped)
      ? [currencyA, currencyB]
      : [currencyB, currencyA]

    const DEFAULT_INFINITY_STABLE_POOL = 0

    const DEFAULT_TICK_SPACING = 1

    const poolManager =
      INFI_CL_POOL_MANAGER_ADDRESSES[currencyA.wrapped.chainId as keyof typeof INFI_CL_POOL_MANAGER_ADDRESSES]

    const hooksRegistrationBitmap = '0x0455'

    const hooksRegistration = decodeHooksRegistration(hooksRegistrationBitmap)

    const parameters = {
      tickSpacing: DEFAULT_TICK_SPACING,
      hooksRegistration,
    }

    const poolId = getPoolId({
      currency0: currency0.wrapped.address,
      currency1: currency1.wrapped.address,
      hooks: id,
      fee: DEFAULT_INFINITY_STABLE_POOL,
      poolManager,
      parameters,
    })

    return {
      id: poolId,
      type: PoolType.InfinityStable,
      currency0,
      currency1,
      // TODO: need to compatiable with stable fee and infinity fee
      // it's risky to treat stable fee as infinity fee
      fee: DEFAULT_INFINITY_STABLE_POOL,
      protocolFee: DEFAULT_INFINITY_STABLE_POOL,
      // using hook balances (Stable ABI) as reserve0 (V4 ABI)
      reserve0: CurrencyAmount.fromRawAmount(currency0, balance0.toString()),
      reserve1: CurrencyAmount.fromRawAmount(currency1, balance1.toString()),
      tickSpacing: DEFAULT_TICK_SPACING,
      poolManager,
      hooks: id,
      hooksRegistrationBitmap,
    }
  },
})
