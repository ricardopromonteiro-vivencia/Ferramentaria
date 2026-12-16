import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Notificacao } from '../../lib/database.types'
import { ErroApp } from '../../lib/erros'
import { supabase } from '../../lib/supabase'

const RAIZ = ['notificacoes'] as const
/** Verifica novos avisos a cada minuto (e sempre que a janela volta a ter foco). */
const ATUALIZAR_MS = 60_000

export function useNotificacoes() {
  return useQuery({
    queryKey: [...RAIZ, 'lista'],
    refetchInterval: ATUALIZAR_MS,
    queryFn: async (): Promise<Notificacao[]> => {
      const { data, error } = await supabase
        .from('notificacoes')
        .select('*')
        .order('criada_em', { ascending: false })
        .limit(100)
      if (error) throw new ErroApp(error)
      return data
    },
  })
}

export function useNaoLidas() {
  return useQuery({
    queryKey: [...RAIZ, 'nao-lidas'],
    refetchInterval: ATUALIZAR_MS,
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .from('notificacoes')
        .select('id', { count: 'exact', head: true })
        .is('lida_em', null)
      if (error) throw new ErroApp(error)
      return count ?? 0
    },
  })
}

/** Sem lista, marca todas as notificações do utilizador. */
export function useMarcarLidas() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (ids?: string[]) => {
      const { error } = await supabase.rpc('marcar_notificacoes_lidas', { p_ids: ids ?? null })
      if (error) throw new ErroApp(error)
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: RAIZ }),
  })
}

export function useEnviarTeste() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('enviar_notificacao_teste')
      if (error) throw new ErroApp(error)
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: RAIZ }),
  })
}

/** Dispositivos desta conta com push ativo. */
export function useDispositivos() {
  return useQuery({
    queryKey: [...RAIZ, 'dispositivos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('push_subscricoes').select('id, agente, criada_em').order('criada_em')
      if (error) throw new ErroApp(error)
      return data
    },
  })
}
