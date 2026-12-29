// Edge Function "criar-utilizador": o administrador cria uma conta com nome e email.
//
// A palavra-passe é gerada aqui e devolvida uma única vez ao administrador, que a envia ao utilizador.
// Não é guardada em nenhum sítio, nem registada em logs. A conta fica com o email confirmado e o papel
// "utilizador" (o perfil é criado pelo trigger de auth.users).
//
// A plataforma valida o token (verify_jwt) e esta função confirma ainda que quem chama é um
// administrador ativo, com um limite de 60 pedidos por hora (migração 0017). SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem nas Edge Functions.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { gerarPalavraPasse, validarPedido } from './logica.ts'

/** Pedidos por hora e por utilizador. Chega para integrar dezenas de pessoas de uma vez. */
const LIMITE_PEDIDOS = 60

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const resposta = (corpo: unknown, estado = 200) =>
  new Response(JSON.stringify(corpo), {
    status: estado,
    headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })

Deno.serve(async (pedido) => {
  if (pedido.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (pedido.method !== 'POST') return resposta({ erro: 'Método não permitido.' }, 405)

  const token = (pedido.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return resposta({ erro: 'Não autorizado.' }, 401)

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Quem chama: o token tem de ser de um utilizador válido que seja administrador ativo
  const { data: sessao, error: erroSessao } = await supabase.auth.getUser(token)
  if (erroSessao || !sessao.user) return resposta({ erro: 'Sessão inválida. Entre novamente.' }, 401)
  // Limite por utilizador (conta também as tentativas recusadas): trava o abuso de um token roubado
  const { data: dentroDoLimite, error: erroLimite } = await supabase.rpc('consumir_limite', {
    p_chave: `criar-utilizador:${sessao.user.id}`,
    p_max: LIMITE_PEDIDOS,
    p_janela: '1 hour',
  })
  if (erroLimite) {
    console.error('criar-utilizador: limite:', erroLimite.code)
    return resposta({ erro: 'Não foi possível verificar o limite de pedidos.' }, 500)
  }
  if (!dentroDoLimite) {
    return resposta({ erro: 'Demasiados pedidos. Aguarde cerca de uma hora e tente novamente.' }, 429)
  }

  const { data: perfil, error: erroPerfil } = await supabase
    .from('perfis')
    .select('papel, ativo')
    .eq('id', sessao.user.id)
    .maybeSingle()
  if (erroPerfil) return resposta({ erro: 'Não foi possível verificar as permissões.' }, 500)
  if (!perfil || !perfil.ativo || perfil.papel !== 'administrador') {
    return resposta({ erro: 'Apenas administradores podem criar utilizadores.' }, 403)
  }

  let corpo: unknown
  try {
    corpo = await pedido.json()
  } catch {
    return resposta({ erro: 'Pedido inválido.' }, 400)
  }
  const dados = validarPedido(corpo)
  if (!dados.ok) return resposta({ erro: dados.erro }, 400)

  const palavraPasse = gerarPalavraPasse()
  const { data, error } = await supabase.auth.admin.createUser({
    email: dados.email,
    password: palavraPasse,
    email_confirm: true,
    user_metadata: { nome: dados.nome },
  })
  if (error || !data.user) {
    const jaExiste = error?.code === 'email_exists' || error?.code === 'user_already_exists' || error?.status === 422
    if (jaExiste) return resposta({ erro: 'Já existe uma conta com este email.' }, 409)
    console.error('criar-utilizador:', error?.code, error?.message)
    return resposta({ erro: 'Não foi possível criar a conta. Tente novamente.' }, 500)
  }

  return resposta({ id: data.user.id, nome: dados.nome, email: dados.email, palavraPasse }, 201)
})
