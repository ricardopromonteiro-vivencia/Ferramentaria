import { formatarDataHoraCurta } from '../../lib/datas'
import type { MotivoIndisponibilidade } from '../../lib/database.types'
import type { FiltroAuditoria } from '../auditoria/modelo'
import { ROTULOS_ACAO, ROTULOS_ENTIDADE } from '../auditoria/modelo'
import { formatarSegundos, formatarPercentagem, type Dashboard } from '../dashboard/modelo'
import { descreverEvento, type EventoEstado } from '../estado/modelo'
import type { FiltroFerramentas } from '../ferramentas/filtro'
import {
  etiquetaEstado,
  formatarPeso,
  localizacao,
  ROTULOS_CONSERVACAO,
  ROTULOS_DISPONIBILIDADE,
  ROTULOS_IDENTIFICACAO,
  ROTULOS_MOTIVO,
  type Ferramenta,
} from '../ferramentas/modelo'
import type { EventoManutencao } from '../manutencao/modelo'
import type { UtilizacaoDetalhada } from '../utilizacoes/modelo'
import { tabelaManutencao, tabelaUtilizacoes } from './dados'
import type { DocumentoPdf } from './pdf'

/** Ficha completa de uma ferramenta, com o histórico de utilização, manutenção e estado. */
export function documentoFerramenta(
  f: Ferramenta,
  utilizacoes: UtilizacaoDetalhada[],
  eventos: EventoManutencao[],
  estados: EventoEstado[],
): DocumentoPdf {
  const estado = etiquetaEstado(f)
  const ut = tabelaUtilizacoes(utilizacoes, { comFerramenta: false })
  const man = tabelaManutencao(eventos, { comFerramenta: false })
  return {
    titulo: `${f.nome} (${f.codigo_interno})`,
    subtitulo: [`Ficha da ferramenta | ${estado.texto}`],
    orientacao: 'landscape',
    seccoes: [
      {
        titulo: 'Dados',
        semCabecalho: true,
        colunas: ['Campo', 'Valor'],
        linhas: [
          ['Código interno', f.codigo_interno],
          ['Categoria', f.categoria?.nome ?? ''],
          ['ID de rastreamento', f.id_rastreamento ? `${f.id_rastreamento}${f.tipo_identificacao ? ` (${ROTULOS_IDENTIFICACAO[f.tipo_identificacao]})` : ''}` : 'Não indicado'],
          ['Local físico', f.local_fisico],
          ['Localização', localizacao(f)],
          ['Disponibilidade', ROTULOS_DISPONIBILIDADE[f.disponibilidade]],
          ...(f.motivo_indisponibilidade
            ? [['Motivo de indisponibilidade', `${ROTULOS_MOTIVO[f.motivo_indisponibilidade]}${f.nota_indisponibilidade ? `: ${f.nota_indisponibilidade}` : ''}`]]
            : []),
          ['Estado de conservação', ROTULOS_CONSERVACAO[f.estado_conservacao]],
          ['Peso', formatarPeso(f.peso_kg)],
          ['Observações', f.observacoes ?? ''],
          ['Arquivada', f.arquivada ? 'Sim' : 'Não'],
        ],
      },
      { titulo: 'Histórico de utilização', colunas: ut.colunas, linhas: ut.linhas, vazio: 'Nunca foi utilizada.' },
      { titulo: 'Manutenção, inspeções e licenças', colunas: man.colunas, linhas: man.linhas, vazio: 'Sem registos de manutenção.' },
      {
        titulo: 'Histórico de estado',
        colunas: ['Data', 'Evento', 'Detalhe', 'Nota', 'Registado por'],
        linhas: estados.map((e) => {
          const d = descreverEvento(e)
          return [formatarDataHoraCurta(e.criado_em), d.titulo, d.detalhe ?? '', e.nota ?? '', e.autor?.nome ?? '']
        }),
        vazio: 'Sem alterações de estado.',
      },
    ],
  }
}

/** Relatório do dashboard: indicadores, rankings e situação atual. */
export function documentoDashboard(d: Dashboard, periodo: string): DocumentoPdf {
  const r = d.resumo
  return {
    titulo: 'Relatório de utilização',
    subtitulo: [`Período: ${periodo}`],
    orientacao: 'portrait',
    seccoes: [
      {
        titulo: 'Indicadores',
        semCabecalho: true,
        colunas: ['Indicador', 'Valor'],
        linhas: [
          ['Requisições', `${r.requisicoes} (${r.concluidas} concluídas, ${r.em_curso} em curso)`],
          ['Tempo médio de utilização', formatarSegundos(r.tempo_medio_segundos)],
          ['Taxa de ocupação', formatarPercentagem(r.ocupacao)],
          ['Ferramentas', `${r.ferramentas_total} (${r.ferramentas_em_uso} em uso, ${r.ferramentas_disponiveis} disponíveis, ${r.ferramentas_indisponiveis} indisponíveis)`],
        ],
      },
      {
        titulo: 'Ferramentas mais requisitadas',
        colunas: ['Ferramenta', 'Código', 'Categoria', 'Requisições', 'Tempo médio', 'Tempo total'],
        linhas: d.mais_requisitadas.map((f) => [f.nome, f.codigo_interno, f.categoria ?? '', f.requisicoes, formatarSegundos(f.tempo_medio_segundos), formatarSegundos(f.tempo_total_segundos)]),
        vazio: 'Sem requisições no período.',
      },
      {
        titulo: 'Tempo médio por categoria',
        colunas: ['Categoria', 'Requisições', 'Tempo médio'],
        linhas: d.por_categoria.map((c) => [c.categoria, c.requisicoes, formatarSegundos(c.tempo_medio_segundos)]),
        vazio: 'Sem dados no período.',
      },
      {
        titulo: 'Utilizadores com mais requisições',
        colunas: ['Utilizador', 'Requisições', 'Tempo total'],
        linhas: d.por_utilizador.map((u) => [u.nome, u.requisicoes, formatarSegundos(u.tempo_total_segundos)]),
        vazio: 'Sem requisições no período.',
      },
      {
        titulo: 'Devoluções em atraso (hoje)',
        colunas: ['Ferramenta', 'Código', 'Utilizador', 'Devolução prevista'],
        linhas: d.atrasos.lista.map((a) => [a.nome, a.codigo_interno, a.utilizador ?? '', formatarDataHoraCurta(a.devolucao_prevista)]),
        vazio: 'Nenhuma devolução em atraso.',
      },
      {
        titulo: 'Indisponíveis por motivo (hoje)',
        colunas: ['Motivo', 'Ferramentas'],
        linhas: Object.entries(d.indisponiveis_por_motivo).map(([m, n]) => [ROTULOS_MOTIVO[m as MotivoIndisponibilidade] ?? m, n]),
        vazio: 'Nenhuma ferramenta indisponível.',
      },
      {
        titulo: 'Vencimentos (hoje)',
        colunas: ['Situação', 'Alertas'],
        linhas: [['Vencidos', d.vencimentos.vencidos], ['A vencer', d.vencimentos.a_vencer], ['Em dia', d.vencimentos.em_dia]],
      },
      {
        titulo: `Sem utilização no período (${d.sem_uso.total})`,
        colunas: ['Ferramenta', 'Código', 'Última utilização'],
        linhas: d.sem_uso.lista.map((f) => [f.nome, f.codigo_interno, f.ultimo_uso ? formatarDataHoraCurta(f.ultimo_uso) : 'Nunca']),
        vazio: 'Todas as ferramentas foram utilizadas.',
      },
    ],
  }
}

/** Descrição dos filtros ativos na lista de ferramentas, para constar no ficheiro. */
export function descreverFiltroFerramentas(f: FiltroFerramentas, nomeCategoria?: string): string[] {
  const partes: string[] = []
  if (f.pesquisa.trim()) partes.push(`pesquisa "${f.pesquisa.trim()}"`)
  if (f.categoriaId !== 'todas') partes.push(`categoria ${nomeCategoria ?? ''}`.trim())
  if (f.disponibilidade !== 'todas') partes.push(`estado ${ROTULOS_DISPONIBILIDADE[f.disponibilidade].toLowerCase()}`)
  if (f.localizacao === 'ferramentaria') partes.push('na ferramentaria')
  if (f.localizacao === 'em_posse') partes.push('na posse de alguém')
  partes.push(f.arquivadas ? 'só arquivadas' : 'sem arquivadas')
  return partes
}

export function descreverFiltroAuditoria(
  f: FiltroAuditoria,
  nomes: { autor?: string; ferramenta?: string },
): string[] {
  const partes: string[] = []
  if (f.desde) partes.push(`desde ${f.desde}`)
  if (f.ate) partes.push(`até ${f.ate}`)
  if (f.tabela) partes.push(`entidade ${ROTULOS_ENTIDADE[f.tabela] ?? f.tabela}`)
  if (f.acao) partes.push(`ação ${(ROTULOS_ACAO as Record<string, string>)[f.acao] ?? f.acao}`)
  if (f.autor) partes.push(`utilizador ${nomes.autor ?? ''}`.trim())
  if (f.ferramenta) partes.push(`ferramenta ${nomes.ferramenta ?? ''}`.trim())
  return partes
}
