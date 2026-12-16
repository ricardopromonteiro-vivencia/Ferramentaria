import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDays, setHours, startOfDay } from 'date-fns'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Perfil } from '../../lib/database.types'
import { perfilTeste } from '../../test/auth'
import { paraInputLocal } from '../utilizacoes/modelo'
import { AvisosReserva } from './AvisosReserva'
import { Calendario } from './Calendario'
import type { ReservaDetalhada } from './modelo'
import { SeparadorReservas } from './SeparadorReservas'

const criar = vi.fn()
const cancelar = vi.fn()
const dados = vi.hoisted(() => ({ reservas: [] as ReservaDetalhada[] }))

vi.mock('./api', () => ({
  useReservasFerramenta: () => ({ data: dados.reservas, isPending: false, error: null }),
  useCriarReserva: () => ({ mutate: criar, isPending: false }),
  useCancelarReserva: () => ({ mutate: cancelar, isPending: false }),
}))

const amanha = (hora: number) => setHours(startOfDay(addDays(new Date(), 1)), hora)
const iso = (d: Date) => d.toISOString()

function reserva(parcial: Partial<ReservaDetalhada> = {}): ReservaDetalhada {
  return {
    id: 'r1',
    ferramenta_id: 'f1',
    utilizador_id: 'outro',
    inicio: iso(amanha(9)),
    fim: iso(amanha(17)),
    notas: null,
    cancelada_em: null,
    cancelada_por: null,
    criado_em: '',
    utilizador: { id: 'outro', nome: 'João Silva' },
    ...parcial,
  }
}

function montar(perfil: Perfil, arquivada = false) {
  render(
    <MemoryRouter>
      <SeparadorReservas ferramenta={{ id: 'f1', nome: 'Berbequim', arquivada }} perfil={perfil} />
    </MemoryRouter>,
  )
}

describe('SeparadorReservas', () => {
  beforeEach(() => {
    criar.mockReset()
    cancelar.mockReset()
    dados.reservas = []
  })

  it('mostra as próximas reservas e as anteriores', () => {
    dados.reservas = [
      reserva({ id: 'a' }),
      reserva({ id: 'b', inicio: iso(addDays(new Date(), -5)), fim: iso(addDays(new Date(), -4)), utilizador: { id: 'x', nome: 'Rui Sá' } }),
      reserva({ id: 'c', cancelada_em: iso(new Date()), utilizador: { id: 'y', nome: 'Eva Dias' } }),
    ]
    montar(perfilTeste({ id: 'eu' }))
    expect(screen.getByText('Próximas reservas')).toBeInTheDocument()
    expect(screen.getByText('Reservas anteriores')).toBeInTheDocument()
    expect(screen.getByText('Futura')).toBeInTheDocument()
    expect(screen.getByText('Terminada')).toBeInTheDocument()
    expect(screen.getByText('Cancelada')).toBeInTheDocument()
  })

  it('sem reservas, diz que não há', () => {
    montar(perfilTeste({ id: 'eu' }))
    expect(screen.getByText('Não há reservas em curso nem futuras.')).toBeInTheDocument()
    expect(screen.queryByText('Reservas anteriores')).not.toBeInTheDocument()
  })

  it('ferramenta arquivada não se reserva', () => {
    montar(perfilTeste({ id: 'eu' }), true)
    expect(screen.queryByRole('button', { name: 'Reservar' })).not.toBeInTheDocument()
  })

  it('qualquer utilizador cria uma reserva e vê o aviso de que é só informativa', async () => {
    criar.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    montar(perfilTeste({ id: 'eu', papel: 'utilizador' }))
    await userEvent.click(screen.getByRole('button', { name: 'Reservar' }))
    const dialogo = screen.getByRole('dialog', { name: 'Reservar ferramenta' })
    expect(dialogo).toHaveTextContent('só informativa')

    fireEvent.change(within(dialogo).getByLabelText(/^Início/), { target: { value: paraInputLocal(amanha(9)) } })
    fireEvent.change(within(dialogo).getByLabelText(/^Fim/), { target: { value: paraInputLocal(amanha(12)) } })
    await userEvent.type(within(dialogo).getByLabelText('Notas'), 'Obra do cais')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Reservar' }))

    expect(criar).toHaveBeenCalledWith(
      { ferramentaId: 'f1', inicio: amanha(9), fim: amanha(12), notas: 'Obra do cais' },
      expect.any(Object),
    )
    expect(await screen.findByText('Reserva de Berbequim criada.')).toBeInTheDocument()
  })

  it('valida o período', async () => {
    montar(perfilTeste({ id: 'eu' }))
    await userEvent.click(screen.getByRole('button', { name: 'Reservar' }))
    const dialogo = screen.getByRole('dialog')
    fireEvent.change(within(dialogo).getByLabelText(/^Início/), { target: { value: paraInputLocal(amanha(12)) } })
    fireEvent.change(within(dialogo).getByLabelText(/^Fim/), { target: { value: paraInputLocal(amanha(9)) } })
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Reservar' }))
    expect(within(dialogo).getByText('O fim tem de ser depois do início.')).toBeInTheDocument()
    expect(criar).not.toHaveBeenCalled()
  })

  it('avisa de sobreposição com outra reserva, mas deixa reservar', async () => {
    dados.reservas = [reserva()]
    criar.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    montar(perfilTeste({ id: 'eu' }))
    await userEvent.click(screen.getByRole('button', { name: 'Reservar' }))
    const dialogo = screen.getByRole('dialog')
    fireEvent.change(within(dialogo).getByLabelText(/^Início/), { target: { value: paraInputLocal(amanha(10)) } })
    fireEvent.change(within(dialogo).getByLabelText(/^Fim/), { target: { value: paraInputLocal(amanha(12)) } })
    expect(dialogo).toHaveTextContent('Neste período já há uma reserva')
    expect(dialogo).toHaveTextContent('João Silva')
    expect(dialogo).toHaveTextContent('Pode reservar na mesma')

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Reservar' }))
    expect(criar).toHaveBeenCalledTimes(1)
  })

  it('não avisa quando o período não se sobrepõe', async () => {
    dados.reservas = [reserva()]
    montar(perfilTeste({ id: 'eu' }))
    await userEvent.click(screen.getByRole('button', { name: 'Reservar' }))
    const dialogo = screen.getByRole('dialog')
    fireEvent.change(within(dialogo).getByLabelText(/^Início/), { target: { value: paraInputLocal(amanha(18)) } })
    fireEvent.change(within(dialogo).getByLabelText(/^Fim/), { target: { value: paraInputLocal(amanha(20)) } })
    expect(dialogo).not.toHaveTextContent('Neste período já há')
  })

  it('o autor cancela a sua reserva depois de confirmar', async () => {
    dados.reservas = [reserva({ id: 'minha', utilizador_id: 'eu', utilizador: { id: 'eu', nome: 'Ana Teste' } })]
    cancelar.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    montar(perfilTeste({ id: 'eu', papel: 'utilizador' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar reserva' }))
    const dialogo = screen.getByRole('dialog', { name: 'Cancelar reserva' })
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar reserva' }))
    expect(cancelar).toHaveBeenCalledWith('minha', expect.any(Object))
    expect(await screen.findByText('Reserva cancelada.')).toBeInTheDocument()
  })

  it('o utilizador não cancela reservas de outros, mas o responsável sim', () => {
    dados.reservas = [reserva()]
    const { unmount } = render(
      <MemoryRouter>
        <SeparadorReservas ferramenta={{ id: 'f1', nome: 'Berbequim', arquivada: false }} perfil={perfilTeste({ id: 'eu', papel: 'utilizador' })} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('button', { name: 'Cancelar reserva' })).not.toBeInTheDocument()
    unmount()
    montar(perfilTeste({ id: 'resp', papel: 'responsavel' }))
    expect(screen.getByRole('button', { name: 'Cancelar reserva' })).toBeInTheDocument()
  })
})

describe('AvisosReserva', () => {
  beforeEach(() => {
    dados.reservas = []
  })

  it('avisa de reservas em curso, futuras e das suas, ignorando canceladas e terminadas', () => {
    dados.reservas = [
      reserva({ id: 'curso', inicio: iso(addDays(new Date(), -1)), fim: iso(addDays(new Date(), 1)) }),
      reserva({ id: 'futura', utilizador: { id: 'x', nome: 'Rui Sá' } }),
      reserva({ id: 'minha', utilizador_id: 'eu', utilizador: { id: 'eu', nome: 'Ana' } }),
      reserva({ id: 'cancelada', cancelada_em: iso(new Date()), utilizador: { id: 'y', nome: 'Eva Dias' } }),
      reserva({ id: 'antiga', inicio: iso(addDays(new Date(), -9)), fim: iso(addDays(new Date(), -8)) }),
    ]
    render(<AvisosReserva ferramentaId="f1" euId="eu" />)
    expect(screen.getByText(/Reservada por João Silva/)).toBeInTheDocument()
    expect(screen.getByText(/Reserva de Rui Sá/)).toBeInTheDocument()
    expect(screen.getByText(/Tem uma reserva sua/)).toBeInTheDocument()
    expect(screen.queryByText(/Eva Dias/)).not.toBeInTheDocument()
  })

  it('não mostra nada sem reservas ativas', () => {
    const { container } = render(<AvisosReserva ferramentaId="f1" euId="eu" />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('Calendario', () => {
  const reservas = [
    reserva({ id: 'a', utilizador_id: 'eu', inicio: new Date(2026, 11, 15, 9).toISOString(), fim: new Date(2026, 11, 15, 12).toISOString() }),
    reserva({ id: 'b', inicio: new Date(2026, 11, 15, 14).toISOString(), fim: new Date(2026, 11, 17, 12).toISOString() }),
    reserva({ id: 'c', cancelada_em: new Date().toISOString(), inicio: new Date(2026, 11, 20, 9).toISOString(), fim: new Date(2026, 11, 20, 12).toISOString() }),
  ]

  it('mostra o mês, o número de reservas por dia e ignora as canceladas', () => {
    render(<Calendario reservas={reservas} euId="eu" selecionado={null} aoSelecionar={vi.fn()} mesInicial={new Date(2026, 11, 1)} />)
    expect(screen.getByRole('heading', { name: 'Dezembro 2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '15 de dezembro, 2 reservas' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '16 de dezembro, 1 reserva' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '20 de dezembro' })).toBeInTheDocument()
  })

  it('escolhe um dia e volta a limpar ao tocar no mesmo', async () => {
    const aoSelecionar = vi.fn()
    const { rerender } = render(
      <Calendario reservas={reservas} euId="eu" selecionado={null} aoSelecionar={aoSelecionar} mesInicial={new Date(2026, 11, 1)} />,
    )
    await userEvent.click(screen.getByRole('button', { name: '16 de dezembro, 1 reserva' }))
    expect(aoSelecionar).toHaveBeenLastCalledWith(expect.any(Date))
    expect(aoSelecionar.mock.lastCall?.[0].getDate()).toBe(16)

    rerender(
      <Calendario reservas={reservas} euId="eu" selecionado={new Date(2026, 11, 16)} aoSelecionar={aoSelecionar} mesInicial={new Date(2026, 11, 1)} />,
    )
    expect(screen.getByRole('button', { name: '16 de dezembro, 1 reserva' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: '16 de dezembro, 1 reserva' }))
    expect(aoSelecionar).toHaveBeenLastCalledWith(null)
  })

  it('navega entre meses', async () => {
    render(<Calendario reservas={reservas} euId="eu" selecionado={null} aoSelecionar={vi.fn()} mesInicial={new Date(2026, 11, 1)} />)
    await userEvent.click(screen.getByRole('button', { name: 'Seguinte' }))
    expect(screen.getByRole('heading', { name: 'Janeiro 2027' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(screen.getByRole('heading', { name: 'Novembro 2026' })).toBeInTheDocument()
  })
})
