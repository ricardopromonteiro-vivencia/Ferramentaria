import { useAuth } from '../auth/contexto'
import { useNaoLidas } from '../features/notificacoes/api'
import { AppLayout } from './AppLayout'

/** Liga o layout da aplicação ao perfil da sessão atual. */
export function LayoutAutenticado() {
  const { perfil, sair } = useAuth()
  const { data: naoLidas = 0 } = useNaoLidas()
  if (!perfil) return null
  return <AppLayout papel={perfil.papel} nome={perfil.nome} aoSair={() => void sair()} naoLidas={naoLidas} />
}
