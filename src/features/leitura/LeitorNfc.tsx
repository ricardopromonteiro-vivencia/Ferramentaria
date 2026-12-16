import { useEffect, useRef, useState } from 'react'
import { Aviso, Button } from '../../components/ui'
import { lerTagNfc, mensagemErroNfc, suporteNfc } from '../../lib/nfc'

type LeitorNfcProps = {
  /** Valores a tentar, por ordem (conteúdo da tag e número de série). */
  aoLer: (candidatos: string[]) => void
}

export function LeitorNfc({ aoLer }: LeitorNfcProps) {
  const cancelar = useRef<AbortController | null>(null)
  const [aLer, setALer] = useState(false)
  const [erro, setErro] = useState<string>()

  useEffect(() => () => cancelar.current?.abort(), [])

  if (!suporteNfc()) {
    return (
      <Aviso tipo="info">
        Este dispositivo ou browser não consegue ler tags NFC. A leitura NFC funciona no Chrome para Android. Use a
        câmara ou a pesquisa manual.
      </Aviso>
    )
  }

  async function iniciar() {
    const controlador = new AbortController()
    cancelar.current = controlador
    setErro(undefined)
    setALer(true)
    try {
      const candidatos = await lerTagNfc(controlador.signal)
      navigator.vibrate?.(80)
      aoLer(candidatos)
    } catch (e) {
      setErro(mensagemErroNfc(e) ?? undefined)
    } finally {
      if (cancelar.current === controlador) cancelar.current = null
      setALer(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aLer && <Aviso tipo="info">Aproxime a tag NFC da parte de trás do telemóvel.</Aviso>}
      <div>
        {aLer ? (
          <Button variante="secundario" onClick={() => cancelar.current?.abort()}>
            Cancelar
          </Button>
        ) : (
          <Button variante="destaque" tamanho="lg" onClick={() => void iniciar()}>
            Ler tag NFC
          </Button>
        )}
      </div>
    </div>
  )
}
