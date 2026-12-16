import type { ReactNode } from 'react'
import { Logo } from '../components/ui'

type AuthLayoutProps = {
  titulo: string
  descricao?: ReactNode
  children: ReactNode
  rodape?: ReactNode
}

/** Moldura dos ecrãs de entrada, registo e recuperação. */
export function AuthLayout({ titulo, descricao, children, rodape }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-marinho lg:flex-row">
      <div className="hidden flex-1 flex-col justify-between bg-painel p-12 text-white lg:flex">
        <Logo claro className="h-6 self-start" />
        <div>
          <h1 className="titulo-traco text-5xl leading-tight text-white uppercase">
            Gestão da
            <br />
            ferramentaria
          </h1>
          <p className="mt-6 max-w-md text-white/70">
            Saiba em cada momento onde está cada ferramenta, quem a tem e quando vence a próxima inspeção.
          </p>
        </div>
        <p className="rotulo text-xs text-white/70">Cimertex</p>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo claro className="h-5" />
          </div>
          <div className="rounded-base bg-superficie p-6 shadow-lg sm:p-8">
            <h2 className="titulo-traco text-2xl uppercase">{titulo}</h2>
            {descricao && <p className="mt-3 text-sm text-texto-suave">{descricao}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {rodape && <div className="mt-6 text-center text-sm text-white/80">{rodape}</div>}
        </div>
      </div>
    </div>
  )
}

/** Mensagem de ecrã inteiro (carregamento, conta desativada, erro). */
export function EcraMensagem({
  titulo,
  texto,
  acoes,
}: {
  titulo: string
  texto?: ReactNode
  acoes?: ReactNode
}) {
  return (
    <AuthLayout titulo={titulo} descricao={texto}>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </AuthLayout>
  )
}
