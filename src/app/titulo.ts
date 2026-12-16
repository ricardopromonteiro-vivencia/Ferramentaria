import { NAVEGACAO } from './navegacao'

export const NOME_APP = 'Ferramentaria Cimertex'

const EXTRA: Array<[RegExp, string]> = [
  [/^\/ferramentas\/nova$/, 'Nova ferramenta'],
  [/^\/ferramentas\/categorias$/, 'Categorias'],
  [/^\/ferramentas\/[^/]+\/editar$/, 'Editar ferramenta'],
  [/^\/ferramentas\/[^/]+$/, 'Ficha da ferramenta'],
]

/** Título do separador do navegador para cada ecrã, por exemplo "Auditoria | Ferramentaria Cimertex". */
export function tituloDaRota(pathname: string): string {
  const extra = EXTRA.find(([re]) => re.test(pathname))
  const rotulo =
    extra?.[1] ??
    NAVEGACAO.find((i) => (i.rota === '/' ? pathname === '/' : pathname === i.rota || pathname.startsWith(`${i.rota}/`)))?.rotulo
  return rotulo ? `${rotulo} | ${NOME_APP}` : NOME_APP
}
