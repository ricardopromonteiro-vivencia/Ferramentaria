// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import {
  base64urlParaBytes,
  bytesParaBase64url,
  cabecalhoVapid,
  cifrarPayload,
  enviarPush,
  MAX_PAYLOAD,
  type ChavesVapid,
  type Subscricao,
  endpointPermitido,
} from './webpush.ts'

const texto = new TextEncoder()
const ecdh = { name: 'ECDH', namedCurve: 'P-256' } as const

// Exemplo da RFC 8291, secção 5 e apêndice A
const rfc = {
  receptorPublica:
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  emissorPublica:
    'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  emissorPrivada: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  sal: 'DGv6ra1nlYgDCS1FRnbzlw',
  corpo: [
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml',
    'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT',
    'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  ].join(''),
}

async function parDeChaves(publicaBase64: string, privadaBase64: string): Promise<CryptoKeyPair> {
  const publica = base64urlParaBytes(publicaBase64)
  const x = bytesParaBase64url(publica.slice(1, 33))
  const y = bytesParaBase64url(publica.slice(33, 65))
  return {
    privateKey: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, d: privadaBase64, ext: true }, ecdh, true, ['deriveBits']),
    publicKey: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, ext: true }, ecdh, true, []),
  }
}

/** Um dispositivo de teste: chaves reais, como as que o browser entrega ao subscrever. */
async function novoDispositivo() {
  const par = (await crypto.subtle.generateKey(ecdh, true, ['deriveBits'])) as CryptoKeyPair
  const auth = crypto.getRandomValues(new Uint8Array(16))
  const publica = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey))
  return {
    par,
    auth,
    chaves: { p256dh: bytesParaBase64url(publica), auth: bytesParaBase64url(auth) },
  }
}

/** Decifra como o browser: serve para confirmar que quem recebe consegue ler o que se envia. */
async function decifrar(corpo: Uint8Array, dispositivo: Awaited<ReturnType<typeof novoDispositivo>>): Promise<Uint8Array> {
  const sal = corpo.slice(0, 16)
  const tamanhoChave = corpo[20]
  const publicaServidor = corpo.slice(21, 21 + tamanhoChave)
  const cifrado = corpo.slice(21 + tamanhoChave)
  const publicaDispositivo = base64urlParaBytes(dispositivo.chaves.p256dh)

  const chaveServidor = await crypto.subtle.importKey('raw', publicaServidor, ecdh, false, [])
  const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: chaveServidor }, dispositivo.par.privateKey, 256))
  const hkdf = async (s: Uint8Array, m: Uint8Array, info: Uint8Array, n: number) =>
    new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'HKDF', hash: 'SHA-256', salt: s, info },
        await crypto.subtle.importKey('raw', m, 'HKDF', false, ['deriveBits']),
        n * 8,
      ),
    )
  const infoChave = new Uint8Array([...texto.encode('WebPush: info\0'), ...publicaDispositivo, ...publicaServidor])
  const material = await hkdf(dispositivo.auth, segredo, infoChave, 32)
  const cek = await hkdf(sal, material, texto.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(sal, material, texto.encode('Content-Encoding: nonce\0'), 12)
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt'])
  const claro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, cifrado))
  // O último byte é o delimitador de padding (0x02)
  expect(claro.at(-1)).toBe(2)
  return claro.slice(0, -1)
}

describe('cifrarPayload', () => {
  it('produz exatamente o corpo do exemplo da RFC 8291', async () => {
    const corpo = await cifrarPayload(
      texto.encode('When I grow up, I want to be a watermelon'),
      { p256dh: rfc.receptorPublica, auth: rfc.auth },
      { sal: base64urlParaBytes(rfc.sal), parChaves: await parDeChaves(rfc.emissorPublica, rfc.emissorPrivada) },
    )
    expect(bytesParaBase64url(corpo)).toBe(rfc.corpo)
    // 86 de cabeçalho + 41 de texto + 1 de delimitador + 16 de etiqueta. A RFC escreve 145 no exemplo,
    // mas o corpo que ela própria mostra tem 144 bytes.
    expect(corpo.length).toBe(144)
  })

  it('o dispositivo consegue decifrar o que se envia, e cada envio é diferente', async () => {
    const dispositivo = await novoDispositivo()
    const mensagem = JSON.stringify({ titulo: 'Inspeção a vencer: Berbequim', corpo: 'Vence em 7 dias (22/12/2026).', url: '/ferramentas/x' })
    const a = await cifrarPayload(texto.encode(mensagem), dispositivo.chaves)
    const b = await cifrarPayload(texto.encode(mensagem), dispositivo.chaves)

    expect(new TextDecoder().decode(await decifrar(a, dispositivo))).toBe(mensagem)
    expect(new TextDecoder().decode(await decifrar(b, dispositivo))).toBe(mensagem)
    expect(bytesParaBase64url(a)).not.toBe(bytesParaBase64url(b))
  })

  it('o cabeçalho tem o sal, o tamanho do registo (4096) e a chave pública do servidor', async () => {
    const dispositivo = await novoDispositivo()
    const corpo = await cifrarPayload(texto.encode('olá'), dispositivo.chaves)
    expect([...corpo.slice(16, 20)]).toEqual([0, 0, 16, 0])
    expect(corpo[20]).toBe(65)
    expect(corpo[21]).toBe(4)
    // cabeçalho (86) + conteúdo (4 bytes: o á ocupa 2) + delimitador (1) + etiqueta de autenticação (16)
    expect(corpo.length).toBe(86 + texto.encode('olá').length + 1 + 16)
  })

  it('aceita acentos e carateres fora do latim', async () => {
    const dispositivo = await novoDispositivo()
    const mensagem = 'Devolução em atraso: Rebarbadora 230 mm — João Silva'
    expect(new TextDecoder().decode(await decifrar(await cifrarPayload(texto.encode(mensagem), dispositivo.chaves), dispositivo))).toBe(mensagem)
  })

  it('recusa conteúdo demasiado grande e chaves inválidas', async () => {
    const dispositivo = await novoDispositivo()
    await expect(cifrarPayload(new Uint8Array(MAX_PAYLOAD + 1), dispositivo.chaves)).rejects.toThrow(/demasiado grande/)
    await expect(cifrarPayload(new Uint8Array(MAX_PAYLOAD), dispositivo.chaves)).resolves.toBeInstanceOf(Uint8Array)
    await expect(cifrarPayload(texto.encode('x'), { p256dh: 'curta', auth: dispositivo.chaves.auth })).rejects.toThrow()
    await expect(cifrarPayload(texto.encode('x'), { p256dh: dispositivo.chaves.p256dh, auth: 'curta' })).rejects.toThrow()
  })
})

/** Chaves VAPID no formato que o gerador entrega: pública com 65 bytes, privada com 32. */
async function chavesVapid(): Promise<ChavesVapid & { publica: CryptoKey }> {
  const par = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
  const jwk = await crypto.subtle.exportKey('jwk', par.privateKey)
  const publica = new Uint8Array([4, ...base64urlParaBytes(jwk.x!), ...base64urlParaBytes(jwk.y!)])
  return {
    publicKey: bytesParaBase64url(publica),
    privateKey: jwk.d!,
    subject: 'mailto:ti@exemplo.pt',
    publica: par.publicKey,
  }
}

describe('cabecalhoVapid', () => {
  it('assina um JWT ES256 válido para o serviço de push', async () => {
    const vapid = await chavesVapid()
    const agora = Date.UTC(2026, 11, 15, 10, 0, 0)
    const valor = await cabecalhoVapid('https://fcm.googleapis.com/fcm/send/abc123', vapid, agora)

    const [, resto] = valor.split('vapid t=')
    const [jwt, chave] = resto.split(', k=')
    expect(chave).toBe(vapid.publicKey)

    const [cab, corpo, assinatura] = jwt.split('.')
    expect(JSON.parse(new TextDecoder().decode(base64urlParaBytes(cab)))).toEqual({ typ: 'JWT', alg: 'ES256' })
    expect(JSON.parse(new TextDecoder().decode(base64urlParaBytes(corpo)))).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: Math.floor(agora / 1000) + 12 * 3600,
      sub: 'mailto:ti@exemplo.pt',
    })

    const bytes = base64urlParaBytes(assinatura)
    expect(bytes.length).toBe(64)
    const valida = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, vapid.publica, bytes, texto.encode(`${cab}.${corpo}`))
    expect(valida).toBe(true)
  })

  it('a audiência é a origem do serviço de cada dispositivo', async () => {
    const vapid = await chavesVapid()
    const valor = await cabecalhoVapid('https://updates.push.services.mozilla.com/wpush/v2/xyz', vapid)
    const corpo = valor.split('vapid t=')[1].split('.')[1]
    expect(JSON.parse(new TextDecoder().decode(base64urlParaBytes(corpo))).aud).toBe('https://updates.push.services.mozilla.com')
  })

  it('recusa uma chave pública inválida', async () => {
    await expect(cabecalhoVapid('https://push.exemplo.pt/x', { publicKey: 'curta', privateKey: 'x', subject: 'mailto:a@b.pt' })).rejects.toThrow(/inválida/)
  })
})

describe('enviarPush', () => {
  async function preparar() {
    const dispositivo = await novoDispositivo()
    const vapid = await chavesVapid()
    const subscricao: Subscricao = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', ...dispositivo.chaves }
    return { dispositivo, vapid, subscricao }
  }

  const resposta = (estado: number) => vi.fn().mockResolvedValue(new Response(null, { status: estado }))

  it('faz o pedido com os cabeçalhos do Web Push e o corpo cifrado', async () => {
    const { dispositivo, vapid, subscricao } = await preparar()
    const fetchFn = resposta(201)
    const resultado = await enviarPush(subscricao, '{"titulo":"Olá"}', vapid, { fetchFn })

    expect(resultado).toBe('enviado')
    const [url, pedido] = fetchFn.mock.calls[0]
    expect(url).toBe(subscricao.endpoint)
    expect(pedido.method).toBe('POST')
    expect(pedido.headers['Content-Encoding']).toBe('aes128gcm')
    expect(pedido.headers['Content-Type']).toBe('application/octet-stream')
    expect(pedido.headers.TTL).toBe('86400')
    expect(pedido.headers.Authorization).toMatch(/^vapid t=.+\..+\..+, k=.+$/)
    expect(new TextDecoder().decode(await decifrar(pedido.body, dispositivo))).toBe('{"titulo":"Olá"}')
  })

  it('classifica as respostas do serviço de push', async () => {
    const { vapid, subscricao } = await preparar()
    const com = (estado: number) => enviarPush(subscricao, 'x', vapid, { fetchFn: resposta(estado) })
    expect(await com(200)).toBe('enviado')
    expect(await com(201)).toBe('enviado')
    expect(await com(404)).toBe('expirada')
    expect(await com(410)).toBe('expirada')
    expect(await com(429)).toBe('erro')
    expect(await com(500)).toBe('erro')
    expect(await com(503)).toBe('erro')
    expect(await com(401)).toBe('erro')
    expect(await com(403)).toBe('erro')
  })

  it('uma falha de rede é um erro que pode passar', async () => {
    const { vapid, subscricao } = await preparar()
    const fetchFn = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    expect(await enviarPush(subscricao, 'x', vapid, { fetchFn })).toBe('erro')
  })

  it('chaves do dispositivo inválidas contam como dispositivo expirado, sem fazer o pedido', async () => {
    const { vapid } = await preparar()
    const fetchFn = resposta(201)
    const resultado = await enviarPush({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', p256dh: 'lixo', auth: 'lixo' }, 'x', vapid, { fetchFn })
    expect(resultado).toBe('expirada')
    expect(fetchFn).not.toHaveBeenCalled()
  })
})

describe('endpointPermitido', () => {
  it('aceita os serviços de push conhecidos', () => {
    for (const e of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://fcm.googleapis.com/wp/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/xyz',
      'https://wns2-par02p.notify.windows.com/w/?token=abc',
      'https://web.push.apple.com/QGx',
      'https://fcm.googleapis.com:443/fcm/send/abc',
    ]) {
      expect(endpointPermitido(e), e).toBe(true)
    }
  })

  it('recusa endereços que não são de um serviço de push (SSRF)', () => {
    for (const e of [
      'https://push.exemplo.pt/x',
      'http://fcm.googleapis.com/fcm/send/abc',
      'https://fcm.googleapis.com@servidor-interno.local/x',
      'https://fcm.googleapis.com.outro.sitio/x',
      'https://outro.sitio/fcm.googleapis.com/',
      'https://utilizador:segredo@fcm.googleapis.com/x',
      'https://fcm.googleapis.com:8443/x',
      'https://169.254.169.254/latest/meta-data/',
      'https://localhost/x',
      'https://evilpush.apple.com.outro.sitio/',
      'https://notify.windows.com.outro.sitio/',
      'ftp://fcm.googleapis.com/x',
      'isto não é um endereço',
      '',
    ]) {
      expect(endpointPermitido(e), e).toBe(false)
    }
  })

  it('enviarPush não contacta um endereço recusado e manda apagar o dispositivo', async () => {
    const fetchFn = vi.fn()
    const vapid = await chavesVapid()
    const r = await enviarPush({ endpoint: 'https://169.254.169.254/x', p256dh: 'a', auth: 'b' }, 'x', vapid, { fetchFn })
    expect(r).toBe('expirada')
    expect(fetchFn).not.toHaveBeenCalled()
  })
})