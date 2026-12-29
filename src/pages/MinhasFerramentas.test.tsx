import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UtilizacaoComFerramenta } from '../features/utilizacoes/modelo'
import { authTeste } from '../test/auth'
import { ComAuth } from '../test/ComAuth'
import { ferramentaTeste } from '../test/ferramentas'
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
  externo: false,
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

const pessoais = [
  ferramentaTeste({ id: 'p1', nome: 'Paquímetro', codigo_interno: 'PES-0001', dono_id: 'u1', dono: { id: 'u1', nome: 'Ana Teste' } }),
  ferramentaTeste({ id: 'p2', nome: 'Alheia', codigo_interno: 'PES-0002', dono_id: 'u2', dono: { id: 'u2', nome: 'Outra' } }),
  ferramentaTeste({ id: 'f9', nome: 'Da ferramentaria', codigo_interno: 'FER-0009' }),
]
vi.mock('../features/anexos/api', () => ({ useUrlsAssinadas: () => ({ data: {} }) }))
vi.mock('../features/ferramentas/api', () => ({
  useFerramentas: () => ({ data: pessoais, isPending: false, error: null }),
}))
vi.mock('../features/manutencao/api', () => ({
  useTodosAlertas: () => ({
    data: [
      {
        id: 'a1',
        ferramenta_id: 'p1',
        tipo: 'manutencao',
        data_vencimento: '2000-01-01',
        dias_antecedencia: [30, 15, 7],
        ativo: true,
      },
    ],
    isPending: false,
    error: null,
  }),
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

  it('mostra só as minhas ferramentas pessoais, com o estado das datas', () => {
    montar()
    expect(screen.getByRole('link', { name: 'Paquímetro' })).toBeInTheDocument()
    expect(screen.queryByText('Alheia')).not.toBeInTheDocument()
    expect(screen.queryByText('Da ferramentaria')).not.toBeInTheDocument()
    expect(screen.getByText(/Manutenção \(/)).toBeInTheDocument()
    expect(screen.getByText(/Vencido há/)).toBeInTheDocument()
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
