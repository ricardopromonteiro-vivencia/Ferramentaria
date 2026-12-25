import type { Disponibilidade } from '../../lib/database.types'
import { normalizar } from '../utilizadores/filtro'
import { ePessoal, type Ferramenta } from './modelo'

export type FiltroFerramentas = {
  pesquisa: string
  categoriaId: string | 'todas'
  disponibilidade: Disponibilidade | 'todas'
  localizacao: 'todas' | 'ferramentaria' | 'em_posse'
  arquivadas: boolean
  /** Da ferramentaria (por defeito) ou pessoais (posse permanente). */
  ambito: 'ferramentaria' | 'pessoais'
}

export const FILTRO_FERRAMENTAS_INICIAL: FiltroFerramentas = {
  pesquisa: '',
  categoriaId: 'todas',
  disponibilidade: 'todas',
  localizacao: 'todas',
  arquivadas: false,
  ambito: 'ferramentaria',
}

export function filtrarFerramentas(lista: Ferramenta[], filtro: FiltroFerramentas): Ferramenta[] {
  const termo = normalizar(filtro.pesquisa)
  return lista.filter((f) => {
    if (f.arquivada !== filtro.arquivadas) return false
    if (ePessoal(f) !== (filtro.ambito === 'pessoais')) return false
    if (filtro.categoriaId !== 'todas' && f.categoria_id !== filtro.categoriaId) return false
    if (filtro.disponibilidade !== 'todas' && f.disponibilidade !== filtro.disponibilidade) return false
    if (filtro.localizacao === 'em_posse' && f.disponibilidade !== 'em_uso') return false
    if (filtro.localizacao === 'ferramentaria' && f.disponibilidade === 'em_uso') return false
    if (termo) {
      const alvo = normalizar(
        [f.nome, f.codigo_interno, f.id_rastreamento, f.local_fisico, f.categoria?.nome, f.posse?.nome, f.dono?.nome]
          .filter(Boolean)
          .join(' '),
      )
      if (!alvo.includes(termo)) return false
    }
    return true
  })
}

export type ContagensFerramentas = Record<Disponibilidade, number> & { total: number }

/** Conta só ferramentas da ferramentaria não arquivadas (as pessoais não entram). */
export function contarFerramentas(lista: Ferramenta[]): ContagensFerramentas {
  const c: ContagensFerramentas = { total: 0, disponivel: 0, em_uso: 0, indisponivel: 0 }
  for (const f of lista) {
    if (f.arquivada || ePessoal(f)) continue
    c.total++
    c[f.disponibilidade]++
  }
  return c
}
