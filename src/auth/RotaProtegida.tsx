import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Button, Card, CardBody, classesBotao, PageHeader } from '../components/ui'
import type { Papel } from '../lib/database.types'
import { EcraMensagem } from './AuthLayout'
import { useAuth } from './contexto'

/** Exige sessão iniciada e perfil ativo. Usado no topo das rotas da aplicação. */
export function RotaProtegida({ children }: { children: ReactNode }) {
  const { aCarregar, sessao, perfil, erroPerfil, sair, recarregarPerfil } = useAuth()
  const local = useLocation()

  if (aCarregar) {
    return <EcraMensagem titulo="A carregar" texto="A verificar a sessão..." />
  }
  if (!sessao) {
    return <Navigate to="/entrar" replace state={{ de: local.pathname + local.search }} />
  }
  if (!perfil) {
    return (
      <EcraMensagem
        titulo="Perfil indisponível"
        texto={erroPerfil ?? 'Não foi possível carregar o seu perfil.'}
        acoes={
          <>
            <Button onClick={() => void recarregarPerfil()}>Tentar novamente</Button>
            <Button variante="secundario" onClick={() => void sair()}>
              Terminar sessão
            </Button>
          </>
        }
      />
    )
  }
  if (!perfil.ativo) {
    return (
      <EcraMensagem
        titulo="Conta desativada"
        texto="A sua conta foi desativada. Contacte o administrador da ferramentaria."
        acoes={<Button onClick={() => void sair()}>Terminar sessão</Button>}
      />
    )
  }
  return <>{children}</>
}

/** Exige um dos papéis indicados. Usado dentro do layout da aplicação. */
export function ExigirPapel({ papeis, children }: { papeis: Papel[]; children: ReactNode }) {
  const { perfil } = useAuth()
  if (!perfil || !papeis.includes(perfil.papel)) {
    return (
      <>
        <PageHeader titulo="Sem permissão" descricao="Esta área não está disponível para o seu papel." />
        <Card>
          <CardBody>
            <Link to="/" className={classesBotao()}>
              Voltar ao início
            </Link>
          </CardBody>
        </Card>
      </>
    )
  }
  return <>{children}</>
}

/** Redireciona para o início quem já tem sessão (ecrãs de entrada e registo). */
export function SoSemSessao({ children }: { children: ReactNode }) {
  const { aCarregar, sessao, emRecuperacao } = useAuth()
  const local = useLocation()
  if (aCarregar) return <EcraMensagem titulo="A carregar" texto="A verificar a sessão..." />
  if (emRecuperacao) return <Navigate to="/nova-palavra-passe" replace />
  if (sessao) {
    const de = (local.state as { de?: string } | null)?.de
    return <Navigate to={de && de.startsWith('/') ? de : '/'} replace />
  }
  return <>{children}</>
}
