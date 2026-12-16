import type { FerramentaRow } from '../../lib/database.types'

/** Maiúsculas e sem espaços nas pontas: "qr-001 " e "QR-001" são o mesmo código. */
export function normalizarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase()
}

/**
 * O valor lido pode ser o código simples (código de barras, tag antiga) ou uma ligação
 * da aplicação (etiquetas QR e tags NFC criadas aqui): "https://.../ler?codigo=FER-0001".
 */
export function extrairCodigo(lido: string): string {
  const texto = lido.trim()
  try {
    const codigo = new URL(texto).searchParams.get('codigo')
    if (codigo?.trim()) return codigo.trim()
  } catch {
    // Não é uma ligação: é o próprio código
  }
  return texto
}

type ComCodigos = Pick<FerramentaRow, 'id_rastreamento' | 'codigo_interno'>

/**
 * Encontra a ferramenta pelo ID de rastreamento e, em alternativa, pelo código interno.
 * O ID de rastreamento tem prioridade.
 */
export function resolverFerramenta<T extends ComCodigos>(lista: T[], lido: string): T | null {
  const alvo = normalizarCodigo(extrairCodigo(lido))
  if (!alvo) return null
  return (
    lista.find((f) => f.id_rastreamento && normalizarCodigo(f.id_rastreamento) === alvo) ??
    lista.find((f) => normalizarCodigo(f.codigo_interno) === alvo) ??
    null
  )
}

/** Valor codificado na etiqueta QR e na tag NFC: o ID de rastreamento, ou o código interno se não houver. */
export function codigoEtiqueta(f: ComCodigos): string {
  return f.id_rastreamento?.trim() || f.codigo_interno.trim()
}

/** Ligação que abre a ferramenta na aplicação: lida pela câmara do telemóvel ou por uma tag NFC. */
export function urlLigacao(codigo: string, origem: string): string {
  return `${origem.replace(/\/+$/, '')}/ler?codigo=${encodeURIComponent(codigo)}`
}

/** Endereço público da aplicação. Em desenvolvimento usa o endereço local. */
export function origemApp(): string {
  const configurado = import.meta.env.VITE_APP_URL?.trim()
  return (configurado || window.location.origin).replace(/\/+$/, '')
}
