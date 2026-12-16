type ErroComCodigo = { code?: string; message?: string; status?: number }

/** Erro com mensagem traduzida e o código e mensagem originais (para tratar casos específicos). */
export class ErroApp extends Error {
  readonly codigo?: string
  readonly original?: string
  constructor(erro: unknown) {
    super(traduzirErro(erro))
    const e = erro as ErroComCodigo
    this.name = 'ErroApp'
    this.codigo = e?.code
    this.original = e?.message
  }
}

const POR_CODIGO: Record<string, string> = {
  invalid_credentials: 'Email ou palavra-passe incorretos.',
  email_not_confirmed: 'O email ainda não foi confirmado. Verifique a sua caixa de correio.',
  user_already_exists: 'Já existe uma conta com este email.',
  email_exists: 'Já existe uma conta com este email.',
  weak_password: 'A palavra-passe é demasiado fraca.',
  same_password: 'A nova palavra-passe tem de ser diferente da anterior.',
  email_address_invalid: 'Email inválido.',
  signup_disabled: 'O registo de novas contas está desativado.',
  over_email_send_rate_limit: 'Foram enviados demasiados emails. Aguarde alguns minutos e tente novamente.',
  over_request_rate_limit: 'Demasiadas tentativas. Aguarde alguns minutos e tente novamente.',
  user_banned: 'Esta conta está bloqueada. Contacte o administrador.',
  session_not_found: 'A sessão expirou. Entre novamente.',
  otp_expired: 'A ligação expirou ou é inválida. Peça uma nova.',
  '42501': 'Não tem permissão para esta operação.',
  '23505': 'Já existe um registo com estes dados.',
  // 23001: ON DELETE RESTRICT; 23503: chave estrangeira em geral
  '23001': 'Não é possível remover: existem registos associados.',
  '23503': 'Não é possível remover: existem registos associados.',
  '23514': 'Os dados não cumprem as regras definidas.',
  PGRST116: 'O registo não existe ou não tem permissão para o alterar.',
}

/** Converte erros do Supabase em mensagens em português de Portugal. */
export function traduzirErro(erro: unknown): string {
  if (!erro) return 'Ocorreu um erro. Tente novamente.'
  const e = erro as ErroComCodigo

  // Erros levantados pelos triggers e funções da aplicação (mensagens já em português)
  if (e.code === 'P0001' && e.message) return e.message
  if (e.code === '42501' && e.message && !/permission denied|row-level security/i.test(e.message))
    return e.message

  if (e.code && POR_CODIGO[e.code]) return POR_CODIGO[e.code]

  const msg = (e.message ?? String(erro)).toLowerCase()
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed'))
    return 'Sem ligação ao servidor. Verifique a ligação à internet.'
  if (msg.includes('invalid login credentials')) return POR_CODIGO.invalid_credentials
  if (msg.includes('email not confirmed')) return POR_CODIGO.email_not_confirmed
  if (msg.includes('already registered')) return POR_CODIGO.user_already_exists
  return 'Ocorreu um erro. Tente novamente.'
}
