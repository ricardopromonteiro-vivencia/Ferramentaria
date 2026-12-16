import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Aviso,
  Button,
  Card,
  CardBody,
  CardHeader,
  Dialogo,
  Input,
  PageHeader,
} from '../../components/ui'
import { useCategorias, useFerramentas, useGuardarCategoria, useRemoverCategoria } from '../../features/ferramentas/api'
import type { Categoria } from '../../lib/database.types'
import { ErroApp } from '../../lib/erros'

function mensagemErro(e: Error): string {
  if (e instanceof ErroApp && e.codigo === '23505') return 'Já existe uma categoria com este nome.'
  if (e instanceof ErroApp && (e.codigo === '23001' || e.codigo === '23503')) return 'Não é possível remover: há ferramentas nesta categoria.'
  return e.message
}

export function Categorias() {
  const { data: categorias = [], isPending, error } = useCategorias()
  const { data: ferramentas = [] } = useFerramentas()
  const guardar = useGuardarCategoria()
  const remover = useRemoverCategoria()
  const [nova, setNova] = useState('')
  const [erroNova, setErroNova] = useState<string>()
  const [emEdicao, setEmEdicao] = useState<{ id: string; nome: string } | null>(null)
  const [aRemover, setARemover] = useState<Categoria | null>(null)
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null)

  const contagem = (id: string) => ferramentas.filter((f) => f.categoria_id === id).length

  function criar(e: FormEvent) {
    e.preventDefault()
    if (!nova.trim()) {
      setErroNova('Indique o nome da categoria.')
      return
    }
    setErroNova(undefined)
    guardar.mutate(
      { nome: nova },
      {
        onSuccess: () => {
          setMensagem({ tipo: 'sucesso', texto: `Categoria "${nova.trim()}" criada.` })
          setNova('')
        },
        onError: (err) => setErroNova(mensagemErro(err)),
      },
    )
  }

  function guardarEdicao(e: FormEvent) {
    e.preventDefault()
    if (!emEdicao || !emEdicao.nome.trim()) return
    guardar.mutate(emEdicao, {
      onSuccess: () => {
        setMensagem({ tipo: 'sucesso', texto: 'Categoria atualizada.' })
        setEmEdicao(null)
      },
      onError: (err) => setMensagem({ tipo: 'erro', texto: mensagemErro(err) }),
    })
  }

  function confirmarRemover() {
    if (!aRemover) return
    remover.mutate(aRemover.id, {
      onSuccess: () => setMensagem({ tipo: 'sucesso', texto: `Categoria "${aRemover.nome}" removida.` }),
      onError: (err) => setMensagem({ tipo: 'erro', texto: mensagemErro(err) }),
      onSettled: () => setARemover(null),
    })
  }

  return (
    <>
      <div className="mb-3">
        <Link to="/ferramentas" className="rotulo text-xs text-destaque hover:underline">
          Voltar às ferramentas
        </Link>
      </div>
      <PageHeader titulo="Categorias" descricao="Categorias usadas para organizar as ferramentas." />

      {mensagem && (
        <Aviso tipo={mensagem.tipo} aoFechar={() => setMensagem(null)} className="mb-4">
          {mensagem.texto}
        </Aviso>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader titulo="Nova categoria" />
          <CardBody>
            <form onSubmit={criar} noValidate className="flex flex-col gap-4">
              <Input rotulo="Nome" value={nova} onChange={(e) => setNova(e.target.value)} erro={erroNova} maxLength={80} />
              <div>
                <Button type="submit" aCarregar={guardar.isPending && !emEdicao}>
                  Criar categoria
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader titulo="Lista" descricao={`${categorias.length} categorias`} />
          {error ? (
            <div className="p-4">
              <Aviso tipo="erro">{error.message}</Aviso>
            </div>
          ) : isPending ? (
            <p className="px-4 py-8 text-center text-sm text-texto-suave">A carregar...</p>
          ) : categorias.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-texto-suave">Ainda não há categorias.</p>
          ) : (
            <ul className="divide-y divide-linha">
              {categorias.map((c) => (
                <li key={c.id} className="px-4 py-3 sm:px-5">
                  {emEdicao?.id === c.id ? (
                    <form onSubmit={guardarEdicao} className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <div className="flex-1">
                        <Input
                          rotulo={`Novo nome de ${c.nome}`}
                          value={emEdicao.nome}
                          maxLength={80}
                          onChange={(e) => setEmEdicao({ ...emEdicao, nome: e.target.value })}
                          autoFocus
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button type="submit" tamanho="sm" aCarregar={guardar.isPending}>
                          Guardar
                        </Button>
                        <Button tamanho="sm" variante="secundario" onClick={() => setEmEdicao(null)}>
                          Cancelar
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-marinho">{c.nome}</div>
                        <div className="text-xs text-texto-suave">{contagem(c.id)} ferramentas</div>
                      </div>
                      <div className="flex gap-2">
                        <Button tamanho="sm" variante="secundario" onClick={() => setEmEdicao({ id: c.id, nome: c.nome })}>
                          Renomear
                        </Button>
                        <Button
                          tamanho="sm"
                          variante="fantasma"
                          onClick={() => setARemover(c)}
                          disabled={contagem(c.id) > 0}
                          title={contagem(c.id) > 0 ? 'Tem ferramentas associadas' : undefined}
                        >
                          Remover
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Dialogo
        aberto={aRemover !== null}
        titulo="Remover categoria"
        textoConfirmar="Remover"
        perigo
        aProcessar={remover.isPending}
        aoConfirmar={confirmarRemover}
        aoCancelar={() => setARemover(null)}
      >
        <p>
          Remover a categoria <strong>{aRemover?.nome}</strong>?
        </p>
      </Dialogo>
    </>
  )
}
