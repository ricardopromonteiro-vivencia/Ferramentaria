import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))

import { destinoSeguro, descreverDispositivo } from './modelo'
import { ativarPush, chaveParaBytes, desativarPush, ehIos, estadoPush, suportePush } from './push'

const CHAVE = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'

type Subscricao = {
  endpoint: string
  options: { applicationServerKey: ArrayBuffer | null }
  toJSON: () => { keys?: { p256dh?: string; auth?: string } }
  unsubscribe: ReturnType<typeof vi.fn>
}

function subscricao(parcial: Partial<Subscricao> = {}): Subscricao {
  return {
    endpoint: 'https://push.exemplo.pt/abc',
    options: { applicationServerKey: chaveParaBytes(CHAVE).buffer as ArrayBuffer },
    toJSON: () => ({ keys: { p256dh: 'P'.repeat(87), auth: 'A'.repeat(22) } }),
    unsubscribe: vi.fn().mockResolvedValue(true),
    ...parcial,
  }
}

/** Simula o que o browser oferece: service worker, PushManager e permissões. */
function ambiente(opcoes: { permissao?: NotificationPermission; existente?: Subscricao | null; nova?: Subscricao; pedido?: NotificationPermission; agente?: string; app?: boolean; push?: boolean }) {
  const { permissao = 'default', existente = null, nova = subscricao(), pedido = 'granted', agente = 'Mozilla/5.0 (Linux; Android 14) Chrome/120.0', app = false, push = true } = opcoes
  const subscrever = vi.fn().mockResolvedValue(nova)
  const registo = { pushManager: { getSubscription: vi.fn().mockResolvedValue(existente), subscribe: subscrever } }

  if (push) {
    vi.stubGlobal('PushManager', class {})
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { ready: Promise.resolve(registo), getRegistration: vi.fn().mockResolvedValue(registo) },
    })
  } else {
    vi.stubGlobal('PushManager', undefined)
    delete (window as unknown as { PushManager?: unknown }).PushManager
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: undefined })
    delete (navigator as unknown as { serviceWorker?: unknown }).serviceWorker
  }
  vi.stubGlobal('Notification', { permission: permissao, requestPermission: vi.fn().mockResolvedValue(pedido) })
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: agente })
  window.matchMedia = vi.fn().mockReturnValue({ matches: app }) as unknown as typeof window.matchMedia
  return { subscrever, registo }
}

describe('estadoPush', () => {
  beforeEach(() => {
    rpc.mockReset()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('browser sem push', async () => {
    ambiente({ push: false })
    expect(suportePush()).toBe(false)
    expect(await estadoPush(CHAVE)).toEqual({ tipo: 'nao_suportado' })
  })

  it('iPhone com a aplicação no browser: pede para instalar primeiro', async () => {
    ambiente({ push: false, agente: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1' })
    expect(ehIos()).toBe(true)
    expect(await estadoPush(CHAVE)).toEqual({ tipo: 'ios_sem_instalar' })
  })

  it('iPhone com a aplicação instalada e push disponível segue o fluxo normal', async () => {
    ambiente({ agente: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', app: true })
    expect(await estadoPush(CHAVE)).toEqual({ tipo: 'desativado' })
  })

  it('sem chave VAPID configurada', async () => {
    ambiente({})
    expect(await estadoPush(undefined)).toEqual({ tipo: 'sem_configuracao' })
  })

  it('permissão recusada pelo utilizador', async () => {
    ambiente({ permissao: 'denied' })
    expect(await estadoPush(CHAVE)).toEqual({ tipo: 'bloqueado' })
  })

  it('desativado até aceitar; ativo com permissão e subscrição', async () => {
    ambiente({ permissao: 'default' })
    expect(await estadoPush(CHAVE)).toEqual({ tipo: 'desativado' })
    vi.unstubAllGlobals()
    ambiente({ permissao: 'granted', existente: null })
    expect(await estadoPush(CHAVE)).toEqual({ tipo: 'desativado' })
    vi.unstubAllGlobals()
    ambiente({ permissao: 'granted', existente: subscricao() })
    expect(await estadoPush(CHAVE)).toEqual({ tipo: 'ativo' })
  })
})

describe('ativarPush', () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('subscreve com a chave VAPID e guarda o dispositivo na conta', async () => {
    const { subscrever } = ambiente({})
    await ativarPush(CHAVE)
    expect(subscrever).toHaveBeenCalledTimes(1)
    const opcoes = subscrever.mock.calls[0][0]
    expect(opcoes.userVisibleOnly).toBe(true)
    expect(Array.from(opcoes.applicationServerKey as Uint8Array)).toEqual(Array.from(chaveParaBytes(CHAVE)))
    expect(rpc).toHaveBeenCalledWith('guardar_subscricao_push', {
      p_endpoint: 'https://push.exemplo.pt/abc',
      p_p256dh: 'P'.repeat(87),
      p_auth: 'A'.repeat(22),
      p_agente: expect.stringContaining('Android'),
    })
  })

  it('aproveita a subscrição existente, se foi feita com a mesma chave', async () => {
    const existente = subscricao()
    const { subscrever } = ambiente({ existente })
    await ativarPush(CHAVE)
    expect(subscrever).not.toHaveBeenCalled()
    expect(existente.unsubscribe).not.toHaveBeenCalled()
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('substitui uma subscrição feita com outra chave VAPID', async () => {
    const antiga = subscricao({ options: { applicationServerKey: new Uint8Array([1, 2, 3]).buffer as ArrayBuffer } })
    const { subscrever } = ambiente({ existente: antiga })
    await ativarPush(CHAVE)
    expect(antiga.unsubscribe).toHaveBeenCalled()
    expect(subscrever).toHaveBeenCalledTimes(1)
  })

  it('explica quando o utilizador recusa a permissão', async () => {
    ambiente({ pedido: 'denied' })
    await expect(ativarPush(CHAVE)).rejects.toThrow(/bloqueadas/)
    vi.unstubAllGlobals()
    ambiente({ pedido: 'default' })
    await expect(ativarPush(CHAVE)).rejects.toThrow(/Não foi concedida/)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('falha com mensagem clara se a conta não aceitar o dispositivo', async () => {
    ambiente({})
    rpc.mockResolvedValue({ error: { code: '42501', message: 'permission denied' } })
    await expect(ativarPush(CHAVE)).rejects.toThrow('Não tem permissão para esta operação.')
  })
})

describe('desativarPush', () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('remove o dispositivo da conta e anula a subscrição', async () => {
    const existente = subscricao()
    ambiente({ existente })
    await desativarPush()
    expect(rpc).toHaveBeenCalledWith('remover_subscricao_push', { p_endpoint: 'https://push.exemplo.pt/abc' })
    expect(existente.unsubscribe).toHaveBeenCalled()
  })

  it('anula a subscrição no browser mesmo que a rede falhe', async () => {
    const existente = subscricao()
    ambiente({ existente })
    rpc.mockRejectedValue(new Error('sem rede'))
    await expect(desativarPush()).rejects.toThrow()
    expect(existente.unsubscribe).toHaveBeenCalled()
  })

  it('sem subscrição, não faz nada', async () => {
    ambiente({ existente: null })
    await desativarPush()
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('chaveParaBytes, destinoSeguro e descreverDispositivo', () => {
  it('converte a chave base64url em 65 bytes', () => {
    const bytes = chaveParaBytes(CHAVE)
    expect(bytes.length).toBe(65)
    expect(bytes[0]).toBe(4)
  })

  it('só aceita destinos dentro da aplicação', () => {
    expect(destinoSeguro('/ferramentas/f1?separador=manutencao')).toBe('/ferramentas/f1?separador=manutencao')
    expect(destinoSeguro(null)).toBe('/notificacoes')
    expect(destinoSeguro('https://mau.pt')).toBe('/notificacoes')
    expect(destinoSeguro('//mau.pt/x')).toBe('/notificacoes')
  })

  it('descreve o dispositivo em linguagem corrente', () => {
    expect(descreverDispositivo('Mozilla/5.0 (Linux; Android 14) AppleWebKit Chrome/120.0 Mobile Safari/537.36')).toBe('Chrome em Android')
    expect(descreverDispositivo('Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36 Edg/120.0')).toBe('Edge em Windows')
    expect(descreverDispositivo('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Safari/604.1')).toBe('Safari em iPhone ou iPad')
    expect(descreverDispositivo('Mozilla/5.0 (Windows NT 10.0; rv:121.0) Gecko/20100101 Firefox/121.0')).toBe('Firefox em Windows')
    expect(descreverDispositivo(null)).toBe('Dispositivo desconhecido')
  })
})
