import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppLayout } from './AppLayout'
import type { Papel } from './navegacao'

function montar(papel: Papel) {
  render(
    <MemoryRouter>
      <Routes>
        <Route element={<AppLayout papel={papel} nome="Teste" />}>
          <Route index element={<p>Conteúdo</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
  return within(screen.getByRole('navigation', { name: 'Navegação principal' }))
}

describe('AppLayout', () => {
  it('utilizador não vê áreas de gestão', () => {
    const nav = montar('utilizador')
    expect(nav.getByRole('link', { name: 'Ferramentas' })).toBeInTheDocument()
    expect(nav.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument()
    expect(nav.queryByRole('link', { name: 'Utilizadores' })).not.toBeInTheDocument()
  })

  it('responsável vê gestão mas não utilizadores', () => {
    const nav = montar('responsavel')
    expect(nav.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument()
    expect(nav.getByRole('link', { name: 'Auditoria' })).toBeInTheDocument()
    expect(nav.queryByRole('link', { name: 'Utilizadores' })).not.toBeInTheDocument()
  })

  it('as etiquetas são só para a gestão', () => {
    expect(montar('utilizador').queryByRole('link', { name: 'Etiquetas' })).not.toBeInTheDocument()
  })

  it('o responsável vê as etiquetas', () => {
    expect(montar('responsavel').getByRole('link', { name: 'Etiquetas' })).toBeInTheDocument()
  })

  it('administrador vê a gestão de utilizadores', () => {
    const nav = montar('administrador')
    expect(nav.getByRole('link', { name: 'Utilizadores' })).toBeInTheDocument()
  })
})
