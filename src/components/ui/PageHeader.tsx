import type { ReactNode } from 'react'

type PageHeaderProps = {
  titulo: string
  descricao?: ReactNode
  acoes?: ReactNode
}

export function PageHeader({ titulo, descricao, acoes }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="titulo-traco text-2xl uppercase sm:text-3xl">{titulo}</h1>
        {descricao && <p className="mt-3 max-w-2xl text-sm text-texto-suave">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  )
}
