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

export type NovoUtilizador = { id: string; nome: string; email: string; palavraPasse: string }

/** Lê a mensagem de erro que a Edge Function devolve no corpo da resposta. */
async function mensagemDaFuncao(error: unknown): Promise<string> {
  const contexto = (error as { context?: unknown } | null)?.context
  if (contexto instanceof Response) {
    try {
      const corpo = (await contexto.clone().json()) as { erro?: unknown }
      if (typeof corpo.erro === 'string' && corpo.erro) return corpo.erro
    } catch {
      // Sem corpo legível: usa a mensagem genérica
    }
  }
  return traduzirErro(error)
}

/**
 * Cria uma conta (só administradores). A palavra-passe é gerada no servidor e devolvida uma única
 * vez, para ser enviada ao utilizador.
 */
export function useCriarUtilizador() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (dados: { nome: string; email: string }): Promise<NovoUtilizador> => {
      const { data, error } = await supabase.functions.invoke('criar-utilizador', { body: dados })
      if (error) throw new Error(await mensagemDaFuncao(error))
      return data as NovoUtilizador
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVE_UTILIZADORES })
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
