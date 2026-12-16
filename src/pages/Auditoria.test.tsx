import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EntradaAuditoria } from '../features/auditoria/modelo'
import { perfilTeste } from '../test/auth'
import { ferramentaTeste } from '../test/ferramentas'
import { Auditoria } from './Auditoria'

const consulta = vi.hoisted(() => ({
  chamadas: [] as Array<{ filtro: Record<string, string>; pagina: number }>,
  entradas: [] as EntradaAuditoria[],
  erro: null as Error | null,
}))

vi.mock('../features/auditoria/api', () => ({
  useAuditoria: (filtro: Record<string, string>, pagina: number) => {
    consulta.chamadas.push({ filtro, pagina })
    return { data: consulta.entradas, isPending: false, isFetching: false, error: consulta.erro }
  },
}))
vi.mock('../features/ferramentas/api', () => ({
  useFerramentas: () => ({ data: [ferramentaTeste({ id: 'f1', nome: 'Berbequim', codigo_interno: 'FER-0001' })] }),
  useCategorias: () => ({ data: [{ id: 'c1', nome: 'Elétricas', criado_em: '', atualizado_em: '' }] }),
}))
vi.mock('../features/utilizadores/api', () => ({
  useUtilizadores: () => ({
    data: [perfilTeste({ id: 'u1', nome: 'Ana Costa' }), perfilTeste({ id: 'u2', nome: 'Rui Sá', papel: 'responsavel' })],
  }),
}))

function entrada(id: number, parcial: Partial<EntradaAuditoria> = {}): EntradaAuditoria {
  return {
    id,
    tabela: 'perfis',
    registo_id: 'u2',
    acao: 'alterar',
    antes: { nome: 'Rui Sá', email: 'rui@exemplo.pt', papel: 'utilizador' },
    depois: { nome: 'Rui Sá', email: 'rui@exemplo.pt', papel: 'responsavel' },
    campos_alterados: ['papel'],
    autor_id: 'u1',
    autor_nome: 'Ana Costa',
    autor_email: 'ana@exemplo.pt',
    criado_em: new Date(2026, 11, 15, 10, 30, 5).toISOString(),
    total: 1,
    ...parcial,
  }
}

const ultima = () => consulta.chamadas.at(-1)!

function montar(rota = '/auditoria') {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Auditoria />
    </MemoryRouter>,
  )
}

describe('Auditoria', () => {
  beforeEach(() => {
    consulta.chamadas = []
    consulta.entradas = [entrada(1)]
    consulta.erro = null
  })

  it('mostra quem alterou o quê e quando, e o antes e depois ao expandir', async () => {
    montar()
    expect(screen.getByText('1 registo')).toBeInTheDocument()
    expect(screen.getByText('Ana Costa alterou a conta Rui Sá (rui@exemplo.pt)')).toBeInTheDocument()
    expect(screen.getByText('15/12/2026 10:30:05')).toBeInTheDocument()
    expect(screen.getByText('ana@exemplo.pt')).toBeInTheDocument()
    expect(within(screen.getByRole('list')).getByText('Alteração')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Ver detalhes' }))
    const tabela = within(screen.getByRole('table'))
    expect(tabela.getByRole('rowheader', { name: 'Papel' })).toBeInTheDocument()
    expect(tabela.getByText('Utilizador')).toBeInTheDocument()
    expect(tabela.getByText('Responsável')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Ocultar detalhes' }))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('criações só têm a coluna de valores e remoções só a de antes', async () => {
    consulta.entradas = [
      entrada(3, { acao: 'inserir', tabela: 'categorias', antes: null, depois: { id: 'c1', nome: 'Elétricas' }, campos_alterados: null }),
      entrada(2, { acao: 'remover', tabela: 'categorias', antes: { id: 'c2', nome: 'Antiga' }, depois: null, campos_alterados: null }),
    ]
    montar()
    const botoes = screen.getAllByRole('button', { name: 'Ver detalhes' })
    await userEvent.click(botoes[0])
    await userEvent.click(botoes[1])
    const tabelas = screen.getAllByRole('table')
    expect(within(tabelas[0]).getByRole('columnheader', { name: 'Valor' })).toBeInTheDocument()
    expect(within(tabelas[0]).queryByRole('columnheader', { name: 'Antes' })).not.toBeInTheDocument()
    expect(within(tabelas[1]).getByRole('columnheader', { name: 'Antes' })).toBeInTheDocument()
    expect(within(tabelas[1]).queryByRole('columnheader', { name: 'Depois' })).not.toBeInTheDocument()
  })

  it('ações sem autor aparecem como "Sistema"', () => {
    consulta.entradas = [entrada(1, { acao: 'inserir', autor_id: null, autor_nome: null, autor_email: null, antes: null, campos_alterados: null })]
    montar()
    expect(screen.getByText(/^Sistema criou a conta/)).toBeInTheDocument()
  })

  it('os filtros mudam a consulta e voltam à primeira página', async () => {
    montar()
    expect(ultima().filtro).toEqual({ desde: '', ate: '', tabela: '', acao: '', autor: '', ferramenta: '' })

    await userEvent.selectOptions(screen.getByLabelText('Entidade'), 'perfis')
    await userEvent.selectOptions(screen.getByLabelText('Ação'), 'alterar')
    await userEvent.selectOptions(screen.getByLabelText('Utilizador'), 'u1')
    await userEvent.selectOptions(screen.getByLabelText('Ferramenta'), 'f1')
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-12-31' } })

    expect(ultima()).toEqual({
      filtro: { desde: '2026-12-01', ate: '2026-12-31', tabela: 'perfis', acao: 'alterar', autor: 'u1', ferramenta: 'f1' },
      pagina: 0,
    })
  })

  it('"Limpar filtros" só aparece com filtros e repõe tudo', async () => {
    montar()
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Ação'), 'remover')
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(ultima().filtro.acao).toBe('')
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument()
  })

  it('abre já filtrada pela ferramenta quando vem da ficha', () => {
    montar('/auditoria?ferramenta=f1')
    expect(ultima().filtro.ferramenta).toBe('f1')
    expect(screen.getByLabelText('Ferramenta')).toHaveValue('f1')
  })

  it('pagina: 25 por página, com anterior e seguinte', async () => {
    consulta.entradas = [entrada(1, { total: 60 })]
    montar()
    expect(screen.getByText('60 registos')).toBeInTheDocument()
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Seguinte' }))
    expect(ultima().pagina).toBe(1)
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Seguinte' }))
    expect(screen.getByRole('button', { name: 'Seguinte' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(ultima().pagina).toBe(1)
  })

  it('mudar um filtro numa página avançada volta à primeira', async () => {
    consulta.entradas = [entrada(1, { total: 60 })]
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'Seguinte' }))
    await userEvent.selectOptions(screen.getByLabelText('Ação'), 'inserir')
    expect(ultima().pagina).toBe(0)
  })

  it('sem resultados, explica porquê', async () => {
    consulta.entradas = []
    montar()
    expect(screen.getByText('Ainda não há registos.')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Ação'), 'remover')
    expect(screen.getByText('Nenhum registo corresponde aos filtros.')).toBeInTheDocument()
  })

  it('mostra o erro da consulta', () => {
    consulta.erro = new Error('Não tem permissão para esta operação.')
    montar()
    expect(screen.getByRole('alert')).toHaveTextContent('Não tem permissão')
  })
})
