import type { Estado } from '../../components/ui'
import type {
  Categoria,
  Disponibilidade,
  EstadoConservacao,
  FerramentaRow,
  MotivoIndisponibilidade,
  Perfil,
  TipoIdentificacao,
} from '../../lib/database.types'

/** Ferramenta com categoria, utilizador em posse e dono (resultado da consulta com joins). */
export type Ferramenta = FerramentaRow & {
  categoria: Pick<Categoria, 'id' | 'nome'> | null
  posse: Pick<Perfil, 'id' | 'nome'> | null
  /** Só nas ferramentas pessoais. */
  dono: Pick<Perfil, 'id' | 'nome'> | null
}

/** Ferramenta pessoal: pertence a um utilizador e não à ferramentaria. */
export function ePessoal(f: Pick<FerramentaRow, 'dono_id'>): boolean {
  return Boolean(f.dono_id)
}

export const ROTULOS_DISPONIBILIDADE: Record<Disponibilidade, string> = {
  disponivel: 'Disponível',
  em_uso: 'Em uso',
  indisponivel: 'Indisponível',
}

export const ROTULOS_MOTIVO: Record<MotivoIndisponibilidade, string> = {
  em_reparacao: 'Em reparação',
  abatida: 'Abatida',
  perdida: 'Perdida',
  incompleta: 'Incompleta',
}

export const ROTULOS_CONSERVACAO: Record<EstadoConservacao, string> = {
  novo: 'Novo',
  bom: 'Bom',
  razoavel: 'Razoável',
  mau: 'Mau',
}

export const ROTULOS_IDENTIFICACAO: Record<TipoIdentificacao, string> = {
  qr: 'Código QR',
  barras: 'Código de barras',
  nfc: 'Tag NFC',
}

/** Nome mostrado para quem tem a ferramenta; se foi para uma filial, agente ou departamento, diz-se. */
export function descreverPosse(nome: string | null | undefined, externa?: boolean): string {
  const pessoa = nome ?? 'utilizador desconhecido'
  return externa ? `Filial, agente ou departamento (atribuída por ${pessoa})` : pessoa
}

/** Localização derivada: na ferramentaria (local físico) ou na posse de alguém. */
export function localizacao(
  f: Pick<Ferramenta, 'disponibilidade' | 'local_fisico' | 'posse' | 'dono_id' | 'dono'> & { posse_externa?: boolean },
): string {
  if (f.dono_id) return `Posse permanente de ${f.dono?.nome ?? 'utilizador desconhecido'}`
  if (f.disponibilidade === 'em_uso') return `Na posse de ${descreverPosse(f.posse?.nome, f.posse_externa)}`
  return `Na ferramentaria: ${f.local_fisico}`
}

/** Etiqueta de estado a mostrar na lista e na ficha. */
export function etiquetaEstado(
  f: Pick<Ferramenta, 'disponibilidade' | 'motivo_indisponibilidade' | 'arquivada'>,
): { estado: Estado; texto: string } {
  if (f.arquivada) return { estado: 'indisponivel', texto: 'Arquivada' }
  if (f.disponibilidade === 'indisponivel')
    return {
      estado: 'indisponivel',
      texto: f.motivo_indisponibilidade ? ROTULOS_MOTIVO[f.motivo_indisponibilidade] : 'Indisponível',
    }
  return { estado: f.disponibilidade, texto: ROTULOS_DISPONIBILIDADE[f.disponibilidade] }
}

export function formatarPeso(kg: number | null): string {
  if (kg == null) return 'Não indicado'
  return `${kg.toLocaleString('pt-PT', { maximumFractionDigits: 3 })} kg`
}
