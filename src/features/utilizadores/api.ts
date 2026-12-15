import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Papel, Perfil } from '../../lib/database.types'
import { traduzirErro } from '../../lib/erros'
import { supabase } from '../../lib/supabase'

export const CHAVE_UTILIZADORES = ['utilizadores'] as const

export function useUtilizadores() {
  return useQuery({
    queryKey: CHAVE_UTILIZADORES,
    queryFn: async (): Promise<Perfil[]> => {
      const { data, error } = await supabase.from('perfis').select('*').order('nome')
      if (error) throw new Error(traduzirErro(error))
      return data
    },
  })
}

export type AlteracaoPerfil = { id: string; papel?: Papel; ativo?: boolean }

/** Altera o papel ou o estado de uma conta. As regras são validadas pela base de dados. */
export function useAtualizarUtilizador() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...alteracao }: AlteracaoPerfil): Promise<Perfil> => {
      const { data, error } = await supabase.from('perfis').update(alteracao).eq('id', id).select().single()
      if (error) throw new Error(traduzirErro(error))
      return data
    },
    onSuccess: (perfil) => {
      queryClient.setQueryData<Perfil[]>(CHAVE_UTILIZADORES, (lista) =>
        lista?.map((p) => (p.id === perfil.id ? perfil : p)),
      )
      void queryClient.invalidateQueries({ queryKey: CHAVE_UTILIZADORES })
      void queryClient.invalidateQueries({ queryKey: ['perfil', perfil.id] })
    },
  })
}
