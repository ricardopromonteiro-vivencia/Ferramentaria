import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { Dashboard } from '../features/dashboard/modelo'
import { Painel } from './Painel'

vi.mock('recharts', () => {
  const Caixa = ({ children }: { children?: unknown }) => <div>{children as never}</div>
  const Nada = () => null
  return {
    ResponsiveContainer: Caixa,
    BarChart: Caixa,
    Bar: Nada,
    CartesianGrid: Nada,
    Tooltip: Nada,
    XAxis: Nada,
    YAxis: Nada,
  }
})

const dados: Dashboard = {
  periodo: { desde: '', ate: '', fim_efetivo: '', semanal: false },
  resumo: {
    requisicoes: 7, concluidas: 6, em_curso: 1, tempo_medio_segundos: 66600, ocupacao: 0.0975,
    ferramentas_total: 12, ferramentas_em_uso: 2, ferramentas_disponiveis: 9, ferramentas_indisponiveis: 1,
  },
  mais_requisitadas: [{ ferramenta_id: 'f1', nome: 'Berbequim A', codigo_interno: 'B-1', categoria: 'Elétricas', requisicoes: 4, tempo_medio_segundos: 3600, tempo_total_segundos: 14400 }],
  por_categoria: [{ categoria: 'Elétricas', requisicoes: 4, tempo_medio_segundos: 3600 }],
  por_utilizador: [{ utilizador_id: 'u1', nome: 'Ana Silva', requisicoes: 3, tempo_total_segundos: 7200 }],
  serie: { granularidade: 'dia', pontos: [{ dia: '2026-06-01', requisicoes: 2 }] },
  sem_uso: { total: 1, lista: [{ ferramenta_id: 'f9', nome: 'Serra Parada', codigo_interno: 'S-9', ultimo_uso: null }] },
  indisponiveis_por_motivo: { em_reparacao: 1 },
  vencimentos: { vencidos: 2, a_vencer: 3, em_dia: 4 },
  atrasos: { total: 1, lista: [{ ferramenta_id: 'f2', nome: 'Rebarbadora', codigo_interno: 'R-2', utilizador: 'Rui Costa', devolucao_prevista: '2026-06-01T10:00:00Z' }] },
}

const chamadas: Array<unknown> = []
vi.mock('../features/dashboard/api', () => ({
  useDashboard: (p: unknown) => {
    chamadas.push(p)
    return p ? { data: dados, isPending: false, error: null } : { data: undefined, isPending: true, error: null }
  },
}))

function montar() {
  render(
    <MemoryRouter>
      <Painel />
    </MemoryRouter>,
  )
}

describe('Painel', () => {
  it('mostra os indicadores e as listas', () => {
    montar()
    expect(screen.getByText('18 h 30 min')).toBeInTheDocument()
    expect(screen.getByText('9,8 %')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Berbequim A' })).toHaveAttribute('href', '/ferramentas/f1')
    expect(screen.getByText('Ana Silva')).toBeInTheDocument()
    expect(screen.getByText(/Rui Costa/)).toBeInTheDocument()
    expect(screen.getByText('nunca usada')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /vencimentos/i })).toHaveAttribute('href', '/vencimentos')
  })

  it('avisa quando o período personalizado é inválido e não consulta', async () => {
    montar()
    await userEvent.selectOptions(screen.getByLabelText('Período'), 'personalizado')
    const de = screen.getByLabelText('De')
    await userEvent.clear(de)
    expect(screen.getByText('Indique as duas datas.')).toBeInTheDocument()
    expect(chamadas.at(-1)).toBeUndefined()
  })
})
