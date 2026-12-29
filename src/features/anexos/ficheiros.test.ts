import { describe, expect, it } from 'vitest'
import {
  caminhoMiniatura,
  eLink,
  formatarTamanho,
  mimeDe,
  nomeDeLink,
  trocarExtensao,
  validarDocumento,
  validarFoto,
  validarLink,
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

describe('links', () => {
  it('aceita apenas endereços http e https', () => {
    expect(validarLink(' https://exemplo.pt/a b.pdf ').ok).toBe(false)
    expect(validarLink('https://exemplo.pt/cert.pdf')).toEqual({ ok: true, url: 'https://exemplo.pt/cert.pdf' })
    expect(validarLink('  http://exemplo.pt/x.png ')).toEqual({ ok: true, url: 'http://exemplo.pt/x.png' })
    for (const mau of ['', 'javascript:alert(1)', 'data:text/html,x', 'ftp://exemplo.pt/x', 'exemplo.pt/x', 'https://']) {
      expect(validarLink(mau).ok).toBe(false)
    }
  })

  it('reconhece links e nunca lhes acrescenta sufixo de miniatura', () => {
    expect(eLink('https://exemplo.pt/a.jpg')).toBe(true)
    expect(eLink('f1/a.webp')).toBe(false)
    expect(caminhoMiniatura('https://exemplo.pt/a.jpg')).toBe('https://exemplo.pt/a.jpg')
  })

  it('dá um nome ao link', () => {
    expect(nomeDeLink('https://exemplo.pt/docs/Certificado%202026.pdf')).toBe('Certificado 2026.pdf')
    expect(nomeDeLink('https://exemplo.pt/')).toBe('exemplo.pt')
  })

  it('mostra "Link" em vez do tamanho', () => {
    expect(formatarTamanho(null)).toBe('Link')
  })
})
