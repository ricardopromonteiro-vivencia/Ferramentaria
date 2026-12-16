import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisoSemLigacao } from './AvisoSemLigacao'
import { tituloDaRota } from './titulo'

describe('tituloDaRota', () => {
  it('usa o nome do ecrã', () => {
    expect(tituloDaRota('/')).toBe('Início | Ferramentaria Cimertex')
    expect(tituloDaRota('/auditoria')).toBe('Auditoria | Ferramentaria Cimertex')
    expect(tituloDaRota('/ferramentas')).toBe('Ferramentas | Ferramentaria Cimertex')
  })

  it('distingue as páginas de uma ferramenta', () => {
    expect(tituloDaRota('/ferramentas/nova')).toContain('Nova ferramenta')
    expect(tituloDaRota('/ferramentas/abc')).toContain('Ficha da ferramenta')
    expect(tituloDaRota('/ferramentas/abc/editar')).toContain('Editar ferramenta')
  })

  it('cai no nome da aplicação em rotas desconhecidas', () => {
    expect(tituloDaRota('/nao-existe')).toBe('Ferramentaria Cimertex')
  })
})

describe('AvisoSemLigacao', () => {
  afterEach(() => vi.restoreAllMocks())

  it('só aparece sem ligação e desaparece quando a rede volta', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    render(<AvisoSemLigacao />)
    expect(screen.queryByRole('status')).toBeNull()

    online.mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByRole('status')).toHaveTextContent('Sem ligação à internet')

    online.mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(screen.queryByRole('status')).toBeNull()
  })
})
