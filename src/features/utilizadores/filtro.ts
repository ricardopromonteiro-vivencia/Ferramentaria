import type { Papel, Perfil } from '../../lib/database.types'

export type FiltroUtilizadores = {
  pesquisa: string
  papel: Papel | 'todos'
  estado: 'todos' | 'ativas' | 'desativadas'
}

export const FILTRO_INICIAL: FiltroUtilizadores = { pesquisa: '', papel: 'todos', estado: 'todos' }

/** Remove acentos e passa a minúsculas, para pesquisar "Joao" e encontrar "João". */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

export function filtrarUtilizadores(lista: Perfil[], filtro: FiltroUtilizadores): Perfil[] {
  const termo = normalizar(filtro.pesquisa)
  return lista.filter((p) => {
    if (filtro.papel !== 'todos' && p.papel !== filtro.papel) return false
    if (filtro.estado === 'ativas' && !p.ativo) return false
    if (filtro.estado === 'desativadas' && p.ativo) return false
    if (termo && !normalizar(`${p.nome} ${p.email}`).includes(termo)) return false
    return true
  })
}

export type Contagens = Record<Papel, number> & { total: number; desativadas: number }

export function contarUtilizadores(lista: Perfil[]): Contagens {
  const c: Contagens = { total: lista.length, desativadas: 0, utilizador: 0, responsavel: 0, administrador: 0 }
  for (const p of lista) {
    if (!p.ativo) c.desativadas++
    else c[p.papel]++
  }
  return c
}
