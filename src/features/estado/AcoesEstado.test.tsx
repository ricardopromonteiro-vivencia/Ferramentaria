import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ferramentaTeste } from '../../test/ferramentas'
import type { Ferramenta } from '../ferramentas/modelo'
import { AcoesEstado } from './AcoesEstado'

const marcar = vi.fn()
const tornar = vi.fn()
const conservacao = vi.fn()

vi.mock('./api', () => ({
  useMarcarIndisponivel: () => ({ mutate: marcar, isPending: false }),
  useTornarDisponivel: () => ({ mutate: tornar, isPending: false }),
  useRegistarConservacao: () => ({ mutate: conservacao, isPending: false }),
}))

function montar(f: Ferramenta) {
  const aoMensagem = vi.fn()
  render(<AcoesEstado ferramenta={f} aoMensagem={aoMensagem} />)
  return aoMensagem
}

const indisponivel = (parcial: Partial<Ferramenta> = {}) =>
  ferramentaTeste({
    disponibilidade: 'indisponivel',
    motivo_indisponibilidade: 'em_reparacao',
    nota_indisponibilidade: 'Motor avariado',
    ...parcial,
  })

describe('AcoesEstado', () => {
  beforeEach(() => {
    marcar.mockReset()
    tornar.mockReset()
    conservacao.mockReset()
  })

  it('ferramenta disponível: pode marcar indisponível e registar conservação', () => {
    montar(ferramentaTeste())
    expect(screen.getByRole('button', { name: 'Marcar indisponível' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registar conservação' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tornar disponível' })).not.toBeInTheDocument()
  })

  it('ferramenta indisponível: mostra motivo e nota e permite voltar a disponível', () => {
    montar(indisponivel())
    expect(screen.getByText('Em reparação')).toBeInTheDocument()
    expect(screen.getByText('Motor avariado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tornar disponível' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Alterar motivo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Marcar indisponível' })).not.toBeInTheDocument()
  })

  it('ferramenta arquivada não mostra ações', () => {
    const { container } = render(<AcoesEstado ferramenta={ferramentaTeste({ arquivada: true })} aoMensagem={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('a nota e o motivo são obrigatórios', async () => {
    montar(ferramentaTeste())
    await userEvent.click(screen.getByRole('button', { name: 'Marcar indisponível' }))
    const dialogo = screen.getByRole('dialog')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Marcar indisponível' }))
    expect(within(dialogo).getByText('Escolha o motivo.')).toBeInTheDocument()
    expect(within(dialogo).getByText(/Escreva uma nota/)).toBeInTheDocument()
    expect(marcar).not.toHaveBeenCalled()
  })

  it('marca como indisponível com motivo e nota', async () => {
    const aoMensagem = montar(ferramentaTeste({ id: 'f1', nome: 'Berbequim' }))
    marcar.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    await userEvent.click(screen.getByRole('button', { name: 'Marcar indisponível' }))
    const dialogo = screen.getByRole('dialog')
    const motivos = within(within(dialogo).getByLabelText(/^Motivo/)).getAllByRole('option').map((o) => o.textContent)
    expect(motivos).toEqual(['Escolher...', 'Em reparação', 'Abatida', 'Perdida', 'Incompleta'])
    await userEvent.selectOptions(within(dialogo).getByLabelText(/^Motivo/), 'perdida')
    await userEvent.type(within(dialogo).getByLabelText(/^Nota/), 'Não foi encontrada na obra')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Marcar indisponível' }))
    expect(marcar).toHaveBeenCalledWith(
      { ferramentaId: 'f1', motivo: 'perdida', nota: 'Não foi encontrada na obra' },
      expect.any(Object),
    )
    expect(aoMensagem).toHaveBeenCalledWith({ tipo: 'sucesso', texto: 'Berbequim marcada como indisponível (perdida).' })
  })

  it('avisa que a devolução é automática quando a ferramenta está em uso', async () => {
    montar(
      ferramentaTeste({ disponibilidade: 'em_uso', utilizador_em_posse: 'u2', posse: { id: 'u2', nome: 'Rui Sá' } }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Marcar indisponível' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Rui Sá')
    expect(screen.getByRole('dialog')).toHaveTextContent('a devolução é registada automaticamente')
  })

  it('alterar o motivo vem preenchido com os valores atuais', async () => {
    montar(indisponivel({ id: 'f1' }))
    await userEvent.click(screen.getByRole('button', { name: 'Alterar motivo' }))
    const dialogo = screen.getByRole('dialog', { name: 'Alterar motivo de indisponibilidade' })
    expect(within(dialogo).getByLabelText(/^Motivo/)).toHaveValue('em_reparacao')
    expect(within(dialogo).getByLabelText(/^Nota/)).toHaveValue('Motor avariado')
  })

  it('mostra o erro devolvido pela base de dados no diálogo', async () => {
    montar(ferramentaTeste())
    marcar.mockImplementation((_v, opcoes) => opcoes.onError(new Error('A ferramenta está arquivada. Restaure-a primeiro.')))
    await userEvent.click(screen.getByRole('button', { name: 'Marcar indisponível' }))
    const dialogo = screen.getByRole('dialog')
    await userEvent.selectOptions(within(dialogo).getByLabelText(/^Motivo/), 'abatida')
    await userEvent.type(within(dialogo).getByLabelText(/^Nota/), 'x')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Marcar indisponível' }))
    expect(within(dialogo).getByRole('alert')).toHaveTextContent('arquivada')
  })

  it('torna disponível com nota opcional', async () => {
    const aoMensagem = montar(indisponivel({ id: 'f1', nome: 'Berbequim' }))
    tornar.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    await userEvent.click(screen.getByRole('button', { name: 'Tornar disponível' }))
    const dialogo = screen.getByRole('dialog', { name: 'Tornar disponível' })
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Tornar disponível' }))
    expect(tornar).toHaveBeenCalledWith({ ferramentaId: 'f1', nota: '' }, expect.any(Object))
    expect(aoMensagem).toHaveBeenCalledWith({ tipo: 'sucesso', texto: 'Berbequim voltou a ficar disponível.' })
  })

  it('regista o estado de conservação, sem oferecer o estado atual', async () => {
    montar(ferramentaTeste({ id: 'f1', estado_conservacao: 'bom' }))
    conservacao.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    await userEvent.click(screen.getByRole('button', { name: 'Registar conservação' }))
    const dialogo = screen.getByRole('dialog')
    const estados = within(within(dialogo).getByLabelText(/^Novo estado/)).getAllByRole('option').map((o) => o.textContent)
    expect(estados).toEqual(['Escolher...', 'Novo', 'Razoável', 'Mau'])

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registar' }))
    expect(within(dialogo).getByText('Escolha o estado de conservação.')).toBeInTheDocument()
    expect(conservacao).not.toHaveBeenCalled()

    await userEvent.selectOptions(within(dialogo).getByLabelText(/^Novo estado/), 'mau')
    await userEvent.type(within(dialogo).getByLabelText(/^Nota/), 'Mordentes gastos')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registar' }))
    expect(conservacao).toHaveBeenCalledWith(
      { ferramentaId: 'f1', estado: 'mau', nota: 'Mordentes gastos' },
      expect.any(Object),
    )
  })
})
