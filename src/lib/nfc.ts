/**
 * Leitura e escrita de tags NFC com a Web NFC API.
 * Só funciona em Chrome para Android, com HTTPS. No iPhone e nos computadores não existe.
 */

type RegistoNdef = { recordType: string; data?: DataView; encoding?: string }
type EventoLeitura = { message: { records: ReadonlyArray<RegistoNdef> }; serialNumber: string }

interface LeitorNdef {
  scan(opcoes?: { signal?: AbortSignal }): Promise<void>
  write(mensagem: { records: Array<{ recordType: string; data: string }> }, opcoes?: { signal?: AbortSignal }): Promise<void>
  onreading: ((evento: EventoLeitura) => void) | null
  onreadingerror: (() => void) | null
}

type ConstrutorLeitorNdef = new () => LeitorNdef

function construtor(): ConstrutorLeitorNdef | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as unknown as { NDEFReader?: ConstrutorLeitorNdef }).NDEFReader
}

export function suporteNfc(): boolean {
  return construtor() !== undefined
}

/** Texto de um registo de texto ou de ligação; outros tipos são ignorados. */
export function decodificarRegisto(registo: RegistoNdef): string | null {
  if (!registo.data || (registo.recordType !== 'text' && registo.recordType !== 'url')) return null
  const texto = new TextDecoder(registo.encoding || 'utf-8').decode(registo.data).trim()
  return texto || null
}

/**
 * Valores a tentar, por ordem: o conteúdo da tag (escrita por esta aplicação ou por outra)
 * e depois o número de série da tag, com e sem ":" (por exemplo "04:A2:3B" e "04A23B").
 */
export function candidatosNfc(registos: ReadonlyArray<RegistoNdef>, numeroSerie: string | undefined): string[] {
  const valores: string[] = []
  for (const r of registos) {
    const v = decodificarRegisto(r)
    if (v) valores.push(v)
  }
  if (numeroSerie) {
    const serie = numeroSerie.trim().toUpperCase()
    valores.push(serie, serie.replaceAll(':', ''))
  }
  return [...new Set(valores)]
}

export class ErroNfc extends Error {}

export function mensagemErroNfc(erro: unknown): string | null {
  const nome = (erro as { name?: string } | null)?.name
  if (nome === 'AbortError') return null
  if (nome === 'NotAllowedError') return 'A permissão para usar o NFC foi recusada. Permita-a nas definições do browser.'
  if (nome === 'NotSupportedError') return 'O NFC não está disponível ou está desativado nas definições do telemóvel.'
  if (nome === 'NotReadableError') return 'Não foi possível ler a tag. Aproxime-a de novo.'
  if (nome === 'NetworkError') return 'Não foi possível escrever na tag. Aproxime-a de novo e não a afaste durante a escrita.'
  if (erro instanceof ErroNfc) return erro.message
  return 'Ocorreu um erro com o NFC. Tente novamente.'
}

function novoLeitor(): LeitorNdef {
  const C = construtor()
  if (!C) throw new ErroNfc('Este dispositivo ou browser não suporta NFC.')
  return new C()
}

/** Espera pela primeira tag e devolve os valores a tentar. Cancela com o sinal. */
export async function lerTagNfc(sinal: AbortSignal): Promise<string[]> {
  const leitor = novoLeitor()
  await leitor.scan({ signal: sinal })
  return new Promise<string[]>((resolver, rejeitar) => {
    leitor.onreading = (e) => resolver(candidatosNfc(e.message.records, e.serialNumber))
    leitor.onreadingerror = () => rejeitar(new ErroNfc('Não foi possível ler a tag. Aproxime-a de novo.'))
    sinal.addEventListener('abort', () => rejeitar(new DOMException('Cancelado', 'AbortError')), { once: true })
  })
}

/** Escreve uma ligação na próxima tag aproximada. Cancela com o sinal. */
export async function gravarTagNfc(url: string, sinal: AbortSignal): Promise<void> {
  const leitor = novoLeitor()
  await leitor.write({ records: [{ recordType: 'url', data: url }] }, { signal: sinal })
}
