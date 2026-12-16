import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UtilizacaoComFerramenta } from '../features/utilizacoes/modelo'
import { authTeste } from '../test/auth'
import { ComAuth } from '../test/ComAuth'
import { MinhasFerramentas } from './MinhasFerramentas'

const devolver = vi.fn()

function util(parcial: Partial<UtilizacaoComFerramenta>): UtilizacaoComFerramenta {
  return {
    id: 'x',
    ferramenta_id: 'f1',
    utilizador_id: 'u1',
    registado_por: 'u1',
    inicio: new Date(2026, 11, 10, 9, 0).toISOString(),
    devolucao_prevista: null,
    indeterminada: true,
    devolvido_em: null,
    devolvido_por: null,
    notas: null,
    notas_devolucao: null,
    criado_em: '',
    ferramenta: { id: 'f1', nome: 'Rebarbadora', codigo_interno: 'FER-0001' },
    ...parcial,
  }
}

const lista = [
  util({ id: 'a' }),
  util({
    id: 'b',
    ferramenta_id: 'f2',
    ferramenta: { id: 'f2', nome: 'Multímetro', codigo_interno: 'FER-0002' },
    devolvido_em: new Date(2026, 11, 10, 12, 0).toISOString(),
    notas_devolucao: 'Transferida para Rui Sá.',
  }),
]

vi.mock('../features/utilizacoes/api', () => ({
  useUtilizacoesDoUtilizador: () => ({ data: lista, isPending: false, error: null }),
  useLevantar: () => ({ mutate: vi.fn(), isPending: false }),
  useAtribuir: () => ({ mutate: vi.fn(), isPending: false }),
  useDevolver: () => ({ mutate: devolver, isPending: false }),
}))

describe('MinhasFerramentas', () => {
  beforeEach(() => {
    devolver.mockReset()
  })

  function montar() {
    render(
      <ComAuth valor={authTeste()}>
        <MemoryRouter>
          <MinhasFerramentas />
        </MemoryRouter>
      </ComAuth>,
    )
  }

  it('separa o que tenho em posse do histórico', () => {
    montar()
    expect(screen.getByText('1 ferramentas')).toBeInTheDocument()
    expect(screen.getByText('FER-0001')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('Multímetro')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).queryByText('Rebarbadora')).not.toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('Transferida para Rui Sá.')).toBeInTheDocument()
  })

  it('devolve a partir da lista', async () => {
    devolver.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'Devolver' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Devolver' }))
    expect(devolver).toHaveBeenCalledWith({ ferramentaId: 'f1', notas: '' }, expect.any(Object))
    expect(await screen.findByText('Rebarbadora devolvida.')).toBeInTheDocument()
  })
})
