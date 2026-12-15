import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { authTeste } from '../../test/auth'
import { ComAuth } from '../../test/ComAuth'
import { Entrar } from './Entrar'
import { Registar } from './Registar'

function montar(ui: ReactNode, valor = authTeste({ sessao: null, perfil: null })) {
  render(
    <ComAuth valor={valor}>
      <MemoryRouter>{ui}</MemoryRouter>
    </ComAuth>,
  )
  return valor
}

describe('Entrar', () => {
  it('valida os campos antes de enviar', async () => {
    const auth = montar(<Entrar />)
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(screen.getByText('Indique o email.')).toBeInTheDocument()
    expect(screen.getByText('Indique a palavra-passe.')).toBeInTheDocument()
    expect(auth.entrar).not.toHaveBeenCalled()
  })

  it('mostra o erro devolvido pela autenticação', async () => {
    const auth = montar(
      <Entrar />,
      authTeste({
        sessao: null,
        perfil: null,
        entrar: vi.fn().mockRejectedValue(new Error('Email ou palavra-passe incorretos.')),
      }),
    )
    await userEvent.type(screen.getByLabelText('Email'), 'ana@exemplo.pt')
    await userEvent.type(screen.getByLabelText('Palavra-passe'), 'errada123')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(auth.entrar).toHaveBeenCalledWith('ana@exemplo.pt', 'errada123')
    expect(await screen.findByRole('alert')).toHaveTextContent('Email ou palavra-passe incorretos.')
  })
})

describe('Registar', () => {
  it('cria a conta e pede confirmação do email', async () => {
    const auth = montar(<Registar />)
    await userEvent.type(screen.getByLabelText('Nome'), 'Ana Costa')
    await userEvent.type(screen.getByLabelText('Email'), 'ana@exemplo.pt')
    await userEvent.type(screen.getByLabelText('Palavra-passe'), 'ferram3nta')
    await userEvent.type(screen.getByLabelText('Confirmar palavra-passe'), 'ferram3nta')
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(auth.registar).toHaveBeenCalledWith('Ana Costa', 'ana@exemplo.pt', 'ferram3nta')
    expect(await screen.findByText('Confirme o email')).toBeInTheDocument()
  })

  it('recusa palavras-passe diferentes', async () => {
    const auth = montar(<Registar />)
    await userEvent.type(screen.getByLabelText('Nome'), 'Ana Costa')
    await userEvent.type(screen.getByLabelText('Email'), 'ana@exemplo.pt')
    await userEvent.type(screen.getByLabelText('Palavra-passe'), 'ferram3nta')
    await userEvent.type(screen.getByLabelText('Confirmar palavra-passe'), 'outra1234')
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(screen.getByText('As palavras-passe não coincidem.')).toBeInTheDocument()
    expect(auth.registar).not.toHaveBeenCalled()
  })
})
