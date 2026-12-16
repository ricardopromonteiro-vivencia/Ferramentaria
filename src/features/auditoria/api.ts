import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ErroApp } from '../../lib/erros'
import { supabase } from '../../lib/supabase'
import { argumentosAuditoria, type EntradaAuditoria, type FiltroAuditoria } from './modelo'

/** Uma página da auditoria; mantém a anterior visível enquanto carrega a seguinte. */
export function useAuditoria(filtro: FiltroAuditoria, pagina: number) {
  return useQuery({
    queryKey: ['auditoria', filtro, pagina],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<EntradaAuditoria[]> => {
      const { data, error } = await supabase.rpc('listar_auditoria', argumentosAuditoria(filtro, pagina))
      if (error) throw new ErroApp(error)
      return data
    },
  })
}
