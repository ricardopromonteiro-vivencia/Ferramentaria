import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo } from '../components/ui'
import { cn } from '../lib/cn'
import { AvisoSemLigacao } from './AvisoSemLigacao'
import { tituloDaRota } from './titulo'
import { navegacaoPara, ROTULOS_PAPEL, type Papel } from './navegacao'

type AppLayoutProps = {
  papel: Papel
  nome: string
  aoSair?: () => void
  /** Número de notificações por ler. */
  naoLidas?: number
}

function classeLigacaoLateral({ isActive }: { isActive: boolean }) {
  return cn(
    'rotulo block border-l-[3px] px-5 py-2.5 text-[13px] transition-colors',
    isActive
      ? 'border-destaque bg-white/10 text-white'
      : 'border-transparent text-white/70 hover:bg-white/5 hover:text-white',
  )
}

function Contador({ n }: { n: number }) {
  if (n <= 0) return null
  return (
    <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-base bg-destaque px-1.5 text-[11px] text-white">
      {n > 99 ? '99+' : n}
    </span>
  )
}

export function AppLayout({ papel, nome, aoSair, naoLidas = 0 }: AppLayoutProps) {
  const itens = navegacaoPara(papel)
  const principais = itens.filter((i) => i.principalMovel)
  const [menuAberto, setMenuAberto] = useState(false)
  const fecharMenu = () => setMenuAberto(false)
  const { pathname } = useLocation()
  const principal = useRef<HTMLElement>(null)
  const anterior = useRef(pathname)
  // A cada mudança de ecrã: título do separador atualizado e foco no conteúdo (leitores de ecrã anunciam a mudança)
  useEffect(() => {
    document.title = tituloDaRota(pathname)
    // Só foca quando o ecrã muda de facto (o React em desenvolvimento corre os efeitos duas vezes)
    if (anterior.current !== pathname) {
      anterior.current = pathname
      principal.current?.focus({ preventScroll: true })
    }
  }, [pathname])

  return (
    <div className="flex min-h-screen">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:px-4 focus:py-2 focus:text-marinho"
      >
        Saltar para o conteúdo
      </a>
      {/* Barra lateral: computador e tablet em horizontal */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-marinho lg:flex">
        <div className="flex h-16 items-center bg-white px-5">
          <Logo className="h-4" />
        </div>
        <div className="rotulo px-5 pt-5 pb-2 text-[11px] text-white/50">Ferramentaria</div>
        <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto">
          {itens.map((i) => (
            <NavLink key={i.rota} to={i.rota} end={i.rota === '/'} className={classeLigacaoLateral}>
              {i.rotulo}
              {i.rota === '/notificacoes' && <Contador n={naoLidas} />}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 px-5 py-4 text-white">
          <div className="truncate text-sm font-semibold">{nome}</div>
          <div className="rotulo text-[11px] text-white/60">{ROTULOS_PAPEL[papel]}</div>
          {aoSair && (
            <button
              type="button"
              onClick={aoSair}
              className="rotulo mt-3 text-xs text-white/70 underline-offset-4 hover:text-white hover:underline"
            >
              Terminar sessão
            </button>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Cabeçalho: telemóvel e tablet */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-linha bg-white px-4 lg:hidden">
          <Logo className="h-3.5" />
          <span className="rotulo text-[11px] text-texto-suave">Ferramentaria</span>
        </header>

        <AvisoSemLigacao />
        <main
          id="conteudo"
          ref={principal}
          tabIndex={-1}
          className="flex-1 outline-none px-4 pt-6 pb-24 sm:px-6 lg:px-10 lg:pt-10 lg:pb-10">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Menu inferior: telemóvel e tablet */}
      <nav
        aria-label="Navegação rápida"
        className="fixed inset-x-0 bottom-0 z-30 grid border-t border-white/10 bg-marinho pb-[env(safe-area-inset-bottom)] lg:hidden"
        style={{ gridTemplateColumns: `repeat(${principais.length + 1}, minmax(0, 1fr))` }}
      >
        {principais.map((i) => (
          <NavLink
            key={i.rota}
            to={i.rota}
            end={i.rota === '/'}
            onClick={fecharMenu}
            className={({ isActive }) =>
              cn(
                'rotulo flex h-14 items-center justify-center border-t-[3px] text-[12px]',
                isActive ? 'border-destaque text-white' : 'border-transparent text-white/65',
              )
            }
          >
            {i.rotuloCurto ?? i.rotulo}
          </NavLink>
        ))}
        <button
          type="button"
          aria-expanded={menuAberto}
          aria-controls="menu-mais"
          onClick={() => setMenuAberto((v) => !v)}
          className={cn(
            'rotulo flex h-14 items-center justify-center border-t-[3px] text-[12px]',
            menuAberto ? 'border-destaque text-white' : 'border-transparent text-white/65',
          )}
        >
          Mais
          <Contador n={naoLidas} />
        </button>
      </nav>

      {menuAberto && (
        <div className="fixed inset-0 z-20 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            aria-label="Fechar menu"
            className="absolute inset-0 bg-painel/60"
            onClick={fecharMenu}
          />
          <div
            id="menu-mais"
            className="absolute inset-x-0 bottom-14 max-h-[70vh] overflow-y-auto bg-marinho pb-[env(safe-area-inset-bottom)]"
          >
            <div className="border-b border-white/10 px-5 py-4 text-white">
              <div className="text-sm font-semibold">{nome}</div>
              <div className="rotulo text-[11px] text-white/60">{ROTULOS_PAPEL[papel]}</div>
            </div>
            <nav aria-label="Todas as áreas">
              {itens.map((i) => (
                <NavLink
                  key={i.rota}
                  to={i.rota}
                  end={i.rota === '/'}
                  onClick={fecharMenu}
                  className={classeLigacaoLateral}
                >
                  {i.rotulo}
                  {i.rota === '/notificacoes' && <Contador n={naoLidas} />}
                </NavLink>
              ))}
            </nav>
            {aoSair && (
              <button
                type="button"
                onClick={aoSair}
                className="rotulo block w-full border-t border-white/10 px-5 py-4 text-left text-[13px] text-white/80"
              >
                Terminar sessão
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
