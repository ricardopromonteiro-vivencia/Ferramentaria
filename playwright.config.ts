import { defineConfig } from '@playwright/test'

// Os testes E2E correm contra um servidor de desenvolvimento local e um Supabase simulado
// (e2e/supabase-falso.ts): não tocam em nenhum projeto real.
const PORTA = 4173
export const URL_SUPABASE_FALSO = 'http://127.0.0.1:54321'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORTA}`,
    locale: 'pt-PT',
    // Usa o Chrome (ou o Edge) já instalado, sem descarregar navegadores
    channel: process.env.E2E_CANAL ?? 'chrome',
  },
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${PORTA} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${PORTA}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      VITE_SUPABASE_URL: URL_SUPABASE_FALSO,
      VITE_SUPABASE_ANON_KEY: 'chave-falsa-para-testes',
      VITE_APP_URL: `http://127.0.0.1:${PORTA}`,
    },
  },
})
