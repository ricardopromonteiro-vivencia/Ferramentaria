import { afterEach, describe, expect, it } from 'vitest'
import { candidatosNfc, decodificarRegisto, ErroNfc, mensagemErroNfc, suporteNfc } from './nfc'

const dados = (texto: string) => {
  const bytes = new TextEncoder().encode(texto)
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

describe('decodificarRegisto', () => {
  it('lê registos de texto e de ligação', () => {
    expect(decodificarRegisto({ recordType: 'url', data: dados('https://x.pt/ler?codigo=FER-0001') })).toBe(
      'https://x.pt/ler?codigo=FER-0001',
    )
    expect(decodificarRegisto({ recordType: 'text', data: dados(' QR-0001 '), encoding: 'utf-8' })).toBe('QR-0001')
  })

  it('ignora outros tipos de registo e registos vazios', () => {
    expect(decodificarRegisto({ recordType: 'mime', data: dados('x') })).toBeNull()
    expect(decodificarRegisto({ recordType: 'text' })).toBeNull()
    expect(decodificarRegisto({ recordType: 'text', data: dados('   ') })).toBeNull()
  })
})

describe('candidatosNfc', () => {
  it('põe o conteúdo da tag primeiro e o número de série depois, com e sem dois pontos', () => {
    const registos = [{ recordType: 'url', data: dados('https://x.pt/ler?codigo=FER-0001') }]
    expect(candidatosNfc(registos, '04:a2:3b:1c')).toEqual([
      'https://x.pt/ler?codigo=FER-0001',
      '04:A2:3B:1C',
      '04A23B1C',
    ])
  })

  it('só com número de série (tag nova ou de outra origem)', () => {
    expect(candidatosNfc([], '04:a2:3b')).toEqual(['04:A2:3B', '04A23B'])
  })

  it('sem conteúdo nem número de série não há candidatos', () => {
    expect(candidatosNfc([], undefined)).toEqual([])
  })

  it('não repete valores', () => {
    expect(candidatosNfc([], 'ABCD')).toEqual(['ABCD'])
  })
})

describe('suporte e erros', () => {
  afterEach(() => {
    delete (window as unknown as { NDEFReader?: unknown }).NDEFReader
  })

  it('deteta o suporte de NFC', () => {
    expect(suporteNfc()).toBe(false)
    ;(window as unknown as { NDEFReader: unknown }).NDEFReader = class {}
    expect(suporteNfc()).toBe(true)
  })

  it('traduz erros e ignora o cancelamento', () => {
    expect(mensagemErroNfc({ name: 'AbortError' })).toBeNull()
    expect(mensagemErroNfc({ name: 'NotAllowedError' })).toMatch(/permissão/)
    expect(mensagemErroNfc({ name: 'NotSupportedError' })).toMatch(/desativado/)
    expect(mensagemErroNfc({ name: 'NetworkError' })).toMatch(/escrever/)
    expect(mensagemErroNfc(new ErroNfc('Mensagem própria.'))).toBe('Mensagem própria.')
    expect(mensagemErroNfc(new Error('x'))).toMatch(/erro com o NFC/)
  })
})
