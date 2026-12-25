import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Categoria, FerramentaInsert } from '../../lib/database.types'
import { ErroApp } from '../../lib/erros'
import { supabase } from '../../lib/supabase'
import type { Ferramenta } from './modelo'

const SELECAO =
  '*, categoria:categorias!ferramentas_categoria_id_fkey(id, nome), posse:perfis!ferramentas_utilizador_em_posse_fkey(id, nome), dono:perfis!ferramentas_dono_id_fkey(id, nome)'

export const CHAVES = {
  ferramentas: ['ferramentas'] as const,
  ferramenta: (id: string) => ['ferramentas', id] as const,
  categorias: ['categorias'] as const,
}

// ---------------------------------------------------------------------
// Ferramentas
// ---------------------------------------------------------------------

/** Todas as ferramentas, incluindo arquivadas (cerca de 200: filtragem no cliente). */
export function useFerramentas() {
  return useQuery({
    queryKey: CHAVES.ferramentas,
    queryFn: async (): Promise<Ferramenta[]> => {
      const { data, error } = await supabase.from('ferramentas').select(SELECAO).order('nome')
      if (error) throw new ErroApp(error)
      return data as unknown as Ferramenta[]
    },
  })
}

export function useFerramenta(id: string | undefined) {
  return useQuery({
    queryKey: CHAVES.ferramenta(id ?? ''),
    enabled: Boolean(id),
    queryFn: async (): Promise<Ferramenta | null> => {
      const { data, error } = await supabase.from('ferramentas').select(SELECAO).eq('id', id!).maybeSingle()
      if (error) throw new ErroApp(error)
      return data as unknown as Ferramenta | null
    },
  })
}

function useInvalidarFerramentas() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: CHAVES.ferramentas })
}

export function useCriarFerramenta() {
  const invalidar = useInvalidarFerramentas()
  return useMutation({
    mutationFn: async (dados: FerramentaInsert): Promise<string> => {
      const { data, error } = await supabase.from('ferramentas').insert(dados).select('id').single()
      if (error) throw new ErroApp(error)
      return data.id
    },
    onSuccess: () => void invalidar(),
  })
}

export function useAtualizarFerramenta() {
  const invalidar = useInvalidarFerramentas()
  return useMutation({
    mutationFn: async ({ id, dados }: { id: string; dados: FerramentaInsert }) => {
      // O estado de conservação só se altera pelo registo de estado, para ficar no histórico
      const edicao = {
        nome: dados.nome,
        categoria_id: dados.categoria_id,
        codigo_interno: dados.codigo_interno,
        id_rastreamento: dados.id_rastreamento,
        tipo_identificacao: dados.tipo_identificacao,
        local_fisico: dados.local_fisico,
        peso_kg: dados.peso_kg,
        observacoes: dados.observacoes,
      }
      const { error } = await supabase.from('ferramentas').update(edicao).eq('id', id).select('id').single()
      if (error) throw new ErroApp(error)
    },
    onSuccess: () => void invalidar(),
  })
}

/** Passa a ferramenta para um dono (pessoal) ou, sem dono, devolve-a à ferramentaria. */
export function useDefinirDono() {
  const invalidar = useInvalidarFerramentas()
  return useMutation({
    mutationFn: async ({ id, donoId }: { id: string; donoId: string | null }) => {
      const { error } = await supabase.rpc('definir_dono_ferramenta', { p_ferramenta: id, p_dono: donoId })
      if (error) throw new ErroApp(error)
    },
    onSuccess: () => void invalidar(),
  })
}

/** Apaga se não tiver histórico; caso contrário arquiva. */
export function useRemoverFerramenta() {
  const invalidar = useInvalidarFerramentas()
  return useMutation({
    mutationFn: async (id: string): Promise<'removida' | 'arquivada'> => {
      const { data, error } = await supabase.rpc('remover_ferramenta', { p_id: id })
      if (error) throw new ErroApp(error)
      return data
    },
    onSuccess: () => void invalidar(),
  })
}

export function useArquivarFerramenta() {
  const invalidar = useInvalidarFerramentas()
  return useMutation({
    mutationFn: async ({ id, arquivar }: { id: string; arquivar: boolean }) => {
      const { error } = await supabase.rpc(arquivar ? 'arquivar_ferramenta' : 'restaurar_ferramenta', { p_id: id })
      if (error) throw new ErroApp(error)
    },
    onSuccess: () => void invalidar(),
  })
}

// ---------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------

export function useCategorias() {
  return useQuery({
    queryKey: CHAVES.categorias,
    queryFn: async (): Promise<Categoria[]> => {
      const { data, error } = await supabase.from('categorias').select('*').order('nome')
      if (error) throw new ErroApp(error)
      return data
    },
  })
}

function useInvalidarCategorias() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: CHAVES.categorias })
    void queryClient.invalidateQueries({ queryKey: CHAVES.ferramentas })
  }
}

export function useGuardarCategoria() {
  const invalidar = useInvalidarCategorias()
  return useMutation({
    mutationFn: async ({ id, nome }: { id?: string; nome: string }) => {
      const pedido = id
        ? supabase.from('categorias').update({ nome: nome.trim() }).eq('id', id).select('id').single()
        : supabase.from('categorias').insert({ nome: nome.trim() }).select('id').single()
      const { error } = await pedido
      if (error) throw new ErroApp(error)
    },
    onSuccess: invalidar,
  })
}

export function useRemoverCategoria() {
  const invalidar = useInvalidarCategorias()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('categorias').delete().eq('id', id)
      if (error) throw new ErroApp(error)
    },
    onSuccess: invalidar,
  })
}
