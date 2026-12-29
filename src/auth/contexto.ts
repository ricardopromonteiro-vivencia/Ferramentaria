import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Perfil } from '../lib/database.types'

export type EstadoAuth = {
  aCarregar: boolean
  sessao: Session | null
  perfil: Perfil | null
  erroPerfil: string | null
  /** true depois de abrir a ligação de recuperação de palavra-passe. */
  emRecuperacao: boolean
  entrar: (email: string, palavraPasse: string) => Promise<void>
  sair: () => Promise<void>
  pedirRecuperacao: (email: string) => Promise<void>
  definirPalavraPasse: (palavraPasse: string) => Promise<void>
  recarregarPerfil: () => Promise<void>
}

export const AuthContext = createContext<EstadoAuth | null>(null)

export function useAuth(): EstadoAuth {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth tem de ser usado dentro de AuthProvider.')
  return ctx
}
