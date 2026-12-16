import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { desativarPush, suportePush } from '../features/notificacoes/push'
import { traduzirErro } from '../lib/erros'
import { AuthContext, type EstadoAuth } from './contexto'

function urlApp(caminho: string) {
  return `${window.location.origin}${caminho}`
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [sessao, setSessao] = useState<Session | null>(null)
  const [sessaoCarregada, setSessaoCarregada] = useState(false)
  const [emRecuperacao, setEmRecuperacao] = useState(false)

  useEffect(() => {
    let montado = true
    supabase.auth.getSession().then(({ data }) => {
      if (!montado) return
      setSessao(data.session)
      setSessaoCarregada(true)
    })
    // Nota: não chamar outras funções do Supabase dentro deste callback (pode bloquear).
    const { data } = supabase.auth.onAuthStateChange((evento, novaSessao) => {
      setSessao(novaSessao)
      setSessaoCarregada(true)
      if (evento === 'PASSWORD_RECOVERY') setEmRecuperacao(true)
      if (evento === 'SIGNED_OUT') setEmRecuperacao(false)
    })
    return () => {
      montado = false
      data.subscription.unsubscribe()
    }
  }, [])

  const uid = sessao?.user.id
  const perfilQuery = useQuery({
    queryKey: ['perfil', uid],
    enabled: Boolean(uid),
    queryFn: async () => {
      const { data, error } = await supabase.from('perfis').select('*').eq('id', uid!).maybeSingle()
      if (error) throw error
      return data
    },
  })

  const entrar = useCallback(async (email: string, palavraPasse: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: palavraPasse })
    if (error) throw new Error(traduzirErro(error))
  }, [])

  const registar = useCallback(async (nome: string, email: string, palavraPasse: string) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password: palavraPasse,
      options: { data: { nome: nome.trim() }, emailRedirectTo: urlApp('/') },
    })
    if (error) throw new Error(traduzirErro(error))
    return { confirmacaoPendente: !data.session }
  }, [])

  const sair = useCallback(async () => {
    // Este dispositivo deixa de receber os avisos desta conta (o próximo a entrar não vê os de quem saiu)
    try {
      if (suportePush()) await desativarPush()
    } catch {
      // Sem rede, ou sem service worker: a sessão termina na mesma
    }
    await supabase.auth.signOut()
    queryClient.clear()
  }, [queryClient])

  const pedirRecuperacao = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: urlApp('/nova-palavra-passe'),
    })
    if (error) throw new Error(traduzirErro(error))
  }, [])

  const definirPalavraPasse = useCallback(async (palavraPasse: string) => {
    const { error } = await supabase.auth.updateUser({ password: palavraPasse })
    if (error) throw new Error(traduzirErro(error))
    setEmRecuperacao(false)
  }, [])

  const { refetch } = perfilQuery
  const recarregarPerfil = useCallback(async () => {
    await refetch()
  }, [refetch])

  const valor = useMemo<EstadoAuth>(
    () => ({
      aCarregar: !sessaoCarregada || (Boolean(uid) && perfilQuery.isPending),
      sessao,
      perfil: perfilQuery.data ?? null,
      erroPerfil: perfilQuery.error ? traduzirErro(perfilQuery.error) : null,
      emRecuperacao,
      entrar,
      registar,
      sair,
      pedirRecuperacao,
      definirPalavraPasse,
      recarregarPerfil,
    }),
    [
      sessaoCarregada,
      uid,
      perfilQuery.isPending,
      perfilQuery.data,
      perfilQuery.error,
      sessao,
      emRecuperacao,
      entrar,
      registar,
      sair,
      pedirRecuperacao,
      definirPalavraPasse,
      recarregarPerfil,
    ],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
