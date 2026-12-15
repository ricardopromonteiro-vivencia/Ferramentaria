import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY

/** Indica se as variáveis de ambiente do Supabase estão definidas. */
export const supabaseConfigurado = Boolean(url && chave)

// Com valores em falta, o cliente é criado com valores inválidos e a app mostra o ecrã de configuração.
export const supabase = createClient<Database>(url || 'http://localhost', chave || 'chave-em-falta', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
