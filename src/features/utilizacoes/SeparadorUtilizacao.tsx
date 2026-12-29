import { useMemo, useState } from 'react'
import { Aviso, Button, Card, CardHeader, DataTable, Input, Select, StatusBadge, type Coluna } from '../../components/ui'
import { formatarDataHoraCurta } from '../../lib/datas'
import { useUtilizacoesFerramenta } from './api'
import {
  FILTRO_UTILIZACOES_INICIAL,
  filtrarUtilizacoes,
  haFiltrosUtilizacoes,
  pessoasDistintas,
  type FiltroUtilizacoes,
} from './filtro'
import { duracaoUtilizacao, emAtraso, textoPrevisao, type UtilizacaoDetalhada } from './modelo'

const colunas: Coluna<UtilizacaoDetalhada>[] = [
  {
    chave: 'utilizador',
    titulo: 'Utilizador',
    ocultarEmCartao: true,
    render: (u) => (
      <span className="font-semibold text-marinho">
        {u.externo ? `Filial, agente ou departamento (atribuída por ${u.utilizador?.nome ?? 'conta removida'})` : (u.utilizador?.nome ?? 'Conta removida')}
      </span>
    ),
  },
  {
    chave: 'estado',
    titulo: 'Estado',
    render: (u) => {
      if (u.devolvido_em) return <StatusBadge estado="disponivel" texto="Devolvida" />
      if (emAtraso(u)) return <StatusBadge estado="indisponivel" texto="Em atraso" />
      return <StatusBadge estado="em_uso" texto="Em curso" />
    },
  },
  { chave: 'inicio', titulo: 'Levantada', render: (u) => formatarDataHoraCurta(u.inicio) },
  { chave: 'previsao', titulo: 'Previsão', render: (u) => textoPrevisao(u) },
  { chave: 'devolvido', titulo: 'Devolvida', render: (u) => (u.devolvido_em ? formatarDataHoraCurta(u.devolvido_em) : '-') },
  { chave: 'duracao', titulo: 'Duração', render: (u) => duracaoUtilizacao(u) },
  {
    chave: 'registado',
    titulo: 'Registado por',
    render: (u) => (u.registado && u.registado.id !== u.utilizador?.id ? u.registado.nome : '-'),
  },
  {
    chave: 'notas',
    titulo: 'Notas',
    render: (u) => {
      const partes = [u.notas, u.notas_devolucao && `Devolução: ${u.notas_devolucao}`].filter(Boolean)
      return partes.length ? <span className="whitespace-pre-line">{partes.join('\n')}</span> : '-'
    },
  },
]

export function SeparadorUtilizacao({ ferramentaId }: { ferramentaId: string }) {
  const { data = [], isPending, error } = useUtilizacoesFerramenta(ferramentaId)
  const [filtro, setFiltro] = useState<FiltroUtilizacoes>(FILTRO_UTILIZACOES_INICIAL)
  const filtradas = useMemo(() => filtrarUtilizacoes(data, filtro), [data, filtro])
  const utilizadores = useMemo(() => pessoasDistintas(data.map((u) => u.utilizador)), [data])
  const registadores = useMemo(() => pessoasDistintas(data.map((u) => u.registado)), [data])
  if (error) return <Aviso tipo="erro">{error.message}</Aviso>

  const alterar = <K extends keyof FiltroUtilizacoes>(chave: K, valor: FiltroUtilizacoes[K]) =>
    setFiltro((f) => ({ ...f, [chave]: valor }))
  const comFiltros = haFiltrosUtilizacoes(filtro)

  return (
    <Card>
      <CardHeader
        titulo="Histórico de utilização"
        descricao={comFiltros ? `${filtradas.length} de ${data.length} registos` : `${data.length} registos`}
        acoes={
          comFiltros ? (
            <Button variante="secundario" tamanho="sm" onClick={() => setFiltro(FILTRO_UTILIZACOES_INICIAL)}>
              Limpar filtros
            </Button>
          ) : undefined
        }
      />
      <div className="grid gap-3 border-b border-linha px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-3">
        <Select rotulo="Utilizador" value={filtro.utilizadorId} onChange={(e) => alterar('utilizadorId', e.target.value)}>
          <option value="todos">Todos</option>
          {utilizadores.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </Select>
        <Select
          rotulo="Estado"
          value={filtro.estado}
          onChange={(e) => alterar('estado', e.target.value as FiltroUtilizacoes['estado'])}
        >
          <option value="todos">Todos</option>
          <option value="em_curso">Em curso</option>
          <option value="em_atraso">Em atraso</option>
          <option value="devolvida">Devolvida</option>
        </Select>
        <Select rotulo="Registado por" value={filtro.registadoId} onChange={(e) => alterar('registadoId', e.target.value)}>
          <option value="todos">Todos</option>
          {registadores.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </Select>
        <Input
          rotulo="Levantada desde"
          type="date"
          value={filtro.levantadaDesde}
          max={filtro.levantadaAte || undefined}
          onChange={(e) => alterar('levantadaDesde', e.target.value)}
        />
        <Input
          rotulo="Levantada até"
          type="date"
          value={filtro.levantadaAte}
          min={filtro.levantadaDesde || undefined}
          onChange={(e) => alterar('levantadaAte', e.target.value)}
        />
        <Input
          rotulo="Notas"
          type="search"
          placeholder="Texto nas notas"
          value={filtro.notas}
          onChange={(e) => alterar('notas', e.target.value)}
        />
      </div>
      <DataTable
        colunas={colunas}
        linhas={filtradas}
        chaveLinha={(u) => u.id}
        tituloCartao={(u) => (u.externo ? 'Filial, agente ou departamento' : (u.utilizador?.nome ?? 'Conta removida'))}
        aCarregar={isPending}
        vazio={data.length > 0 ? 'Nenhum registo corresponde aos filtros.' : 'Esta ferramenta ainda não foi utilizada.'}
      />
    </Card>
  )
}