import type { TipoAnexo } from '../../lib/database.types'

export const ROTULOS_TIPO_ANEXO: Record<TipoAnexo, string> = {
  foto: 'Fotografia',
  certificado: 'Certificado',
  manual: 'Manual',
  outro: 'Outro documento',
}

/** Tamanho máximo do ficheiro original de uma fotografia (é reduzida antes de carregar). */
export const MAX_FOTO_ORIGINAL = 30 * 1024 * 1024
/** Tamanho máximo de documentos (igual ao limite do bucket "anexos"). */
export const MAX_DOCUMENTO = 20 * 1024 * 1024

const MIME_POR_EXTENSAO: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
}

/** Tipos de documento aceites tal como estão (as imagens são convertidas). */
const MIME_DOCUMENTOS = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
])

export const ACEITAR_DOCUMENTOS = '.pdf,.doc,.docx,.xls,.xlsx,.txt,image/jpeg,image/png,image/webp'

export function extensao(nome: string): string {
  const i = nome.lastIndexOf('.')
  return i >= 0 ? nome.slice(i + 1).toLowerCase() : ''
}

/** O tipo indicado pelo browser pode vir vazio (por exemplo, .docx em alguns sistemas). */
export function mimeDe(ficheiro: Pick<File, 'name' | 'type'>): string {
  return ficheiro.type || MIME_POR_EXTENSAO[extensao(ficheiro.name)] || 'application/octet-stream'
}

export function eImagem(ficheiro: Pick<File, 'name' | 'type'>): boolean {
  return mimeDe(ficheiro).startsWith('image/')
}

export function validarFoto(ficheiro: Pick<File, 'name' | 'type' | 'size'>): string | undefined {
  if (!eImagem(ficheiro)) return `"${ficheiro.name}" não é uma imagem.`
  if (ficheiro.size > MAX_FOTO_ORIGINAL) return `"${ficheiro.name}" ultrapassa ${formatarTamanho(MAX_FOTO_ORIGINAL)}.`
  return undefined
}

export function validarDocumento(ficheiro: Pick<File, 'name' | 'type' | 'size'>): string | undefined {
  const mime = mimeDe(ficheiro)
  if (!mime.startsWith('image/') && !MIME_DOCUMENTOS.has(mime))
    return `"${ficheiro.name}": formato não suportado. Use PDF, Word, Excel, texto ou imagem.`
  const maximo = mime.startsWith('image/') ? MAX_FOTO_ORIGINAL : MAX_DOCUMENTO
  if (ficheiro.size > maximo) return `"${ficheiro.name}" ultrapassa ${formatarTamanho(maximo)}.`
  return undefined
}

export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} MB`
}

/** Caminho da miniatura a partir do caminho da foto: "id/abc.webp" passa a "id/abc_mini.webp". */
export function caminhoMiniatura(caminho: string): string {
  return caminho.replace(/(\.[a-z0-9]+)$/i, '_mini$1')
}

/** Nome do ficheiro com a extensão trocada (quando uma imagem é convertida). */
export function trocarExtensao(nome: string, nova: string): string {
  const i = nome.lastIndexOf('.')
  return `${i > 0 ? nome.slice(0, i) : nome}.${nova}`
}
