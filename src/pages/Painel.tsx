import { useMemo, useState, type ReactNode } from 'react'
import { addDays } from 'date-fns'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Aviso, Card, CardBody, CardHeader, Input, PageHeader, Select } from '../components/ui'
import { BotaoPdf } from '../features/exportacao/BotoesExportar'
import { nomeFicheiro } from '../features/exportacao/tabela'
import { useDashboard } from '../features/dashboard/api'
import {
  formatarPercentagem,
  formatarSegundos,
  larguraBarra,
  periodoDeDatas,
  periodoPredefinido,
  ROTULOS_PERIODO,
  validarPeriodo,
  type Dashboard,
  type PredefinicaoPeriodo,
} from '../features/dashboard/modelo'
import { ROTULOS_MOTIVO } from '../features/ferramentas/modelo'
import { formatarData, formatarDataHoraCurta, formatarDataLocal } from '../lib/datas'
import type { MotivoIndisponibilidade } from '../lib/database.types'

const COR_PRINCIPAL = '#002060'
const COR_SECUNDARIA = '#5B7BB5'

function Indicador({ rotulo, valor, nota }: { rotulo: string; valor: ReactNode; nota?: string }) {
  return (
    <Card>
      <CardBody>
        <div className="rotulo text-xs text-texto-suave">{rotulo}</div>
        <div className="mt-1 font-display text-3xl font-semibold text-marinho">{valor}</div>
        {nota && <div className="mt-1 text-xs text-texto-suave">{nota}</div>}
      </CardBody>
    </Card>
  )
}

type ItemBarra = { chave: string; titulo: ReactNode; valor: number; texto: string }

/** Lista de barras horizontais em CSS: legível em ecrãs pequenos. */
function ListaBarras({ itens, vazio }: { itens: ItemBarra[]; vazio: string }) {
  if (itens.length === 0) return <p className="px-4 py-6 text-sm text-texto-suave sm:px-5">{vazio}</p>
  const maximo = Math.max(...itens.map((i) => i.valor))
  return (
    <ol className="divide-y divide-linha">
      {itens.map((i) => (
        <li key={i.chave} className="px-4 py-3 sm:px-5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-semibold text-marinho">{i.titulo}</span>
            <span className="shrink-0 text-texto-suave">{i.texto}</span>
          </div>
          <div className="mt-2 h-2 bg-fundo" aria-hidden="true">
            <div className="h-2 bg-marinho" style={{ width: `${larguraBarra(i.valor, maximo)}%` }} />
          </div>
        </li>
      ))}
    </ol>
  )
}

function Grafico({ dados, chave, nome, cor, formatar }: {
  dados: Array<Record<string, string | number>>
  chave: string
  nome: string
  cor: string
  formatar?: (v: number) => string
}) {
  return (
    <div className="h-64 px-2 py-4 sm:px-4" role="img" aria-label={`Gráfico: ${nome}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={40} tickFormatter={formatar} />
          <Tooltip formatter={(v) => (formatar ? formatar(Number(v)) : String(v))} />
          <Bar dataKey={chave} name={nome} fill={cor} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function Conteudo({ d }: { d: Dashboard }) {
  const serie = useMemo(
    () =>
      d.serie.pontos.map((p) => ({
        rotulo: formatarDataLocal(p.dia).slice(0, 5),
        requisicoes: p.requisicoes,
      })),
    [d.serie.pontos],
  )
  const categorias = d.por_categoria.map((c) => ({
    rotulo: c.categoria,
    horas: Math.round(((c.tempo_medio_segundos ?? 0) / 3600) * 10) / 10,
  }))
  const motivos = Object.entries(d.indisponiveis_por_motivo).map(([m, n]) => ({
    rotulo: ROTULOS_MOTIVO[m as MotivoIndisponibilidade] ?? m,
    ferramentas: n,
  }))
  const r = d.resumo

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador rotulo="Requisições" valor={r.requisicoes} nota={`${r.concluidas} concluídas, ${r.em_curso} em curso`} />
        <Indicador rotulo="Tempo médio de utilização" valor={formatarSegundos(r.tempo_medio_segundos)} nota="Só requisições já devolvidas" />
        <Indicador rotulo="Taxa de ocupação" valor={formatarPercentagem(r.ocupacao)} nota="Tempo em uso sobre o tempo disponível" />
        <Indicador
          rotulo="Ferramentas"
          valor={r.ferramentas_total}
          nota={`${r.ferramentas_em_uso} em uso, ${r.ferramentas_disponiveis} disponíveis, ${r.ferramentas_indisponiveis} indisponíveis`}
        />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader titulo="Requisições ao longo do tempo" descricao={d.serie.granularidade === 'semana' ? 'Por semana' : 'Por dia'} />
          {serie.length === 0 ? (
            <p className="px-4 py-6 text-sm text-texto-suave">Sem dados no período.</p>
          ) : (
            <Grafico dados={serie} chave="requisicoes" nome="Requisições" cor={COR_PRINCIPAL} />
          )}
        </Card>
        <Card>
          <CardHeader titulo="Tempo médio por categoria" descricao="Em horas, requisições devolvidas" />
          {categorias.length === 0 ? (
            <p className="px-4 py-6 text-sm text-texto-suave">Sem dados no período.</p>
          ) : (
            <Grafico dados={categorias} chave="horas" nome="Horas" cor={COR_SECUNDARIA} />
          )}
        </Card>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader titulo="Ferramentas mais requisitadas" descricao="As 10 com mais requisições no período" />
          <ListaBarras
            vazio="Sem requisições no período."
            itens={d.mais_requisitadas.map((f) => ({
              chave: f.ferramenta_id,
              titulo: <Link to={`/ferramentas/${f.ferramenta_id}`} className="hover:underline">{f.nome}</Link>,
              valor: f.requisicoes,
              texto: `${f.requisicoes} req. | média ${formatarSegundos(f.tempo_medio_segundos)}`,
            }))}
          />
        </Card>
        <Card>
          <CardHeader titulo="Utilizadores com mais requisições" descricao="Os 10 com mais requisições no período" />
          <ListaBarras
            vazio="Sem requisições no período."
            itens={d.por_utilizador.map((u) => ({
              chave: u.utilizador_id,
              titulo: u.nome,
              valor: u.requisicoes,
              texto: `${u.requisicoes} req. | ${formatarSegundos(u.tempo_total_segundos)}`,
            }))}
          />
        </Card>
      </div>

      <h2 className="mb-3 text-lg">Situação atual</h2>
      <p className="mb-3 text-sm text-texto-suave">Estes blocos mostram o estado de hoje e não dependem do período escolhido.</p>
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader titulo="Devoluções em atraso" descricao={`${d.atrasos.total} ferramentas`} />
          {d.atrasos.lista.length === 0 ? (
            <p className="px-4 py-6 text-sm text-texto-suave sm:px-5">Nenhuma devolução em atraso.</p>
          ) : (
            <ul className="divide-y divide-linha">
              {d.atrasos.lista.map((a) => (
                <li key={a.ferramenta_id} className="px-4 py-3 text-sm sm:px-5">
                  <Link to={`/ferramentas/${a.ferramenta_id}`} className="font-semibold text-marinho hover:underline">{a.nome}</Link>
                  <div className="text-texto-suave">
                    {a.utilizador ?? 'Utilizador desconhecido'} | devia ter sido devolvida em {formatarDataHoraCurta(a.devolucao_prevista)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader titulo="Indisponíveis por motivo" />
          {motivos.length === 0 ? (
            <p className="px-4 py-6 text-sm text-texto-suave sm:px-5">Nenhuma ferramenta indisponível.</p>
          ) : (
            <Grafico dados={motivos} chave="ferramentas" nome="Ferramentas" cor={COR_PRINCIPAL} />
          )}
        </Card>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader titulo="Vencimentos" descricao="Inspeções, licenças e manutenções" />
          <CardBody>
            <dl className="grid grid-cols-3 gap-3 text-center">
              <div><dt className="rotulo text-xs text-texto-suave">Vencidos</dt><dd className="font-display text-2xl text-indisponivel">{d.vencimentos.vencidos}</dd></div>
              <div><dt className="rotulo text-xs text-texto-suave">A vencer</dt><dd className="font-display text-2xl text-a-vencer">{d.vencimentos.a_vencer}</dd></div>
              <div><dt className="rotulo text-xs text-texto-suave">Em dia</dt><dd className="font-display text-2xl text-disponivel">{d.vencimentos.em_dia}</dd></div>
            </dl>
            <Link to="/vencimentos" className="mt-4 inline-block text-sm font-semibold text-marinho hover:underline">Ver todos os vencimentos</Link>
          </CardBody>
        </Card>
        <Card>
          <CardHeader titulo="Sem utilização no período" descricao={`${d.sem_uso.total} ferramentas ativas sem qualquer requisição`} />
          {d.sem_uso.lista.length === 0 ? (
            <p className="px-4 py-6 text-sm text-texto-suave sm:px-5">Todas as ferramentas foram utilizadas.</p>
          ) : (
            <ul className="divide-y divide-linha">
              {d.sem_uso.lista.map((f) => (
                <li key={f.ferramenta_id} className="flex items-baseline justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                  <Link to={`/ferramentas/${f.ferramenta_id}`} className="min-w-0 truncate font-semibold text-marinho hover:underline">{f.nome}</Link>
                  <span className="shrink-0 text-texto-suave">{f.ultimo_uso ? `última: ${formatarData(f.ultimo_uso)}` : 'nunca usada'}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}

function dataParaInput(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${dia}`
}

export function Painel() {
  const [agora] = useState(() => new Date())
  const [escolha, setEscolha] = useState<PredefinicaoPeriodo>('30d')
  const [desde, setDesde] = useState(() => dataParaInput(periodoPredefinido('30d', agora).desde))
  const [ate, setAte] = useState(() => dataParaInput(agora))

  const periodo = useMemo(
    () => (escolha === 'personalizado' ? periodoDeDatas(desde, ate) : periodoPredefinido(escolha, agora)),
    [escolha, desde, ate, agora],
  )
  const erroPeriodo = validarPeriodo(periodo)
  const { data, isPending, error } = useDashboard(erroPeriodo ? undefined : periodo)

  return (
    <>
      <PageHeader
        titulo="Dashboard"
        descricao="Análise de utilização das ferramentas."
        acoes={
          <BotaoPdf
            rotulo="Relatório em PDF"
            desativado={!data}
            gerar={async () => {
              const [{ gerarPdf }, { documentoDashboard }] = await Promise.all([
                import('../features/exportacao/pdf'),
                import('../features/exportacao/documentos'),
              ])
              const texto = periodo
                ? `${formatarData(periodo.desde)} a ${formatarData(addDays(periodo.ate, -1))}`
                : ''
              return { blob: await gerarPdf(documentoDashboard(data!, texto)), nome: nomeFicheiro('relatorio-utilizacao', 'pdf') }
            }}
          />
        }
      />
      <Card className="mb-6">
        <div className="grid gap-3 px-4 py-4 sm:grid-cols-3 sm:px-5">
          <Select rotulo="Período" value={escolha} onChange={(e) => setEscolha(e.target.value as PredefinicaoPeriodo)}>
            {(Object.keys(ROTULOS_PERIODO) as PredefinicaoPeriodo[]).map((p) => (
              <option key={p} value={p}>{ROTULOS_PERIODO[p]}</option>
            ))}
          </Select>
          {escolha === 'personalizado' && (
            <>
              <Input rotulo="De" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
              <Input rotulo="Até" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
            </>
          )}
        </div>
      </Card>
      {erroPeriodo ? (
        <Aviso tipo="erro">{erroPeriodo}</Aviso>
      ) : error ? (
        <Aviso tipo="erro">{error.message}</Aviso>
      ) : isPending || !data ? (
        <p className="text-sm text-texto-suave" role="status">A carregar...</p>
      ) : (
        <Conteudo d={data} />
      )}
    </>
  )
}
