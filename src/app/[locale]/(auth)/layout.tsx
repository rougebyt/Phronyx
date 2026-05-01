'use client'

import { NextIntlClientProvider } from 'next-intl'
import { ReactNode } from 'react'
import { useMessages, useLocale } from 'next-intl'

interface AuthLayoutProps {
  children: ReactNode
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  const messages = useMessages()
  const locale = useLocale()

  return (
    <NextIntlClientProvider messages={messages} locale={locale}>
      {children}
    </NextIntlClientProvider>
  )
}
