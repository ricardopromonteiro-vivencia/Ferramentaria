import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDays } from 'date-fns'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AlertaConfig, Anexo } from '../../lib/database.types'
import { AvisosVencimento } from './AvisosVencimento'
import { paraInputData, type EventoManutencao } from './modelo'
import { SeparadorManutencao } from './SeparadorManutencao'

const guardarAlerta = vi.fn()
const registarEvento = vi.fn()
const removerEvento = vi.fn()
const removerAlerta = vi.fn()
const carregarDocumento = vi.fn()
const carregarLink = vi.fn()

const emDias = (n: number) => paraInputData(addDays(new Date(), n))

function alerta(parcial: Partial<AlertaConfig>): AlertaConfig {
  return {
    id: 'a1',
    ferramenta_id: 'f1',
    tipo: 'inspecao',
    data_vencimento: emDias(10),
    dias_antecedencia: [30, 15, 7],
    ativo: true,
    criado_por: null,
    criado_em: '',
    atualizado_em: '',
    ...parcial,
  }
}

const dados = vi.hoisted(() => ({
  alertas: [] as AlertaConfig[],
  eventos: [] as EventoManutencao[],
  anexos: [] as Anexo[],
}))

vi.mock('./api', () => ({
  useAlertasFerramenta: () => ({ data: dados.alertas, isPending: false, error: null }),
  useEventosFerramenta: () => ({ data: dados.eventos, isPending: false, error: null }),
  useGuardarAlerta: () => ({ mutate: guardarAlerta, isPending: false }),
  useRegistarEvento: () => ({ mutate: registarEvento, isPending: false }),
  useRemoverEvento: () => ({ mutate: removerEvento, isPending: false }),
  useRemoverAlerta: () => ({ mutate: removerAlerta, isPending: false }),
}))

vi.mock('../anexos/api', () => ({
  useAnexos: () => ({ data: dados.anexos }),
  useCarregarDocumento: () => ({ mutateAsync: carregarDocumento, isPending: false }),
  useCarregarLink: () => ({ mutateAsync: carregarLink, isPending: false }),
  useUrlsAssinadas: (_b: string, caminhos: string[]) => ({
    data: Object.fromEntries(caminhos.map((c) => [c, `https://exemplo/${c}`])),
  }),
}))

const certificado = {
  id: 'd1',
  ferramenta_id: 'f1',
  tipo: 'certificado',
  nome: 'inspecao-2026.pdf',
  descricao: null,
  bucket: 'anexos',
  caminho: 'f1/i.pdf',
  caminho_miniatura: null,
  mime: 'application/pdf',
  tamanho_bytes: 1000,
  largura: null,
  altura: null,
  carregado_por: null,
  criado_em: '',
} as Anexo

function montar(podeGerir: boolean) {
  render(<SeparadorManutencao ferramenta={{ id: 'f1', nome: 'Berbequim' }} podeGerir={podeGerir} />)
}

describe('SeparadorManutencao', () => {
  beforeEach(() => {
    guardarAlerta.mockReset()
    registarEvento.mockReset()
    carregarDocumento.mockReset()
    carregarLink.mockReset()
    removerEvento.mockReset()
    removerAlerta.mockReset()
    dados.alertas = []
    dados.eventos = []
    dados.anexos = [certificado]
  })

  it('mostra o prazo de cada alerta, por cores e texto', () => {
    dados.alertas = [
      alerta({ id: 'a1', tipo: 'inspecao', data_vencimento: emDias(-3) }),
      alerta({ id: 'a2', tipo: 'licenca', data_vencimento: emDias(10) }),
      alerta({ id: 'a3', tipo: 'manutencao', data_vencimento: emDias(200), dias_antecedencia: [10, 3] }),
    ]
    montar(false)
    expect(screen.getByText('Vencido há 3 dias')).toBeInTheDocument()
    expect(screen.getByText('Vence em 10 dias')).toBeInTheDocument()
    expect(screen.getByText('Vence em 200 dias')).toBeInTheDocument()
    expect(screen.getByText(/Avisa 10 e 3 dias antes e no dia/)).toBeInTheDocument()
  })

  it('o utilizador vê tudo mas não tem ações', () => {
    dados.alertas = [alerta({})]
    dados.eventos = [
      {
        id: 'e1', ferramenta_id: 'f1', tipo: 'inspecao', data: '2026-11-20', validade: '2027-11-20',
        responsavel: 'Inspeções Norte', notas: 'Sem anomalias', anexo_id: 'd1', registado_por: null, criado_em: '',
        anexo: { id: 'd1', nome: 'inspecao-2026.pdf', bucket: 'anexos', caminho: 'f1/i.pdf' },
      },
    ]
    montar(false)
    expect(within(screen.getByRole('table')).getByText('20/11/2026')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByRole('link', { name: 'inspecao-2026.pdf' })).toHaveAttribute(
      'href',
      'https://exemplo/f1/i.pdf',
    )
    expect(screen.queryByRole('button', { name: 'Adicionar alerta' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Registar manutenção' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remover' })).not.toBeInTheDocument()
  })

  it('cria um alerta com data e dias de aviso, no primeiro tipo livre', async () => {
    dados.alertas = [alerta({ id: 'a1', tipo: 'inspecao' }), alerta({ id: 'a2', tipo: 'licenca' })]
    guardarAlerta.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar alerta' }))
    const dialogo = screen.getByRole('dialog', { name: 'Novo alerta' })
    const tipos = within(within(dialogo).getByLabelText('Tipo')).getAllByRole('option').map((o) => o.textContent)
    expect(tipos).toEqual(['Manutenção', 'Calibração'])

    fireEvent.change(within(dialogo).getByLabelText(/^Data de vencimento/), { target: { value: '2027-03-31' } })
    const dias = within(dialogo).getByLabelText(/^Avisar com antecedência/)
    expect(dias).toHaveValue('30, 15, 7')
    await userEvent.clear(dias)
    await userEvent.type(dias, '10, 3')
    expect(within(dialogo).getByText(/Avisos a 10 e 3 dias antes e no dia: 21\/03\/2027, 28\/03\/2027, 31\/03\/2027/)).toBeInTheDocument()

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Criar alerta' }))
    expect(guardarAlerta).toHaveBeenCalledWith(
      { id: undefined, ferramentaId: 'f1', tipo: 'manutencao', dataVencimento: '2027-03-31', dias: [10, 3], ativo: true },
      expect.any(Object),
    )
    expect(await screen.findByText('Alerta de manutenção criado.')).toBeInTheDocument()
  })

  it('valida a data e os dias de aviso do alerta', async () => {
    montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar alerta' }))
    const dialogo = screen.getByRole('dialog')
    const dias = within(dialogo).getByLabelText(/^Avisar com antecedência/)
    await userEvent.clear(dias)
    await userEvent.type(dias, '0')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Criar alerta' }))
    expect(within(dialogo).getByText('Indique a data de vencimento.')).toBeInTheDocument()
    expect(within(dialogo).getAllByText(/entre 1 e 365/).length).toBeGreaterThan(0)
    expect(guardarAlerta).not.toHaveBeenCalled()
  })

  it('edita um alerta sem mudar o tipo', async () => {
    dados.alertas = [alerta({ id: 'a1', tipo: 'licenca', data_vencimento: '2027-05-01' })]
    montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar alerta' })
    expect(within(dialogo).getByLabelText('Tipo')).toBeDisabled()
    expect(within(dialogo).getByLabelText(/^Data de vencimento/)).toHaveValue('2027-05-01')
    await userEvent.click(within(dialogo).getByLabelText('Alerta ativo'))
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(guardarAlerta).toHaveBeenCalledWith(
      { id: 'a1', ferramentaId: 'f1', tipo: 'licenca', dataVencimento: '2027-05-01', dias: [30, 15, 7], ativo: false },
      expect.any(Object),
    )
  })

  it('regista uma inspeção com validade, documento e atualização do alerta', async () => {
    registarEvento.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Registar manutenção' }))
    const dialogo = screen.getByRole('dialog', { name: 'Registar manutenção' })
    expect(within(dialogo).queryByLabelText(/Atualizar o alerta/)).not.toBeInTheDocument()

    fireEvent.change(within(dialogo).getByLabelText(/^Data/), { target: { value: '2026-12-01' } })
    fireEvent.change(within(dialogo).getByLabelText(/^Válido até/), { target: { value: '2027-12-01' } })
    expect(within(dialogo).getByLabelText('Atualizar o alerta de inspeção para esta validade')).toBeChecked()
    await userEvent.type(within(dialogo).getByLabelText(/^Responsável/), 'Inspeções Norte')
    await userEvent.selectOptions(within(dialogo).getByLabelText('Documento'), 'existente')
    await userEvent.selectOptions(within(dialogo).getByLabelText('Documento já carregado'), 'd1')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registar' }))

    expect(registarEvento).toHaveBeenCalledWith(
      {
        ferramentaId: 'f1', tipo: 'inspecao', data: '2026-12-01', validade: '2027-12-01',
        responsavel: 'Inspeções Norte', notas: '', anexoId: 'd1', atualizarAlerta: true,
      },
      expect.any(Object),
    )
    expect(await screen.findByText('Inspeção registada.')).toBeInTheDocument()
  })

  it('carrega um documento novo no próprio registo e associa-o', async () => {
    carregarDocumento.mockResolvedValue({ id: 'novo1', nome: 'cert.pdf', tamanhoOriginal: 10, tamanhoFinal: 10 })
    registarEvento.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Registar manutenção' }))
    const dialogo = screen.getByRole('dialog', { name: 'Registar manutenção' })
    await userEvent.selectOptions(within(dialogo).getByLabelText('Documento'), 'novo')
    const ficheiro = new File(['x'], 'cert.pdf', { type: 'application/pdf' })
    await userEvent.upload(within(dialogo).getByLabelText('Escolher documento'), ficheiro)
    expect(within(dialogo).getByText(/cert\.pdf/)).toBeInTheDocument()
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registar' }))

    expect(carregarDocumento).toHaveBeenCalledWith(expect.objectContaining({ ficheiro, tipo: 'certificado' }))
    expect(registarEvento).toHaveBeenCalledWith(expect.objectContaining({ anexoId: 'novo1' }), expect.any(Object))
  })

  it('aceita uma fotografia da câmara ou da galeria e recusa ficheiros não suportados', async () => {
    montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Registar manutenção' }))
    const dialogo = screen.getByRole('dialog', { name: 'Registar manutenção' })
    await userEvent.selectOptions(within(dialogo).getByLabelText('Documento'), 'novo')
    expect(within(dialogo).getByLabelText('Tirar fotografia')).toHaveAttribute('capture', 'environment')
    expect(within(dialogo).getByLabelText('Escolher da galeria')).toHaveAttribute('accept', 'image/*')
    await userEvent.upload(
      within(dialogo).getByLabelText('Escolher documento'),
      new File(['x'], 'video.mp4', { type: 'video/mp4' }),
      { applyAccept: false },
    )
    expect(within(dialogo).getByRole('alert')).toHaveTextContent('formato não suportado')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registar' }))
    expect(carregarDocumento).not.toHaveBeenCalled()
    expect(registarEvento).not.toHaveBeenCalled()
  })

  it('associa um documento por link, validando o endereço', async () => {
    carregarLink.mockResolvedValue({ id: 'link1', nome: 'cert.pdf' })
    registarEvento.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Registar manutenção' }))
    const dialogo = screen.getByRole('dialog', { name: 'Registar manutenção' })
    await userEvent.selectOptions(within(dialogo).getByLabelText('Documento'), 'link')
    await userEvent.type(within(dialogo).getByLabelText('Link do documento'), 'javascript:alert(1)')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registar' }))
    expect(within(dialogo).getByText(/http:\/\/ ou https:\/\//)).toBeInTheDocument()
    expect(carregarLink).not.toHaveBeenCalled()

    await userEvent.clear(within(dialogo).getByLabelText('Link do documento'))
    await userEvent.type(within(dialogo).getByLabelText('Link do documento'), 'https://exemplo.pt/cert.pdf')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registar' }))
    expect(carregarLink).toHaveBeenCalledWith(expect.objectContaining({ endereco: 'https://exemplo.pt/cert.pdf', tipo: 'certificado' }))
    expect(registarEvento).toHaveBeenCalledWith(expect.objectContaining({ anexoId: 'link1' }), expect.any(Object))
  })
  it('não atualiza o alerta se a opção estiver desligada, e a reparação aponta para a manutenção', async () => {
    registarEvento.mockImplementation((_v, opcoes) => opcoes.onSuccess())
    montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Registar manutenção' }))
    const dialogo = screen.getByRole('dialog')
    await userEvent.selectOptions(within(dialogo).getByLabelText('Tipo'), 'reparacao')
    fireEvent.change(within(dialogo).getByLabelText(/^Válido até/), { target: { value: '2099-01-01' } })
    await userEvent.click(within(dialogo).getByLabelText('Atualizar o alerta de manutenção para esta validade'))
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registar' }))
    expect(registarEvento).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'reparacao', atualizarAlerta: false }), expect.any(Object))
  })

  it('recusa uma validade anterior à data', async () => {
    montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Registar manutenção' }))
    const dialogo = screen.getByRole('dialog')
    fireEvent.change(within(dialogo).getByLabelText(/^Data/), { target: { value: '2026-12-10' } })
    fireEvent.change(within(dialogo).getByLabelText(/^Válido até/), { target: { value: '2026-12-01' } })
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registar' }))
    expect(within(dialogo).getByText('A validade não pode ser anterior à data.')).toBeInTheDocument()
    expect(registarEvento).not.toHaveBeenCalled()
  })

  it('remove um registo depois de confirmar', async () => {
    dados.eventos = [
      {
        id: 'e1', ferramenta_id: 'f1', tipo: 'reparacao', data: '2026-11-20', validade: null, responsavel: null,
        notas: null, anexo_id: null, registado_por: null, criado_em: '', anexo: null,
      },
    ]
    montar(true)
    await userEvent.click(screen.getAllByRole('button', { name: 'Remover' })[0])
    const dialogo = screen.getByRole('dialog', { name: 'Remover registo' })
    expect(dialogo).toHaveTextContent('reparação de 20/11/2026')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Remover' }))
    expect(removerEvento).toHaveBeenCalledWith('e1', expect.any(Object))
  })
})

describe('AvisosVencimento', () => {
  beforeEach(() => {
    dados.alertas = []
  })

  it('avisa de alertas vencidos e a vencer, e ignora os que estão em dia ou desativados', () => {
    dados.alertas = [
      alerta({ id: 'a1', tipo: 'inspecao', data_vencimento: emDias(-2) }),
      alerta({ id: 'a2', tipo: 'licenca', data_vencimento: emDias(5) }),
      alerta({ id: 'a3', tipo: 'manutencao', data_vencimento: emDias(300) }),
      alerta({ id: 'a4', tipo: 'manutencao', data_vencimento: emDias(-9), ativo: false }),
    ]
    render(<AvisosVencimento ferramentaId="f1" />)
    expect(screen.getAllByRole('alert')).toHaveLength(1) // só o vencido é "alert" (erro)
    expect(screen.getByText(/Inspeção:/).closest('[role="alert"]')).toHaveTextContent('vencido há 2 dias')
    expect(screen.getByText(/Licença:/)).toBeInTheDocument()
    expect(screen.queryByText(/Manutenção:/)).not.toBeInTheDocument()
  })

  it('não mostra nada sem alertas a vencer', () => {
    dados.alertas = [alerta({ data_vencimento: emDias(300) })]
    const { container } = render(<AvisosVencimento ferramentaId="f1" />)
    expect(container).toBeEmptyDOMElement()
  })
})
