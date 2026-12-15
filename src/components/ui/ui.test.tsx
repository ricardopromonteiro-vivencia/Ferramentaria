import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './Button'
import { DataTable, type Coluna } from './DataTable'
import { Input } from './Field'
import { StatusBadge } from './StatusBadge'

describe('Button', () => {
  it('chama onClick quando clicado', async () => {
    const fn = vi.fn()
    render(<Button onClick={fn}>Guardar</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(fn).toHaveBeenCalledOnce()
  })

  it('fica desativado e mostra texto de processamento quando a carregar', () => {
    render(<Button aCarregar>Guardar</Button>)
    const botao = screen.getByRole('button')
    expect(botao).toBeDisabled()
    expect(botao).toHaveTextContent('A processar...')
  })
})

describe('StatusBadge', () => {
  it('mostra o rótulo em português para cada estado', () => {
    render(
      <>
        <StatusBadge estado="disponivel" />
        <StatusBadge estado="em_uso" />
        <StatusBadge estado="indisponivel" />
      </>,
    )
    expect(screen.getByText('Disponível')).toBeInTheDocument()
    expect(screen.getByText('Em uso')).toBeInTheDocument()
    expect(screen.getByText('Indisponível')).toBeInTheDocument()
  })

  it('aceita texto alternativo', () => {
    render(<StatusBadge estado="indisponivel" texto="Em reparação" />)
    expect(screen.getByText('Em reparação')).toBeInTheDocument()
  })
})

describe('Input', () => {
  it('associa o rótulo e a mensagem de erro ao campo', () => {
    render(<Input rotulo="Nome" erro="Campo obrigatório" />)
    const campo = screen.getByLabelText('Nome')
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    expect(campo).toHaveAccessibleDescription('Campo obrigatório')
  })
})

describe('DataTable', () => {
  type L = { id: string; nome: string }
  const colunas: Coluna<L>[] = [{ chave: 'nome', titulo: 'Nome', render: (l) => l.nome }]

  it('mostra a mensagem de vazio quando não há linhas', () => {
    render(<DataTable colunas={colunas} linhas={[]} chaveLinha={(l) => l.id} vazio="Nada a mostrar." />)
    expect(screen.getByText('Nada a mostrar.')).toBeInTheDocument()
  })

  it('apresenta as linhas em tabela e em cartões', () => {
    render(<DataTable colunas={colunas} linhas={[{ id: '1', nome: 'Berbequim' }]} chaveLinha={(l) => l.id} />)
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getAllByText('Berbequim')).toHaveLength(2)
  })
})
