import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { authTeste, perfilTeste } from '../test/auth'
import { ComAuth } from '../test/ComAuth'
import type { EstadoAuth } from './contexto'
import { ExigirPapel, RotaProtegida, SoSemSessao } from './RotaProtegida'

function montar(valor: EstadoAuth, inicial = '/gestao') {
  render(
    <ComAuth valor={valor}>
      <MemoryRouter initialEntries={[inicial]}>
        <Routes>
          <Route path="/entrar" element={<SoSemSessao><p>Ecrã de entrada</p></SoSemSessao>} />
          <Route path="/nova-palavra-passe" element={<p>Ecrã nova palavra-passe</p>} />
          <Route
            path="/"
            element={<RotaProtegida><p>Início privado</p></RotaProtegida>}
          />
          <Route
            path="/gestao"
            element={
              <RotaProtegida>
                <ExigirPapel papeis={['responsavel', 'administrador']}>
                  <p>Área de gestão</p>
                </ExigirPapel>
              </RotaProtegida>
            }
          />
        </Routes>
      </MemoryRouter>
    </ComAuth>,
  )
}

describe('RotaProtegida', () => {
  it('mostra estado de carregamento enquanto verifica a sessão', () => {
    montar(authTeste({ aCarregar: true }))
    expect(screen.getByText('A verificar a sessão...')).toBeInTheDocument()
  })

  it('redireciona para a entrada sem sessão', () => {
    montar(authTeste({ sessao: null, perfil: null }))
    expect(screen.getByText('Ecrã de entrada')).toBeInTheDocument()
  })

  it('bloqueia contas desativadas', () => {
    montar(authTeste({ perfil: perfilTeste({ ativo: false, papel: 'administrador' }) }))
    expect(screen.getByText('Conta desativada')).toBeInTheDocument()
    expect(screen.queryByText('Área de gestão')).not.toBeInTheDocument()
  })

  it('mostra erro quando o perfil não carrega', () => {
    montar(authTeste({ perfil: null, erroPerfil: 'Sem ligação ao servidor.' }))
    expect(screen.getByText('Perfil indisponível')).toBeInTheDocument()
    expect(screen.getByText('Sem ligação ao servidor.')).toBeInTheDocument()
  })
})

describe('ExigirPapel', () => {
  it('recusa a área de gestão ao utilizador', () => {
    montar(authTeste())
    expect(screen.getByText('Sem permissão')).toBeInTheDocument()
    expect(screen.queryByText('Área de gestão')).not.toBeInTheDocument()
  })

  it('permite a área de gestão ao responsável e ao administrador', () => {
    montar(authTeste({ perfil: perfilTeste({ papel: 'responsavel' }) }))
    expect(screen.getByText('Área de gestão')).toBeInTheDocument()
  })
})

describe('SoSemSessao', () => {
  it('envia para o início quem já tem sessão', () => {
    montar(authTeste(), '/entrar')
    expect(screen.getByText('Início privado')).toBeInTheDocument()
  })

  it('envia para a nova palavra-passe durante a recuperação', () => {
    montar(authTeste({ emRecuperacao: true }), '/entrar')
    expect(screen.getByText('Ecrã nova palavra-passe')).toBeInTheDocument()
  })
})
