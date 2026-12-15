import type { ReactNode } from 'react'
import { AuthContext, type EstadoAuth } from '../auth/contexto'

export function ComAuth({ valor, children }: { valor: EstadoAuth; children: ReactNode }) {
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
