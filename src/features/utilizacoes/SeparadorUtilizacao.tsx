import { Aviso, Card, CardHeader, DataTable, StatusBadge, type Coluna } from '../../components/ui'
import { formatarDataHoraCurta } from '../../lib/datas'
import { useUtilizacoesFerramenta } from './api'
import { duracaoUtilizacao, emAtraso, textoPrevisao, type UtilizacaoDetalhada } from './modelo'

const colunas: Coluna<UtilizacaoDetalhada>[] = [
  {
    chave: 'utilizador',
    titulo: 'Utilizador',
    ocultarEmCartao: true,
    render: (u) => <span className="font-semibold text-marinho">{u.utilizador?.nome ?? 'Conta removida'}</span>,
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
  if (error) return <Aviso tipo="erro">{error.message}</Aviso>

  return (
    <Card>
      <CardHeader titulo="Histórico de utilização" descricao={`${data.length} registos`} />
      <DataTable
        colunas={colunas}
        linhas={data}
        chaveLinha={(u) => u.id}
        tituloCartao={(u) => u.utilizador?.nome ?? 'Conta removida'}
        aCarregar={isPending}
        vazio="Esta ferramenta ainda não foi utilizada."
      />
    </Card>
  )
}
