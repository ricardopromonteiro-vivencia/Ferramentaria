import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AuthLayout } from '../../auth/AuthLayout'
import { useAuth } from '../../auth/contexto'
import { Button, classesBotao, Input } from '../../components/ui'
import { validarEmail } from '../../lib/validacao'

export function RecuperarPalavraPasse() {
  const { pedirRecuperacao } = useAuth()
  const [email, setEmail] = useState('')
  const [erro, setErro] = useState<string>()
  const [erroGeral, setErroGeral] = useState<string>()
  const [aEnviar, setAEnviar] = useState(false)
  const [enviado, setEnviado] = useState(false)

  async function submeter(e: FormEvent) {
    e.preventDefault()
    const v = validarEmail(email)
    setErro(v)
    setErroGeral(undefined)
    if (v) return
    setAEnviar(true)
    try {
      await pedirRecuperacao(email)
      setEnviado(true)
    } catch (err) {
      setErroGeral((err as Error).message)
    } finally {
      setAEnviar(false)
    }
  }

  if (enviado) {
    return (
      <AuthLayout
        titulo="Verifique o email"
        descricao="Se existir uma conta com este email, vai receber uma ligação para definir uma nova palavra-passe."
      >
        <Link to="/entrar" className={classesBotao('primario', 'lg', 'w-full')}>
          Voltar à entrada
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      titulo="Recuperar acesso"
      descricao="Indique o email da sua conta para receber a ligação de recuperação."
      rodape={
        <Link to="/entrar" className="font-semibold text-white underline underline-offset-4">
          Voltar à entrada
        </Link>
      }
    >
      <form onSubmit={submeter} noValidate className="flex flex-col gap-4">
        {erroGeral && (
          <p role="alert" className="rounded-base border border-indisponivel/30 bg-indisponivel-fundo px-3 py-2 text-sm text-indisponivel">
            {erroGeral}
          </p>
        )}
        <Input
          rotulo="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          erro={erro}
        />
        <Button type="submit" tamanho="lg" larguraTotal aCarregar={aEnviar}>
          Enviar ligação
        </Button>
      </form>
    </AuthLayout>
  )
}
