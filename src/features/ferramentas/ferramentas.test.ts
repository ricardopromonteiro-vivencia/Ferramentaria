import { describe, expect, it } from 'vitest'
import { ferramentaTeste } from '../../test/ferramentas'
import { contarFerramentas, FILTRO_FERRAMENTAS_INICIAL as F, filtrarFerramentas } from './filtro'
import {
  erroUnicidade,
  lerPeso,
  paraBaseDados,
  validarFerramenta,
  valoresDe,
  VALORES_VAZIOS,
  type ValoresFerramenta,
} from './formulario'
import { etiquetaEstado, formatarPeso, localizacao } from './modelo'

describe('modelo', () => {
  it('deriva a localização', () => {
    expect(localizacao(ferramentaTeste())).toBe('Na ferramentaria: Armário A1')
    expect(
      localizacao(
        ferramentaTeste({ disponibilidade: 'em_uso', utilizador_em_posse: 'u1', posse: { id: 'u1', nome: 'João Silva' } }),
      ),
    ).toBe('Na posse de João Silva')
    expect(localizacao(ferramentaTeste({ dono_id: 'u7', dono: { id: 'u7', nome: 'Rui Sá' } }))).toBe(
      'Posse permanente de Rui Sá',
    )
  })

  it('mostra o motivo de indisponibilidade e o arquivo na etiqueta', () => {
    expect(etiquetaEstado(ferramentaTeste())).toEqual({ estado: 'disponivel', texto: 'Disponível' })
    expect(
      etiquetaEstado(ferramentaTeste({ disponibilidade: 'indisponivel', motivo_indisponibilidade: 'em_reparacao' })),
    ).toEqual({ estado: 'indisponivel', texto: 'Em reparação' })
    expect(etiquetaEstado(ferramentaTeste({ arquivada: true }))).toEqual({ estado: 'indisponivel', texto: 'Arquivada' })
  })

  it('formata o peso em português', () => {
    expect(formatarPeso(null)).toBe('Não indicado')
    expect(formatarPeso(2.5)).toBe('2,5 kg')
  })
})

describe('filtrarFerramentas', () => {
  const lista = [
    ferramentaTeste({ id: '1', nome: 'Rebarbadora', codigo_interno: 'FER-0001' }),
    ferramentaTeste({
      id: '2',
      nome: 'Multímetro',
      codigo_interno: 'FER-0002',
      categoria_id: 'c2',
      categoria: { id: 'c2', nome: 'Medição' },
      disponibilidade: 'em_uso',
      utilizador_em_posse: 'u1',
      posse: { id: 'u1', nome: 'João Silva' },
    }),
    ferramentaTeste({ id: '3', nome: 'Macaco', codigo_interno: 'FER-0003', disponibilidade: 'indisponivel', motivo_indisponibilidade: 'perdida' }),
    ferramentaTeste({ id: '4', nome: 'Antiga', codigo_interno: 'FER-0004', arquivada: true }),
  ]
  const ids = (r: ReturnType<typeof filtrarFerramentas>) => r.map((f) => f.id)

  it('esconde arquivadas por defeito e mostra só arquivadas quando pedido', () => {
    expect(ids(filtrarFerramentas(lista, F))).toEqual(['1', '2', '3'])
    expect(ids(filtrarFerramentas(lista, { ...F, arquivadas: true }))).toEqual(['4'])
  })

  it('pesquisa por nome, código e pessoa em posse, sem acentos', () => {
    expect(ids(filtrarFerramentas(lista, { ...F, pesquisa: 'multimetro' }))).toEqual(['2'])
    expect(ids(filtrarFerramentas(lista, { ...F, pesquisa: 'fer-0003' }))).toEqual(['3'])
    expect(ids(filtrarFerramentas(lista, { ...F, pesquisa: 'joao' }))).toEqual(['2'])
  })

  it('filtra por categoria, estado e localização', () => {
    expect(ids(filtrarFerramentas(lista, { ...F, categoriaId: 'c2' }))).toEqual(['2'])
    expect(ids(filtrarFerramentas(lista, { ...F, disponibilidade: 'indisponivel' }))).toEqual(['3'])
    expect(ids(filtrarFerramentas(lista, { ...F, localizacao: 'em_posse' }))).toEqual(['2'])
    expect(ids(filtrarFerramentas(lista, { ...F, localizacao: 'ferramentaria' }))).toEqual(['1', '3'])
  })

  it('as ferramentas pessoais só aparecem no âmbito pessoais e não entram nas contagens', () => {
    const comPessoal = [
      ...lista,
      ferramentaTeste({ id: '5', nome: 'Paquímetro', dono_id: 'u7', dono: { id: 'u7', nome: 'Rui Sá' } }),
    ]
    expect(ids(filtrarFerramentas(comPessoal, F))).toEqual(['1', '2', '3'])
    expect(ids(filtrarFerramentas(comPessoal, { ...F, ambito: 'pessoais' }))).toEqual(['5'])
    expect(ids(filtrarFerramentas(comPessoal, { ...F, ambito: 'pessoais', pesquisa: 'rui' }))).toEqual(['5'])
    expect(contarFerramentas(comPessoal).total).toBe(3)
  })

  it('conta só ferramentas não arquivadas', () => {
    expect(contarFerramentas(lista)).toEqual({ total: 3, disponivel: 1, em_uso: 1, indisponivel: 1 })
  })
})

describe('formulário', () => {
  const validos: ValoresFerramenta = {
    ...VALORES_VAZIOS,
    nome: ' Rebarbadora 230 mm ',
    categoria_id: 'c1',
    codigo_interno: ' FER-0010 ',
    local_fisico: 'Armário B',
    peso: '2,75',
  }

  it('lê o peso com vírgula ou ponto', () => {
    expect(lerPeso('')).toBeNull()
    expect(lerPeso('2,5')).toBe(2.5)
    expect(lerPeso('2.5')).toBe(2.5)
    expect(lerPeso('abc')).toBeNaN()
    expect(lerPeso('2,5,1')).toBeNaN()
  })

  it('exige nome, categoria, código e local', () => {
    const erros = validarFerramenta(VALORES_VAZIOS)
    expect(Object.keys(erros).sort()).toEqual(['categoria_id', 'codigo_interno', 'local_fisico', 'nome'])
    expect(validarFerramenta(validos)).toEqual({})
  })

  it('valida peso e identificação', () => {
    expect(validarFerramenta({ ...validos, peso: '0' }).peso).toBeDefined()
    expect(validarFerramenta({ ...validos, peso: 'dois' }).peso).toBeDefined()
    expect(validarFerramenta({ ...validos, tipo_identificacao: 'qr' }).id_rastreamento).toBeDefined()
  })

  it('converte para a base de dados', () => {
    expect(paraBaseDados({ ...validos, tipo_identificacao: 'qr' })).toEqual({
      nome: 'Rebarbadora 230 mm',
      categoria_id: 'c1',
      codigo_interno: 'FER-0010',
      id_rastreamento: null,
      tipo_identificacao: null,
      local_fisico: 'Armário B',
      peso_kg: 2.75,
      estado_conservacao: 'bom',
      observacoes: null,
      dono_id: null,
    })
  })

  it('ferramenta pessoal: o local é opcional e fica como posse permanente', () => {
    const pessoal = { ...VALORES_VAZIOS, ...validos, local_fisico: '', dono_id: 'u7' }
    expect(validarFerramenta(pessoal)).toEqual({})
    expect(paraBaseDados(pessoal)).toMatchObject({ dono_id: 'u7', local_fisico: 'Posse permanente' })
    // Ao devolver à ferramentaria, o local tem de ser indicado
    expect(validarFerramenta({ ...pessoal, dono_id: '' }).local_fisico).toBeDefined()
    expect(validarFerramenta({ ...pessoal, dono_id: '', local_fisico: 'Posse permanente' }).local_fisico).toBeDefined()
  })

  it('carrega valores de uma ferramenta existente', () => {
    expect(valoresDe(ferramentaTeste({ peso_kg: 1.5, id_rastreamento: 'QR1', tipo_identificacao: 'qr' }))).toMatchObject({
      peso: '1,5',
      id_rastreamento: 'QR1',
      tipo_identificacao: 'qr',
    })
  })

  it('associa erros de unicidade ao campo', () => {
    expect(erroUnicidade('duplicate key value violates unique constraint "ferramentas_codigo_unico"')).toHaveProperty(
      'codigo_interno',
    )
    expect(erroUnicidade('... "ferramentas_rastreamento_unico"')).toHaveProperty('id_rastreamento')
    expect(erroUnicidade('outro erro')).toBeNull()
  })
})
