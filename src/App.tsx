import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from './app/AppLayout'
import { EmConstrucao } from './pages/EmConstrucao'
import { Inicio } from './pages/Inicio'
import { NaoEncontrado } from './pages/NaoEncontrado'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 },
  },
})

// As páginas provisórias são substituídas nas tasks seguintes.
const provisorias: Array<{ rota: string; titulo: string; descricao: string }> = [
  { rota: 'ferramentas', titulo: 'Ferramentas', descricao: 'Lista de ferramentas, estado e localização.' },
  { rota: 'ler', titulo: 'Ler código', descricao: 'Leitura de QR, código de barras ou tag NFC.' },
  { rota: 'minhas', titulo: 'As minhas ferramentas', descricao: 'Ferramentas que tem em sua posse.' },
  { rota: 'reservas', titulo: 'Reservas', descricao: 'Reservas informativas de ferramentas.' },
  { rota: 'painel', titulo: 'Dashboard', descricao: 'Análise de utilização das ferramentas.' },
  { rota: 'vencimentos', titulo: 'A vencer e vencidos', descricao: 'Inspeções, licenças e manutenções.' },
  { rota: 'auditoria', titulo: 'Auditoria', descricao: 'Registo de alterações: quem alterou o quê.' },
  { rota: 'utilizadores', titulo: 'Utilizadores', descricao: 'Gestão de contas e papéis.' },
  { rota: 'perfil', titulo: 'O meu perfil', descricao: 'Dados da conta e notificações.' },
]

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout papel="administrador" nome="Pré-visualização" />}>
            <Route index element={<Inicio />} />
            {provisorias.map((p) => (
              <Route
                key={p.rota}
                path={p.rota}
                element={<EmConstrucao titulo={p.titulo} descricao={p.descricao} />}
              />
            ))}
            <Route path="*" element={<NaoEncontrado />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
