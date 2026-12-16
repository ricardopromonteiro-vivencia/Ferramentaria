import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { LayoutAutenticado } from './app/LayoutAutenticado'
import { GESTAO, NAVEGACAO } from './app/navegacao'
import { EcraMensagem } from './auth/AuthLayout'
import { AuthProvider } from './auth/AuthProvider'
import { ExigirPapel, RotaProtegida, SoSemSessao } from './auth/RotaProtegida'
import { supabaseConfigurado } from './lib/supabase'
import { Entrar } from './pages/auth/Entrar'
import { NovaPalavraPasse } from './pages/auth/NovaPalavraPasse'
import { RecuperarPalavraPasse } from './pages/auth/RecuperarPalavraPasse'
import { Registar } from './pages/auth/Registar'
import { EmConstrucao } from './pages/EmConstrucao'
import { Inicio } from './pages/Inicio'
import { NaoEncontrado } from './pages/NaoEncontrado'
import { Auditoria } from './pages/Auditoria'
import { Categorias } from './pages/ferramentas/Categorias'
import { FichaFerramenta } from './pages/ferramentas/FichaFerramenta'
import { EditarFerramenta, NovaFerramenta } from './pages/ferramentas/FormularioFerramenta'
import { ListaFerramentas } from './pages/ferramentas/ListaFerramentas'
import { MinhasFerramentas } from './pages/MinhasFerramentas'
import { Etiquetas } from './pages/Etiquetas'
import { Ler } from './pages/Ler'
import { Notificacoes } from './pages/Notificacoes'
import { Perfil } from './pages/Perfil'
import { Reservas } from './pages/Reservas'
import { Vencimentos } from './pages/Vencimentos'
import { Utilizadores } from './pages/Utilizadores'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 },
  },
})

// As páginas provisórias são substituídas nas tasks seguintes.
const provisorias: Array<{ rota: string; titulo: string; descricao: string }> = [
  { rota: '/painel', titulo: 'Dashboard', descricao: 'Análise de utilização das ferramentas.' },
]

/** Os papéis de cada rota vêm da navegação, para haver uma única fonte. */
function papeisDe(rota: string) {
  return NAVEGACAO.find((i) => i.rota === rota)?.papeis ?? []
}

function ConfiguracaoEmFalta() {
  return (
    <EcraMensagem
      titulo="Configuração em falta"
      texto={
        <>
          Defina <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> no ficheiro{' '}
          <code>.env.local</code> (desenvolvimento) ou nas variáveis de ambiente do Netlify, e reinicie a
          aplicação.
        </>
      }
    />
  )
}

export default function App() {
  if (!supabaseConfigurado) return <ConfiguracaoEmFalta />

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/entrar" element={<SoSemSessao><Entrar /></SoSemSessao>} />
            <Route path="/registar" element={<SoSemSessao><Registar /></SoSemSessao>} />
            <Route
              path="/recuperar-palavra-passe"
              element={<SoSemSessao><RecuperarPalavraPasse /></SoSemSessao>}
            />
            <Route path="/nova-palavra-passe" element={<NovaPalavraPasse />} />

            <Route element={<RotaProtegida><LayoutAutenticado /></RotaProtegida>}>
              <Route index element={<Inicio />} />
              <Route path="perfil" element={<Perfil />} />
              <Route path="minhas" element={<MinhasFerramentas />} />
              <Route path="ler" element={<Ler />} />
              <Route path="reservas" element={<Reservas />} />
              <Route path="notificacoes" element={<Notificacoes />} />
              <Route
                path="auditoria"
                element={<ExigirPapel papeis={GESTAO}><Auditoria /></ExigirPapel>}
              />
              <Route
                path="vencimentos"
                element={<ExigirPapel papeis={GESTAO}><Vencimentos /></ExigirPapel>}
              />
              <Route
                path="etiquetas"
                element={<ExigirPapel papeis={GESTAO}><Etiquetas /></ExigirPapel>}
              />
              <Route path="ferramentas" element={<ListaFerramentas />} />
              <Route path="ferramentas/:id" element={<FichaFerramenta />} />
              <Route
                path="ferramentas/nova"
                element={<ExigirPapel papeis={GESTAO}><NovaFerramenta /></ExigirPapel>}
              />
              <Route
                path="ferramentas/:id/editar"
                element={<ExigirPapel papeis={GESTAO}><EditarFerramenta /></ExigirPapel>}
              />
              <Route
                path="ferramentas/categorias"
                element={<ExigirPapel papeis={GESTAO}><Categorias /></ExigirPapel>}
              />
              <Route
                path="utilizadores"
                element={
                  <ExigirPapel papeis={papeisDe('/utilizadores')}>
                    <Utilizadores />
                  </ExigirPapel>
                }
              />
              {provisorias.map((p) => (
                <Route
                  key={p.rota}
                  path={p.rota}
                  element={
                    <ExigirPapel papeis={papeisDe(p.rota)}>
                      <EmConstrucao titulo={p.titulo} descricao={p.descricao} />
                    </ExigirPapel>
                  }
                />
              ))}
              <Route path="*" element={<NaoEncontrado />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}
