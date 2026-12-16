import { useState } from 'react'
import { StatusBadge, type Estado } from '../../components/ui'
import type { AcaoAuditoria } from '../../lib/database.types'
import {
  dataHoraAuditoria,
  descreverEntrada,
  linhasDetalhe,
  ROTULOS_ACAO,
  ROTULOS_ENTIDADE,
  type EntradaAuditoria,
  type Resolvedores,
} from './modelo'

const ESTADO_ACAO: Record<AcaoAuditoria, Estado> = {
  inserir: 'disponivel',
  alterar: 'em_uso',
  remover: 'indisponivel',
}

/** Uma entrada da auditoria: quem fez o quê e quando, com o antes e depois ao expandir. */
export function ItemAuditoria({ entrada, resolvedores }: { entrada: EntradaAuditoria; resolvedores: Resolvedores }) {
  const [aberto, setAberto] = useState(false)
  const linhas = linhasDetalhe(entrada, resolvedores)
  const mostrarAntes = entrada.acao !== 'inserir'
  const mostrarDepois = entrada.acao !== 'remover'
  const idDetalhe = `auditoria-${entrada.id}`

  return (
    <li className="px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <time dateTime={entrada.criado_em} className="font-mono text-xs text-texto-suave">
          {dataHoraAuditoria(entrada.criado_em)}
        </time>
        <StatusBadge estado={ESTADO_ACAO[entrada.acao]} texto={ROTULOS_ACAO[entrada.acao]} />
        <span className="rotulo text-[11px] text-texto-suave">{ROTULOS_ENTIDADE[entrada.tabela] ?? entrada.tabela}</span>
      </div>
      <p className="mt-1 text-sm">{descreverEntrada(entrada, resolvedores)}</p>
      {entrada.autor_email && <p className="text-xs text-texto-suave">{entrada.autor_email}</p>}

      {linhas.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={aberto}
            aria-controls={idDetalhe}
            onClick={() => setAberto((v) => !v)}
            className="rotulo mt-2 text-xs text-destaque hover:underline"
          >
            {aberto ? 'Ocultar detalhes' : 'Ver detalhes'}
          </button>
          {aberto && (
            <div id={idDetalhe} className="mt-2 overflow-x-auto rounded-base border border-linha">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-linha bg-fundo text-left">
                    <th scope="col" className="rotulo px-3 py-2 text-xs text-texto-suave">
                      Campo
                    </th>
                    {mostrarAntes && (
                      <th scope="col" className="rotulo px-3 py-2 text-xs text-texto-suave">
                        Antes
                      </th>
                    )}
                    {mostrarDepois && (
                      <th scope="col" className="rotulo px-3 py-2 text-xs text-texto-suave">
                        {entrada.acao === 'inserir' ? 'Valor' : 'Depois'}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.campo} className="border-b border-linha last:border-b-0">
                      <th scope="row" className="px-3 py-2 text-left font-semibold text-marinho">
                        {l.campo}
                      </th>
                      {mostrarAntes && <td className="px-3 py-2 break-words text-indisponivel">{l.antes}</td>}
                      {mostrarDepois && <td className="px-3 py-2 break-words text-disponivel">{l.depois}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </li>
  )
}
