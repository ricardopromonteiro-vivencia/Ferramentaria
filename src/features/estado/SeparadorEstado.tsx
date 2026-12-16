import { Aviso, Card, CardHeader, DataTable, StatusBadge, type Coluna } from '../../components/ui'
import { formatarDataHoraCurta } from '../../lib/datas'
import { useHistoricoEstado } from './api'
import { descreverEvento, type EventoEstado } from './modelo'

const colunas: Coluna<EventoEstado>[] = [
  { chave: 'data', titulo: 'Data', render: (e) => formatarDataHoraCurta(e.criado_em) },
  {
    chave: 'evento',
    titulo: 'Evento',
    ocultarEmCartao: true,
    render: (e) => {
      const { titulo, detalhe } = descreverEvento(e)
      return (
        <span className="flex flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2 font-semibold text-marinho">
            {titulo}
            {e.tipo === 'disponibilidade' && e.estado_novo === 'indisponivel' && (
              <StatusBadge estado="indisponivel" texto="Indisponível" />
            )}
          </span>
          {detalhe && <span className="text-xs text-texto-suave">{detalhe}</span>}
        </span>
      )
    },
  },
  { chave: 'nota', titulo: 'Nota', render: (e) => (e.nota ? <span className="whitespace-pre-line">{e.nota}</span> : '-') },
  { chave: 'autor', titulo: 'Registado por', render: (e) => e.autor?.nome ?? '-' },
]

export function SeparadorEstado({ ferramentaId }: { ferramentaId: string }) {
  const { data = [], isPending, error } = useHistoricoEstado(ferramentaId)
  if (error) return <Aviso tipo="erro">{error.message}</Aviso>

  return (
    <Card>
      <CardHeader titulo="Histórico de estado" descricao="Indisponibilidade e estado de conservação, do mais recente para o mais antigo." />
      <DataTable
        colunas={colunas}
        linhas={data}
        chaveLinha={(e) => e.id}
        tituloCartao={(e) => descreverEvento(e).titulo}
        aCarregar={isPending}
        vazio="Ainda não há registos de estado."
      />
    </Card>
  )
}
