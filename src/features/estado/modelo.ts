import type {
  EstadoConservacao,
  HistoricoEstado,
  MotivoIndisponibilidade,
} from '../../lib/database.types'
import { ROTULOS_CONSERVACAO, ROTULOS_MOTIVO } from '../ferramentas/modelo'

/** Evento do histórico de estado com o nome de quem o registou. */
export type EventoEstado = HistoricoEstado & { autor: { id: string; nome: string } | null }

const conservacao = (v: string | null) => (v ? (ROTULOS_CONSERVACAO[v as EstadoConservacao] ?? v) : '')
const motivo = (v: MotivoIndisponibilidade | null) => (v ? ROTULOS_MOTIVO[v] : '')

/** Texto a mostrar no histórico: um título e, se houver, um detalhe. */
export function descreverEvento(e: Pick<HistoricoEstado, 'tipo' | 'estado_anterior' | 'estado_novo' | 'motivo'>): {
  titulo: string
  detalhe?: string
} {
  if (e.tipo === 'conservacao') {
    if (e.estado_anterior === null) return { titulo: 'Estado inicial', detalhe: `Conservação: ${conservacao(e.estado_novo)}` }
    return {
      titulo: 'Estado de conservação',
      detalhe: `${conservacao(e.estado_anterior)} para ${conservacao(e.estado_novo)}`,
    }
  }

  if (e.estado_novo === 'indisponivel') {
    if (e.estado_anterior === 'indisponivel') return { titulo: `Motivo alterado: ${motivo(e.motivo)}` }
    return {
      titulo: `Indisponível: ${motivo(e.motivo)}`,
      detalhe: e.estado_anterior === 'em_uso' ? 'Estava em uso: a devolução foi registada automaticamente.' : undefined,
    }
  }
  return {
    titulo: 'Voltou a ficar disponível',
    detalhe: e.motivo ? `Estava indisponível: ${motivo(e.motivo).toLowerCase()}` : undefined,
  }
}

export const MOTIVOS: MotivoIndisponibilidade[] = ['em_reparacao', 'abatida', 'perdida', 'incompleta']
export const ESTADOS_CONSERVACAO: EstadoConservacao[] = ['novo', 'bom', 'razoavel', 'mau']

export function validarIndisponivel(motivoEscolhido: string, nota: string): { motivo?: string; nota?: string } {
  const erros: { motivo?: string; nota?: string } = {}
  if (!motivoEscolhido) erros.motivo = 'Escolha o motivo.'
  if (!nota.trim()) erros.nota = 'Escreva uma nota a explicar porque a ferramenta está indisponível.'
  else if (nota.trim().length > 2000) erros.nota = 'A nota não pode ter mais de 2000 caracteres.'
  return erros
}
