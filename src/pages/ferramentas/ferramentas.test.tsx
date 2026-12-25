import type { ReactElement } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApp } from '../../lib/erros'
import { authTeste, perfilTeste } from '../../test/auth'
import { ComAuth } from '../../test/ComAuth'
import { ferramentaTeste } from '../../test/ferramentas'
import { EditarFerramenta, NovaFerramenta } from './FormularioFerramenta'
import { ListaFerramentas } from './ListaFerramentas'

const criar = vi.fn()

const ferramentas = [
  ferramentaTeste({ id: '1', nome: 'Rebarbadora', codigo_interno: 'FER-0001' }),
  ferramentaTeste({
    id: '2',
    nome: 'Multímetro',
    codigo_interno: 'FER-0002',
    disponibilidade: 'em_uso',
    utilizador_em_posse: 'u9',
    posse: { id: 'u9', nome: 'João Silva' },
  }),
]

vi.mock('../../features/anexos/api', () => ({
  useUrlsAssinadas: () => ({ data: {} }),
}))

vi.mock('../../features/ferramentas/api', () => ({
  useFerramentas: () => ({ data: ferramentas, isPending: false, error: null }),
  useCategorias: () => ({
    data: [{ id: 'c1', nome: 'Elétricas', criado_em: '', atualizado_em: '' }],
    isPending: false,
    error: null,
  }),
  useCriarFerramenta: () => ({ mutateAsync: criar, isPending: false }),
  useFerramenta: () => ({ data: ferramentas[0], isPending: false, error: null }),
  useAtualizarFerramenta: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDefinirDono: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('../../features/utilizadores/api', () => ({
  useUtilizadores: () => ({ data: [perfilTeste({ id: 'u7', nome: 'Rui Sá' })], isPending: false, error: null }),
}))

function montar(ui: ReactElement, papel: 'utilizador' | 'responsavel' = 'utilizador', rota = '/') {
  render(
    <ComAuth valor={authTeste({ perfil: perfilTeste({ papel }) })}>
      <MemoryRouter initialEntries={[rota]}>
        <Routes>
          <Route path="/" element={ui} />
          <Route path="/ferramentas/:id" element={<p>Ficha aberta</p>} />
        </Routes>
      </MemoryRouter>
    </ComAuth>,
  )
}

describe('ListaFerramentas', () => {
  it('mostra estado e localização derivada', () => {
    montar(<ListaFerramentas />)
    const tabela = within(screen.getByRole('table'))
    expect(tabela.getByText('Na posse de João Silva')).toBeInTheDocument()
    expect(tabela.getAllByText('Na ferramentaria: Armário A1')).toHaveLength(1)
    expect(tabela.getByText('Em uso')).toBeInTheDocument()
  })

  it('o utilizador não vê as ações de gestão', () => {
    montar(<ListaFerramentas />)
    expect(screen.queryByRole('link', { name: 'Nova ferramenta' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Mostrar apenas ferramentas arquivadas')).not.toBeInTheDocument()
  })

  it('o responsável vê as ações de gestão', () => {
    montar(<ListaFerramentas />, 'responsavel')
    expect(screen.getByRole('link', { name: 'Nova ferramenta' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Categorias' })).toBeInTheDocument()
  })

  it('filtra pela localização e abre a ficha ao clicar', async () => {
    montar(<ListaFerramentas />)
    await userEvent.selectOptions(screen.getByLabelText('Localização'), 'em_posse')
    expect(screen.getByText('1 de 2 ferramentas')).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('table')).getByText('Multímetro'))
    expect(screen.getByText('Ficha aberta')).toBeInTheDocument()
  })
})

describe('EditarFerramenta', () => {
  it('o estado de conservação só se altera na ficha, para ficar no histórico', () => {
    montar(<EditarFerramenta />, 'responsavel')
    expect(screen.getByLabelText('Estado de conservação')).toBeDisabled()
    expect(screen.getByText(/Registar conservação na ficha/)).toBeInTheDocument()
  })
})

describe('NovaFerramenta', () => {
  // Bloco sem retorno: o Vitest trata uma função devolvida pelo beforeEach como limpeza e chamá-la-ia.
  beforeEach(() => {
    criar.mockReset()
  })

  async function preencher() {
    await userEvent.type(screen.getByLabelText(/^Nome/), 'Chave dinamométrica')
    await userEvent.selectOptions(screen.getByLabelText(/^Categoria/), 'c1')
    await userEvent.type(screen.getByLabelText(/^Código interno/), 'FER-0100')
    await userEvent.type(screen.getByLabelText(/^Local físico/), 'Armário C')
    await userEvent.type(screen.getByLabelText(/^Peso/), '1,2')
  }

  it('valida os campos obrigatórios', async () => {
    montar(<NovaFerramenta />, 'responsavel')
    await userEvent.click(screen.getByRole('button', { name: 'Criar ferramenta' }))
    expect(screen.getByText('Indique o nome.')).toBeInTheDocument()
    expect(screen.getByText('Escolha a categoria.')).toBeInTheDocument()
    expect(criar).not.toHaveBeenCalled()
  })

  it('cria a ferramenta e abre a ficha', async () => {
    criar.mockResolvedValue('novo-id')
    montar(<NovaFerramenta />, 'responsavel')
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Criar ferramenta' }))
    expect(criar).toHaveBeenCalledWith(
      expect.objectContaining({ nome: 'Chave dinamométrica', codigo_interno: 'FER-0100', peso_kg: 1.2 }),
    )
    expect(await screen.findByText('Ficha aberta')).toBeInTheDocument()
  })

  it('vindo da leitura de um código desconhecido, preenche o ID de rastreamento', () => {
    montar(<NovaFerramenta />, 'responsavel', '/?codigo=5601234567890')
    expect(screen.getByLabelText(/^ID de rastreamento/)).toHaveValue('5601234567890')
  })

  it('mostra o erro de código duplicado no campo', async () => {
    criar.mockRejectedValue(
      new ErroApp({ code: '23505', message: 'duplicate key value violates unique constraint "ferramentas_codigo_unico"' }),
    )
    montar(<NovaFerramenta />, 'responsavel')
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Criar ferramenta' }))
    expect(await screen.findByText('Já existe uma ferramenta com este código interno.')).toBeInTheDocument()
  })
})
