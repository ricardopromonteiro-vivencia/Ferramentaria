import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { authTeste, perfilTeste } from '../test/auth'
import { ComAuth } from '../test/ComAuth'
import { ferramentaTeste } from '../test/ferramentas'
import { Ler } from './Ler'

const ferramentas = [
  ferramentaTeste({ id: 'f1', nome: 'Berbequim', codigo_interno: 'FER-0001', id_rastreamento: 'QR-0001' }),
  ferramentaTeste({
    id: 'f2',
    nome: 'Rebarbadora',
    codigo_interno: 'FER-0002',
    disponibilidade: 'em_uso',
    utilizador_em_posse: 'u9',
    posse: { id: 'u9', nome: 'João Silva' },
  }),
]

vi.mock('../features/ferramentas/api', () => ({
  useFerramentas: () => ({ data: ferramentas, isPending: false, error: null }),
}))
vi.mock('../features/utilizacoes/api', () => ({
  useUtilizacoesFerramenta: () => ({ data: [] }),
  useLevantar: () => ({ mutate: vi.fn(), isPending: false }),
  useAtribuir: () => ({ mutate: vi.fn(), isPending: false }),
  useDevolver: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('../features/utilizadores/api', () => ({
  useUtilizadores: () => ({ data: [] }),
}))

function montar(rota: string, papel: 'utilizador' | 'responsavel' = 'utilizador') {
  render(
    <ComAuth valor={authTeste({ perfil: perfilTeste({ papel }) })}>
      <MemoryRouter initialEntries={[rota]}>
        <Ler />
      </MemoryRouter>
    </ComAuth>,
  )
}

describe('Ler', () => {
  it('sem código, mostra os três modos de leitura', () => {
    montar('/ler')
    expect(screen.getByRole('tab', { name: 'Câmara' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'NFC' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Pesquisa manual' })).toBeInTheDocument()
  })

  it('abre a ferramenta pelo ID de rastreamento, com as ações de utilização', () => {
    montar('/ler?codigo=qr-0001')
    expect(screen.getByRole('heading', { name: 'Berbequim' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Levantar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Abrir ficha completa' })).toHaveAttribute('href', '/ferramentas/f1')
  })

  it('abre pelo código interno e mostra quem a tem', () => {
    montar('/ler?codigo=FER-0002')
    expect(screen.getByRole('heading', { name: 'Rebarbadora' })).toBeInTheDocument()
    expect(screen.getAllByText(/Na posse de João Silva/).length).toBeGreaterThan(0)
    // Está com outra pessoa: pode levantá-la diretamente
    expect(screen.getByRole('button', { name: 'Levantar' })).toBeInTheDocument()
  })

  it('aceita a ligação completa lida de uma etiqueta ou tag', () => {
    montar(`/ler?codigo=${encodeURIComponent('https://app.pt/ler?codigo=FER-0001')}`)
    expect(screen.getByRole('heading', { name: 'Berbequim' })).toBeInTheDocument()
  })

  it('código desconhecido: o responsável pode criar a ferramenta', () => {
    montar('/ler?codigo=XYZ-9', 'responsavel')
    expect(screen.getByText('XYZ-9')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Criar ferramenta com este código' })).toHaveAttribute(
      'href',
      '/ferramentas/nova?codigo=XYZ-9',
    )
  })

  it('código desconhecido: o utilizador só pode ler outro código', () => {
    montar('/ler?codigo=XYZ-9')
    expect(screen.getByText(/Não existe nenhuma ferramenta/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Criar ferramenta com este código' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ler outro código' })).toBeInTheDocument()
  })

  it('a pesquisa manual encontra pelo nome e abre a ferramenta', async () => {
    montar('/ler')
    await userEvent.click(screen.getByRole('tab', { name: 'Pesquisa manual' }))
    await userEvent.type(screen.getByLabelText('Código, ID ou nome'), 'rebarb')
    const lista = screen.getByRole('list')
    await userEvent.click(within(lista).getByRole('button', { name: /Rebarbadora/ }))
    expect(screen.getByRole('heading', { name: 'Rebarbadora' })).toBeInTheDocument()
  })

  it('a pesquisa manual abre logo quando o código é exato', async () => {
    montar('/ler')
    await userEvent.click(screen.getByRole('tab', { name: 'Pesquisa manual' }))
    await userEvent.type(screen.getByLabelText('Código, ID ou nome'), 'QR-0001{Enter}')
    expect(screen.getByRole('heading', { name: 'Berbequim' })).toBeInTheDocument()
  })

  it('"Ler outro código" volta aos modos de leitura', async () => {
    montar('/ler?codigo=FER-0001')
    await userEvent.click(screen.getByRole('button', { name: 'Ler outro código' }))
    expect(screen.getByRole('tab', { name: 'Câmara' })).toBeInTheDocument()
  })
})
