import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { EstadoConservacao, MotivoIndisponibilidade } from '../../lib/database.types'
import { ErroApp } from '../../lib/erros'
import { supabase } from '../../lib/supabase'
import { CHAVES } from '../ferramentas/api'
import type { EventoEstado } from './modelo'

const RAIZ = ['estado'] as const

const SELECAO = '*, autor:perfis!historico_estado_autor_id_fkey(id, nome)'

/** Histórico de estado de uma ferramenta, do mais recente para o mais antigo. */
export function useHistoricoEstado(ferramentaId: string | undefined) {
  return useQuery({
    queryKey: [...RAIZ, ferramentaId ?? ''],
    enabled: Boolean(ferramentaId),
    queryFn: async (): Promise<EventoEstado[]> => {
      const { data, error } = await supabase
        .from('historico_estado')
        .select(SELECAO)
        .eq('ferramenta_id', ferramentaId!)
        .order('criado_em', { ascending: false })
      if (error) throw new ErroApp(error)
      return data as unknown as EventoEstado[]
    },
  })
}

/** Uma ferramenta marcada como indisponível pode ter terminado uma utilização: atualiza tudo. */
function useInvalidarEstado() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: RAIZ })
    void queryClient.invalidateQueries({ queryKey: ['utilizacoes'] })
    void queryClient.invalidateQueries({ queryKey: CHAVES.ferramentas })
  }
}

export function useMarcarIndisponivel() {
  const invalidar = useInvalidarEstado()
  return useMutation({
    mutationFn: async ({
      ferramentaId,
      motivo,
      nota,
    }: {
      ferramentaId: string
      motivo: MotivoIndisponibilidade
      nota: string
    }) => {
      const { error } = await supabase.rpc('marcar_indisponivel', {
        p_ferramenta: ferramentaId,
        p_motivo: motivo,
        p_nota: nota.trim(),
      })
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}

export function useTornarDisponivel() {
  const invalidar = useInvalidarEstado()
  return useMutation({
    mutationFn: async ({ ferramentaId, nota }: { ferramentaId: string; nota: string }) => {
      const { error } = await supabase.rpc('tornar_disponivel', {
        p_ferramenta: ferramentaId,
        p_nota: nota.trim() || null,
      })
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}

export function useRegistarConservacao() {
  const invalidar = useInvalidarEstado()
  return useMutation({
    mutationFn: async ({
      ferramentaId,
      estado,
      nota,
    }: {
      ferramentaId: string
      estado: EstadoConservacao
      nota: string
    }) => {
      const { error } = await supabase.rpc('registar_conservacao', {
        p_ferramenta: ferramentaId,
        p_estado: estado,
        p_nota: nota.trim() || null,
      })
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}
