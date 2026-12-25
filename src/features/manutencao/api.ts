import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TipoAlerta, TipoEventoManutencao } from '../../lib/database.types'
import { ErroApp } from '../../lib/erros'
import { supabase } from '../../lib/supabase'
import { CHAVES } from '../ferramentas/api'
import type { AlertaComFerramenta, EventoManutencao } from './modelo'
import type { AlertaConfig } from '../../lib/database.types'

const RAIZ = ['manutencao'] as const

const SELECAO_EVENTOS = '*, anexo:anexos!eventos_manutencao_anexo_id_fkey(id, nome, bucket, caminho)'
const SELECAO_ALERTAS = '*, ferramenta:ferramentas!alertas_config_ferramenta_id_fkey(id, nome, codigo_interno, arquivada, dono:perfis!ferramentas_dono_id_fkey(nome))'

export function useEventosFerramenta(ferramentaId: string | undefined) {
  return useQuery({
    queryKey: [...RAIZ, 'eventos', ferramentaId ?? ''],
    enabled: Boolean(ferramentaId),
    queryFn: async (): Promise<EventoManutencao[]> => {
      const { data, error } = await supabase
        .from('eventos_manutencao')
        .select(SELECAO_EVENTOS)
        .eq('ferramenta_id', ferramentaId!)
        .order('data', { ascending: false })
        .order('criado_em', { ascending: false })
      if (error) throw new ErroApp(error)
      return data as unknown as EventoManutencao[]
    },
  })
}

export function useAlertasFerramenta(ferramentaId: string | undefined) {
  return useQuery({
    queryKey: [...RAIZ, 'alertas', ferramentaId ?? ''],
    enabled: Boolean(ferramentaId),
    queryFn: async (): Promise<AlertaConfig[]> => {
      const { data, error } = await supabase
        .from('alertas_config')
        .select('*')
        .eq('ferramenta_id', ferramentaId!)
        .order('data_vencimento')
      if (error) throw new ErroApp(error)
      return data
    },
  })
}

/** Todos os alertas, com a ferramenta (cerca de 200 ferramentas: filtragem no cliente). */
export function useTodosAlertas() {
  return useQuery({
    queryKey: [...RAIZ, 'todos'],
    queryFn: async (): Promise<AlertaComFerramenta[]> => {
      const { data, error } = await supabase.from('alertas_config').select(SELECAO_ALERTAS).order('data_vencimento')
      if (error) throw new ErroApp(error)
      return data as unknown as AlertaComFerramenta[]
    },
  })
}

function useInvalidarManutencao() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: RAIZ })
    // Registar ou apagar manutenção muda a regra de remoção (arquivar em vez de apagar)
    void queryClient.invalidateQueries({ queryKey: CHAVES.ferramentas })
  }
}

export type DadosEvento = {
  ferramentaId: string
  tipo: TipoEventoManutencao
  data: string
  validade: string | null
  responsavel: string
  notas: string
  anexoId: string | null
  atualizarAlerta: boolean
}

export function useRegistarEvento() {
  const invalidar = useInvalidarManutencao()
  return useMutation({
    mutationFn: async (d: DadosEvento) => {
      const { error } = await supabase.rpc('registar_evento_manutencao', {
        p_ferramenta: d.ferramentaId,
        p_tipo: d.tipo,
        p_data: d.data,
        p_validade: d.validade,
        p_responsavel: d.responsavel.trim() || null,
        p_notas: d.notas.trim() || null,
        p_anexo: d.anexoId,
        p_atualizar_alerta: d.atualizarAlerta,
      })
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}

export function useRemoverEvento() {
  const invalidar = useInvalidarManutencao()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('eventos_manutencao').delete().eq('id', id).select('id').single()
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}

export type DadosAlerta = {
  /** Vazio ao criar. */
  id?: string
  ferramentaId: string
  tipo: TipoAlerta
  dataVencimento: string
  dias: number[]
  ativo: boolean
}

export function useGuardarAlerta() {
  const invalidar = useInvalidarManutencao()
  return useMutation({
    mutationFn: async (d: DadosAlerta) => {
      const pedido = d.id
        ? supabase
            .from('alertas_config')
            .update({ data_vencimento: d.dataVencimento, dias_antecedencia: d.dias, ativo: d.ativo })
            .eq('id', d.id)
            .select('id')
            .single()
        : supabase
            .from('alertas_config')
            .insert({
              ferramenta_id: d.ferramentaId,
              tipo: d.tipo,
              data_vencimento: d.dataVencimento,
              dias_antecedencia: d.dias,
              ativo: d.ativo,
            })
            .select('id')
            .single()
      const { error } = await pedido
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}

export function useRemoverAlerta() {
  const invalidar = useInvalidarManutencao()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('alertas_config').delete().eq('id', id).select('id').single()
      if (error) throw new ErroApp(error)
    },
    onSettled: invalidar,
  })
}
