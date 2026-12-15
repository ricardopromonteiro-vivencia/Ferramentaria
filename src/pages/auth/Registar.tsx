import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AuthLayout } from '../../auth/AuthLayout'
import { useAuth } from '../../auth/contexto'
import { Button, classesBotao, Input } from '../../components/ui'
import {
  MIN_PALAVRA_PASSE,
  validarConfirmacao,
  validarEmail,
  validarNome,
  validarPalavraPasse,
} from '../../lib/validacao'

type Erros = { nome?: string; email?: string; palavraPasse?: string; confirmacao?: string }

export function Registar() {
  const { registar } = useAuth()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [palavraPasse, setPalavraPasse] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erros, setErros] = useState<Erros>({})
  const [erroGeral, setErroGeral] = useState<string>()
  const [aEnviar, setAEnviar] = useState(false)
  const [confirmacaoPendente, setConfirmacaoPendente] = useState(false)

  async function submeter(e: FormEvent) {
    e.preventDefault()
    const novos: Erros = {
      nome: validarNome(nome),
      email: validarEmail(email),
      palavraPasse: validarPalavraPasse(palavraPasse),
      confirmacao: validarConfirmacao(palavraPasse, confirmacao),
    }
    setErros(novos)
    setErroGeral(undefined)
    if (Object.values(novos).some(Boolean)) return
    setAEnviar(true)
    try {
      const r = await registar(nome, email, palavraPasse)
      if (r.confirmacaoPendente) setConfirmacaoPendente(true)
    } catch (err) {
      setErroGeral((err as Error).message)
    } finally {
      setAEnviar(false)
    }
  }

  if (confirmacaoPendente) {
    return (
      <AuthLayout
        titulo="Confirme o email"
        descricao={
          <>
            Se o email <strong>{email.trim()}</strong> ainda não estiver registado, vai receber uma mensagem
            com a ligação de confirmação. Depois de confirmar, já pode entrar.
          </>
        }
      >
        <Link to="/entrar" className={classesBotao('primario', 'lg', 'w-full')}>
          Ir para a entrada
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      titulo="Criar conta"
      descricao="A conta é criada com o papel de utilizador. O administrador pode alterar o papel depois."
      rodape={
        <>
          Já tem conta?{' '}
          <Link to="/entrar" className="font-semibold text-white underline underline-offset-4">
            Entrar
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
        <Input rotulo="Nome" autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} />
        <Input
          rotulo="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          erro={erros.email}
        />
        <Input
          rotulo="Palavra-passe"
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
          Criar conta
        </Button>
      </form>
    </AuthLayout>
  )
}
