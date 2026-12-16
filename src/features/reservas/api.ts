import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ErroApp } from '../../lib/erros'
import { supabase } from '../../lib/supabase'
import { CHAVES } from '../ferramentas/api'
import type { ReservaComFerramenta, ReservaDetalhada } from './modelo'

const RAIZ = ['reservas'] as const

const COM_UTILIZADOR = 'utilizador:perfis!reservas_utilizador_id_fkey(id, nome)'
const COM_FERRAMENTA = 'ferramenta:ferramentas!reservas_ferramenta_id_fkey(id, nome, codigo_interno)'

/** Todas as reservas de uma ferramenta, da mais antiga para a mais recente. */
export function useReservasFerramenta(ferramentaId: string | undefined) {
  return useQuery({
    queryKey: [...RAIZ, 'ferramenta', ferramentaId ?? ''],
    enabled: Boolean(ferramentaId),
    queryFn: async (): Promise<ReservaDetalhada[]> => {
      const { data, error } = await supabase
        .from('reservas')
        .select(`*, ${COM_UTILIZADOR}`)
        .eq('ferramenta_id', ferramentaId!)
        .order('inicio')
      if (error) throw new ErroApp(error)
      return data as unknown as ReservaDetalhada[]
    },
  })
}

/** Reservas de um utilizador (as 100 mais recentes). */
export function useMinhasReservas(utilizadorId: string | undefined) {
  return useQuery({
    queryKey: [...RAIZ, 'utilizador', utilizadorId ?? ''],
    enabled: Boolean(utilizadorId),
    queryFn: async (): Promise<ReservaComFerramenta[]> => {
      const { data, error } = await supabase
        .from('reservas')
        .select(`*, ${COM_FERRAMENTA}, ${COM_UTILIZADOR}`)
        .eq('utilizador_id', utilizadorId!)
        .order('inicio', { ascending: false })
        .limit(100)
      if (error) throw new ErroApp(error)
      return data as unknown as ReservaComFerramenta[]
    },
  })
}

/** Reservas de todos que ainda não terminaram nem foram canceladas. */
export function useReservasAtivas() {
  return useQuery({
    queryKey: [...RAIZ, 'ativas'],
    queryFn: async (): Promise<ReservaComFerramenta[]> => {
      const { data, error } = await supabase
        .from('reservas')
        .select(`*, ${COM_FERRAMENTA}, ${COM_UTILIZADOR}`)
        .is('cancelada_em', null)
        .gt('fim', new Date().toISOString())
        .order('inicio')
      if (error) throw new ErroApp(error)
      return data as unknown as ReservaComFerramenta[]
    },
  })
}

function useInvalidarReservas() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: RAIZ })
    // Ferramentas com reservas são arquivadas em vez de apagadas
    void queryClient.invalidateQueries({ queryKey: CHAVES.ferramentas })
  }
}

export function useCriarReserva() {
  const invalidar = useInvalidarReservas()
  return useMutation({
    mutationFn: async ({
      ferramentaId,
      inicio,
      fim,
      notas,
    }: {
      ferramentaId: string
      inicio: Date
      fim: Date
      notas: string
    }) => {
      const { error } = await supabase.rpc('criar_reserva', {
        p_ferramenta: ferramentaId,
        p_inicio: inicio.toISOString(),
        p_fim: fim.toISOString(),
        p_notas: notas.trim() || null,
      })
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}

export function useCancelarReserva() {
  const invalidar = useInvalidarReservas()
  return useMutation({
    mutationFn: async (reservaId: string) => {
      const { error } = await supabase.rpc('cancelar_reserva', { p_reserva: reservaId })
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}
