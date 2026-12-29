import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DialogoCriarUtilizador } from './DialogoCriarUtilizador'

const criar = vi.fn()
const abrirProgramaEmail = vi.fn()

vi.mock('./api', () => ({
  useCriarUtilizador: () => ({ mutate: criar, isPending: false }),
}))
vi.mock('./boasVindas', async (importarOriginal) => ({
  ...(await importarOriginal<typeof import('./boasVindas')>()),
  abrirProgramaEmail: (ligacao: string) => abrirProgramaEmail(ligacao),
}))

const criado = { id: 'n1', nome: 'Ana Costa', email: 'ana@exemplo.pt', palavraPasse: 'Kx7mPq4RtW2z' }

function montar() {
  const aoFechar = vi.fn()
  render(<DialogoCriarUtilizador remetente="Ricardo Monteiro" aoFechar={aoFechar} />)
  return aoFechar
}

describe('DialogoCriarUtilizador', () => {
  beforeEach(() => {
    criar.mockReset()
    abrirProgramaEmail.mockReset()
  })

  it('exige o nome e o email', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(screen.getByText('Indique o nome.')).toBeInTheDocument()
    expect(screen.getByText('Indique o email.')).toBeInTheDocument()
    expect(criar).not.toHaveBeenCalled()
  })

  it('recusa um email inválido', async () => {
    montar()
    await userEvent.type(screen.getByLabelText(/Nome/), 'Ana Costa')
    await userEvent.type(screen.getByLabelText(/Email/), 'sem-arroba')
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(screen.getByText('Email inválido.')).toBeInTheDocument()
    expect(criar).not.toHaveBeenCalled()
  })

  it('cria a conta, mostra as credenciais e o botão Enviar email abre o programa de email', async () => {
    const aoFechar = montar()
    criar.mockImplementation((_v, opcoes) => opcoes.onSuccess(criado))
    await userEvent.type(screen.getByLabelText(/Nome/), '  Ana Costa ')
    await userEvent.type(screen.getByLabelText(/Email/), 'ana@exemplo.pt')
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(criar).toHaveBeenCalledWith({ nome: 'Ana Costa', email: 'ana@exemplo.pt' }, expect.any(Object))

    const dialogo = screen.getByRole('dialog', { name: 'Utilizador criado' })
    expect(within(dialogo).getByText('Kx7mPq4RtW2z')).toBeInTheDocument()
    expect(within(dialogo).getByText('ana@exemplo.pt')).toBeInTheDocument()

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Enviar email' }))
    expect(abrirProgramaEmail).toHaveBeenCalledTimes(1)
    const ligacao = new URL(abrirProgramaEmail.mock.calls[0][0] as string)
    expect(ligacao.protocol).toBe('mailto:')
    expect(decodeURIComponent(ligacao.pathname)).toBe('ana@exemplo.pt')
    const corpo = ligacao.searchParams.get('body') ?? ''
    expect(corpo).toContain('Email: ana@exemplo.pt')
    expect(corpo).toContain('Palavra-passe: Kx7mPq4RtW2z')
    expect(corpo).toContain('O meu perfil')
    expect(corpo).toContain('Ricardo Monteiro')
    expect(aoFechar).not.toHaveBeenCalled()

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Fechar' }))
    expect(aoFechar).toHaveBeenCalled()
  })

  it('mostra o erro devolvido pelo servidor, por exemplo email repetido', async () => {
    montar()
    criar.mockImplementation((_v, opcoes) => opcoes.onError(new Error('Já existe uma conta com este email.')))
    await userEvent.type(screen.getByLabelText(/Nome/), 'Ana Costa')
    await userEvent.type(screen.getByLabelText(/Email/), 'ana@exemplo.pt')
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('Já existe uma conta com este email.')
    expect(screen.queryByText('Utilizador criado')).not.toBeInTheDocument()
  })
})