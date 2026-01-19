import { Protocol } from '@pancakeswap/farms'
import { Currency } from '@pancakeswap/swap-sdk-core'
import { FeeAmount } from '@pancakeswap/v3-sdk'
import { usePoolActiveLiquidity as useV3PoolActiveLiquidity } from 'hooks/v3/usePoolTickData'
import {
  usePoolActiveLiquidity as useInfinityPoolActiveLiquidity,
  useBinPoolActiveLiquidity,
} from 'hooks/infinity/usePoolTickData'
import { useMemo } from 'react'
import { Address } from 'viem'

export type LiquidityChartData = {
  index: number
  isCurrent: boolean
  activeLiquidity: number
  price0: number
  price1: number
}

type UseLiquidityChartDataParams = {
  protocol: Protocol
  chainId?: number
  poolId?: Address
  currencyA?: Currency
  currencyB?: Currency
  feeAmount?: FeeAmount
}

export function useLiquidityChartData({
  protocol,
  chainId,
  poolId,
  currencyA,
  currencyB,
  feeAmount,
}: UseLiquidityChartDataParams) {
  const v3Data = useV3PoolActiveLiquidity(currencyA, currencyB, feeAmount)
  const infinityCLData = useInfinityPoolActiveLiquidity(poolId, chainId)
  const infinityBinData = useBinPoolActiveLiquidity(poolId, chainId)

  const formattedData = useMemo((): LiquidityChartData[] | undefined => {
    if (protocol === Protocol.V3) {
      if (!v3Data.data) return undefined
      return v3Data.data.map((tick, i) => ({
        index: i,
        isCurrent: tick.tick === v3Data.activeTick,
        activeLiquidity: parseFloat(tick.liquidityActive.toString()),
        price0: parseFloat(tick.price0),
        price1: tick.price0 === '0' ? 0 : 1 / parseFloat(tick.price0),
      }))
    }

    if (protocol === Protocol.InfinityCLAMM) {
      if (!infinityCLData.data) return undefined
      return infinityCLData.data.map((tick, i) => ({
        index: i,
        isCurrent: tick.tick === infinityCLData.activeTick,
        activeLiquidity: parseFloat(tick.liquidityActive.toString()),
        price0: parseFloat(tick.price0),
        price1: tick.price0 === '0' ? 0 : 1 / parseFloat(tick.price0),
      }))
    }

    if (protocol === Protocol.InfinityBIN) {
      if (!infinityBinData.data) return undefined
      return infinityBinData.data.map((tick, i) => ({
        index: i,
        isCurrent: tick.binId === infinityBinData.activeBinId,
        activeLiquidity: parseFloat(tick.liquidityActive.toString()),
        price0: parseFloat(tick.price0),
        price1: parseFloat(tick.price1),
      }))
    }

    return undefined
  }, [protocol, v3Data, infinityCLData, infinityBinData])

  const isLoading = useMemo(() => {
    if (protocol === Protocol.V3) return v3Data.isLoading
    if (protocol === Protocol.InfinityCLAMM) return infinityCLData.isLoading
    if (protocol === Protocol.InfinityBIN) return infinityBinData.isLoading
    return false
  }, [protocol, v3Data.isLoading, infinityCLData.isLoading, infinityBinData.isLoading])

  const error = useMemo(() => {
    if (protocol === Protocol.V3) return v3Data.error
    if (protocol === Protocol.InfinityCLAMM) return infinityCLData.error
    if (protocol === Protocol.InfinityBIN) return infinityBinData.error
    return null
  }, [protocol, v3Data.error, infinityCLData.error, infinityBinData.error])

  return {
    data: formattedData,
    isLoading,
    error,
  }
}
