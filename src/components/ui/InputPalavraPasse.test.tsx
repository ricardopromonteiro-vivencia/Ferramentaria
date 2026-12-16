import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { InputPalavraPasse } from './Field'

describe('InputPalavraPasse', () => {
  it('começa escondida e o botão mostra e esconde o texto', async () => {
    render(<InputPalavraPasse rotulo="Palavra-passe" defaultValue="segredo1" />)
    const campo = screen.getByLabelText('Palavra-passe', { selector: 'input' })
    expect(campo).toHaveAttribute('type', 'password')

    await userEvent.click(screen.getByRole('button', { name: 'Mostrar palavra-passe' }))
    expect(campo).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Esconder palavra-passe' })).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(screen.getByRole('button', { name: 'Esconder palavra-passe' }))
    expect(campo).toHaveAttribute('type', 'password')
  })

  it('o botão não submete o formulário', async () => {
    let enviado = false
    render(
      <form onSubmit={(e) => { e.preventDefault(); enviado = true }}>
        <InputPalavraPasse rotulo="Palavra-passe" />
      </form>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar palavra-passe' }))
    expect(enviado).toBe(false)
  })
})
