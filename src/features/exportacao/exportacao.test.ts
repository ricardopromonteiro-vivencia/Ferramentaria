import { describe, expect, it } from 'vitest'
import { tabelaManutencao, tabelaUtilizacoes, type UtilizacaoExport } from './dados'
import { gerarFicheiro } from './exportar'
import { documentoDashboard } from './documentos'
import { nomeFicheiro, neutralizarFormula, paraCsv, MAX_LINHAS, type Tabela } from './tabela'
import { largurasColunas } from './xlsx'
import type { Dashboard } from '../dashboard/modelo'

const tabela: Tabela = {
  titulo: 'Ferramentas',
  colunas: ['Nome', 'Peso (kg)', 'Notas'],
  linhas: [
    ['Berbequim "Pro"', 1.5, 'linha 1\nlinha 2'],
    ['Serra; grande', null, '=SOMA(A1)'],
    ['Ação', 2, ''],
  ],
}

async function lerBytes(b: Blob): Promise<Uint8Array> {
  return new Uint8Array(await b.arrayBuffer())
}

describe('CSV', () => {
  const csv = paraCsv(tabela)

  it('começa com BOM UTF-8 e usa ponto e vírgula e CRLF', () => {
    expect(csv.startsWith('\uFEFFNome;Peso (kg);Notas\r\n')).toBe(true)
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('escapa aspas, separadores e quebras de linha', () => {
    expect(csv).toContain('"Berbequim ""Pro""";1,5;"linha 1\nlinha 2"')
    expect(csv).toContain('"Serra; grande";;')
  })

  it('usa vírgula decimal e mantém acentos', () => {
    expect(csv).toContain('1,5')
    expect(csv).toContain('Ação;2;')
  })

  it('neutraliza texto que o Excel leria como fórmula', () => {
    expect(csv).toContain("'=SOMA(A1)")
    expect(neutralizarFormula('+351')).toBe("'+351")
    expect(neutralizarFormula('@x')).toBe("'@x")
    expect(neutralizarFormula('normal')).toBe('normal')
  })
})

describe('nome do ficheiro', () => {
  it('remove acentos e espaços e leva a data', () => {
    expect(nomeFicheiro('Utilizações & Manutenção', 'csv', new Date(2026, 11, 5))).toBe('utilizacoes-manutencao-2026-12-05.csv')
    expect(nomeFicheiro('???', 'pdf', new Date(2026, 0, 1))).toBe('exportacao-2026-01-01.pdf')
  })
})

describe('ficheiros gerados', () => {
  it('Excel é um ficheiro zip (xlsx)', async () => {
    const { blob, nome } = await gerarFicheiro(tabela, 'xlsx')
    const b = await lerBytes(blob)
    expect(nome).toMatch(/^ferramentas-\d{4}-\d{2}-\d{2}\.xlsx$/)
    expect([b[0], b[1]]).toEqual([0x50, 0x4b])
  })

  it('PDF tem o cabeçalho %PDF', async () => {
    const { blob } = await gerarFicheiro(tabela, 'pdf')
    const b = await lerBytes(blob)
    expect(String.fromCharCode(...b.slice(0, 4))).toBe('%PDF')
  })

  it('recusa exportações demasiado grandes', async () => {
    const grande: Tabela = { titulo: 'x', colunas: ['a'], linhas: Array.from({ length: MAX_LINHAS + 1 }, () => ['1']) }
    await expect(gerarFicheiro(grande, 'csv')).rejects.toThrow(/máximo/)
  })

  it('larguras das colunas têm limites', () => {
    const w = largurasColunas({ colunas: ['A', 'B'], linhas: [['x'.repeat(200), 'y']] })
    expect(w).toEqual([60, 10])
  })
})

describe('tabelas', () => {
  const agora = new Date('2026-06-15T12:00:00Z')
  const base = {
    id: 'u', ferramenta_id: 'f', utilizador_id: 'a', registado_por: 'a', criado_em: '', devolvido_por: null,
    notas: null, notas_devolucao: null, externo: false,
  }
  const lista: UtilizacaoExport[] = [
    { ...base, inicio: '2026-06-15T08:00:00Z', devolucao_prevista: '2026-06-15T10:00:00Z', indeterminada: false, devolvido_em: '2026-06-15T09:30:00Z',
      ferramenta: { nome: 'Berbequim', codigo_interno: 'B-1' }, utilizador: { nome: 'Ana' }, registado: { nome: 'Ana' } },
    { ...base, inicio: '2026-06-15T08:00:00Z', devolucao_prevista: '2026-06-15T10:00:00Z', indeterminada: false, devolvido_em: null,
      ferramenta: { nome: 'Serra', codigo_interno: 'S-1' }, utilizador: { nome: 'Rui' }, registado: null },
    { ...base, inicio: '2026-06-15T08:00:00Z', devolucao_prevista: null, indeterminada: true, devolvido_em: null,
      ferramenta: null, utilizador: null, registado: null },
  ]

  it('utilizações: estado, duração e previsão indeterminada', () => {
    const t = tabelaUtilizacoes(lista, { comFerramenta: true, agora })
    const i = t.colunas.indexOf('Estado')
    expect(t.linhas.map((l) => l[i])).toEqual(['Devolvida', 'Em atraso', 'Em curso'])
    expect(t.linhas[0][t.colunas.indexOf('Duração')]).toBe('1 h 30 min')
    expect(t.linhas[2][t.colunas.indexOf('Devolução prevista')]).toBe('Indeterminada')
    expect(t.colunas.slice(0, 2)).toEqual(['Ferramenta', 'Código interno'])
  })

  it('sem ferramenta, as colunas e as linhas ficam alinhadas', () => {
    const t = tabelaUtilizacoes(lista, { comFerramenta: false, agora })
    expect(t.colunas[0]).toBe('Utilizador')
    expect(t.linhas.every((l) => l.length === t.colunas.length)).toBe(true)
  })

  it('manutenção usa os rótulos em português', () => {
    const t = tabelaManutencao(
      [{ tipo: 'inspecao', data: '2026-03-01', validade: '2027-03-01', responsavel: 'LabX', notas: null, ferramenta: { nome: 'Grua', codigo_interno: 'G-1' } }],
      { comFerramenta: true },
    )
    expect(t.linhas[0]).toEqual(['Grua', 'G-1', 'Inspeção', '01/03/2026', '01/03/2027', 'LabX', ''])
  })
})

describe('relatório do dashboard', () => {
  it('tem secções alinhadas com as colunas', () => {
    const d: Dashboard = {
      periodo: { desde: '', ate: '', fim_efetivo: '', semanal: false },
      resumo: { requisicoes: 1, concluidas: 1, em_curso: 0, tempo_medio_segundos: 3600, ocupacao: 0.1, ferramentas_total: 2, ferramentas_em_uso: 0, ferramentas_disponiveis: 2, ferramentas_indisponiveis: 0 },
      mais_requisitadas: [{ ferramenta_id: 'f', nome: 'A', codigo_interno: 'A-1', categoria: null, requisicoes: 1, tempo_medio_segundos: 3600, tempo_total_segundos: 3600 }],
      por_categoria: [], por_utilizador: [], serie: { granularidade: 'dia', pontos: [] },
      sem_uso: { total: 0, lista: [] }, indisponiveis_por_motivo: { perdida: 1 },
      vencimentos: { vencidos: 0, a_vencer: 0, em_dia: 0 }, atrasos: { total: 0, lista: [] },
    }
    const doc = documentoDashboard(d, '01/06/2026 a 15/06/2026')
    for (const s of doc.seccoes) expect(s.linhas.every((l) => l.length === s.colunas.length)).toBe(true)
    expect(doc.seccoes.find((s) => s.titulo === 'Indisponíveis por motivo (hoje)')?.linhas).toEqual([['Perdida', 1]])
  })
})
