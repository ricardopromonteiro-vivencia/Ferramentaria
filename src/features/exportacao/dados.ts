import { differenceInMinutes } from 'date-fns'
import { formatarDataHoraCurta, formatarDataLocal } from '../../lib/datas'
import type { TipoEventoManutencao } from '../../lib/database.types'
import {
  dataHoraAuditoria,
  descreverRegisto,
  linhasDetalhe,
  ROTULOS_ACAO,
  ROTULOS_ENTIDADE,
  type EntradaAuditoria,
  type Resolvedores,
} from '../auditoria/modelo'
import {
  localizacao,
  ROTULOS_CONSERVACAO,
  ROTULOS_DISPONIBILIDADE,
  ROTULOS_IDENTIFICACAO,
  ROTULOS_MOTIVO,
  type Ferramenta,
} from '../ferramentas/modelo'
import { ROTULOS_TIPO_EVENTO } from '../manutencao/modelo'
import { formatarDuracao } from '../utilizacoes/modelo'
import type { Celula, Tabela } from './tabela'
import type { Utilizacao } from '../../lib/database.types'

const sim = (v: boolean) => (v ? 'Sim' : 'Não')
const dataHora = (iso: string | null) => (iso ? formatarDataHoraCurta(iso) : '')

export function tabelaFerramentas(ferramentas: Ferramenta[], filtros: string[] = []): Tabela {
  return {
    titulo: 'Ferramentas',
    subtitulo: filtros.length ? [`Filtros: ${filtros.join('; ')}`] : undefined,
    colunas: [
      'Código interno', 'Nome', 'Categoria', 'ID de rastreamento', 'Tipo de identificação', 'Local físico',
      'Localização', 'Peso (kg)', 'Estado de conservação', 'Disponibilidade', 'Motivo de indisponibilidade',
      'Nota de indisponibilidade', 'Observações', 'Arquivada',
    ],
    linhas: ferramentas.map((f) => [
      f.codigo_interno,
      f.nome,
      f.categoria?.nome ?? '',
      f.id_rastreamento ?? '',
      f.tipo_identificacao ? ROTULOS_IDENTIFICACAO[f.tipo_identificacao] : '',
      f.local_fisico,
      localizacao(f),
      f.peso_kg,
      ROTULOS_CONSERVACAO[f.estado_conservacao],
      ROTULOS_DISPONIBILIDADE[f.disponibilidade],
      f.motivo_indisponibilidade ? ROTULOS_MOTIVO[f.motivo_indisponibilidade] : '',
      f.nota_indisponibilidade ?? '',
      f.observacoes ?? '',
      sim(f.arquivada),
    ]),
  }
}

export type UtilizacaoExport = Utilizacao & {
  ferramenta?: { nome: string; codigo_interno: string } | null
  utilizador: { nome: string } | null
  registado: { nome: string } | null
}

function estadoUtilizacao(u: Utilizacao, agora: Date): string {
  if (u.devolvido_em) return 'Devolvida'
  if (u.devolucao_prevista && new Date(u.devolucao_prevista) < agora) return 'Em atraso'
  return 'Em curso'
}

/** Colunas das utilizações; a ferramenta só aparece quando o relatório mistura várias. */
export function tabelaUtilizacoes(
  lista: UtilizacaoExport[],
  opcoes: { comFerramenta: boolean; titulo?: string; subtitulo?: string[]; agora?: Date },
): Tabela {
  const agora = opcoes.agora ?? new Date()
  const cabecalhoFerramenta = opcoes.comFerramenta ? ['Ferramenta', 'Código interno'] : []
  return {
    titulo: opcoes.titulo ?? 'Utilizações',
    subtitulo: opcoes.subtitulo,
    colunas: [
      ...cabecalhoFerramenta, 'Utilizador', 'Registado por', 'Início', 'Devolução prevista', 'Devolvida em',
      'Duração', 'Estado', 'Notas', 'Notas da devolução',
    ],
    linhas: lista.map((u) => {
      const fim = u.devolvido_em ? new Date(u.devolvido_em) : agora
      return [
        ...(opcoes.comFerramenta ? [u.ferramenta?.nome ?? '', u.ferramenta?.codigo_interno ?? ''] : []),
        u.utilizador?.nome ?? '',
        u.registado?.nome ?? '',
        dataHora(u.inicio),
        u.indeterminada ? 'Indeterminada' : dataHora(u.devolucao_prevista),
        dataHora(u.devolvido_em),
        formatarDuracao(differenceInMinutes(fim, new Date(u.inicio))),
        estadoUtilizacao(u, agora),
        u.notas ?? '',
        u.notas_devolucao ?? '',
      ]
    }),
  }
}

export type EventoExport = {
  tipo: TipoEventoManutencao
  data: string
  validade: string | null
  responsavel: string | null
  notas: string | null
  ferramenta?: { nome: string; codigo_interno: string } | null
}

export function tabelaManutencao(
  lista: EventoExport[],
  opcoes: { comFerramenta: boolean; titulo?: string; subtitulo?: string[] },
): Tabela {
  return {
    titulo: opcoes.titulo ?? 'Manutenção',
    subtitulo: opcoes.subtitulo,
    colunas: [
      ...(opcoes.comFerramenta ? ['Ferramenta', 'Código interno'] : []),
      'Tipo', 'Data', 'Válido até', 'Responsável', 'Notas',
    ],
    linhas: lista.map((e) => [
      ...(opcoes.comFerramenta ? [e.ferramenta?.nome ?? '', e.ferramenta?.codigo_interno ?? ''] : []),
      ROTULOS_TIPO_EVENTO[e.tipo],
      formatarDataLocal(e.data),
      e.validade ? formatarDataLocal(e.validade) : '',
      e.responsavel ?? '',
      e.notas ?? '',
    ]),
  }
}

/** "Nome: antes para depois; Peso: 2 kg" */
export function resumoAlteracoes(e: EntradaAuditoria, res: Resolvedores): string {
  return linhasDetalhe(e, res)
    .map((l) => {
      if (l.antes !== undefined && l.depois !== undefined) return `${l.campo}: ${l.antes} para ${l.depois}`
      return `${l.campo}: ${l.depois ?? l.antes ?? ''}`
    })
    .join('; ')
}

export function tabelaAuditoria(entradas: EntradaAuditoria[], res: Resolvedores, filtros: string[] = []): Tabela {
  return {
    titulo: 'Auditoria',
    subtitulo: filtros.length ? [`Filtros: ${filtros.join('; ')}`] : undefined,
    colunas: ['Data e hora', 'Autor', 'Ação', 'Entidade', 'Registo', 'Alterações'],
    linhas: entradas.map((e): Celula[] => [
      dataHoraAuditoria(e.criado_em),
      e.autor_nome ?? 'Sistema',
      ROTULOS_ACAO[e.acao],
      ROTULOS_ENTIDADE[e.tabela] ?? e.tabela,
      descreverRegisto(e, res),
      resumoAlteracoes(e, res),
    ]),
  }
}
