import { describe, expect, it } from 'vitest'
import type { AlertaConfig } from '../../lib/database.types'
import {
  ALERTA_DO_EVENTO,
  ROTULOS_TIPO_ALERTA,
  contarNiveis,
  datasDeAviso,
  descreverPrazo,
  diasAte,
  estadoAlerta,
  filtrarVencimentos,
  FILTRO_VENCIMENTOS_INICIAL,
  formatarDias,
  lerDias,
  paraInputData,
  type AlertaComFerramenta,
} from './modelo'

const hoje = new Date(2026, 11, 15, 10, 30)

describe('diasAte e estadoAlerta', () => {
  it('conta dias de calendário, sem influência da hora', () => {
    expect(diasAte('2026-12-15', hoje)).toBe(0)
    expect(diasAte('2026-12-20', hoje)).toBe(5)
    expect(diasAte('2026-12-14', hoje)).toBe(-1)
    expect(diasAte('2027-01-15', hoje)).toBe(31)
  })

  it('fica "a vencer" a partir do primeiro aviso e "vencido" depois da data', () => {
    const a = { dias_antecedencia: [30, 15, 7] }
    expect(estadoAlerta({ ...a, data_vencimento: '2027-02-01' }, hoje).nivel).toBe('em_dia') // 48 dias
    expect(estadoAlerta({ ...a, data_vencimento: '2027-01-15' }, hoje).nivel).toBe('em_dia') // 31 dias
    expect(estadoAlerta({ ...a, data_vencimento: '2027-01-14' }, hoje).nivel).toBe('a_vencer') // 30 dias
    expect(estadoAlerta({ ...a, data_vencimento: '2026-12-15' }, hoje)).toEqual({ nivel: 'a_vencer', dias: 0 })
    expect(estadoAlerta({ ...a, data_vencimento: '2026-12-14' }, hoje)).toEqual({ nivel: 'vencido', dias: -1 })
  })

  it('usa o maior número de dias de aviso, seja qual for a ordem', () => {
    expect(estadoAlerta({ dias_antecedencia: [3, 10], data_vencimento: '2026-12-25' }, hoje).nivel).toBe('a_vencer')
    expect(estadoAlerta({ dias_antecedencia: [3, 10], data_vencimento: '2026-12-26' }, hoje).nivel).toBe('em_dia')
  })
})

describe('descreverPrazo', () => {
  it('escreve o prazo em português', () => {
    expect(descreverPrazo(0)).toBe('Vence hoje')
    expect(descreverPrazo(1)).toBe('Vence amanhã')
    expect(descreverPrazo(12)).toBe('Vence em 12 dias')
    expect(descreverPrazo(-1)).toBe('Vencido desde ontem')
    expect(descreverPrazo(-5)).toBe('Vencido há 5 dias')
  })
})

describe('datasDeAviso', () => {
  it('calcula as datas de cada aviso e o dia do vencimento, por ordem', () => {
    const datas = datasDeAviso('2026-12-31', [7, 30, 15, 7]).map(paraInputData)
    expect(datas).toEqual(['2026-12-01', '2026-12-16', '2026-12-24', '2026-12-31'])
  })

  it('atravessa o fim do ano e anos bissextos', () => {
    expect(datasDeAviso('2028-03-01', [1]).map(paraInputData)).toEqual(['2028-02-29', '2028-03-01'])
    expect(datasDeAviso('2027-01-10', [15]).map(paraInputData)).toEqual(['2026-12-26', '2027-01-10'])
  })
})

describe('lerDias e formatarDias', () => {
  it('lê números separados por vírgulas, pontos e vírgulas, espaços ou "e"', () => {
    expect(lerDias('30, 15, 7')).toEqual({ dias: [30, 15, 7] })
    expect(lerDias('7;30 e 15 15')).toEqual({ dias: [30, 15, 7] })
    expect(lerDias('  5  ')).toEqual({ dias: [5] })
  })

  it('recusa valores inválidos', () => {
    expect(lerDias('').erro).toMatch(/pelo menos um/)
    expect(lerDias('abc').erro).toMatch(/pelo menos um/)
    expect(lerDias('0').erro).toMatch(/entre 1 e 365/)
    expect(lerDias('400').erro).toMatch(/entre 1 e 365/)
    expect(lerDias('1 2 3 4 5 6 7').erro).toMatch(/No máximo 6/)
  })

  it('escreve os avisos em português', () => {
    expect(formatarDias([7, 30, 15])).toBe('30, 15 e 7 dias antes')
    expect(formatarDias([10, 3])).toBe('10 e 3 dias antes')
    expect(formatarDias([1])).toBe('1 dia antes')
    expect(formatarDias([30])).toBe('30 dias antes')
  })
})

describe('vencimentos', () => {
  const alerta = (id: string, data: string, parcial: Partial<AlertaComFerramenta> = {}): AlertaComFerramenta => ({
    id,
    ferramenta_id: `f-${id}`,
    tipo: 'inspecao',
    data_vencimento: data,
    dias_antecedencia: [30, 15, 7],
    ativo: true,
    criado_por: null,
    criado_em: '',
    atualizado_em: '',
    ferramenta: { id: `f-${id}`, nome: `Ferramenta ${id}`, codigo_interno: `FER-${id}`, arquivada: false },
    ...parcial,
  })

  const lista = [
    alerta('em-dia', '2027-06-01'),
    alerta('vencida', '2026-12-01'),
    alerta('vence-ja', '2026-12-20', { tipo: 'licenca' }),
    alerta('inativa', '2026-12-02', { ativo: false }),
    alerta('arquivada', '2026-12-03', { ferramenta: { id: 'x', nome: 'Arquivada', codigo_interno: 'X', arquivada: true } }),
    alerta('sem-ferramenta', '2026-12-04', { ferramenta: null }),
  ] as Array<AlertaConfig & AlertaComFerramenta>

  it('ignora inativos e ferramentas arquivadas, e ordena do mais urgente', () => {
    const r = filtrarVencimentos(lista, FILTRO_VENCIMENTOS_INICIAL, hoje)
    expect(r.map((a) => a.id)).toEqual(['vencida', 'vence-ja', 'em-dia'])
    expect(r.map((a) => a.nivel)).toEqual(['vencido', 'a_vencer', 'em_dia'])
  })

  it('filtra por tipo e por prazo', () => {
    expect(filtrarVencimentos(lista, { tipo: 'licenca', nivel: 'todos' }, hoje).map((a) => a.id)).toEqual(['vence-ja'])
    expect(filtrarVencimentos(lista, { tipo: 'todos', nivel: 'vencido' }, hoje).map((a) => a.id)).toEqual(['vencida'])
  })

  it('conta por prazo', () => {
    expect(contarNiveis(filtrarVencimentos(lista, FILTRO_VENCIMENTOS_INICIAL, hoje))).toEqual({
      vencido: 1,
      a_vencer: 1,
      em_dia: 1,
    })
  })
})

describe('alerta de calibração', () => {
  it('tem rótulo próprio e é atualizado pelos registos de calibração', () => {
    expect(ROTULOS_TIPO_ALERTA.calibracao).toBe('Calibração')
    expect(ALERTA_DO_EVENTO.calibracao).toBe('calibracao')
  })
})