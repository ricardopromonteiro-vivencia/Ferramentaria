import { ErroApp } from '../../lib/erros'
import { supabase } from '../../lib/supabase'
import { argumentosAuditoria, type EntradaAuditoria, type FiltroAuditoria } from '../auditoria/modelo'
import type { EventoExport, UtilizacaoExport } from './dados'
import { MAX_LINHAS } from './tabela'

export type IntervaloDatas = { desde: Date; ate: Date }

const PAGINA = 1000

/** Lê todas as páginas de uma consulta (o servidor devolve no máximo 1000 linhas de cada vez). */
async function lerTudo<T>(pagina: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: ConstructorParameters<typeof ErroApp>[0] | null }>): Promise<T[]> {
  const todas: T[] = []
  for (let de = 0; de <= MAX_LINHAS; de += PAGINA) {
    const { data, error } = await pagina(de, de + PAGINA - 1)
    if (error) throw new ErroApp(error)
    todas.push(...(data ?? []))
    if (!data || data.length < PAGINA) break
  }
  return todas
}

/** Utilizações que começaram no intervalo (o fim é exclusivo). */
export function obterUtilizacoes(i: IntervaloDatas): Promise<UtilizacaoExport[]> {
  return lerTudo<UtilizacaoExport>((de, ate) =>
    supabase
      .from('utilizacoes')
      .select(
        '*, ferramenta:ferramentas!utilizacoes_ferramenta_id_fkey(nome, codigo_interno), utilizador:perfis!utilizacoes_utilizador_id_fkey(nome), registado:perfis!utilizacoes_registado_por_fkey(nome)',
      )
      .gte('inicio', i.desde.toISOString())
      .lt('inicio', i.ate.toISOString())
      .order('inicio', { ascending: false })
      .order('id')
      .range(de, ate) as never,
  )
}

/** Eventos de manutenção com data no intervalo (datas locais, fim exclusivo). */
export function obterManutencao(desde: string, ateInclusivo: string): Promise<EventoExport[]> {
  return lerTudo<EventoExport>((de, ate) =>
    supabase
      .from('eventos_manutencao')
      .select('tipo, data, validade, responsavel, notas, ferramenta:ferramentas!eventos_manutencao_ferramenta_id_fkey(nome, codigo_interno)')
      .gte('data', desde)
      .lte('data', ateInclusivo)
      .order('data', { ascending: false })
      .order('id')
      .range(de, ate) as never,
  )
}

/** Toda a auditoria que corresponde aos filtros, página a página (o servidor limita a 100). */
export async function obterAuditoria(filtro: FiltroAuditoria): Promise<EntradaAuditoria[]> {
  const todas: EntradaAuditoria[] = []
  for (let pagina = 0; todas.length <= MAX_LINHAS; pagina++) {
    const { data, error } = await supabase.rpc('listar_auditoria', {
      ...argumentosAuditoria(filtro, pagina),
      p_limite: 100,
      p_desvio: pagina * 100,
    })
    if (error) throw new ErroApp(error)
    todas.push(...data)
    if (data.length < 100) break
  }
  return todas
}
