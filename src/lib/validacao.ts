/** Igual às regras do Supabase Auth (Authentication > Sign In / Providers > Email). Se mudar lá, mude aqui. */
export const MIN_PALAVRA_PASSE = 12

/** Texto de ajuda dos campos de palavra-passe. */
export const REGRAS_PALAVRA_PASSE = `Mínimo de ${MIN_PALAVRA_PASSE} caracteres, com letras maiúsculas e minúsculas, números e símbolos (por exemplo ! # $ % & * ? @).`

const SIMBOLO = /[!@#$%^&*()_+\-=[\]{};':"\\|<>?,./`~]/

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validarEmail(email: string): string | undefined {
  const v = email.trim()
  if (!v) return 'Indique o email.'
  if (!REGEX_EMAIL.test(v)) return 'Email inválido.'
  return undefined
}

export function validarPalavraPasse(palavraPasse: string): string | undefined {
  if (!palavraPasse) return 'Indique a palavra-passe.'
  if (palavraPasse.length < MIN_PALAVRA_PASSE)
    return `A palavra-passe tem de ter pelo menos ${MIN_PALAVRA_PASSE} caracteres.`
  if (!/[a-z]/.test(palavraPasse) || !/[A-Z]/.test(palavraPasse) || !/\d/.test(palavraPasse) || !SIMBOLO.test(palavraPasse))
    return 'A palavra-passe tem de ter letras maiúsculas e minúsculas, números e símbolos.'
  return undefined
}

export function validarConfirmacao(palavraPasse: string, confirmacao: string): string | undefined {
  if (!confirmacao) return 'Confirme a palavra-passe.'
  if (palavraPasse !== confirmacao) return 'As palavras-passe não coincidem.'
  return undefined
}

export function validarNome(nome: string): string | undefined {
  const v = nome.trim()
  if (!v) return 'Indique o nome.'
  if (v.length > 120) return 'O nome não pode ter mais de 120 caracteres.'
  return undefined
}
