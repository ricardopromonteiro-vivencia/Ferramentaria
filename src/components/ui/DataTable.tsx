import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export type Coluna<T> = {
  chave: string
  titulo: string
  render: (linha: T) => ReactNode
  /** Esconde a coluna na vista de cartões (telemóvel). */
  ocultarEmCartao?: boolean
  className?: string
}

type DataTableProps<T> = {
  colunas: Coluna<T>[]
  linhas: T[]
  chaveLinha: (linha: T) => string
  /** Título de cada cartão no telemóvel. */
  tituloCartao?: (linha: T) => ReactNode
  aoClicar?: (linha: T) => void
  vazio?: ReactNode
  aCarregar?: boolean
}

/**
 * Tabela em ecrãs médios e grandes, lista de cartões no telemóvel.
 */
export function DataTable<T>({
  colunas,
  linhas,
  chaveLinha,
  tituloCartao,
  aoClicar,
  vazio = 'Sem registos.',
  aCarregar = false,
}: DataTableProps<T>) {
  if (aCarregar) {
    return <p className="px-4 py-8 text-center text-sm text-texto-suave">A carregar...</p>
  }
  if (linhas.length === 0) {
    return <p className="px-4 py-8 text-center text-sm text-texto-suave">{vazio}</p>
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-linha bg-fundo">
              {colunas.map((c) => (
                <th
                  key={c.chave}
                  scope="col"
                  className={cn('rotulo px-4 py-2.5 text-left text-xs text-texto-suave', c.className)}
                >
                  {c.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr
                key={chaveLinha(l)}
                onClick={aoClicar ? () => aoClicar(l) : undefined}
                className={cn(
                  'border-b border-linha last:border-b-0',
                  aoClicar && 'cursor-pointer hover:bg-fundo',
                )}
              >
                {colunas.map((c) => (
                  <td key={c.chave} className={cn('px-4 py-3 align-middle', c.className)}>
                    {c.render(l)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-linha md:hidden">
        {linhas.map((l) => {
          const conteudo = (
            <>
              {tituloCartao && <div className="mb-2 font-semibold text-marinho">{tituloCartao(l)}</div>}
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                {colunas
                  .filter((c) => !c.ocultarEmCartao)
                  .map((c) => (
                    <div key={c.chave} className="contents">
                      <dt className="rotulo text-[11px] text-texto-suave">{c.titulo}</dt>
                      <dd className="min-w-0 break-words">{c.render(l)}</dd>
                    </div>
                  ))}
              </dl>
            </>
          )
          return (
            <li key={chaveLinha(l)}>
              {aoClicar ? (
                <button
                  type="button"
                  onClick={() => aoClicar(l)}
                  className="block w-full px-4 py-3 text-left hover:bg-fundo"
                >
                  {conteudo}
                </button>
              ) : (
                <div className="px-4 py-3">{conteudo}</div>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
