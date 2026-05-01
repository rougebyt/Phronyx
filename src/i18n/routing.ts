import { defineRouting } from 'next-intl/routing'

export const routing = defineRouting({
  // Supported locales — English primary, Afan Oromo secondary
  locales: ['en', 'om'],
  defaultLocale: 'en',
  // Locale prefix strategy: always show locale in URL
  // /en/dashboard, /om/dashboard
  localePrefix: 'always',
})

export type Locale = (typeof routing.locales)[number]