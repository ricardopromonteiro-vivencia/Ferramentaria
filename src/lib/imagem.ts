/**
 * Otimização de imagens no browser, antes de carregar para o Storage.
 *
 * - Redimensiona para o lado máximo do perfil (nunca aumenta imagens pequenas).
 * - Reduz por etapas de metade, com suavização de alta qualidade, para manter a nitidez.
 * - Codifica em WebP (ou JPEG nos browsers sem WebP) e baixa a qualidade por passos
 *   até atingir o tamanho-alvo, sem descer abaixo da qualidade mínima.
 * - Respeita a orientação EXIF e remove os metadados (incluindo localização GPS).
 */

export type PerfilImagem = {
  /** Lado maior da imagem final, em píxeis. */
  ladoMaximo: number
  /** Tamanho que se tenta não ultrapassar, em bytes. */
  alvoBytes: number
  qualidadeMax: number
  qualidadeMin: number
  miniatura?: { ladoMaximo: number; qualidade: number }
}

/** Fotos de ferramentas: nítidas em ecrã de computador e tablet, cerca de 100 a 200 KB. */
export const PERFIL_FOTO: PerfilImagem = {
  ladoMaximo: 1280,
  alvoBytes: 200 * 1024,
  qualidadeMax: 0.82,
  qualidadeMin: 0.6,
  miniatura: { ladoMaximo: 320, qualidade: 0.72 },
}

/** Imagens de certificados e documentos: mais resolução para o texto continuar legível. */
export const PERFIL_DOCUMENTO: PerfilImagem = {
  ladoMaximo: 2000,
  alvoBytes: 600 * 1024,
  qualidadeMax: 0.85,
  qualidadeMin: 0.65,
}

/** Limite de lado do canvas seguro em iPhone e iPad. */
const LIMITE_CANVAS = 4096
const PASSO_QUALIDADE = 0.05

export type Dimensoes = { largura: number; altura: number }

export function calcularDimensoes(largura: number, altura: number, ladoMaximo: number): Dimensoes {
  const maior = Math.max(largura, altura)
  if (maior <= ladoMaximo) return { largura, altura }
  const f = ladoMaximo / maior
  return { largura: Math.max(1, Math.round(largura * f)), altura: Math.max(1, Math.round(altura * f)) }
}

/**
 * Etapas intermédias de redução (cada uma com metade do tamanho), terminando no tamanho final.
 * A primeira etapa nunca ultrapassa o limite do canvas.
 */
export function planoReducao(origem: Dimensoes, destino: Dimensoes, limite = LIMITE_CANVAS): Dimensoes[] {
  const etapas: Dimensoes[] = []
  let atual = origem
  if (Math.max(atual.largura, atual.altura) > limite) {
    atual = calcularDimensoes(atual.largura, atual.altura, limite)
    if (atual.largura > destino.largura) etapas.push(atual)
  }
  while (atual.largura / 2 >= destino.largura && atual.altura / 2 >= destino.altura) {
    atual = { largura: Math.round(atual.largura / 2), altura: Math.round(atual.altura / 2) }
    if (atual.largura === destino.largura && atual.altura === destino.altura) break
    etapas.push(atual)
  }
  etapas.push(destino)
  return etapas
}

/** Codifica com qualidade decrescente até caber no alvo ou atingir a qualidade mínima. */
export async function escolherQualidade(
  codificar: (qualidade: number) => Promise<Blob>,
  perfil: Pick<PerfilImagem, 'alvoBytes' | 'qualidadeMax' | 'qualidadeMin'>,
): Promise<{ blob: Blob; qualidade: number }> {
  let qualidade = perfil.qualidadeMax
  let blob = await codificar(qualidade)
  while (blob.size > perfil.alvoBytes) {
    const seguinte = Math.round((qualidade - PASSO_QUALIDADE) * 100) / 100
    if (seguinte < perfil.qualidadeMin - 1e-9) break
    qualidade = seguinte
    blob = await codificar(qualidade)
  }
  return { blob, qualidade }
}

// ---------------------------------------------------------------------
// Partes dependentes do browser (canvas)
// ---------------------------------------------------------------------

export class ErroImagem extends Error {}

type Fonte = { imagem: CanvasImageSource; largura: number; altura: number; libertar: () => void }

async function descodificar(ficheiro: Blob): Promise<Fonte> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(ficheiro, { imageOrientation: 'from-image' })
      return { imagem: bmp, largura: bmp.width, altura: bmp.height, libertar: () => bmp.close() }
    } catch {
      // Tenta com <img> (alguns browsers não suportam todas as opções)
    }
  }
  const url = URL.createObjectURL(ficheiro)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return { imagem: img, largura: img.naturalWidth, altura: img.naturalHeight, libertar: () => URL.revokeObjectURL(url) }
  } catch {
    URL.revokeObjectURL(url)
    throw new ErroImagem('Não foi possível ler a imagem. Use uma fotografia em JPEG, PNG ou WebP.')
  }
}

function criarCanvas({ largura, altura }: Dimensoes): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = largura
  canvas.height = altura
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new ErroImagem('O browser não permite processar imagens.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  return [canvas, ctx]
}

function redimensionar(fonte: Fonte, destino: Dimensoes): HTMLCanvasElement {
  let atual: CanvasImageSource = fonte.imagem
  let canvasFinal: HTMLCanvasElement | null = null
  for (const etapa of planoReducao({ largura: fonte.largura, altura: fonte.altura }, destino)) {
    const [canvas, ctx] = criarCanvas(etapa)
    // Fundo branco: imagens com transparência não ficam com fundo preto em JPEG
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, etapa.largura, etapa.altura)
    ctx.drawImage(atual, 0, 0, etapa.largura, etapa.altura)
    if (canvasFinal) {
      canvasFinal.width = 0 // liberta memória da etapa anterior
      canvasFinal.height = 0
    }
    atual = canvas
    canvasFinal = canvas
  }
  return canvasFinal!
}

function paraBlob(canvas: HTMLCanvasElement, mime: string, qualidade: number): Promise<Blob> {
  return new Promise((resolver, rejeitar) =>
    canvas.toBlob((b) => (b ? resolver(b) : rejeitar(new ErroImagem('Falha ao comprimir a imagem.'))), mime, qualidade),
  )
}

let formatoSuportado: Promise<'image/webp' | 'image/jpeg'> | null = null

/** WebP quando o browser o consegue codificar; JPEG nos restantes. */
export function formatoSaida(): Promise<'image/webp' | 'image/jpeg'> {
  formatoSuportado ??= (async () => {
    try {
      const [c] = criarCanvas({ largura: 2, altura: 2 })
      const b = await paraBlob(c, 'image/webp', 0.8)
      return b.type === 'image/webp' ? 'image/webp' : 'image/jpeg'
    } catch {
      return 'image/jpeg'
    }
  })()
  return formatoSuportado
}

export function extensaoDe(mime: string): string {
  return mime === 'image/webp' ? 'webp' : 'jpg'
}

export type ImagemOtimizada = {
  blob: Blob
  miniatura: Blob | null
  mime: 'image/webp' | 'image/jpeg'
  largura: number
  altura: number
  qualidade: number
  tamanhoOriginal: number
}

export async function otimizarImagem(ficheiro: Blob, perfil: PerfilImagem): Promise<ImagemOtimizada> {
  const fonte = await descodificar(ficheiro)
  try {
    const mime = await formatoSaida()
    const destino = calcularDimensoes(fonte.largura, fonte.altura, perfil.ladoMaximo)
    const canvas = redimensionar(fonte, destino)
    const { blob, qualidade } = await escolherQualidade((q) => paraBlob(canvas, mime, q), perfil)

    let miniatura: Blob | null = null
    if (perfil.miniatura) {
      const dimMini = calcularDimensoes(destino.largura, destino.altura, perfil.miniatura.ladoMaximo)
      const canvasMini = redimensionar(
        { imagem: canvas, largura: destino.largura, altura: destino.altura, libertar: () => {} },
        dimMini,
      )
      miniatura = await paraBlob(canvasMini, mime, perfil.miniatura.qualidade)
    }
    canvas.width = 0
    canvas.height = 0
    return { blob, miniatura, mime, largura: destino.largura, altura: destino.altura, qualidade, tamanhoOriginal: ficheiro.size }
  } finally {
    fonte.libertar()
  }
}
