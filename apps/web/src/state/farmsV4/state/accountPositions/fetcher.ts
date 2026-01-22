import {
  BCakeWrapperFarmConfig,
  Protocol,
  fetchAllUniversalFarms,
  fetchAllUniversalFarmsMap,
  getFarmConfigKey,
  UniversalFarmConfig,
} from '@pancakeswap/farms'
import { CurrencyAmount, ERC20Token, Pair, Percent, Price, Token, pancakePairV2ABI } from '@pancakeswap/sdk'
import { LegacyStableSwapPair } from '@pancakeswap/smart-router/legacy-router'
import { deserializeToken } from '@pancakeswap/token-lists'
import { getBalanceNumber } from '@pancakeswap/utils/formatBalance'
import BigNumber from 'bignumber.js'
import { infoStableSwapABI } from 'config/abi/infoStableSwap'
import { v2BCakeWrapperABI } from 'config/abi/v2BCakeWrapper'
import { infinityStableHookABI } from '@pancakeswap/infinity-stable-sdk'
import { BASES_TO_TRACK_LIQUIDITY_FOR, PINNED_PAIRS } from 'config/constants/exchange'
import memoize from 'lodash/memoize'
import uniqWith from 'lodash/uniqWith'
import { AppState } from 'state'
import { safeGetAddress } from 'utils'
import { publicClient } from 'utils/viem'
import { Address, erc20Abi, zeroAddress } from 'viem'
import { StablePoolInfo, V2PoolInfo } from '../type'
import { StableLPDetail, V2LPDetail } from './type'

const STABLE_POOL_FEE_DENOMINATOR = BigInt(1e6)

/**
 * Given two tokens return the liquidity token that represents its liquidity shares
 * @param tokenA one of the two tokens
 * @param tokenB the other token
 */
export function getV2LiquidityToken([tokenA, tokenB]: [ERC20Token, ERC20Token]): ERC20Token {
  return new ERC20Token(
    tokenA.chainId,
    Pair.getAddress(tokenA, tokenB),
    18,
    `${tokenA.symbol}-${tokenB.symbol} V2 LP`,
    'Pancake LPs',
  )
}

export const getAccountV2FarmingBCakeWrapperEarning = async (
  chainId: number,
  account: Address,
  bCakeWrapperConfig: BCakeWrapperFarmConfig[],
) => {
  const client = publicClient({ chainId })

  if (!account || !chainId || bCakeWrapperConfig.length === 0) return []

  const validConfig = bCakeWrapperConfig.filter((pool) => pool.bCakeWrapperAddress && pool.chainId === chainId)

  const earningCalls = validConfig.map((pool) => {
    return {
      abi: v2BCakeWrapperABI,
      address: pool.bCakeWrapperAddress,
      functionName: 'pendingReward',
      args: [account] as const,
    } as const
  })

  const earnings = await client
    .multicall({
      contracts: earningCalls,
      allowFailure: true,
    })
    .then((res) => res.map((item) => item.result ?? 0n))

  return earnings.map((earning) => {
    return new BigNumber(earning.toString()).toString()
  })
}

type ITokenPair = [ERC20Token, ERC20Token]
// for v2 pools, we cannot fetch all positions from one contract
// so we simple get the most used pairs for fetch LP position
export const getTrackedV2LpTokens = memoize(
  async (
    chainId: number,
    presetTokens: { [address: Address]: ERC20Token },
    userSavedPairs: AppState['user']['pairs'],
  ): Promise<[ERC20Token, ERC20Token][]> => {
    const pairTokens: ITokenPair[] = []
    const fetchFarmConfig = await fetchAllUniversalFarms()

    // from farms
    fetchFarmConfig
      .filter((farm) => farm.protocol === 'v2' && farm.bCakeWrapperAddress && farm.chainId === chainId)
      .forEach((farm) => {
        pairTokens.push(farm.token0.sortsBefore(farm.token1) ? [farm.token0, farm.token1] : [farm.token1, farm.token0])
      })
    // from pinned pairs
    if (PINNED_PAIRS[chainId]) {
      PINNED_PAIRS[chainId].forEach((tokens: ITokenPair) => {
        pairTokens.push(tokens)
      })
    }
    // from preset tokens and base tokens
    const baseTokens: Token[] = BASES_TO_TRACK_LIQUIDITY_FOR[chainId]
    Object.entries(presetTokens).forEach(([address, token]) => {
      baseTokens.forEach((baseToken) => {
        const baseAddress = safeGetAddress(baseToken.address)
        if (baseAddress && safeGetAddress(address) !== baseAddress && token.chainId === chainId) {
          pairTokens.push(baseToken.sortsBefore(token) ? [baseToken, token] : [token, baseToken])
        }
      })
    })
    // from user saved pairs
    if (userSavedPairs[chainId]) {
      Object.values(userSavedPairs[chainId]).forEach((pair) => {
        const token0 = deserializeToken(pair.token0)
        const token1 = deserializeToken(pair.token1)
        pairTokens.push(token0.sortsBefore(token1) ? [token0, token1] : [token1, token0])
      })
    }

    return uniqWith(
      pairTokens,
      (a: ITokenPair, b: ITokenPair) =>
        (a[0].equals(b[0]) && a[1].equals(b[1])) || (a[0].equals(b[1]) && a[1].equals(b[0])),
    )
  },
  (chainId, presetTokens, userSavedPairs) =>
    `${chainId}:${Object.keys(presetTokens).length}:${Object.values(userSavedPairs).length}`,
)

export const getBCakeWrapperAddress = async (
  lpAddress: Address,
  chainId: number,
  farmsMap: Record<string, UniversalFarmConfig>,
) => {
  const f = farmsMap[getFarmConfigKey({ lpAddress, chainId })] as V2PoolInfo | StablePoolInfo | undefined

  return f?.bCakeWrapperAddress ?? '0x'
}

// @todo @ChefJerry add getAccountV2FarmingStakedBalances result
export const getAccountV2LpDetails = async (
  chainId: number,
  account: Address,
  reserveTokens: [ERC20Token, ERC20Token][],
): Promise<V2LPDetail[]> => {
  const client = publicClient({ chainId })
  const validReserveTokens = reserveTokens.filter((tokens) => tokens.every((token) => token.chainId === chainId))
  const lpTokens = validReserveTokens.map((tokens) => getV2LiquidityToken(tokens))

  if (!account || !client || !lpTokens.length) return []

  const validLpTokens = lpTokens.filter((token) => token.chainId === chainId)

  const farmsMap = await fetchAllUniversalFarmsMap()

  const bCakeWrapperAddresses = await Promise.all(
    validLpTokens.map(async (tokens) => {
      const bCakeWrapperAddress = await getBCakeWrapperAddress(tokens.address, chainId, farmsMap)
      return bCakeWrapperAddress
    }),
  )

  const balanceCalls = validLpTokens.map((token) => {
    return {
      abi: erc20Abi,
      address: token.address,
      functionName: 'balanceOf',
      args: [account] as const,
    } as const
  })
  const farmingCalls = bCakeWrapperAddresses.reduce(
    (acc, address) => {
      if (!address || address === '0x') return acc
      acc.push({
        abi: v2BCakeWrapperABI,
        address,
        functionName: 'userInfo',
        args: [account] as const,
      })
      return acc
    },
    [] as Array<{
      abi: typeof v2BCakeWrapperABI
      address: Address
      functionName: 'userInfo'
      args: readonly [Address]
    }>,
  )
  const reserveCalls = validLpTokens.map((token) => {
    return {
      abi: pancakePairV2ABI,
      address: token.address,
      functionName: 'getReserves',
    } as const
  })
  const totalSupplyCalls = validLpTokens.map((token) => {
    return {
      abi: pancakePairV2ABI,
      address: token.address,
      functionName: 'totalSupply',
    } as const
  })
  const [balances, _farming, reserves, totalSupplies] = await Promise.all([
    client.multicall({
      contracts: balanceCalls,
      allowFailure: true, //
    }),
    client.multicall({
      contracts: farmingCalls,
      allowFailure: true,
    }),
    client.multicall({
      contracts: reserveCalls,
      allowFailure: true,
    }),
    client.multicall({
      contracts: totalSupplyCalls,
      allowFailure: true,
    }),
  ])

  const farming = bCakeWrapperAddresses.reduce((acc, address) => {
    if (!address || address === '0x') {
      acc.push(undefined)
    } else {
      const { result } = _farming.shift() ?? { result: undefined }
      acc.push(result)
    }
    return acc
  }, [] as Array<readonly [bigint, bigint, bigint, bigint, bigint] | undefined>)

  const farmConfig = await fetchAllUniversalFarms()
  const V2_UNIVERSAL_FARMS = farmConfig.filter((farm) => farm.protocol === Protocol.V2)

  return balances
    .map((result, index) => {
      const { result: _balance = 0n, status } = result
      // LP not exist
      if (status === 'failure') {
        if (reserves[index].status === 'failure' && totalSupplies[index].status === 'failure') {
          return undefined
        }
        throw new Error(
          `Mismatch between balances, reserves, and supplies: Token: ${validLpTokens[index].address} Balance (${status}), Reserve (${reserves[index].status}), Supply (${totalSupplies[index].status})`,
        )
      }

      const nativeBalance = CurrencyAmount.fromRawAmount(validLpTokens[index], _balance)
      const farmingInfo = farming[index]
      let farmingBalance = CurrencyAmount.fromRawAmount(validLpTokens[index], '0')
      let farmingBoosterMultiplier = 0
      let farmingBoostedAmount = CurrencyAmount.fromRawAmount(validLpTokens[index], '0')
      if (farmingInfo) {
        farmingBalance = CurrencyAmount.fromRawAmount(validLpTokens[index], farmingInfo[0].toString())
        farmingBoosterMultiplier = getBalanceNumber(new BigNumber(Number(farmingInfo[2])), 12)
        farmingBoostedAmount = CurrencyAmount.fromRawAmount(validLpTokens[index], farmingInfo[3].toString())
      }
      const tokens = validReserveTokens[index]
      const [token0, token1] = tokens[0].sortsBefore(tokens[1]) ? tokens : tokens.reverse()
      const [reserve0, reserve1] = reserves[index].result ?? [0n, 0n]
      const pair = new Pair(
        CurrencyAmount.fromRawAmount(token0, reserve0.toString()),
        CurrencyAmount.fromRawAmount(token1, reserve1.toString()),
      )
      const totalSupply = CurrencyAmount.fromRawAmount(
        validLpTokens[index],
        (totalSupplies[index].result ?? 0n).toString(),
      )
      const nativeDeposited0 = pair.getLiquidityValue(token0, totalSupply, nativeBalance, false)
      const nativeDeposited1 = pair.getLiquidityValue(token1, totalSupply, nativeBalance, false)
      const farmingDeposited0 = pair.getLiquidityValue(token0, totalSupply, farmingBalance, false)
      const farmingDeposited1 = pair.getLiquidityValue(token1, totalSupply, farmingBalance, false)
      const isStaked = !!V2_UNIVERSAL_FARMS.find((farm) => farm.lpAddress === pair.liquidityToken.address)

      return {
        nativeBalance,
        farmingBalance,
        pair,
        totalSupply,
        nativeDeposited0,
        nativeDeposited1,
        farmingDeposited0,
        farmingDeposited1,
        farmingBoosterMultiplier,
        farmingBoostedAmount,
        isStaked,
        protocol: Protocol.V2,
      }
    })
    .filter(Boolean) as V2LPDetail[]
}

export const getStablePairDetails = async (
  chainId: number,
  account: Address,
  stablePairs: LegacyStableSwapPair[],
): Promise<StableLPDetail[]> => {
  const client = publicClient({ chainId })
  const validStablePairs = stablePairs.filter((pair) => pair.liquidityToken && pair.liquidityToken.chainId === chainId)

  if (!account || !client || !validStablePairs.length) return []

  const farmsMap = await fetchAllUniversalFarmsMap()

  const bCakeWrapperAddresses = await Promise.all(
    validStablePairs.reduce((acc, pair) => {
      return [...acc, getBCakeWrapperAddress(pair.lpAddress, chainId, farmsMap)]
    }, [] as Array<Promise<Address>>),
  )

  const balanceCalls = validStablePairs.map((pair) => {
    return {
      abi: erc20Abi,
      address: pair.liquidityToken.address,
      functionName: 'balanceOf',
      args: [account] as const,
    } as const
  })
  const totalSupplyCalls = validStablePairs.map((pair) => {
    return {
      abi: erc20Abi,
      address: pair.liquidityToken.address,
      functionName: 'totalSupply',
      account,
    } as const
  })
  const farmingCalls = bCakeWrapperAddresses.map((address) => {
    if (address === '0x') {
      return {
        abi: v2BCakeWrapperABI,
        address: zeroAddress,
        functionName: 'userInfo',
        args: [account] as const,
      }
    }
    return {
      abi: v2BCakeWrapperABI,
      address,
      functionName: 'userInfo',
      args: [account] as const,
    } as const
  })

  const [balances, totalSupplies, farming] = await Promise.all([
    client
      .multicall({
        contracts: balanceCalls,
        allowFailure: true,
      })
      .then((res) => res.map((item) => item.result ?? 0n)),
    client
      .multicall({
        contracts: totalSupplyCalls,
        allowFailure: true,
      })
      .then((res) => res.map((item) => item.result ?? 0n)),
    client
      .multicall({
        contracts: farmingCalls,
        allowFailure: true,
      })
      .then((res) => res.map((item) => item.result ?? Array(5).fill(0n))),
  ])

  const nativeCalcCoinsAmountCalls = validStablePairs.map((pair, index) => {
    return {
      abi: infoStableSwapABI,
      address: pair.infoStableSwapAddress,
      functionName: 'calc_coins_amount',
      args: [pair.stableSwapAddress, balances[index]] as const,
    } as const
  })
  const farmingCalcCoinsAmountCalls = validStablePairs.map((pair, index) => {
    return {
      abi: infoStableSwapABI,
      address: pair.infoStableSwapAddress,
      functionName: 'calc_coins_amount',
      args: [pair.stableSwapAddress, farming[index]?.[0]?.toString() ?? '0'] as const,
    } as const
  })

  const [nativeReserveResults, farmingReserveResults] = await Promise.all([
    client
      .multicall({
        contracts: nativeCalcCoinsAmountCalls,
        allowFailure: true,
      })
      .then((res) => res.map((item) => item.result ?? [0n, 0n])),
    client
      .multicall({
        contracts: farmingCalcCoinsAmountCalls,
        allowFailure: true,
      })
      .then((res) => res.map((item) => item.result ?? [0n, 0n])),
  ])

  const farmConfig = await fetchAllUniversalFarms()

  const result = validStablePairs.map((pair, index) => {
    const nativeBalance = CurrencyAmount.fromRawAmount(pair.liquidityToken, balances[index])
    const farmingInfo = farming[index]
    let farmingBalance = CurrencyAmount.fromRawAmount(pair.liquidityToken, '0')
    let farmingBoosterMultiplier = 0
    let farmingBoostedAmount = CurrencyAmount.fromRawAmount(pair.liquidityToken, '0')
    if (farmingInfo) {
      farmingBalance = CurrencyAmount.fromRawAmount(pair.liquidityToken, farmingInfo[0].toString())
      farmingBoosterMultiplier = new BigNumber(Number(farmingInfo[2])).div(1000000000000).toNumber()
      farmingBoostedAmount = CurrencyAmount.fromRawAmount(pair.liquidityToken, farmingInfo[3].toString())
    }
    const { token0, token1 } = pair
    const totalSupply = CurrencyAmount.fromRawAmount(pair.liquidityToken, totalSupplies[index].toString())

    const [nativeToken0Amount, nativeToken1Amount] = nativeReserveResults[index]
    const nativeDeposited0 = CurrencyAmount.fromRawAmount(token0.wrapped, nativeToken0Amount.toString())
    const nativeDeposited1 = CurrencyAmount.fromRawAmount(token1.wrapped, nativeToken1Amount.toString())

    const [farmingToken0Amount, farmingToken1Amount] = farmingReserveResults[index]
    const farmingDeposited0 = CurrencyAmount.fromRawAmount(token0.wrapped, farmingToken0Amount.toString())
    const farmingDeposited1 = CurrencyAmount.fromRawAmount(token1.wrapped, farmingToken1Amount.toString())

    const STABLE_UNIVERSAL_FARMS = farmConfig.filter((farm) => farm.protocol === Protocol.STABLE)
    const isStaked = !!STABLE_UNIVERSAL_FARMS.find((farm) => farm.lpAddress === pair.lpAddress)

    return {
      nativeBalance,
      farmingBalance,
      pair,
      totalSupply,
      nativeDeposited0,
      farmingDeposited0,
      nativeDeposited1,
      farmingDeposited1,
      farmingBoostedAmount,
      farmingBoosterMultiplier,
      isStaked,
      protocol: Protocol.STABLE as Protocol.STABLE,
    }
  })
  return result
}

export const getInfinityStablePairDetails = async (
  chainId: number,
  account: Address,
  positions: Array<{ hookAddress: Address; lpBalance: bigint }>,
): Promise<StableLPDetail[]> => {
  const client = publicClient({ chainId })

  if (!account || !client || !positions.length) return []

  const farmsMap = await fetchAllUniversalFarmsMap()

  // Get token addresses and fees for each hook
  const tokenAddressCalls = positions.flatMap((pos) => [
    {
      abi: infinityStableHookABI,
      address: pos.hookAddress,
      functionName: 'coins',
      args: [0],
    },
    {
      abi: infinityStableHookABI,
      address: pos.hookAddress,
      functionName: 'coins',
      args: [1],
    },
  ])

  const feeCalls = positions.map((pos) => ({
    abi: infinityStableHookABI,
    address: pos.hookAddress,
    functionName: 'fee',
    args: [],
  }))

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [tokenAddressesMulticallResult, feeMulticallResult] = await Promise.all([
    client.multicall({
      contracts: tokenAddressCalls as any,
      allowFailure: true,
    }),
    client.multicall({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      contracts: feeCalls as any,
      allowFailure: true,
    }),
  ])

  const tokenAddressesResults: Address[] = tokenAddressesMulticallResult.map((item) => {
    if (item.status === 'success' && item.result) {
      return item.result as Address
    }
    return zeroAddress
  })

  const fees: bigint[] = feeMulticallResult.map((item) => {
    if (item.status === 'success' && item.result) {
      return item.result as bigint
    }
    return 0n
  })

  // Get token info (decimals, symbol, name) for all unique token addresses
  const uniqueTokenAddresses = Array.from(new Set(tokenAddressesResults.filter((addr) => addr !== zeroAddress)))
  const tokenInfoCalls = uniqueTokenAddresses.flatMap((address) => [
    {
      abi: erc20Abi,
      address,
      functionName: 'decimals',
      args: [],
    },
    {
      abi: erc20Abi,
      address,
      functionName: 'symbol',
      args: [],
    },
    {
      abi: erc20Abi,
      address,
      functionName: 'name',
      args: [],
    },
  ])

  const tokenInfoResults = await client
    .multicall({
      contracts: tokenInfoCalls,
      allowFailure: true,
    })
    .then((res) => {
      const results: Record<Address, { decimals: number; symbol: string; name: string }> = {}
      uniqueTokenAddresses.forEach((address, index) => {
        const baseIndex = index * 3
        const decimals = tokenInfoCalls[baseIndex]?.functionName === 'decimals' ? res[baseIndex]?.result : undefined
        const symbol = tokenInfoCalls[baseIndex + 1]?.functionName === 'symbol' ? res[baseIndex + 1]?.result : undefined
        const name = tokenInfoCalls[baseIndex + 2]?.functionName === 'name' ? res[baseIndex + 2]?.result : undefined

        if (decimals && symbol && name) {
          results[address] = {
            decimals: Number(decimals),
            symbol: symbol as string,
            name: name as string,
          }
        }
      })
      return results
    })

  // Create token objects
  const createToken = (address: Address): ERC20Token | null => {
    if (address === zeroAddress) return null
    const info = tokenInfoResults[address]
    if (!info) return null
    return new ERC20Token(chainId, address, info.decimals, info.symbol, info.name)
  }

  // Build stable pairs
  const stablePairs: LegacyStableSwapPair[] = []
  for (let i = 0; i < positions.length; i++) {
    const pos = positions[i]
    const token0Address = tokenAddressesResults[i * 2]
    const token1Address = tokenAddressesResults[i * 2 + 1]
    const fee = fees[i] ?? 0n

    const token0 = createToken(token0Address)
    const token1 = createToken(token1Address)

    if (!token0 || !token1) continue

    // Sort tokens
    const [sortedToken0, sortedToken1] = token0.sortsBefore(token1) ? [token0, token1] : [token1, token0]

    const feePercent = new Percent(fee, STABLE_POOL_FEE_DENOMINATOR)

    // Create LegacyStableSwapPair manually (createStableSwapPair is not exported from package)
    const pair: LegacyStableSwapPair = {
      token0: sortedToken0,
      token1: sortedToken1,
      reserve0: CurrencyAmount.fromRawAmount(sortedToken0, '0'),
      reserve1: CurrencyAmount.fromRawAmount(sortedToken1, '0'),
      stableSwapAddress: pos.hookAddress,
      lpAddress: pos.hookAddress, // hook is the LP token
      infoStableSwapAddress: pos.hookAddress,
      liquidityToken: new ERC20Token(chainId, pos.hookAddress, 18, 'Stable-LP', 'Pancake StableSwap LPs'),
      price: new Price(sortedToken0, sortedToken1, '0', '1'),
      fee: feePercent,
      adminFee: new Percent(0),
      involvesToken: (token) => token.equals(sortedToken0) || token.equals(sortedToken1),
      stableLpFee: 0,
      // Why divide 100?
      // So it will be compatitble with StableSwap pool.
      // In presentation, fee={stableTotalFee * 10000}
      stableTotalFee: Number(feePercent.toSignificant(2)) / 100,
      stableLpFeeRateOfTotalFee: 0,
    }

    stablePairs.push(pair)
  }

  if (!stablePairs.length) return []

  // Get bCakeWrapper addresses
  const bCakeWrapperAddresses = await Promise.all(
    stablePairs.map((pair) => getBCakeWrapperAddress(pair.lpAddress, chainId, farmsMap)),
  )

  // Get balances, total supplies, and farming info
  const balanceCalls = stablePairs.map((pair) => ({
    abi: erc20Abi,
    address: pair.liquidityToken.address,
    functionName: 'balanceOf',
    args: [account] as const,
  }))

  const totalSupplyCalls = stablePairs.map((pair) => ({
    abi: erc20Abi,
    address: pair.liquidityToken.address,
    functionName: 'totalSupply',
    args: [],
  }))

  const farmingCalls = bCakeWrapperAddresses.map((address) => {
    if (address === '0x') {
      return {
        abi: v2BCakeWrapperABI,
        address: zeroAddress,
        functionName: 'userInfo',
        args: [account] as const,
      }
    }
    return {
      abi: v2BCakeWrapperABI,
      address,
      functionName: 'userInfo',
      args: [account] as const,
    } as const
  })

  const [balances, totalSupplies, farming] = await Promise.all([
    client
      .multicall({
        contracts: balanceCalls,
        allowFailure: true,
      })
      .then((res) => res.map((item) => item.result ?? 0n)),
    client
      .multicall({
        contracts: totalSupplyCalls,
        allowFailure: true,
      })
      .then((res) => res.map((item) => item.result ?? 0n)),
    client
      .multicall({
        contracts: farmingCalls,
        allowFailure: true,
      })
      .then((res) => res.map((item) => item.result ?? Array(5).fill(0n))),
  ])

  // Calculate deposited amounts using calc_withdraw_one_coin
  // Note: calc_withdraw_one_coin takes (uint256 _burn_amount, int128 i)
  const nativeCalcCoinsAmountCalls = stablePairs.map((pair, index) => ({
    abi: infinityStableHookABI,
    address: pair.stableSwapAddress,
    functionName: 'calc_withdraw_one_coin',
    args: [balances[index], 0n] as const, // 0 for token0 (int128)
  }))

  const nativeCalcCoinsAmountCalls1 = stablePairs.map((pair, index) => ({
    abi: infinityStableHookABI,
    address: pair.stableSwapAddress,
    functionName: 'calc_withdraw_one_coin',
    args: [balances[index], 1n] as const, // 1 for token1 (int128)
  }))

  const farmingCalcCoinsAmountCalls = stablePairs.map((pair, index) => ({
    abi: infinityStableHookABI,
    address: pair.stableSwapAddress,
    functionName: 'calc_withdraw_one_coin',
    args: [farming[index]?.[0] ?? 0n, 0n] as const,
  }))

  const farmingCalcCoinsAmountCalls1 = stablePairs.map((pair, index) => ({
    abi: infinityStableHookABI,
    address: pair.stableSwapAddress,
    functionName: 'calc_withdraw_one_coin',
    args: [farming[index]?.[0] ?? 0n, 1n] as const,
  }))

  // Calculate deposited amounts using calc_withdraw_one_coin
  // Using separate calls to avoid TypeScript type depth issues
  const nativeToken0Multicall = await client.multicall({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    contracts: nativeCalcCoinsAmountCalls as any,
    allowFailure: true,
  })
  const nativeToken0Amounts = nativeToken0Multicall.map((item) =>
    item.status === 'success' && item.result ? item.result : 0n,
  )

  const nativeToken1Multicall = await client.multicall({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    contracts: nativeCalcCoinsAmountCalls1 as any,
    allowFailure: true,
  })
  const nativeToken1Amounts = nativeToken1Multicall.map((item) =>
    item.status === 'success' && item.result ? item.result : 0n,
  )

  const farmingToken0Multicall = await client.multicall({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    contracts: farmingCalcCoinsAmountCalls as any,
    allowFailure: true,
  })
  const farmingToken0Amounts = farmingToken0Multicall.map((item) =>
    item.status === 'success' && item.result ? item.result : 0n,
  )

  const farmingToken1Multicall = await client.multicall({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    contracts: farmingCalcCoinsAmountCalls1 as any,
    allowFailure: true,
  })
  const farmingToken1Amounts = farmingToken1Multicall.map((item) =>
    item.status === 'success' && item.result ? item.result : 0n,
  )

  const farmConfig = await fetchAllUniversalFarms()

  const result = stablePairs.map((pair, index) => {
    const nativeBalance = CurrencyAmount.fromRawAmount(pair.liquidityToken, balances[index])
    const farmingInfo = farming[index]
    let farmingBalance = CurrencyAmount.fromRawAmount(pair.liquidityToken, '0')
    let farmingBoosterMultiplier = 0
    let farmingBoostedAmount = CurrencyAmount.fromRawAmount(pair.liquidityToken, '0')
    if (farmingInfo) {
      farmingBalance = CurrencyAmount.fromRawAmount(pair.liquidityToken, farmingInfo[0].toString())
      farmingBoosterMultiplier = new BigNumber(Number(farmingInfo[2])).div(1000000000000).toNumber()
      farmingBoostedAmount = CurrencyAmount.fromRawAmount(pair.liquidityToken, farmingInfo[3].toString())
    }
    const { token0, token1 } = pair
    const totalSupply = CurrencyAmount.fromRawAmount(pair.liquidityToken, totalSupplies[index].toString())

    const nativeDeposited0 = CurrencyAmount.fromRawAmount(token0.wrapped, nativeToken0Amounts[index].toString())
    const nativeDeposited1 = CurrencyAmount.fromRawAmount(token1.wrapped, nativeToken1Amounts[index].toString())

    const farmingDeposited0 = CurrencyAmount.fromRawAmount(token0.wrapped, farmingToken0Amounts[index].toString())
    const farmingDeposited1 = CurrencyAmount.fromRawAmount(token1.wrapped, farmingToken1Amounts[index].toString())

    const STABLE_UNIVERSAL_FARMS = farmConfig.filter((farm) => farm.protocol === Protocol.STABLE)
    const isStaked = !!STABLE_UNIVERSAL_FARMS.find((farm) => farm.lpAddress === pair.lpAddress)

    return {
      nativeBalance,
      farmingBalance,
      pair,
      totalSupply,
      nativeDeposited0,
      farmingDeposited0,
      nativeDeposited1,
      farmingDeposited1,
      farmingBoostedAmount,
      farmingBoosterMultiplier,
      isStaked,
      protocol: Protocol.InfinitySTABLE as Protocol.InfinitySTABLE,
    }
  })

  return result
}
