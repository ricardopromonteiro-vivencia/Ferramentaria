import { useMemo, useState, type FormEvent } from 'react'
import { Button, Input, StatusBadge } from '../../components/ui'
import { FILTRO_FERRAMENTAS_INICIAL, filtrarFerramentas } from '../ferramentas/filtro'
import { etiquetaEstado, type Ferramenta } from '../ferramentas/modelo'
import { resolverFerramenta } from './codigos'

type PesquisaManualProps = {
  ferramentas: Ferramenta[]
  /** Chamado com o código da ferramenta escolhida ou com o texto escrito. */
  aoEscolher: (codigo: string) => void
}

const MAXIMO_RESULTADOS = 8

/** Pesquisa por código, ID de rastreamento, nome, local ou pessoa em posse. */
export function PesquisaManual({ ferramentas, aoEscolher }: PesquisaManualProps) {
  const [texto, setTexto] = useState('')

  const resultados = useMemo(() => {
    if (!texto.trim()) return []
    return filtrarFerramentas(ferramentas, { ...FILTRO_FERRAMENTAS_INICIAL, pesquisa: texto }).slice(0, MAXIMO_RESULTADOS)
  }, [ferramentas, texto])

  function submeter(e: FormEvent) {
    e.preventDefault()
    const valor = texto.trim()
    if (!valor) return
    // Código exato (ID ou código interno) abre logo; senão, escolhe-se na lista
    const exata = resolverFerramenta(ferramentas, valor)
    if (exata) aoEscolher(exata.codigo_interno)
    else if (resultados.length === 1) aoEscolher(resultados[0].codigo_interno)
    else aoEscolher(valor)
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submeter} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Input
            rotulo="Código, ID ou nome"
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Por exemplo, FER-0001 ou berbequim"
            autoComplete="off"
          />
        </div>
        <Button type="submit" disabled={!texto.trim()}>
          Procurar
        </Button>
      </form>

      {texto.trim() && resultados.length === 0 && (
        <p className="text-sm text-texto-suave">Nenhuma ferramenta corresponde a "{texto.trim()}".</p>
      )}

      {resultados.length > 0 && (
        <ul className="divide-y divide-linha rounded-base border border-linha">
          {resultados.map((f) => {
            const e = etiquetaEstado(f)
            return (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => aoEscolher(f.codigo_interno)}
                  className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-fundo"
                >
                  <span>
                    <span className="block font-semibold text-marinho">{f.nome}</span>
                    <span className="font-mono text-xs text-texto-suave">{f.codigo_interno}</span>
                  </span>
                  <StatusBadge estado={e.estado} texto={e.texto} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
