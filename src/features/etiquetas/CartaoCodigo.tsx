import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Aviso, Button, Card, CardBody, CardHeader, classesBotao } from '../../components/ui'
import { gravarTagNfc, mensagemErroNfc, suporteNfc } from '../../lib/nfc'
import type { Ferramenta } from '../ferramentas/modelo'
import { codigoEtiqueta, origemApp, urlLigacao } from '../leitura/codigos'

type CartaoCodigoProps = {
  ferramenta: Ferramenta
  aoMensagem: (mensagem: { tipo: 'sucesso' | 'erro'; texto: string }) => void
}

/** Código da ferramenta, impressão de etiqueta e gravação de tag NFC (administrador e responsável). */
export function CartaoCodigo({ ferramenta: f, aoMensagem }: CartaoCodigoProps) {
  const codigo = codigoEtiqueta(f)
  const url = urlLigacao(codigo, origemApp())
  const nfc = suporteNfc()
  const cancelar = useRef<AbortController | null>(null)
  const [aGravar, setAGravar] = useState(false)

  useEffect(() => () => cancelar.current?.abort(), [])

  async function gravar() {
    const controlador = new AbortController()
    cancelar.current = controlador
    setAGravar(true)
    try {
      await gravarTagNfc(url, controlador.signal)
      aoMensagem({ tipo: 'sucesso', texto: 'Tag NFC gravada. Ao aproximar o telemóvel, abre esta ferramenta.' })
    } catch (e) {
      const texto = mensagemErroNfc(e)
      if (texto) aoMensagem({ tipo: 'erro', texto })
    } finally {
      setAGravar(false)
    }
  }

  return (
    <Card>
      <CardHeader titulo="Código e etiqueta" />
      <CardBody className="flex flex-col gap-4">
        <div>
          <div className="rotulo text-[11px] text-texto-suave">Código na etiqueta e na tag</div>
          <div className="font-mono text-sm break-all">{codigo}</div>
          {!f.id_rastreamento && (
            <p className="mt-1 text-xs text-texto-suave">Sem ID de rastreamento: usa-se o código interno.</p>
          )}
        </div>

        {aGravar && <Aviso tipo="info">Aproxime uma tag NFC da parte de trás do telemóvel.</Aviso>}

        <div className="flex flex-wrap gap-2">
          <Link to={`/etiquetas?ferramenta=${f.id}`} className={classesBotao('secundario')}>
            Imprimir etiqueta
          </Link>
          {nfc &&
            (aGravar ? (
              <Button variante="secundario" onClick={() => cancelar.current?.abort()}>
                Cancelar
              </Button>
            ) : (
              <Button variante="secundario" onClick={() => void gravar()}>
                Gravar tag NFC
              </Button>
            ))}
        </div>
        {!nfc && (
          <p className="text-xs text-texto-suave">
            Gravar tags NFC só é possível no Chrome para Android.
          </p>
        )}
      </CardBody>
    </Card>
  )
}
