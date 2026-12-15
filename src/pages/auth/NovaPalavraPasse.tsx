import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthLayout, EcraMensagem } from '../../auth/AuthLayout'
import { useAuth } from '../../auth/contexto'
import { Button, classesBotao, Input } from '../../components/ui'
import { MIN_PALAVRA_PASSE, validarConfirmacao, validarPalavraPasse } from '../../lib/validacao'

/** Aberto a partir da ligação de recuperação enviada por email. */
export function NovaPalavraPasse() {
  const { aCarregar, sessao, definirPalavraPasse } = useAuth()
  const navegar = useNavigate()
  const [palavraPasse, setPalavraPasse] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erros, setErros] = useState<{ palavraPasse?: string; confirmacao?: string }>({})
  const [erroGeral, setErroGeral] = useState<string>()
  const [aEnviar, setAEnviar] = useState(false)

  if (aCarregar) return <EcraMensagem titulo="A carregar" texto="A validar a ligação..." />

  if (!sessao) {
    return (
      <AuthLayout titulo="Ligação inválida" descricao="A ligação expirou ou já foi utilizada. Peça uma nova ligação.">
        <Link to="/recuperar-palavra-passe" className={classesBotao('primario', 'lg', 'w-full')}>
          Pedir nova ligação
        </Link>
      </AuthLayout>
    )
  }

  async function submeter(e: FormEvent) {
    e.preventDefault()
    const novos = {
      palavraPasse: validarPalavraPasse(palavraPasse),
      confirmacao: validarConfirmacao(palavraPasse, confirmacao),
    }
    setErros(novos)
    setErroGeral(undefined)
    if (novos.palavraPasse || novos.confirmacao) return
    setAEnviar(true)
    try {
      await definirPalavraPasse(palavraPasse)
      navegar('/', { replace: true })
    } catch (err) {
      setErroGeral((err as Error).message)
    } finally {
      setAEnviar(false)
    }
  }

  return (
    <AuthLayout titulo="Nova palavra-passe" descricao="Defina a nova palavra-passe da sua conta.">
      <form onSubmit={submeter} noValidate className="flex flex-col gap-4">
        {erroGeral && (
          <p role="alert" className="rounded-base border border-indisponivel/30 bg-indisponivel-fundo px-3 py-2 text-sm text-indisponivel">
            {erroGeral}
          </p>
        )}
        <Input
          rotulo="Nova palavra-passe"
          type="password"
          autoComplete="new-password"
          value={palavraPasse}
          onChange={(e) => setPalavraPasse(e.target.value)}
          erro={erros.palavraPasse}
          ajuda={`Mínimo de ${MIN_PALAVRA_PASSE} caracteres, com letras e números.`}
        />
        <Input
          rotulo="Confirmar palavra-passe"
          type="password"
          autoComplete="new-password"
          value={confirmacao}
          onChange={(e) => setConfirmacao(e.target.value)}
          erro={erros.confirmacao}
        />
        <Button type="submit" tamanho="lg" larguraTotal aCarregar={aEnviar}>
          Guardar palavra-passe
        </Button>
      </form>
    </AuthLayout>
  )
}
