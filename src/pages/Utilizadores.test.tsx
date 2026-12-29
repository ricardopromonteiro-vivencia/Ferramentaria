import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authTeste, perfilTeste } from '../test/auth'
import { ComAuth } from '../test/ComAuth'
import { Utilizadores } from './Utilizadores'

const mutate = vi.fn()

const lista = [
  perfilTeste({ id: 'admin', nome: 'Admin Principal', email: 'admin@empresa.pt', papel: 'administrador' }),
  perfilTeste({ id: 'u2', nome: 'Ana Costa', email: 'ana@empresa.pt', papel: 'utilizador' }),
  perfilTeste({ id: 'u3', nome: 'Rui Sá', email: 'rui@empresa.pt', papel: 'utilizador', ativo: false }),
]

vi.mock('../features/utilizadores/api', () => ({
  useUtilizadores: () => ({ data: lista, isPending: false, error: null }),
  useAtualizarUtilizador: () => ({ mutate, isPending: false }),
  useCriarUtilizador: () => ({ mutate: vi.fn(), isPending: false }),
}))

function montar() {
  render(
    <ComAuth valor={authTeste({ perfil: lista[0] })}>
      <Utilizadores />
    </ComAuth>,
  )
}

// A tabela (computador) é a primeira vista; os cartões (telemóvel) repetem o conteúdo.
function tabela() {
  return within(screen.getByRole('table'))
}

describe('Utilizadores', () => {
  beforeEach(() => {
    mutate.mockReset()
  })

  it('mostra as contas e o resumo por papel', () => {
    montar()
    expect(tabela().getByText('Ana Costa')).toBeInTheDocument()
    expect(tabela().getByText('Desativada')).toBeInTheDocument()
    expect(screen.getByText('3 de 3 contas')).toBeInTheDocument()
  })

  it('filtra pela pesquisa', async () => {
    montar()
    await userEvent.type(screen.getByLabelText('Pesquisar'), 'rui')
    expect(screen.getByText('1 de 3 contas')).toBeInTheDocument()
    expect(tabela().queryByText('Ana Costa')).not.toBeInTheDocument()
  })

  it('pede confirmação antes de alterar o papel', async () => {
    montar()
    await userEvent.selectOptions(tabela().getByLabelText('Papel de Ana Costa'), 'responsavel')
    const dialogo = screen.getByRole('dialog', { name: 'Alterar papel' })
    expect(dialogo).toHaveTextContent('de Utilizador para Responsável')
    expect(mutate).not.toHaveBeenCalled()
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Alterar papel' }))
    expect(mutate).toHaveBeenCalledWith({ id: 'u2', papel: 'responsavel' }, expect.any(Object))
  })

  it('cancelar não altera nada', async () => {
    montar()
    await userEvent.selectOptions(tabela().getByLabelText('Papel de Ana Costa'), 'administrador')
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mutate).not.toHaveBeenCalled()
  })

  it('desativa e reativa contas de outras pessoas', async () => {
    montar()
    const linhaAna = tabela().getByText('Ana Costa').closest('tr')!
    await userEvent.click(within(linhaAna).getByRole('button', { name: 'Desativar' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desativar' }))
    expect(mutate).toHaveBeenCalledWith({ id: 'u2', ativo: false }, expect.any(Object))

    const linhaRui = tabela().getByText('Rui Sá').closest('tr')!
    await userEvent.click(within(linhaRui).getByRole('button', { name: 'Reativar' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reativar' }))
    expect(mutate).toHaveBeenCalledWith({ id: 'u3', ativo: true }, expect.any(Object))
  })

  it('não permite desativar a própria conta e avisa ao retirar o próprio papel', async () => {
    montar()
    const linhaEu = tabela().getByText('Admin Principal').closest('tr')!
    expect(within(linhaEu).queryByRole('button', { name: 'Desativar' })).not.toBeInTheDocument()
    await userEvent.selectOptions(within(linhaEu).getByLabelText('Papel de Admin Principal'), 'responsavel')
    expect(screen.getByRole('dialog')).toHaveTextContent('Vai deixar de ter acesso à gestão de utilizadores')
  })

  it('o botão Criar utilizador abre o formulário com nome e email obrigatórios', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'Criar utilizador' }))
    const dialogo = screen.getByRole('dialog', { name: 'Criar utilizador' })
    expect(within(dialogo).getByLabelText(/Nome/)).toBeRequired()
    expect(within(dialogo).getByLabelText(/Email/)).toBeRequired()
  })
})