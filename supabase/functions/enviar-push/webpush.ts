/**
 * Envio de notificações Web Push com a Web Crypto padrão (sem bibliotecas).
 * Funciona no Deno das Edge Functions do Supabase e no Node (usado nos testes).
 *
 *  - Cifra do conteúdo: RFC 8291 (aes128gcm, um só registo).
 *  - Identificação do servidor: VAPID, RFC 8292 (JWT ES256).
 */

const codificador = new TextEncoder()

export function base64urlParaBytes(texto: string): Uint8Array {
  const base64 = texto.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(texto.length / 4) * 4, '=')
  const binario = atob(base64)
  return Uint8Array.from(binario, (c) => c.charCodeAt(0))
}

export function bytesParaBase64url(bytes: Uint8Array): string {
  let binario = ''
  for (const b of bytes) binario += String.fromCharCode(b)
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function juntar(...partes: Uint8Array[]): Uint8Array {
  const total = partes.reduce((soma, p) => soma + p.length, 0)
  const resultado = new Uint8Array(total)
  let posicao = 0
  for (const p of partes) {
    resultado.set(p, posicao)
    posicao += p.length
  }
  return resultado
}

/** HKDF-SHA-256 (extrair e expandir) a partir do material, do sal e da informação de contexto. */
async function hkdf(sal: Uint8Array, material: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const chave = await crypto.subtle.importKey('raw', material as BufferSource, 'HKDF', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: sal as BufferSource, info: info as BufferSource },
    chave,
    bytes * 8,
  )
  return new Uint8Array(bits)
}

/** Máximo de texto que cabe num registo de 4096 bytes (RFC 8291, secção 4). */
export const MAX_PAYLOAD = 3993

export type ChavesSubscricao = { p256dh: string; auth: string }

type OpcoesCifra = {
  /** Só para testes: sal fixo. */
  sal?: Uint8Array
  /** Só para testes: par de chaves ECDH do servidor fixo. */
  parChaves?: CryptoKeyPair
}

/**
 * Cifra o conteúdo para um dispositivo e devolve o corpo do pedido:
 * cabeçalho (sal, tamanho do registo, chave pública do servidor) seguido do conteúdo cifrado.
 */
export async function cifrarPayload(
  payload: Uint8Array,
  subscricao: ChavesSubscricao,
  opcoes: OpcoesCifra = {},
): Promise<Uint8Array> {
  if (payload.length > MAX_PAYLOAD) throw new Error('O conteúdo da notificação é demasiado grande.')

  const publicaDispositivo = base64urlParaBytes(subscricao.p256dh)
  const segredoAutenticacao = base64urlParaBytes(subscricao.auth)
  if (publicaDispositivo.length !== 65 || publicaDispositivo[0] !== 4) throw new Error('Chave p256dh inválida.')
  if (segredoAutenticacao.length !== 16) throw new Error('Segredo auth inválido.')

  const chaveDispositivo = await crypto.subtle.importKey(
    'raw',
    publicaDispositivo as BufferSource,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )
  const par =
    opcoes.parChaves ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair)
  const publicaServidor = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey))
  const segredoPartilhado = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: chaveDispositivo }, par.privateKey, 256),
  )

  const sal = opcoes.sal ?? crypto.getRandomValues(new Uint8Array(16))

  // Material de chave combinado com o segredo de autenticação do dispositivo
  const infoChave = juntar(codificador.encode('WebPush: info\0'), publicaDispositivo, publicaServidor)
  const material = await hkdf(segredoAutenticacao, segredoPartilhado, infoChave, 32)

  // Chave de cifra e nonce do registo
  const chaveCifra = await hkdf(sal, material, codificador.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(sal, material, codificador.encode('Content-Encoding: nonce\0'), 12)

  // Um só registo, e por isso o último: o conteúdo termina com o delimitador 0x02
  const claro = juntar(payload, new Uint8Array([2]))
  const aes = await crypto.subtle.importKey('raw', chaveCifra as BufferSource, 'AES-GCM', false, ['encrypt'])
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, aes, claro as BufferSource))

  const tamanhoRegisto = new Uint8Array([0, 0, 0x10, 0]) // 4096, em 4 bytes
  const cabecalho = juntar(sal, tamanhoRegisto, new Uint8Array([publicaServidor.length]), publicaServidor)
  return juntar(cabecalho, cifrado)
}

// ---------------------------------------------------------------------
// VAPID
// ---------------------------------------------------------------------

export type ChavesVapid = {
  /** Chave pública, 65 bytes em base64url (a mesma que o browser usa para subscrever). */
  publicKey: string
  /** Chave privada, 32 bytes em base64url. */
  privateKey: string
  /** Contacto do responsável, por exemplo "mailto:ti@empresa.pt". */
  subject: string
}

async function importarChavePrivadaVapid(vapid: ChavesVapid): Promise<CryptoKey> {
  let publica: Uint8Array
  try {
    publica = base64urlParaBytes(vapid.publicKey)
  } catch {
    throw new Error('Chave pública VAPID inválida.')
  }
  if (publica.length !== 65 || publica[0] !== 4) throw new Error('Chave pública VAPID inválida.')
  return crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: bytesParaBase64url(publica.slice(1, 33)),
      y: bytesParaBase64url(publica.slice(33, 65)),
      d: vapid.privateKey,
      ext: true,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )
}

/** Valor do cabeçalho Authorization: "vapid t=<JWT>, k=<chave pública>". Válido por 12 horas. */
export async function cabecalhoVapid(endpoint: string, vapid: ChavesVapid, agora: number = Date.now()): Promise<string> {
  const cabecalho = bytesParaBase64url(codificador.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const corpo = bytesParaBase64url(
    codificador.encode(
      JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(agora / 1000) + 12 * 3600, sub: vapid.subject }),
    ),
  )
  const chave = await importarChavePrivadaVapid(vapid)
  // A assinatura ECDSA da Web Crypto já vem no formato r || s (64 bytes) que o JWT exige
  const assinatura = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, chave, codificador.encode(`${cabecalho}.${corpo}`)),
  )
  return `vapid t=${cabecalho}.${corpo}.${bytesParaBase64url(assinatura)}, k=${vapid.publicKey}`
}

// ---------------------------------------------------------------------
// Envio
// ---------------------------------------------------------------------

export type Subscricao = { endpoint: string; p256dh: string; auth: string }

/**
 * Só se contacta serviços de push conhecidos (Chrome, Edge e Android; Firefox; Safari; Windows).
 * O endereço vem do dispositivo de um utilizador: sem esta lista, a função faria pedidos a qualquer
 * servidor que um utilizador indicasse (SSRF). Igual à regra da base de dados.
 */
export function endpointPermitido(endpoint: string): boolean {
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false
  if (url.port && url.port !== '443') return false
  const host = url.hostname
  return (
    host === 'fcm.googleapis.com' ||
    host.endsWith('.push.services.mozilla.com') ||
    host.endsWith('.notify.windows.com') ||
    host === 'push.apple.com' ||
    host.endsWith('.push.apple.com')
  )
}

/**
 * enviado: o serviço de push aceitou.
 * expirada: o dispositivo já não existe (404, 410) ou as chaves guardadas são inválidas: apagar.
 * erro: falha que pode passar (rede, 429, 5xx) ou de configuração (401, 403): tentar mais tarde.
 */
export type ResultadoEnvio = 'enviado' | 'expirada' | 'erro'

type OpcoesEnvio = {
  /** Quanto tempo o serviço guarda a mensagem se o dispositivo estiver desligado. */
  ttlSegundos?: number
  fetchFn?: typeof fetch
}

export async function enviarPush(
  subscricao: Subscricao,
  payload: string,
  vapid: ChavesVapid,
  opcoes: OpcoesEnvio = {},
): Promise<ResultadoEnvio> {
  if (!endpointPermitido(subscricao.endpoint)) {
    // Nunca vai ser contactado: apagar o dispositivo
    console.error('Dispositivo recusado: o endereço não é de um serviço de push conhecido.')
    return 'expirada'
  }
  let corpo: Uint8Array
  try {
    corpo = await cifrarPayload(codificador.encode(payload), subscricao)
  } catch {
    // Chaves do dispositivo inválidas: nunca vai funcionar
    return 'expirada'
  }

  try {
    const resposta = await (opcoes.fetchFn ?? fetch)(subscricao.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await cabecalhoVapid(subscricao.endpoint, vapid),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(opcoes.ttlSegundos ?? 24 * 3600),
        Urgency: 'normal',
      },
      body: corpo as BodyInit,
    })
    if (resposta.ok) return 'enviado'
    if (resposta.status === 404 || resposta.status === 410) return 'expirada'
    // Para os logs da função: o serviço de push explica o motivo no corpo (sem endereço completo do dispositivo)
    const motivo = (await resposta.text().catch(() => '')).slice(0, 300)
    console.error(`Push recusado por ${new URL(subscricao.endpoint).host}: ${resposta.status} ${motivo}`)
    return 'erro'
  } catch (e) {
    console.error(`Push falhou na ligação a ${new URL(subscricao.endpoint).host}: ${(e as Error).message}`)
    return 'erro'
  }
}
