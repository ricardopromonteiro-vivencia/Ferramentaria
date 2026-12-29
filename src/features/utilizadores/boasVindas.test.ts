import { describe, expect, it } from 'vitest'
import { ligacaoMailto, montarEmailBoasVindas } from './boasVindas'

const dados = {
  nome: 'Ana Costa',
  email: 'ana@exemplo.pt',
  palavraPasse: 'Kx7mPq4RtW2z',
  url: 'https://ferramentaria.exemplo.pt',
  remetente: 'Ricardo Monteiro',
}

describe('montarEmailBoasVindas', () => {
  it('inclui as credenciais, o endereço e a indicação de onde mudar a palavra-passe', () => {
    const { assunto, corpo } = montarEmailBoasVindas(dados)
    expect(assunto).toBe('Acesso à Ferramentaria Cimertex')
    expect(corpo).toContain('Olá Ana,')
    expect(corpo).toContain('Endereço: https://ferramentaria.exemplo.pt')
    expect(corpo).toContain('Email: ana@exemplo.pt')
    expect(corpo).toContain('Palavra-passe: Kx7mPq4RtW2z')
    expect(corpo).toContain('"O meu perfil"')
    expect(corpo.trimEnd().endsWith('Ricardo Monteiro')).toBe(true)
  })

  it('assina com a administração quando não há remetente', () => {
    const { corpo } = montarEmailBoasVindas({ ...dados, remetente: undefined })
    expect(corpo.trimEnd().endsWith('A administração')).toBe(true)
  })
})

describe('ligacaoMailto', () => {
  it('codifica o assunto e o corpo e mantém o destinatário legível', () => {
    const { assunto, corpo } = montarEmailBoasVindas(dados)
    const ligacao = ligacaoMailto(dados.email, assunto, corpo)
    expect(ligacao.startsWith('mailto:ana@exemplo.pt?subject=')).toBe(true)
    const url = new URL(ligacao)
    expect(url.searchParams.get('subject')).toBe(assunto)
    expect(url.searchParams.get('body')).toBe(corpo.replace(/\n/g, '\r\n'))
    expect(ligacao).not.toMatch(/\s/)
    expect(ligacao).toContain('%0D%0A')
  })

  it('não deixa um carácter especial do email alterar a ligação', () => {
    const ligacao = ligacaoMailto('a+b@exemplo.pt', 'x&y=z', 'a?b#c')
    const url = new URL(ligacao)
    expect(url.searchParams.get('subject')).toBe('x&y=z')
    expect(url.searchParams.get('body')).toBe('a?b#c')
  })
})