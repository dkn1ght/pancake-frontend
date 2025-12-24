import { ChainId, NonEVMChainId } from '@pancakeswap/chains'
import { useAtomValue } from 'jotai'
import { solanaExplorerAtom } from '@pancakeswap/utils/user'
import { multiChainName, multiChainScan } from 'state/info/constant'
import { bsc } from 'wagmi/chains'
import { chains } from 'utils/wagmi'
import { useCallback } from 'react'

export function useBlockExploreName(chainIdOverride?: number) {
  const solanaExplorer = useAtomValue(solanaExplorerAtom)
  const chainId = chainIdOverride || ChainId.BSC

  if (chainId === NonEVMChainId.SOLANA) {
    return solanaExplorer.name || 'Solscan'
  }

  const chain = chains.find((c) => c.id === chainId)

  return (
    multiChainScan[multiChainName[chain?.id || -1]] ||
    chain?.blockExplorers?.default.name ||
    bsc.blockExplorers.default.name
  )
}

function getSolExplorerLink(
  data: string | number | undefined | null,
  type: 'transaction' | 'token' | 'address' | 'block' | 'countdown' | 'nft',
  explorerHost: string,
) {
  switch (type) {
    case 'transaction':
      return `${explorerHost}/tx/${data}`
    case 'token':
      return `${explorerHost}/token/${data}`
    case 'address':
      return `${explorerHost}/address/${data}`
    default:
      throw new Error(`Unsupported Solana explorer type: ${type}`)
  }
}

export function useBlockExploreLink() {
  const solanaExplorer = useAtomValue(solanaExplorerAtom)

  return useCallback(
    (
      data: string | number | undefined | null,
      type: 'transaction' | 'token' | 'address' | 'block' | 'countdown' | 'nft',
      chainIdOverride?: number,
    ): string => {
      const chainId = chainIdOverride || ChainId.BSC

      if (chainId === NonEVMChainId.SOLANA) {
        return getSolExplorerLink(data, type, solanaExplorer.host)
      }

      const baseUrl = chains.find((c) => c.id === chainId)?.blockExplorers?.default?.url
      if (!baseUrl) return bsc.blockExplorers.default.url
      const url = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl
      if (!data) return url

      switch (type) {
        case 'transaction':
          return `${url}/tx/${data}`
        case 'token':
          return `${url}/token/${data}`
        case 'block':
          return `${url}/block/${data}`
        case 'countdown':
          return `${url}/block/countdown/${data}`
        case 'nft':
          return `${url}/nft/${data}`
        default:
          return `${url}/address/${data}`
      }
    },
    [solanaExplorer],
  )
}
