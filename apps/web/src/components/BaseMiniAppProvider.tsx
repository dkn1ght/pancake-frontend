import { useTranslation } from '@pancakeswap/localization'
import { Box, Button, Flex, Modal, ModalV2, Text, useMatchBreakpoints } from '@pancakeswap/uikit'
import { sdk } from '@farcaster/miniapp-sdk'
import { QRCodeSVG } from 'qrcode.react'
import React, { useEffect, useMemo, useState } from 'react'
import { styled } from 'styled-components'

const QRCodeWrapper = styled(Box)`
  padding: 0px;
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
`

const QRCodeBox = styled(Box)`
  width: 100%;
  height: auto;
  background-color: white;
  border-radius: 24px;
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  overflow: hidden;
`

const CHECK_DELAY_MS = 100
const CHECK_ATTEMPTS = 3

const BaseMiniAppProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { t } = useTranslation()
  const { isMobile } = useMatchBreakpoints()
  const [isInMiniApp, setIsInMiniApp] = useState<boolean | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [qrValue, setQrValue] = useState('')

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    let cancelled = false

    const init = async () => {
      try {
        try {
          sdk.actions.ready()
        } catch (error) {
          console.warn('[base-miniapp] ready() failed', error)
        }

        const checkIsInMiniApp = async (attemptsLeft: number): Promise<boolean> => {
          const result = await sdk.isInMiniApp()
          if (cancelled || result || attemptsLeft <= 1) {
            return result
          }
          await new Promise((resolve) => setTimeout(resolve, CHECK_DELAY_MS))
          return checkIsInMiniApp(attemptsLeft - 1)
        }

        const result = await checkIsInMiniApp(CHECK_ATTEMPTS)
        if (cancelled) return
        setIsInMiniApp(result)
        setIsOpen(!result)
      } catch (error) {
        if (cancelled) return
        console.warn('[base-miniapp] isInMiniApp() failed', error)
        setIsInMiniApp(false)
        setIsOpen(true)
      }
    }

    init()
    setQrValue(window.location.href)

    return () => {
      cancelled = true
    }
  }, [])

  const modalTitle = useMemo(() => t('Use Cakepad on Base App'), [t])

  return (
    <>
      {children}
      <ModalV2 isOpen={Boolean(isOpen && isInMiniApp === false)} onDismiss={() => setIsOpen(false)} closeOnOverlayClick>
        <Modal title={modalTitle} onDismiss={() => setIsOpen(false)} maxWidth={isMobile ? 'unset' : '420px'}>
          <Flex flexDirection="column" alignItems="center" justifyContent="center" mb="8px" mt="4px">
            <Text color="textSubtle" textAlign="center" mb="16px">
              {t('Scan the QR code to open this mini app on Base')}
            </Text>
            {isMobile ? (
              <Button as="a" href="https://join.base.app/" width="100%">
                {t('Go')}
              </Button>
            ) : (
              <QRCodeWrapper>
                <QRCodeBox>
                  <QRCodeSVG value={qrValue} size={280} level="H" includeMargin />
                </QRCodeBox>
              </QRCodeWrapper>
            )}
          </Flex>
        </Modal>
      </ModalV2>
    </>
  )
}

export default BaseMiniAppProvider
