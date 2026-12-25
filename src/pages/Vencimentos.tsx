import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Aviso,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  PageHeader,
  Select,
  StatusBadge,
  type Coluna,
} from '../components/ui'
import { useTodosAlertas } from '../features/manutencao/api'
import {
  contarNiveis,
  descreverPrazo,
  ESTADO_UI,
  FILTRO_VENCIMENTOS_INICIAL,
  filtrarVencimentos,
  formatarDias,
  ROTULOS_TIPO_ALERTA,
  type AlertaComFerramenta,
  type FiltroVencimentos,
  type NivelAlerta,
} from '../features/manutencao/modelo'
import { formatarDataLocal } from '../lib/datas'
import type { TipoAlerta } from '../lib/database.types'

type Linha = AlertaComFerramenta & { nivel: NivelAlerta; dias: number }

const colunas: Coluna<Linha>[] = [
  {
    chave: 'ferramenta',
    titulo: 'Ferramenta',
    ocultarEmCartao: true,
    render: (a) => (
      <Link to={`/ferramentas/${a.ferramenta_id}?separador=manutencao`} className="font-semibold text-marinho hover:underline">
        {a.ferramenta?.nome}
      </Link>
    ),
  },
  { chave: 'codigo', titulo: 'Código', render: (a) => <span className="font-mono text-xs">{a.ferramenta?.codigo_interno}</span> },
  {
    chave: 'dono',
    titulo: 'Pertence a',
    render: (a) => (a.ferramenta?.dono ? `Pessoal: ${a.ferramenta.dono.nome}` : 'Ferramentaria'),
  },
  { chave: 'tipo', titulo: 'Tipo', render: (a) => ROTULOS_TIPO_ALERTA[a.tipo] },
  { chave: 'vencimento', titulo: 'Vencimento', render: (a) => formatarDataLocal(a.data_vencimento) },
  {
    chave: 'prazo',
    titulo: 'Prazo',
    render: (a) => <StatusBadge estado={ESTADO_UI[a.nivel]} texto={descreverPrazo(a.dias)} />,
  },
  { chave: 'avisos', titulo: 'Avisos', render: (a) => formatarDias(a.dias_antecedencia) },
]

export function Vencimentos() {
  const navegar = useNavigate()
  const [hoje] = useState(() => new Date())
  const { data = [], isPending, error } = useTodosAlertas()
  const [filtro, setFiltro] = useState<FiltroVencimentos>(FILTRO_VENCIMENTOS_INICIAL)

  // Contagens sobre todos os alertas ativos, para o resumo não mudar com os filtros
  const todos = useMemo(() => filtrarVencimentos(data, FILTRO_VENCIMENTOS_INICIAL, hoje), [data, hoje])
  const linhas = useMemo(() => filtrarVencimentos(data, filtro, hoje), [data, filtro, hoje])
  const contagens = contarNiveis(todos)

  const resumo: Array<{ rotulo: string; nivel: NivelAlerta; classe: string }> = [
    { rotulo: 'Vencidos', nivel: 'vencido', classe: 'border-t-indisponivel' },
    { rotulo: 'A vencer', nivel: 'a_vencer', classe: 'border-t-a-vencer' },
    { rotulo: 'Em dia', nivel: 'em_dia', classe: 'border-t-disponivel' },
  ]

  return (
    <>
      <PageHeader
        titulo="A vencer e vencidos"
        descricao="Inspeções, licenças e manutenções com data de vencimento, dos mais urgentes para os menos urgentes."
      />

      <div className="mb-6 grid grid-cols-3 gap-3">
        {resumo.map((r) => (
          <button
            key={r.nivel}
            type="button"
            onClick={() => setFiltro((f) => ({ ...f, nivel: f.nivel === r.nivel ? 'todos' : r.nivel }))}
            aria-pressed={filtro.nivel === r.nivel}
            className="text-left"
          >
            <Card className={`border-t-[3px] ${r.classe} ${filtro.nivel === r.nivel ? 'ring-2 ring-destaque' : ''}`}>
              <CardBody>
                <div className="rotulo text-xs text-texto-suave">{r.rotulo}</div>
                <div className="mt-1 font-display text-3xl font-semibold text-marinho">{isPending ? '...' : contagens[r.nivel]}</div>
              </CardBody>
            </Card>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader titulo="Alertas" descricao={`${linhas.length} de ${todos.length} alertas ativos`} />
        <div className="grid gap-3 border-b border-linha px-4 py-4 sm:grid-cols-2 sm:px-5">
          <Select
            rotulo="Tipo"
            value={filtro.tipo}
            onChange={(e) => setFiltro({ ...filtro, tipo: e.target.value as TipoAlerta | 'todos' })}
          >
            <option value="todos">Todos</option>
            {(Object.keys(ROTULOS_TIPO_ALERTA) as TipoAlerta[]).map((t) => (
              <option key={t} value={t}>
                {ROTULOS_TIPO_ALERTA[t]}
              </option>
            ))}
          </Select>
          <Select
            rotulo="Prazo"
            value={filtro.nivel}
            onChange={(e) => setFiltro({ ...filtro, nivel: e.target.value as NivelAlerta | 'todos' })}
          >
            <option value="todos">Todos</option>
            <option value="vencido">Vencidos</option>
            <option value="a_vencer">A vencer</option>
            <option value="em_dia">Em dia</option>
          </Select>
        </div>
        {error ? (
          <div className="p-4">
            <Aviso tipo="erro">{error.message}</Aviso>
          </div>
        ) : (
          <DataTable
            colunas={colunas}
            linhas={linhas}
            chaveLinha={(a) => a.id}
            tituloCartao={(a) => a.ferramenta?.nome}
            aoClicar={(a) => navegar(`/ferramentas/${a.ferramenta_id}?separador=manutencao`)}
            aCarregar={isPending}
            vazio={
              todos.length === 0
                ? 'Ainda não há alertas. Crie-os na ficha de cada ferramenta, no separador Manutenção.'
                : 'Nenhum alerta corresponde aos filtros.'
            }
          />
        )}
      </Card>
    </>
  )
}
