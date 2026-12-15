import { useAuth } from '../auth/contexto'
import { AppLayout } from './AppLayout'

/** Liga o layout da aplicação ao perfil da sessão atual. */
export function LayoutAutenticado() {
  const { perfil, sair } = useAuth()
  if (!perfil) return null
  return <AppLayout papel={perfil.papel} nome={perfil.nome} aoSair={() => void sair()} />
}
