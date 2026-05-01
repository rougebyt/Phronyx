import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'OEB Platform',
  description: 'Open Education Bridge Platform',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}
