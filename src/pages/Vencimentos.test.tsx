import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDays } from 'date-fns'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { paraInputData, type AlertaComFerramenta } from '../features/manutencao/modelo'
import { Vencimentos } from './Vencimentos'

const emDias = (n: number) => paraInputData(addDays(new Date(), n))

function alerta(id: string, dias: number, parcial: Partial<AlertaComFerramenta> = {}): AlertaComFerramenta {
  return {
    id,
    ferramenta_id: `f-${id}`,
    tipo: 'inspecao',
    data_vencimento: emDias(dias),
    dias_antecedencia: [30, 15, 7],
    ativo: true,
    criado_por: null,
    criado_em: '',
    atualizado_em: '',
    ferramenta: { id: `f-${id}`, nome: `Ferramenta ${id}`, codigo_interno: `FER-${id}`, arquivada: false },
    ...parcial,
  }
}

const lista = [
  alerta('em-dia', 200),
  alerta('vencida', -4),
  alerta('proxima', 6, { tipo: 'licenca' }),
  alerta('inativa', -50, { ativo: false }),
]

vi.mock('../features/manutencao/api', () => ({
  useTodosAlertas: () => ({ data: lista, isPending: false, error: null }),
}))

function montar() {
  render(
    <MemoryRouter>
      <Vencimentos />
    </MemoryRouter>,
  )
}

const tabela = () => within(screen.getByRole('table'))

describe('Vencimentos', () => {
  it('mostra o resumo e os alertas dos mais urgentes para os menos urgentes', () => {
    montar()
    expect(screen.getByRole('button', { name: /Vencidos 1/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /A vencer 1/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Em dia 1/ })).toBeInTheDocument()
    expect(screen.getByText('3 de 3 alertas ativos')).toBeInTheDocument()

    const linhas = screen.getAllByRole('row').slice(1)
    expect(linhas[0]).toHaveTextContent('Ferramenta vencida')
    expect(linhas[0]).toHaveTextContent('Vencido há 4 dias')
    expect(linhas[1]).toHaveTextContent('Ferramenta proxima')
    expect(linhas[1]).toHaveTextContent('Vence em 6 dias')
    expect(linhas[2]).toHaveTextContent('Ferramenta em-dia')
    expect(tabela().queryByText('Ferramenta inativa')).not.toBeInTheDocument()
  })

  it('o resumo filtra a lista e volta a todos ao tocar de novo', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: /Vencidos/ }))
    expect(screen.getByText('1 de 3 alertas ativos')).toBeInTheDocument()
    expect(tabela().getByText('Ferramenta vencida')).toBeInTheDocument()
    expect(tabela().queryByText('Ferramenta proxima')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Vencidos/ }))
    expect(screen.getByText('3 de 3 alertas ativos')).toBeInTheDocument()
  })

  it('filtra por tipo e liga cada linha ao separador de manutenção', async () => {
    montar()
    await userEvent.selectOptions(screen.getByLabelText('Tipo'), 'licenca')
    expect(screen.getByText('1 de 3 alertas ativos')).toBeInTheDocument()
    expect(tabela().getByRole('link', { name: 'Ferramenta proxima' })).toHaveAttribute(
      'href',
      '/ferramentas/f-proxima?separador=manutencao',
    )
  })
})
