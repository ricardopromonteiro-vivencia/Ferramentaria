import { useQuery } from '@tanstack/react-query'
import { ErroApp } from '../../lib/erros'
import { supabase } from '../../lib/supabase'
import type { Dashboard, Periodo } from './modelo'

export function useDashboard(periodo: Periodo | undefined) {
  const desde = periodo?.desde.toISOString()
  const ate = periodo?.ate.toISOString()
  return useQuery({
    queryKey: ['dashboard', desde, ate],
    enabled: Boolean(desde && ate),
    queryFn: async (): Promise<Dashboard> => {
      const { data, error } = await supabase.rpc('dashboard_utilizacao', { p_desde: desde!, p_ate: ate! })
      if (error) throw new ErroApp(error)
      return data as unknown as Dashboard
    },
  })
}
