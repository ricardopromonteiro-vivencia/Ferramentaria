import { describe, expect, it } from 'vitest'
import {
  caminhoMiniatura,
  formatarTamanho,
  mimeDe,
  trocarExtensao,
  validarDocumento,
  validarFoto,
} from './ficheiros'

const f = (name: string, type: string, size = 1000) => ({ name, type, size })

describe('ficheiros', () => {
  it('deduz o tipo pela extensão quando o browser não o indica', () => {
    expect(mimeDe(f('manual.DOCX', ''))).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    expect(mimeDe(f('x.pdf', 'application/pdf'))).toBe('application/pdf')
    expect(mimeDe(f('sem-extensao', ''))).toBe('application/octet-stream')
  })

  it('valida fotografias', () => {
    expect(validarFoto(f('a.jpg', 'image/jpeg'))).toBeUndefined()
    expect(validarFoto(f('a.pdf', 'application/pdf'))).toMatch(/não é uma imagem/)
    expect(validarFoto(f('a.jpg', 'image/jpeg', 31 * 1024 * 1024))).toMatch(/ultrapassa 30 MB/)
  })

  it('valida documentos', () => {
    expect(validarDocumento(f('cert.pdf', 'application/pdf'))).toBeUndefined()
    expect(validarDocumento(f('foto-cert.jpg', 'image/jpeg', 25 * 1024 * 1024))).toBeUndefined()
    expect(validarDocumento(f('prog.exe', 'application/x-msdownload'))).toMatch(/formato não suportado/)
    expect(validarDocumento(f('grande.pdf', 'application/pdf', 21 * 1024 * 1024))).toMatch(/ultrapassa 20 MB/)
  })

  it('formata tamanhos em português', () => {
    expect(formatarTamanho(500)).toBe('500 B')
    expect(formatarTamanho(184_320)).toBe('180 KB')
    expect(formatarTamanho(4.2 * 1024 * 1024)).toBe('4,2 MB')
  })

  it('deriva o caminho da miniatura e troca extensões', () => {
    expect(caminhoMiniatura('abc/123.webp')).toBe('abc/123_mini.webp')
    expect(caminhoMiniatura('abc/123.jpg')).toBe('abc/123_mini.jpg')
    expect(trocarExtensao('IMG_0001.HEIC', 'jpg')).toBe('IMG_0001.jpg')
    expect(trocarExtensao('foto', 'webp')).toBe('foto.webp')
  })
})
