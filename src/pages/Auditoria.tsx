import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Aviso, Button, Card, CardHeader, Input, PageHeader, Select } from '../components/ui'
import { BotoesExportar } from '../features/exportacao/BotoesExportar'
import { tabelaAuditoria } from '../features/exportacao/dados'
import { descreverFiltroAuditoria } from '../features/exportacao/documentos'
import { obterAuditoria } from '../features/exportacao/obter'
import { useAuditoria } from '../features/auditoria/api'
import { ItemAuditoria } from '../features/auditoria/ItemAuditoria'
import {
  FILTRO_AUDITORIA_INICIAL,
  haFiltros,
  ROTULOS_ACAO,
  ROTULOS_ENTIDADE,
  totalPaginas,
  type FiltroAuditoria,
  type Resolvedores,
} from '../features/auditoria/modelo'
import { useCategorias, useFerramentas } from '../features/ferramentas/api'
import { useUtilizadores } from '../features/utilizadores/api'

export function Auditoria() {
  const [params] = useSearchParams()
  const [filtro, setFiltro] = useState<FiltroAuditoria>(() => ({
    ...FILTRO_AUDITORIA_INICIAL,
    ferramenta: params.get('ferramenta') ?? '',
  }))
  const [pagina, setPagina] = useState(0)
  const { data, isPending, isFetching, error } = useAuditoria(filtro, pagina)
  const { data: ferramentas = [] } = useFerramentas()
  const { data: utilizadores = [] } = useUtilizadores()
  const { data: categorias = [] } = useCategorias()

  const resolvedores = useMemo<Resolvedores>(() => {
    const u = new Map(utilizadores.map((p) => [p.id, p.nome]))
    const f = new Map(ferramentas.map((x) => [x.id, x.nome]))
    const c = new Map(categorias.map((x) => [x.id, x.nome]))
    return { utilizador: (id) => u.get(id), ferramenta: (id) => f.get(id), categoria: (id) => c.get(id) }
  }, [utilizadores, ferramentas, categorias])

  const alterar = (parcial: Partial<FiltroAuditoria>) => {
    setFiltro((f) => ({ ...f, ...parcial }))
    setPagina(0)
  }

  const entradas = data ?? []
  const total = entradas[0]?.total ?? 0
  const paginas = totalPaginas(total)

  return (
    <>
      <PageHeader
        titulo="Auditoria"
        descricao="Registo de alterações: quem alterou o quê e quando. Não pode ser editado nem apagado."
      />

      <Card>
        <CardHeader
          titulo="Alterações"
          descricao={isPending ? 'A carregar...' : `${total} ${total === 1 ? 'registo' : 'registos'}`}
          acoes={
            <div className="flex flex-wrap items-start gap-3">
              {haFiltros(filtro) && (
                <Button
                  variante="secundario"
                  onClick={() => {
                    setFiltro(FILTRO_AUDITORIA_INICIAL)
                    setPagina(0)
                  }}
                >
                  Limpar filtros
                </Button>
              )}
              <BotoesExportar
                desativado={total === 0}
                obter={async () =>
                  tabelaAuditoria(
                    await obterAuditoria(filtro),
                    resolvedores,
                    descreverFiltroAuditoria(filtro, {
                      autor: utilizadores.find((u) => u.id === filtro.autor)?.nome,
                      ferramenta: ferramentas.find((x) => x.id === filtro.ferramenta)?.nome,
                    }),
                  )
                }
              />
            </div>
          }
        />
        <div className="grid gap-3 border-b border-linha px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-3">
          <Input rotulo="Desde" type="date" value={filtro.desde} max={filtro.ate || undefined} onChange={(e) => alterar({ desde: e.target.value })} />
          <Input rotulo="Até" type="date" value={filtro.ate} min={filtro.desde || undefined} onChange={(e) => alterar({ ate: e.target.value })} />
          <Select rotulo="Entidade" value={filtro.tabela} onChange={(e) => alterar({ tabela: e.target.value })}>
            <option value="">Todas</option>
            {Object.entries(ROTULOS_ENTIDADE).map(([valor, rotulo]) => (
              <option key={valor} value={valor}>
                {rotulo}
              </option>
            ))}
          </Select>
          <Select rotulo="Ação" value={filtro.acao} onChange={(e) => alterar({ acao: e.target.value })}>
            <option value="">Todas</option>
            {Object.entries(ROTULOS_ACAO).map(([valor, rotulo]) => (
              <option key={valor} value={valor}>
                {rotulo}
              </option>
            ))}
          </Select>
          <Select rotulo="Utilizador" value={filtro.autor} onChange={(e) => alterar({ autor: e.target.value })}>
            <option value="">Todos</option>
            {utilizadores.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
              </option>
            ))}
          </Select>
          <Select rotulo="Ferramenta" value={filtro.ferramenta} onChange={(e) => alterar({ ferramenta: e.target.value })}>
            <option value="">Todas</option>
            {ferramentas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome} ({f.codigo_interno})
              </option>
            ))}
          </Select>
        </div>

        {error ? (
          <div className="p-4">
            <Aviso tipo="erro">{error.message}</Aviso>
          </div>
        ) : isPending ? (
          <p className="px-4 py-8 text-center text-sm text-texto-suave">A carregar...</p>
        ) : entradas.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-texto-suave">
            {pagina > 0 ? (
              <>
                <p>Não há registos nesta página.</p>
                <Button variante="secundario" className="mt-3" onClick={() => setPagina(0)}>
                  Voltar à primeira página
                </Button>
              </>
            ) : haFiltros(filtro) ? (
              'Nenhum registo corresponde aos filtros.'
            ) : (
              'Ainda não há registos.'
            )}
          </div>
        ) : (
          <ul className={`divide-y divide-linha ${isFetching ? 'opacity-60' : ''}`} aria-busy={isFetching}>
            {entradas.map((e) => (
              <ItemAuditoria key={e.id} entrada={e} resolvedores={resolvedores} />
            ))}
          </ul>
        )}

        {total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linha px-4 py-3 sm:px-5">
            <Button tamanho="sm" variante="secundario" disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>
              Anterior
            </Button>
            <span className="text-sm text-texto-suave">
              Página {pagina + 1} de {paginas}
            </span>
            <Button tamanho="sm" variante="secundario" disabled={pagina + 1 >= paginas} onClick={() => setPagina((p) => p + 1)}>
              Seguinte
            </Button>
          </div>
        )}
      </Card>
    </>
  )
}
