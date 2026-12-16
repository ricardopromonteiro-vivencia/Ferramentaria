import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDays } from 'date-fns'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { ReservaComFerramenta } from '../features/reservas/modelo'
import { authTeste, perfilTeste } from '../test/auth'
import { ComAuth } from '../test/ComAuth'
import { Reservas } from './Reservas'

const iso = (n: number) => addDays(new Date(), n).toISOString()

function reserva(id: string, inicio: number, fim: number, parcial: Partial<ReservaComFerramenta> = {}): ReservaComFerramenta {
  return {
    id,
    ferramenta_id: 'f1',
    utilizador_id: 'u1',
    inicio: iso(inicio),
    fim: iso(fim),
    notas: null,
    cancelada_em: null,
    cancelada_por: null,
    criado_em: '',
    ferramenta: { id: 'f1', nome: 'Berbequim', codigo_interno: 'FER-0001' },
    utilizador: { id: 'u1', nome: 'Ana Teste' },
    ...parcial,
  }
}

vi.mock('../features/reservas/api', () => ({
  useMinhasReservas: () => ({
    data: [
      reserva('futura', 1, 2),
      reserva('antiga', -5, -4, { ferramenta: { id: 'f2', nome: 'Rebarbadora', codigo_interno: 'FER-0002' } }),
    ],
    isPending: false,
    error: null,
  }),
  useReservasAtivas: () => ({
    data: [
      reserva('futura', 1, 2),
      reserva('de-outro', 1, 2, { utilizador_id: 'u9', utilizador: { id: 'u9', nome: 'João Silva' } }),
    ],
    isPending: false,
    error: null,
  }),
  useCancelarReserva: () => ({ mutate: vi.fn(), isPending: false }),
}))

function montar(papel: 'utilizador' | 'responsavel') {
  render(
    <ComAuth valor={authTeste({ perfil: perfilTeste({ papel }) })}>
      <MemoryRouter>
        <Reservas />
      </MemoryRouter>
    </ComAuth>,
  )
}

describe('Reservas', () => {
  it('o utilizador vê só as suas reservas, em curso e anteriores', () => {
    montar('utilizador')
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.getByText('Em curso e futuras')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Berbequim' })).toHaveAttribute('href', '/ferramentas/f1')
    expect(screen.getByText('Anteriores')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Rebarbadora' })).toBeInTheDocument()
    expect(screen.queryByText('João Silva')).not.toBeInTheDocument()
  })

  it('o responsável também vê todas as reservas e pode cancelar as de outros', async () => {
    montar('responsavel')
    expect(screen.getByRole('tab', { name: 'As minhas reservas' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Todas' }))
    expect(screen.getByText('Todas as reservas')).toBeInTheDocument()
    expect(screen.getByText('João Silva')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Cancelar reserva' })).toHaveLength(2)
  })
})
