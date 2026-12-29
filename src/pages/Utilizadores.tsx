import { useCallback, useMemo, useState } from 'react'
import { ROTULOS_PAPEL } from '../app/navegacao'
import { useAuth } from '../auth/contexto'
import {
  Aviso,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  Dialogo,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  type Coluna,
} from '../components/ui'
import { useAtualizarUtilizador, useUtilizadores } from '../features/utilizadores/api'
import { DialogoCriarUtilizador } from '../features/utilizadores/DialogoCriarUtilizador'
import {
  contarUtilizadores,
  FILTRO_INICIAL,
  filtrarUtilizadores,
  type FiltroUtilizadores,
} from '../features/utilizadores/filtro'
import type { Papel, Perfil } from '../lib/database.types'

const PAPEIS: Papel[] = ['utilizador', 'responsavel', 'administrador']

const DESCRICAO_PAPEL: Record<Papel, string> = {
  utilizador: 'Consulta ferramentas, regista levantamentos e devoluções próprias e cria reservas.',
  responsavel:
    'Tudo o que o utilizador faz, mais gerir ferramentas, atribuir posse, manutenção, alertas, dashboard, auditoria e exportações.',
  administrador: 'Tudo o que o responsável faz, mais gerir contas e papéis.',
}

type AcaoPendente =
  | { tipo: 'papel'; perfil: Perfil; papel: Papel }
  | { tipo: 'estado'; perfil: Perfil; ativo: boolean }

export function Utilizadores() {
  const { perfil: eu } = useAuth()
  const { data: lista = [], isPending, error } = useUtilizadores()
  const atualizar = useAtualizarUtilizador()
  const [filtro, setFiltro] = useState<FiltroUtilizadores>(FILTRO_INICIAL)
  const [pendente, setPendente] = useState<AcaoPendente | null>(null)
  const [aCriar, setACriar] = useState(false)
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null)

  const filtrados = useMemo(() => filtrarUtilizadores(lista, filtro), [lista, filtro])
  const contagens = useMemo(() => contarUtilizadores(lista), [lista])

  const cancelar = useCallback(() => setPendente(null), [])

  function confirmar() {
    if (!pendente) return
    const { perfil } = pendente
    const alteracao =
      pendente.tipo === 'papel' ? { id: perfil.id, papel: pendente.papel } : { id: perfil.id, ativo: pendente.ativo }
    atualizar.mutate(alteracao, {
      onSuccess: () => {
        setMensagem({
          tipo: 'sucesso',
          texto:
            pendente.tipo === 'papel'
              ? `${perfil.nome} passou a ${ROTULOS_PAPEL[pendente.papel]}.`
              : `A conta de ${perfil.nome} foi ${pendente.ativo ? 'reativada' : 'desativada'}.`,
        })
        setPendente(null)
      },
      onError: (e) => {
        setMensagem({ tipo: 'erro', texto: e.message })
        setPendente(null)
      },
    })
  }

  const colunas: Coluna<Perfil>[] = [
    {
      chave: 'nome',
      titulo: 'Nome',
      ocultarEmCartao: true,
      render: (p) => (
        <span className="font-semibold text-marinho">
          {p.nome}
          {p.id === eu?.id && <span className="ml-2 text-xs font-normal text-texto-suave">(a sua conta)</span>}
        </span>
      ),
    },
    { chave: 'email', titulo: 'Email', render: (p) => <span className="break-all">{p.email}</span> },
    {
      chave: 'papel',
      titulo: 'Papel',
      render: (p) => (
        <select
          aria-label={`Papel de ${p.nome}`}
          value={p.papel}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setPendente({ tipo: 'papel', perfil: p, papel: e.target.value as Papel })}
          className="h-9 rounded-base border border-linha bg-superficie px-2 text-sm focus:border-destaque focus:outline-none"
        >
          {PAPEIS.map((papel) => (
            <option key={papel} value={papel}>
              {ROTULOS_PAPEL[papel]}
            </option>
          ))}
        </select>
      ),
    },
    {
      chave: 'estado',
      titulo: 'Estado',
      render: (p) =>
        p.ativo ? <StatusBadge estado="disponivel" texto="Ativa" /> : <StatusBadge estado="indisponivel" texto="Desativada" />,
    },
    {
      chave: 'acoes',
      titulo: 'Ações',
      className: 'text-right',
      render: (p) =>
        p.id === eu?.id ? (
          <span className="text-xs text-texto-suave">Sem ações na própria conta</span>
        ) : (
          <Button
            tamanho="sm"
            variante={p.ativo ? 'secundario' : 'primario'}
            onClick={() => setPendente({ tipo: 'estado', perfil: p, ativo: !p.ativo })}
          >
            {p.ativo ? 'Desativar' : 'Reativar'}
          </Button>
        ),
    },
  ]

  const resumo = [
    { rotulo: 'Administradores', valor: contagens.administrador },
    { rotulo: 'Responsáveis', valor: contagens.responsavel },
    { rotulo: 'Utilizadores', valor: contagens.utilizador },
    { rotulo: 'Desativadas', valor: contagens.desativadas },
  ]

  return (
    <>
      <PageHeader
        titulo="Utilizadores"
        descricao="Só o administrador cria contas, aqui. Todas as contas novas entram como utilizador e pode promovê-las a responsável ou administrador, ou desativá-las."
        acoes={<Button onClick={() => setACriar(true)}>Criar utilizador</Button>}
      />

      {mensagem && (
        <Aviso tipo={mensagem.tipo} aoFechar={() => setMensagem(null)} className="mb-4">
          {mensagem.texto}
        </Aviso>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {resumo.map((r) => (
          <Card key={r.rotulo} className="border-t-[3px] border-t-marinho">
            <CardBody>
              <div className="rotulo text-xs text-texto-suave">{r.rotulo}</div>
              <div className="mt-1 font-display text-3xl font-semibold text-marinho">{r.valor}</div>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader titulo="Contas" descricao={`${filtrados.length} de ${contagens.total} contas`} />
        <div className="grid gap-3 border-b border-linha px-4 py-4 sm:grid-cols-3 sm:px-5">
          <Input
            rotulo="Pesquisar"
            type="search"
            placeholder="Nome ou email"
            value={filtro.pesquisa}
            onChange={(e) => setFiltro({ ...filtro, pesquisa: e.target.value })}
          />
          <Select
            rotulo="Papel"
            value={filtro.papel}
            onChange={(e) => setFiltro({ ...filtro, papel: e.target.value as FiltroUtilizadores['papel'] })}
          >
            <option value="todos">Todos</option>
            {PAPEIS.map((p) => (
              <option key={p} value={p}>
                {ROTULOS_PAPEL[p]}
              </option>
            ))}
          </Select>
          <Select
            rotulo="Estado"
            value={filtro.estado}
            onChange={(e) => setFiltro({ ...filtro, estado: e.target.value as FiltroUtilizadores['estado'] })}
          >
            <option value="todos">Todas</option>
            <option value="ativas">Ativas</option>
            <option value="desativadas">Desativadas</option>
          </Select>
        </div>
        {error ? (
          <div className="p-4">
            <Aviso tipo="erro">{error.message}</Aviso>
          </div>
        ) : (
          <DataTable
            colunas={colunas}
            linhas={filtrados}
            chaveLinha={(p) => p.id}
            tituloCartao={(p) => (
              <>
                {p.nome}
                {p.id === eu?.id && <span className="ml-2 text-xs font-normal text-texto-suave">(a sua conta)</span>}
              </>
            )}
            aCarregar={isPending}
            vazio="Nenhuma conta corresponde aos filtros."
          />
        )}
      </Card>

      {aCriar && <DialogoCriarUtilizador remetente={eu?.nome} aoFechar={() => setACriar(false)} />}
      <Dialogo
        aberto={pendente !== null}
        titulo={pendente?.tipo === 'papel' ? 'Alterar papel' : pendente?.ativo ? 'Reativar conta' : 'Desativar conta'}
        textoConfirmar={pendente?.tipo === 'papel' ? 'Alterar papel' : pendente?.ativo ? 'Reativar' : 'Desativar'}
        perigo={pendente?.tipo === 'estado' && !pendente.ativo}
        aProcessar={atualizar.isPending}
        aoConfirmar={confirmar}
        aoCancelar={cancelar}
      >
        {pendente?.tipo === 'papel' && (
          <>
            <p>
              Alterar o papel de <strong>{pendente.perfil.nome}</strong> de {ROTULOS_PAPEL[pendente.perfil.papel]} para{' '}
              <strong>{ROTULOS_PAPEL[pendente.papel]}</strong>?
            </p>
            <p className="mt-2 text-texto-suave">{DESCRICAO_PAPEL[pendente.papel]}</p>
            {pendente.perfil.id === eu?.id && pendente.papel !== 'administrador' && (
              <Aviso tipo="erro" className="mt-3">
                Está a alterar a sua própria conta. Vai deixar de ter acesso à gestão de utilizadores.
              </Aviso>
            )}
          </>
        )}
        {pendente?.tipo === 'estado' && (
          <p>
            {pendente.ativo ? (
              <>
                A conta de <strong>{pendente.perfil.nome}</strong> volta a ter acesso à aplicação.
              </>
            ) : (
              <>
                A conta de <strong>{pendente.perfil.nome}</strong> deixa de ter acesso à aplicação. O histórico de
                utilizações mantém-se.
              </>
            )}
          </p>
        )}
      </Dialogo>
    </>
  )
}
