import { describe, expect, it } from 'vitest'
import { traduzirErro } from './erros'
import { validarConfirmacao, validarEmail, validarNome, validarPalavraPasse } from './validacao'

describe('validação', () => {
  it('valida emails', () => {
    expect(validarEmail('')).toBe('Indique o email.')
    expect(validarEmail('nome@')).toBe('Email inválido.')
    expect(validarEmail(' nome@empresa.pt ')).toBeUndefined()
  })

  it('exige 12 caracteres, com maiúsculas, minúsculas, números e símbolos (regra do Supabase)', () => {
    expect(validarPalavraPasse('')).toBe('Indique a palavra-passe.')
    expect(validarPalavraPasse('Ab1!')).toMatch(/pelo menos 12/)
    expect(validarPalavraPasse('abcdefghijk1!')).toMatch(/maiúsculas e minúsculas, números e símbolos/)
    expect(validarPalavraPasse('ABCDEFGHIJK1!')).toMatch(/maiúsculas e minúsculas/)
    expect(validarPalavraPasse('Abcdefghijkl!')).toMatch(/números/)
    expect(validarPalavraPasse('Abcdefghijk12')).toMatch(/símbolos/)
    expect(validarPalavraPasse('Ferram3nta-Segura')).toBeUndefined()
    expect(validarPalavraPasse('Kx7mPq4RtW2z!#')).toBeUndefined()
  })
  it('confirma a palavra-passe', () => {
    expect(validarConfirmacao('abc', '')).toBe('Confirme a palavra-passe.')
    expect(validarConfirmacao('abc', 'abd')).toBe('As palavras-passe não coincidem.')
    expect(validarConfirmacao('abc', 'abc')).toBeUndefined()
  })

  it('valida o nome', () => {
    expect(validarNome('   ')).toBe('Indique o nome.')
    expect(validarNome('a'.repeat(121))).toMatch(/120/)
    expect(validarNome('Ana Costa')).toBeUndefined()
  })
})

describe('traduzirErro', () => {
  it('traduz pelo código do Supabase', () => {
    expect(traduzirErro({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(
      'Email ou palavra-passe incorretos.',
    )
    expect(traduzirErro({ code: '42501', message: 'permission denied' })).toBe(
      'Não tem permissão para esta operação.',
    )
  })

  it('traduz pela mensagem quando não há código', () => {
    expect(traduzirErro(new Error('Failed to fetch'))).toMatch(/Sem ligação/)
    expect(traduzirErro({ message: 'Email not confirmed' })).toMatch(/não foi confirmado/)
  })

  it('mantém mensagens dos triggers da aplicação', () => {
    expect(traduzirErro({ code: 'P0001', message: 'Tem de existir pelo menos um administrador ativo.' })).toBe(
      'Tem de existir pelo menos um administrador ativo.',
    )
    expect(
      traduzirErro({ code: '42501', message: 'Apenas o administrador pode alterar papéis ou o estado das contas.' }),
    ).toBe('Apenas o administrador pode alterar papéis ou o estado das contas.')
  })

  it('usa mensagem genérica para erros desconhecidos', () => {
    expect(traduzirErro({ message: 'something odd' })).toBe('Ocorreu um erro. Tente novamente.')
  })
})
