import { describe, expect, it } from 'vitest'
import { codigoEtiqueta, extrairCodigo, normalizarCodigo, resolverFerramenta, urlLigacao } from './codigos'

const lista = [
  { id_rastreamento: 'QR-0001', codigo_interno: 'FER-0001' },
  { id_rastreamento: '04:A2:3B:1C', codigo_interno: 'FER-0002' },
  { id_rastreamento: null, codigo_interno: 'FER-0003' },
  // Caso ambíguo: o ID de rastreamento desta é o código interno de outra
  { id_rastreamento: 'FER-0003', codigo_interno: 'FER-0004' },
]

describe('extrairCodigo', () => {
  it('devolve o próprio texto quando não é uma ligação', () => {
    expect(extrairCodigo('  QR-0001 ')).toBe('QR-0001')
    expect(extrairCodigo('5601234567890')).toBe('5601234567890')
  })

  it('extrai o código de uma ligação da aplicação', () => {
    expect(extrairCodigo('https://ferramentaria.exemplo.pt/ler?codigo=FER-0001')).toBe('FER-0001')
    expect(extrairCodigo('https://ferramentaria.exemplo.pt/ler?codigo=ID%20com%20espa%C3%A7o')).toBe('ID com espaço')
  })

  it('mantém uma ligação sem código tal como está', () => {
    expect(extrairCodigo('https://exemplo.pt/outra-coisa')).toBe('https://exemplo.pt/outra-coisa')
  })
})

describe('resolverFerramenta', () => {
  it('encontra pelo ID de rastreamento ou pelo código interno, sem distinguir maiúsculas', () => {
    expect(resolverFerramenta(lista, 'qr-0001')).toBe(lista[0])
    expect(resolverFerramenta(lista, ' fer-0002 ')).toBe(lista[1])
  })

  it('encontra a partir de uma ligação da aplicação', () => {
    expect(resolverFerramenta(lista, 'https://x.pt/ler?codigo=QR-0001')).toBe(lista[0])
  })

  it('o ID de rastreamento tem prioridade sobre o código interno', () => {
    expect(resolverFerramenta(lista, 'FER-0003')).toBe(lista[3])
  })

  it('devolve null quando não existe ou o texto está vazio', () => {
    expect(resolverFerramenta(lista, 'XPTO')).toBeNull()
    expect(resolverFerramenta(lista, '   ')).toBeNull()
    expect(resolverFerramenta([], 'QR-0001')).toBeNull()
  })
})

describe('etiqueta e ligação', () => {
  it('codifica o ID de rastreamento, ou o código interno se não existir', () => {
    expect(codigoEtiqueta(lista[0])).toBe('QR-0001')
    expect(codigoEtiqueta(lista[2])).toBe('FER-0003')
    expect(codigoEtiqueta({ id_rastreamento: '  ', codigo_interno: 'FER-9' })).toBe('FER-9')
  })

  it('cria a ligação que abre a ferramenta, e a leitura devolve o mesmo código', () => {
    const url = urlLigacao('ID com espaço/1', 'https://ferramentaria.exemplo.pt/')
    expect(url).toBe('https://ferramentaria.exemplo.pt/ler?codigo=ID%20com%20espa%C3%A7o%2F1')
    expect(extrairCodigo(url)).toBe('ID com espaço/1')
  })

  it('normaliza códigos', () => {
    expect(normalizarCodigo(' fer-1 ')).toBe('FER-1')
  })
})
