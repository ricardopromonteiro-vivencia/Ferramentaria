import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/contexto'
import { ROTULOS_PAPEL } from '../app/navegacao'
import { Button, Card, CardBody, CardHeader, Input, PageHeader } from '../components/ui'
import { CartaoPush } from '../features/notificacoes/CartaoPush'
import { traduzirErro } from '../lib/erros'
import { supabase } from '../lib/supabase'
import {
  MIN_PALAVRA_PASSE,
  validarConfirmacao,
  validarNome,
  validarPalavraPasse,
} from '../lib/validacao'

function Mensagem({ tipo, texto }: { tipo: 'sucesso' | 'erro'; texto: string }) {
  return (
    <p
      role={tipo === 'erro' ? 'alert' : 'status'}
      className={
        tipo === 'erro'
          ? 'rounded-base border border-indisponivel/30 bg-indisponivel-fundo px-3 py-2 text-sm text-indisponivel'
          : 'rounded-base border border-disponivel/30 bg-disponivel-fundo px-3 py-2 text-sm text-disponivel'
      }
    >
      {texto}
    </p>
  )
}

function DadosConta() {
  const { perfil, recarregarPerfil } = useAuth()
  const [nome, setNome] = useState(perfil?.nome ?? '')
  const [erro, setErro] = useState<string>()
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string }>()
  const [aEnviar, setAEnviar] = useState(false)

  if (!perfil) return null

  async function guardar(e: FormEvent) {
    e.preventDefault()
    const v = validarNome(nome)
    setErro(v)
    setMsg(undefined)
    if (v || !perfil) return
    setAEnviar(true)
    const { error } = await supabase.from('perfis').update({ nome: nome.trim() }).eq('id', perfil.id)
    setAEnviar(false)
    if (error) {
      setMsg({ tipo: 'erro', texto: traduzirErro(error) })
      return
    }
    await recarregarPerfil()
    setMsg({ tipo: 'sucesso', texto: 'Nome atualizado.' })
  }

  return (
    <Card>
      <CardHeader titulo="Dados da conta" />
      <CardBody>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {msg && <Mensagem {...msg} />}
          <Input rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} erro={erro} autoComplete="name" />
          <Input rotulo="Email" value={perfil.email} disabled readOnly />
          <Input rotulo="Papel" value={ROTULOS_PAPEL[perfil.papel]} disabled readOnly ajuda="O papel só pode ser alterado pelo administrador." />
          <div>
            <Button type="submit" aCarregar={aEnviar}>
              Guardar
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

function AlterarPalavraPasse() {
  const { definirPalavraPasse } = useAuth()
  const [palavraPasse, setPalavraPasse] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erros, setErros] = useState<{ palavraPasse?: string; confirmacao?: string }>({})
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string }>()
  const [aEnviar, setAEnviar] = useState(false)

  async function guardar(e: FormEvent) {
    e.preventDefault()
    const novos = {
      palavraPasse: validarPalavraPasse(palavraPasse),
      confirmacao: validarConfirmacao(palavraPasse, confirmacao),
    }
    setErros(novos)
    setMsg(undefined)
    if (novos.palavraPasse || novos.confirmacao) return
    setAEnviar(true)
    try {
      await definirPalavraPasse(palavraPasse)
      setPalavraPasse('')
      setConfirmacao('')
      setMsg({ tipo: 'sucesso', texto: 'Palavra-passe alterada.' })
    } catch (err) {
      setMsg({ tipo: 'erro', texto: (err as Error).message })
    } finally {
      setAEnviar(false)
    }
  }

  return (
    <Card>
      <CardHeader titulo="Alterar palavra-passe" />
      <CardBody>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {msg && <Mensagem {...msg} />}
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
          <div>
            <Button type="submit" aCarregar={aEnviar}>
              Alterar palavra-passe
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

export function Perfil() {
  return (
    <>
      <PageHeader titulo="O meu perfil" descricao="Dados da conta e segurança." />
      <div className="grid gap-6 lg:grid-cols-2">
        <DadosConta />
        <AlterarPalavraPasse />
      </div>
      <div className="mt-6">
        <CartaoPush />
      </div>
    </>
  )
}
