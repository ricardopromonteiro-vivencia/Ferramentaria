import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { perfilTeste } from '../../test/auth'
import { ferramentaTeste } from '../../test/ferramentas'
import type { Ferramenta } from '../ferramentas/modelo'
import { AcoesUtilizacao } from './AcoesUtilizacao'
import type { UtilizacaoDetalhada } from './modelo'

const levantar = vi.fn()
const atribuir = vi.fn()
const devolver = vi.fn()

vi.mock('./api', () => ({
  useLevantar: () => ({ mutate: levantar, isPending: false }),
  useAtribuir: () => ({ mutate: atribuir, isPending: false }),
  useDevolver: () => ({ mutate: devolver, isPending: false }),
}))

vi.mock('../utilizadores/api', () => ({
  useUtilizadores: () => ({
    data: [
      perfilTeste({ id: 'u1', nome: 'Ana Costa' }),
      perfilTeste({ id: 'u2', nome: 'Rui Sá' }),
      perfilTeste({ id: 'u3', nome: 'Conta Inativa', ativo: false }),
    ],
  }),
}))

const emUso = (parcial: Partial<Ferramenta> = {}) =>
  ferramentaTeste({
    disponibilidade: 'em_uso',
    utilizador_em_posse: 'u2',
    posse: { id: 'u2', nome: 'Rui Sá' },
    ...parcial,
  })

const aberta = (parcial: Partial<UtilizacaoDetalhada> = {}): UtilizacaoDetalhada => ({
  id: 'x1',
  ferramenta_id: 'f1',
  utilizador_id: 'u2',
  registado_por: 'u2',
  inicio: new Date(2026, 0, 1, 9, 0).toISOString(),
  devolucao_prevista: null,
  indeterminada: true,
    externo: false,
  devolvido_em: null,
  devolvido_por: null,
  notas: null,
  notas_devolucao: null,
  criado_em: '',
  utilizador: { id: 'u2', nome: 'Rui Sá' },
  registado: null,
  ...parcial,
})

function montar(f: Ferramenta, papel: 'utilizador' | 'responsavel', eu = 'u1', utilizacao?: UtilizacaoDetalhada) {
  const aoMensagem = vi.fn()
  render(
    <AcoesUtilizacao
      ferramenta={f}
      aberta={utilizacao}
      perfil={perfilTeste({ id: eu, nome: 'Ana Costa', papel })}
      aoMensagem={aoMensagem}
    />,
  )
  return aoMensagem
}

describe('AcoesUtilizacao', () => {
  beforeEach(() => {
    levantar.mockReset()
    atribuir.mockReset()
    devolver.mockReset()
  })

  it('ferramenta disponível: o utilizador só vê "Levantar"', () => {
    montar(ferramentaTeste(), 'utilizador')
    expect(screen.getByRole('button', { name: 'Levantar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Atribuir a utilizador' })).not.toBeInTheDocument()
    expect(screen.getByText('Armário A1')).toBeInTheDocument()
  })

  it('ferramenta disponível: o responsável também pode atribuir', () => {
    montar(ferramentaTeste(), 'responsavel')
    expect(screen.getByRole('button', { name: 'Atribuir a utilizador' })).toBeInTheDocument()
  })

  it('levantar com entrega indeterminada', async () => {
    const aoMensagem = montar(ferramentaTeste({ id: 'f1', nome: 'Berbequim' }), 'utilizador')
    levantar.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    await userEvent.click(screen.getByRole('button', { name: 'Levantar' }))
    const dialogo = screen.getByRole('dialog', { name: 'Levantar ferramenta' })
    await userEvent.selectOptions(within(dialogo).getByLabelText('Devolução'), 'indeterminada')
    expect(within(dialogo).queryByLabelText('Data e hora previstas')).not.toBeInTheDocument()
    await userEvent.type(within(dialogo).getByLabelText('Notas'), 'Obra do cais')
    await userEvent.selectOptions(within(dialogo).getByLabelText(/Estado do equipamento/), 'bom')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Levantar' }))
    expect(levantar).toHaveBeenCalledWith(
      {
        ferramentaId: 'f1',
        entrega: { p_devolucao_prevista: null, p_indeterminada: true },
        notas: 'Obra do cais',
        posseEsperada: null,
        estadoConservacao: 'bom',
      },
      expect.any(Object),
    )
    expect(aoMensagem).toHaveBeenCalledWith({ tipo: 'sucesso', texto: expect.stringContaining('Berbequim levantada') })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('levantar exige o estado do equipamento e mostra o último registado', async () => {
    montar(ferramentaTeste({ estado_conservacao: 'razoavel' }), 'utilizador')
    await userEvent.click(screen.getByRole('button', { name: 'Levantar' }))
    const dialogo = screen.getByRole('dialog', { name: 'Levantar ferramenta' })
    expect(dialogo).toHaveTextContent('Último estado registado: Razoável.')
    const opcoes = within(within(dialogo).getByLabelText(/Estado do equipamento/)).getAllByRole('option')
    expect(opcoes.map((o) => o.textContent)).toEqual(['Escolher...', 'Novo', 'Bom', 'Razoável', 'Mau'])
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Levantar' }))
    expect(within(dialogo).getByText('Indique o estado em que o equipamento se encontra.')).toBeInTheDocument()
    expect(levantar).not.toHaveBeenCalled()
  })

  it('atribuir exige o estado do equipamento', async () => {
    montar(ferramentaTeste({ estado_conservacao: 'novo' }), 'responsavel')
    await userEvent.click(screen.getByRole('button', { name: 'Atribuir a utilizador' }))
    const dialogo = screen.getByRole('dialog', { name: 'Atribuir a utilizador' })
    expect(dialogo).toHaveTextContent('Último estado registado: Novo.')
    await userEvent.selectOptions(within(dialogo).getByLabelText(/^Utilizador/), 'u2')
    await userEvent.selectOptions(within(dialogo).getByLabelText('Devolução'), 'indeterminada')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Atribuir' }))
    expect(within(dialogo).getByText('Indique o estado em que o equipamento se encontra.')).toBeInTheDocument()
    expect(atribuir).not.toHaveBeenCalled()
  })

  it('transferir exige o estado do equipamento e envia-o', async () => {
    montar(emUso({ id: 'f1' }), 'responsavel', 'u1', aberta())
    atribuir.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    await userEvent.click(screen.getByRole('button', { name: 'Transferir' }))
    const dialogo = screen.getByRole('dialog', { name: 'Transferir para outro utilizador' })
    await userEvent.selectOptions(within(dialogo).getByLabelText(/^Utilizador/), 'u1')
    await userEvent.selectOptions(within(dialogo).getByLabelText('Devolução'), 'indeterminada')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Transferir' }))
    expect(within(dialogo).getByText('Indique o estado em que o equipamento se encontra.')).toBeInTheDocument()
    expect(atribuir).not.toHaveBeenCalled()

    await userEvent.selectOptions(within(dialogo).getByLabelText(/Estado do equipamento/), 'mau')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Transferir' }))
    expect(atribuir).toHaveBeenCalledWith(
      expect.objectContaining({ ferramentaId: 'f1', utilizadorId: 'u1', posseEsperada: 'u2', estadoConservacao: 'mau' }),
      expect.any(Object),
    )
  })

  it('recusa uma data prevista no passado', async () => {
    montar(ferramentaTeste(), 'utilizador')
    await userEvent.click(screen.getByRole('button', { name: 'Levantar' }))
    const dialogo = screen.getByRole('dialog')
    fireEvent.change(within(dialogo).getByLabelText('Data e hora previstas'), { target: { value: '2020-01-01T10:00' } })
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Levantar' }))
    expect(within(dialogo).getByText('A data prevista tem de ser futura.')).toBeInTheDocument()
    expect(levantar).not.toHaveBeenCalled()
  })

  it('mostra o erro devolvido pela base de dados dentro do diálogo', async () => {
    montar(ferramentaTeste(), 'utilizador')
    levantar.mockImplementation((_v, opcoes) => opcoes.onError(new Error('A ferramenta já está na posse de Rui Sá.')))
    await userEvent.click(screen.getByRole('button', { name: 'Levantar' }))
    const dialogo = screen.getByRole('dialog')
    await userEvent.selectOptions(within(dialogo).getByLabelText('Devolução'), 'indeterminada')
    await userEvent.selectOptions(within(dialogo).getByLabelText(/Estado do equipamento/), 'bom')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Levantar' }))
    expect(within(dialogo).getByRole('alert')).toHaveTextContent('já está na posse de Rui Sá')
  })

  it('ferramenta de outra pessoa: o utilizador pode levantá-la, mas não devolver nem transferir', () => {
    montar(emUso(), 'utilizador', 'u1', aberta())
    expect(screen.getByText('Rui Sá')).toBeInTheDocument()
    expect(screen.getByText('Indeterminada')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Levantar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Devolver' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Transferir' })).not.toBeInTheDocument()
  })

  it('ferramenta na minha posse: não se oferece levantar', () => {
    montar(emUso(), 'utilizador', 'u2', aberta())
    expect(screen.queryByRole('button', { name: 'Levantar' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Devolver' })).toBeInTheDocument()
  })

  it('levantar uma ferramenta que está com outra pessoa transfere a posse', async () => {
    const aoMensagem = montar(emUso({ id: 'f1', nome: 'Berbequim' }), 'utilizador', 'u1', aberta())
    levantar.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    await userEvent.click(screen.getByRole('button', { name: 'Levantar' }))
    const dialogo = screen.getByRole('dialog', { name: 'Levantar ferramenta' })
    expect(dialogo).toHaveTextContent('está na posse de Rui Sá')
    expect(dialogo).toHaveTextContent('Não precisa de passar pela ferramentaria')
    await userEvent.selectOptions(within(dialogo).getByLabelText('Devolução'), 'indeterminada')
    await userEvent.selectOptions(within(dialogo).getByLabelText(/Estado do equipamento/), 'bom')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Levantar' }))
    expect(levantar).toHaveBeenCalledWith(
      {
        ferramentaId: 'f1',
        entrega: { p_devolucao_prevista: null, p_indeterminada: true },
        notas: '',
        posseEsperada: 'u2',
        estadoConservacao: 'bom',
      },
      expect.any(Object),
    )
    expect(aoMensagem).toHaveBeenCalledWith({
      tipo: 'sucesso',
      texto: 'Berbequim passou para a sua posse. Rui Sá deixa de a ter registada.',
    })
  })

  it('mostra o aviso quando a ferramenta mudou de mãos entretanto', async () => {
    montar(emUso(), 'utilizador', 'u1', aberta())
    levantar.mockImplementation((_v, opcoes) =>
      opcoes.onError(new Error('A ferramenta mudou de mãos entretanto e está agora na posse de Eva. Atualize a página e confirme.')),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Levantar' }))
    const dialogo = screen.getByRole('dialog')
    await userEvent.selectOptions(within(dialogo).getByLabelText('Devolução'), 'indeterminada')
    await userEvent.selectOptions(within(dialogo).getByLabelText(/Estado do equipamento/), 'bom')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Levantar' }))
    expect(within(dialogo).getByRole('alert')).toHaveTextContent('mudou de mãos')
  })

  it('o próprio devolve, com notas', async () => {
    montar(emUso({ id: 'f1', nome: 'Berbequim' }), 'utilizador', 'u2', aberta())
    devolver.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    await userEvent.click(screen.getByRole('button', { name: 'Devolver' }))
    const dialogo = screen.getByRole('dialog', { name: 'Devolver ferramenta' })
    expect(within(dialogo).queryByLabelText('Devolução')).not.toBeInTheDocument()
    await userEvent.type(within(dialogo).getByLabelText('Notas sobre o estado ao devolver'), 'Broca gasta')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Devolver' }))
    expect(devolver).toHaveBeenCalledWith({ ferramentaId: 'f1', notas: 'Broca gasta' }, expect.any(Object))
  })

  it('assinala devolução em atraso', () => {
    montar(
      emUso(),
      'utilizador',
      'u1',
      aberta({ indeterminada: false, devolucao_prevista: new Date(2020, 0, 1, 17, 0).toISOString() }),
    )
    expect(screen.getByText('Em atraso')).toBeInTheDocument()
  })

  it('o responsável atribui a um utilizador ativo', async () => {
    montar(ferramentaTeste({ id: 'f1' }), 'responsavel')
    atribuir.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    await userEvent.click(screen.getByRole('button', { name: 'Atribuir a utilizador' }))
    const dialogo = screen.getByRole('dialog', { name: 'Atribuir a utilizador' })
    const opcoes = within(within(dialogo).getByLabelText(/^Utilizador/)).getAllByRole('option').map((o) => o.textContent)
    expect(opcoes).toEqual(['Escolher...', 'Filial/Agente/Departamento', 'Ana Costa', 'Rui Sá'])

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Atribuir' }))
    expect(within(dialogo).getByText('Escolha o utilizador.')).toBeInTheDocument()
    expect(atribuir).not.toHaveBeenCalled()

    await userEvent.selectOptions(within(dialogo).getByLabelText(/^Utilizador/), 'u2')
    await userEvent.selectOptions(within(dialogo).getByLabelText('Devolução'), 'indeterminada')
    await userEvent.selectOptions(within(dialogo).getByLabelText(/Estado do equipamento/), 'bom')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Atribuir' }))
    expect(atribuir).toHaveBeenCalledWith(
      {
        ferramentaId: 'f1',
        utilizadorId: 'u2',
        externo: false,
        entrega: { p_devolucao_prevista: null, p_indeterminada: true },
        notas: '',
        posseEsperada: null,
        estadoConservacao: 'bom',
      },
      expect.any(Object),
    )
  })

  it('atribuir a filial, agente ou departamento exige notas e data prevista', async () => {
    const aoMensagem = montar(ferramentaTeste({ id: 'f1' }), 'responsavel')
    atribuir.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    await userEvent.click(screen.getByRole('button', { name: 'Atribuir a utilizador' }))
    const dialogo = screen.getByRole('dialog', { name: 'Atribuir a utilizador' })
    const utilizador = within(dialogo).getByLabelText(/^Utilizador/)
    expect(within(utilizador).getAllByRole('option')[1]).toHaveTextContent('Filial/Agente/Departamento')
    await userEvent.selectOptions(utilizador, 'Filial/Agente/Departamento')

    // Sem opção "Indeterminada": a data prevista é obrigatória
    expect(within(dialogo).queryByLabelText('Devolução')).not.toBeInTheDocument()
    expect(within(dialogo).getByLabelText(/^Data e hora previstas/)).toBeInTheDocument()
    expect(within(dialogo).getByLabelText(/^Notas/)).toBeRequired()

    await userEvent.selectOptions(within(dialogo).getByLabelText(/Estado do equipamento/), 'bom')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Atribuir' }))
    expect(within(dialogo).getByText('Indique para onde vai a ferramenta e ao cuidado de quem.')).toBeInTheDocument()
    expect(atribuir).not.toHaveBeenCalled()

    await userEvent.type(within(dialogo).getByLabelText(/^Notas/), 'Filial Porto, ao cuidado do Sr. Silva')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Atribuir' }))
    expect(atribuir).toHaveBeenCalledWith(
      expect.objectContaining({
        ferramentaId: 'f1',
        utilizadorId: null,
        externo: true,
        notas: 'Filial Porto, ao cuidado do Sr. Silva',
        entrega: { p_devolucao_prevista: expect.any(String), p_indeterminada: false },
      }),
      expect.any(Object),
    )
    expect(aoMensagem).toHaveBeenCalledWith({ tipo: 'sucesso', texto: expect.stringContaining('filial, agente ou departamento') })
  })
  it('o responsável transfere sem listar a pessoa que já tem a ferramenta', async () => {
    montar(emUso({ id: 'f1' }), 'responsavel', 'u1', aberta())
    expect(screen.getByRole('button', { name: 'Devolver' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Levantar' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Transferir' }))
    const dialogo = screen.getByRole('dialog', { name: 'Transferir para outro utilizador' })
    const opcoes = within(within(dialogo).getByLabelText(/^Utilizador/)).getAllByRole('option').map((o) => o.textContent)
    expect(opcoes).toEqual(['Escolher...', 'Filial/Agente/Departamento', 'Ana Costa'])
  })

  it('ferramenta indisponível ou arquivada não tem ações de levantamento', () => {
    const { unmount } = render(
      <AcoesUtilizacao
        ferramenta={ferramentaTeste({ disponibilidade: 'indisponivel', motivo_indisponibilidade: 'perdida' })}
        perfil={perfilTeste({ papel: 'responsavel' })}
        aoMensagem={vi.fn()}
      />,
    )
    expect(screen.getByText(/Indisponível/)).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    unmount()

    const { container } = render(
      <AcoesUtilizacao ferramenta={ferramentaTeste({ arquivada: true })} perfil={perfilTeste()} aoMensagem={vi.fn()} />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})