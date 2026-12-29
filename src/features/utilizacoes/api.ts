import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ErroApp } from '../../lib/erros'
import { supabase } from '../../lib/supabase'
import type { EstadoConservacao } from '../../lib/database.types'
import { CHAVES } from '../ferramentas/api'
import type { UtilizacaoComFerramenta, UtilizacaoDetalhada } from './modelo'

const SELECAO_DETALHADA =
  '*, utilizador:perfis!utilizacoes_utilizador_id_fkey(id, nome), registado:perfis!utilizacoes_registado_por_fkey(id, nome)'
const SELECAO_COM_FERRAMENTA =
  '*, ferramenta:ferramentas!utilizacoes_ferramenta_id_fkey(id, nome, codigo_interno)'

const RAIZ = ['utilizacoes'] as const

/** Histórico de utilização de uma ferramenta, da mais recente para a mais antiga. */
export function useUtilizacoesFerramenta(ferramentaId: string | undefined) {
  return useQuery({
    queryKey: [...RAIZ, 'ferramenta', ferramentaId ?? ''],
    enabled: Boolean(ferramentaId),
    queryFn: async (): Promise<UtilizacaoDetalhada[]> => {
      const { data, error } = await supabase
        .from('utilizacoes')
        .select(SELECAO_DETALHADA)
        .eq('ferramenta_id', ferramentaId!)
        .order('inicio', { ascending: false })
      if (error) throw new ErroApp(error)
      return data as unknown as UtilizacaoDetalhada[]
    },
  })
}

/** Utilizações de um utilizador (em curso e recentes). */
export function useUtilizacoesDoUtilizador(utilizadorId: string | undefined) {
  return useQuery({
    queryKey: [...RAIZ, 'utilizador', utilizadorId ?? ''],
    enabled: Boolean(utilizadorId),
    queryFn: async (): Promise<UtilizacaoComFerramenta[]> => {
      const { data, error } = await supabase
        .from('utilizacoes')
        .select(SELECAO_COM_FERRAMENTA)
        .eq('utilizador_id', utilizadorId!)
        .order('inicio', { ascending: false })
        .limit(50)
      if (error) throw new ErroApp(error)
      return data as unknown as UtilizacaoComFerramenta[]
    },
  })
}

function useInvalidarUtilizacoes() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: RAIZ })
    void queryClient.invalidateQueries({ queryKey: CHAVES.ferramentas })
  }
}

type Entrega = { p_devolucao_prevista: string | null; p_indeterminada: boolean }

export function useLevantar() {
  const invalidar = useInvalidarUtilizacoes()
  return useMutation({
    mutationFn: async ({
      ferramentaId,
      entrega,
      notas,
      posseEsperada,
      estadoConservacao,
    }: {
      ferramentaId: string
      entrega: Entrega
      notas: string
      /** Quem a aplicação mostrou como detentor (null se estava disponível). */
      posseEsperada: string | null
      /** Estado em que o equipamento se encontra ao ser levantado. */
      estadoConservacao: EstadoConservacao
    }) => {
      const { error } = await supabase.rpc('levantar_ferramenta', {
        p_ferramenta: ferramentaId,
        ...entrega,
        p_notas: notas.trim() || null,
        p_posse_esperada: posseEsperada,
        p_estado_conservacao: estadoConservacao,
      })
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}

export function useAtribuir() {
  const invalidar = useInvalidarUtilizacoes()
  return useMutation({
    mutationFn: async ({
      ferramentaId,
      utilizadorId,
      externo = false,
      entrega,
      notas,
      posseEsperada,
      estadoConservacao,
    }: {
      ferramentaId: string
      /** Ignorado (null) quando é atribuída a uma filial, agente ou departamento. */
      utilizadorId: string | null
      externo?: boolean
      entrega: Entrega
      notas: string
      posseEsperada: string | null
      /** Estado em que o equipamento se encontra ao ser entregue. */
      estadoConservacao: EstadoConservacao
    }) => {
      const { error } = await supabase.rpc('atribuir_ferramenta', {
        p_ferramenta: ferramentaId,
        p_utilizador: externo ? null : utilizadorId,
        p_externo: externo,
        ...entrega,
        p_notas: notas.trim() || null,
        p_posse_esperada: posseEsperada,
        p_estado_conservacao: estadoConservacao,
      })
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}

export function useDevolver() {
  const invalidar = useInvalidarUtilizacoes()
  return useMutation({
    mutationFn: async ({ ferramentaId, notas }: { ferramentaId: string; notas: string }) => {
      const { error } = await supabase.rpc('devolver_ferramenta', {
        p_ferramenta: ferramentaId,
        p_notas: notas.trim() || null,
      })
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}
