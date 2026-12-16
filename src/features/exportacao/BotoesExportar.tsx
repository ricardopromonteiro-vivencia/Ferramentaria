import { useState } from 'react'
import { Aviso, Button } from '../../components/ui'
import { descarregar, exportarTabela } from './exportar'
import type { FormatoExportacao, Tabela } from './tabela'

const FORMATOS: Array<{ formato: FormatoExportacao; rotulo: string }> = [
  { formato: 'xlsx', rotulo: 'Excel' },
  { formato: 'csv', rotulo: 'CSV' },
  { formato: 'pdf', rotulo: 'PDF' },
]

type Props = {
  /** Constrói os dados no momento do clique (pode ir buscá-los ao servidor). */
  obter: () => Tabela | Promise<Tabela>
  desativado?: boolean
}

/** Botões Excel, CSV e PDF. Mostra o erro por baixo e bloqueia os botões durante a geração. */
export function BotoesExportar({ obter, desativado }: Props) {
  const [aGerar, setAGerar] = useState<FormatoExportacao | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function gerar(formato: FormatoExportacao) {
    setAGerar(formato)
    setErro(null)
    try {
      await exportarTabela(await obter(), formato)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gerar o ficheiro.')
    } finally {
      setAGerar(null)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Exportar">
        <span className="rotulo text-xs text-texto-suave">Exportar</span>
        {FORMATOS.map((f) => (
          <Button
            key={f.formato}
            variante="secundario"
            onClick={() => void gerar(f.formato)}
            disabled={desativado || aGerar !== null}
            aCarregar={aGerar === f.formato}
          >
            {f.rotulo}
          </Button>
        ))}
      </div>
      {erro && (
        <div className="mt-2">
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}
    </div>
  )
}

/** Botão único para um documento PDF montado à medida (ficha da ferramenta, relatório do dashboard). */
export function BotaoPdf({ rotulo, gerar, desativado }: { rotulo: string; gerar: () => Promise<{ blob: Blob; nome: string }>; desativado?: boolean }) {
  const [aGerar, setAGerar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  async function clicar() {
    setAGerar(true)
    setErro(null)
    try {
      const { blob, nome } = await gerar()
      descarregar(blob, nome)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.')
    } finally {
      setAGerar(false)
    }
  }
  return (
    <div>
      <Button variante="secundario" onClick={() => void clicar()} disabled={desativado} aCarregar={aGerar}>
        {rotulo}
      </Button>
      {erro && (
        <div className="mt-2">
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}
    </div>
  )
}
