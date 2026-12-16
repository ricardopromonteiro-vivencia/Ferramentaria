import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AuthLayout } from '../../auth/AuthLayout'
import { useAuth } from '../../auth/contexto'
import { Button, Input, InputPalavraPasse } from '../../components/ui'
import { validarEmail } from '../../lib/validacao'

export function Entrar() {
  const { entrar } = useAuth()
  const [email, setEmail] = useState('')
  const [palavraPasse, setPalavraPasse] = useState('')
  const [erros, setErros] = useState<{ email?: string; palavraPasse?: string }>({})
  const [erroGeral, setErroGeral] = useState<string>()
  const [aEnviar, setAEnviar] = useState(false)

  async function submeter(e: FormEvent) {
    e.preventDefault()
    const novos = {
      email: validarEmail(email),
      palavraPasse: palavraPasse ? undefined : 'Indique a palavra-passe.',
    }
    setErros(novos)
    setErroGeral(undefined)
    if (novos.email || novos.palavraPasse) return
    setAEnviar(true)
    try {
      await entrar(email, palavraPasse)
      // O redirecionamento é feito por SoSemSessao quando a sessão muda.
    } catch (err) {
      setErroGeral((err as Error).message)
    } finally {
      setAEnviar(false)
    }
  }

  return (
    <AuthLayout
      titulo="Entrar"
      descricao="Aceda com o seu email e palavra-passe."
      rodape={
        <>
          Ainda não tem conta?{' '}
          <Link to="/registar" className="font-semibold text-white underline underline-offset-4">
            Criar conta
          </Link>
        </>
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
          erro={erros.email}
        />
        <InputPalavraPasse
          rotulo="Palavra-passe"
          autoComplete="current-password"
          value={palavraPasse}
          onChange={(e) => setPalavraPasse(e.target.value)}
          erro={erros.palavraPasse}
        />
        <div className="text-right">
          <Link to="/recuperar-palavra-passe" className="text-sm text-destaque hover:underline">
            Esqueceu-se da palavra-passe?
          </Link>
        </div>
        <Button type="submit" tamanho="lg" larguraTotal aCarregar={aEnviar}>
          Entrar
        </Button>
      </form>
    </AuthLayout>
  )
}
