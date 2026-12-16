import { useCallback, useEffect, useRef, useState } from 'react'
import { Aviso, Button } from '../../components/ui'
import { cameraDisponivel, mensagemErroCamara } from './camera'

type Controlo = { stop: () => void }

type LeitorCameraProps = {
  /** Chamado uma vez com o texto lido; a câmara pára logo a seguir. */
  aoLer: (texto: string) => void
}

/**
 * Lê códigos QR e de barras com a câmara traseira. A câmara só arranca depois de o utilizador
 * tocar no botão (o browser pede a permissão nesse momento) e pára ao sair do ecrã.
 */
export function LeitorCamera({ aoLer }: LeitorCameraProps) {
  const video = useRef<HTMLVideoElement>(null)
  const controlo = useRef<Controlo | null>(null)
  const sessao = useRef(0)
  const [estado, setEstado] = useState<'parada' | 'a-iniciar' | 'ativa'>('parada')
  const [erro, setErro] = useState<string>()
  const { disponivel, motivo } = cameraDisponivel()

  const parar = useCallback(() => {
    sessao.current++
    controlo.current?.stop()
    controlo.current = null
    setEstado('parada')
  }, [])

  // Liberta a câmara ao sair do ecrã
  useEffect(
    () => () => {
      sessao.current++
      controlo.current?.stop()
      controlo.current = null
    },
    [],
  )

  async function iniciar() {
    const minhaSessao = ++sessao.current
    setErro(undefined)
    setEstado('a-iniciar')
    try {
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
        import('@zxing/browser'),
        import('@zxing/library'),
      ])
      const dicas = new Map<number, unknown>()
      dicas.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.QR_CODE,
        BarcodeFormat.CODE_128,
        BarcodeFormat.CODE_39,
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.ITF,
        BarcodeFormat.DATA_MATRIX,
      ])
      dicas.set(DecodeHintType.TRY_HARDER, true)
      const leitor = new BrowserMultiFormatReader(dicas, { delayBetweenScanAttempts: 150 })

      let concluido = false
      const ctrl = await leitor.decodeFromConstraints(
        {
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        },
        video.current!,
        (resultado) => {
          if (!resultado || concluido || sessao.current !== minhaSessao) return
          concluido = true
          navigator.vibrate?.(80)
          ctrl.stop()
          controlo.current = null
          setEstado('parada')
          aoLer(resultado.getText())
        },
      )

      // O utilizador saiu ou cancelou enquanto a câmara arrancava
      if (sessao.current !== minhaSessao) {
        ctrl.stop()
        return
      }
      controlo.current = ctrl
      setEstado('ativa')
    } catch (e) {
      if (sessao.current === minhaSessao) {
        setErro(mensagemErroCamara(e))
        setEstado('parada')
      }
    }
  }

  if (!disponivel) return <Aviso tipo="info">{motivo} Use a pesquisa manual.</Aviso>

  return (
    <div className="flex flex-col gap-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <div
        className={
          estado === 'parada'
            ? 'hidden'
            : 'relative aspect-[4/3] w-full max-w-xl overflow-hidden rounded-base bg-painel'
        }
      >
        <video ref={video} muted playsInline autoPlay className="h-full w-full object-cover" />
        {estado === 'ativa' && (
          <div aria-hidden className="pointer-events-none absolute inset-[18%] border-2 border-white/80" />
        )}
        {estado === 'a-iniciar' && (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-white">A iniciar a câmara...</p>
        )}
      </div>

      {estado === 'ativa' && (
        <p className="text-sm text-texto-suave">Aponte a câmara ao código QR ou de barras da ferramenta.</p>
      )}

      <div>
        {estado === 'parada' ? (
          <Button variante="destaque" tamanho="lg" onClick={() => void iniciar()}>
            Iniciar câmara
          </Button>
        ) : (
          <Button variante="secundario" onClick={parar}>
            Parar câmara
          </Button>
        )}
      </div>
    </div>
  )
}
