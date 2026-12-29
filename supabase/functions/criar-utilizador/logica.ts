// Lógica pura da função "criar-utilizador": validação do pedido e geração da palavra-passe.

const MINUSCULAS = 'abcdefghijkmnpqrstuvwxyz' // sem l e o
const MAIUSCULAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ' // sem I e O
const DIGITOS = '23456789' // sem 0 e 1
const SIMBOLOS = '!#$%&*+-=?@_' // fáceis de escrever e aceites pelo Supabase
const TODOS = MINUSCULAS + MAIUSCULAS + DIGITOS + SIMBOLOS

// O Supabase exige no mínimo 12 caracteres, com minúsculas, maiúsculas, números e símbolos
export const TAMANHO_PALAVRA_PASSE = 14

/** Gera números de 32 bits aleatórios; substituível nos testes. */
export type Aleatorio = (n: number) => Uint32Array

const aleatorioSeguro: Aleatorio = (n) => crypto.getRandomValues(new Uint32Array(n))

/** Inteiro em [0, max) sem enviesamento (rejeita os valores que sobram do módulo). */
function indice(max: number, aleatorio: Aleatorio): number {
  const limite = Math.floor(0x100000000 / max) * max
  for (;;) {
    const v = aleatorio(1)[0]
    if (v < limite) return v % max
  }
}

function escolher(conjunto: string, aleatorio: Aleatorio): string {
  return conjunto[indice(conjunto.length, aleatorio)]
}

/**
 * Palavra-passe de 14 caracteres com minúsculas, maiúsculas, números e símbolos, sem carateres
 * que se confundem ao ler (0/O, 1/l/I). Cumpre a regra do Supabase e da aplicação (12 ou mais, com os 4 grupos).
 */
export function gerarPalavraPasse(aleatorio: Aleatorio = aleatorioSeguro): string {
  const c = [
    escolher(MINUSCULAS, aleatorio),
    escolher(MAIUSCULAS, aleatorio),
    escolher(DIGITOS, aleatorio),
    escolher(SIMBOLOS, aleatorio),
  ]
  while (c.length < TAMANHO_PALAVRA_PASSE) c.push(escolher(TODOS, aleatorio))
  // Fisher-Yates: as posições dos quatro primeiros não ficam previsíveis
  for (let i = c.length - 1; i > 0; i--) {
    const j = indice(i + 1, aleatorio)
    ;[c[i], c[j]] = [c[j], c[i]]
  }
  return c.join('')
}

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type PedidoValido = { ok: true; nome: string; email: string }
export type PedidoInvalido = { ok: false; erro: string }

/** Valida o corpo do pedido. O email fica em minúsculas, como na tabela de perfis. */
export function validarPedido(corpo: unknown): PedidoValido | PedidoInvalido {
  const c = (corpo ?? {}) as { nome?: unknown; email?: unknown }
  const nome = typeof c.nome === 'string' ? c.nome.trim() : ''
  const email = typeof c.email === 'string' ? c.email.trim().toLowerCase() : ''
  if (!nome) return { ok: false, erro: 'Indique o nome.' }
  if (nome.length > 120) return { ok: false, erro: 'O nome não pode ter mais de 120 caracteres.' }
  if (!email) return { ok: false, erro: 'Indique o email.' }
  if (email.length > 254 || !REGEX_EMAIL.test(email)) return { ok: false, erro: 'Email inválido.' }
  return { ok: true, nome, email }
}
