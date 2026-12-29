import { normalizar } from '../utilizadores/filtro'
import { emAtraso, type UtilizacaoDetalhada } from './modelo'

export type EstadoUtilizacao = 'em_curso' | 'em_atraso' | 'devolvida'

export type FiltroUtilizacoes = {
  /** Id do utilizador, ou 'todos'. */
  utilizadorId: string
  estado: EstadoUtilizacao | 'todos'
  /** Dia (yyyy-MM-dd, hora local) a partir do qual a ferramenta foi levantada. */
  levantadaDesde: string
  /** Dia (yyyy-MM-dd, hora local) até ao qual a ferramenta foi levantada, inclusive. */
  levantadaAte: string
  /** Id de quem registou, ou 'todos'. */
  registadoId: string
  notas: string
}

export const FILTRO_UTILIZACOES_INICIAL: FiltroUtilizacoes = {
  utilizadorId: 'todos',
  estado: 'todos',
  levantadaDesde: '',
  levantadaAte: '',
  registadoId: 'todos',
  notas: '',
}

export function estadoUtilizacao(u: UtilizacaoDetalhada, agora: Date = new Date()): EstadoUtilizacao {
  if (u.devolvido_em) return 'devolvida'
  return emAtraso(u, agora) ? 'em_atraso' : 'em_curso'
}

export function haFiltrosUtilizacoes(f: FiltroUtilizacoes): boolean {
  return (Object.keys(FILTRO_UTILIZACOES_INICIAL) as (keyof FiltroUtilizacoes)[]).some(
    (k) => f[k] !== FILTRO_UTILIZACOES_INICIAL[k],
  )
}

export function filtrarUtilizacoes(
  lista: UtilizacaoDetalhada[],
  filtro: FiltroUtilizacoes,
  agora: Date = new Date(),
): UtilizacaoDetalhada[] {
  const desde = filtro.levantadaDesde ? new Date(`${filtro.levantadaDesde}T00:00:00`) : null
  const ate = filtro.levantadaAte ? new Date(`${filtro.levantadaAte}T23:59:59.999`) : null
  const termo = normalizar(filtro.notas)
  return lista.filter((u) => {
    if (filtro.utilizadorId !== 'todos' && u.utilizador?.id !== filtro.utilizadorId) return false
    if (filtro.estado !== 'todos' && estadoUtilizacao(u, agora) !== filtro.estado) return false
    if (filtro.registadoId !== 'todos' && u.registado?.id !== filtro.registadoId) return false
    const inicio = new Date(u.inicio)
    if (desde && inicio < desde) return false
    if (ate && inicio > ate) return false
    if (termo && !normalizar([u.notas, u.notas_devolucao].filter(Boolean).join(' ')).includes(termo)) return false
    return true
  })
}

/** Pessoas distintas, por nome, para as listas de escolha dos filtros. */
export function pessoasDistintas(pessoas: ({ id: string; nome: string } | null)[]): { id: string; nome: string }[] {
  const mapa = new Map<string, { id: string; nome: string }>()
  for (const p of pessoas) if (p) mapa.set(p.id, p)
  return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
}
