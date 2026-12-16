// @vitest-environment node
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const codigo = readFileSync(new URL('../../../public/sw.js', import.meta.url), 'utf8')

type Ouvinte = (evento: Record<string, unknown>) => void

/** Executa o service worker com um "self" falso e devolve os ouvintes registados. */
function carregar(janelas: Array<{ url: string; focus: () => Promise<void>; navigate?: (u: string) => Promise<void> }> = []) {
  const ouvintes: Record<string, Ouvinte> = {}
  const mostrar = vi.fn().mockResolvedValue(undefined)
  const abrir = vi.fn().mockResolvedValue(undefined)
  const falso = {
    addEventListener: (tipo: string, f: Ouvinte) => (ouvintes[tipo] = f),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(), matchAll: vi.fn().mockResolvedValue(janelas), openWindow: abrir },
    registration: { showNotification: mostrar },
    location: { origin: 'https://ferramentaria.exemplo.pt' },
  }
  new Function('self', codigo)(falso)
  return { ouvintes, mostrar, abrir, falso }
}

/** O browser espera a promessa passada a waitUntil. */
function disparar(ouvinte: Ouvinte, evento: Record<string, unknown>) {
  let promessa: Promise<unknown> = Promise.resolve()
  ouvinte({ ...evento, waitUntil: (p: Promise<unknown>) => (promessa = p) })
  return promessa
}

describe('service worker: push', () => {
  let sw: ReturnType<typeof carregar>
  beforeEach(() => {
    sw = carregar()
  })

  it('mostra a notificação com o título, o texto e a ligação', async () => {
    await disparar(sw.ouvintes.push, {
      data: { json: () => ({ titulo: 'Inspeção a vencer: Berbequim', corpo: 'Vence em 7 dias.', url: '/ferramentas/f1', tag: 'n1' }) },
    })
    expect(sw.mostrar).toHaveBeenCalledWith('Inspeção a vencer: Berbequim', {
      body: 'Vence em 7 dias.',
      tag: 'n1',
      data: { url: '/ferramentas/f1' },
    })
  })

  it('sem ligação, abre o centro de notificações', async () => {
    await disparar(sw.ouvintes.push, { data: { json: () => ({ titulo: 'Olá', corpo: 'x' }) } })
    expect(sw.mostrar.mock.calls[0][1].data.url).toBe('/notificacoes')
  })

  it('texto simples em vez de JSON também aparece', async () => {
    await disparar(sw.ouvintes.push, {
      data: {
        json: () => {
          throw new SyntaxError('não é JSON')
        },
        text: () => 'Aviso simples',
      },
    })
    expect(sw.mostrar).toHaveBeenCalledWith('Ferramentaria', expect.objectContaining({ body: 'Aviso simples' }))
  })

  it('sem conteúdo, mostra um título por defeito', async () => {
    await disparar(sw.ouvintes.push, { data: null })
    expect(sw.mostrar).toHaveBeenCalledWith('Ferramentaria', expect.objectContaining({ body: '' }))
  })
})

describe('service worker: toque na notificação', () => {
  const notificacao = (url?: string) => ({ close: vi.fn(), data: url === undefined ? undefined : { url } })

  it('foca a aplicação já aberta e vai para a ligação', async () => {
    const janela = { url: 'https://ferramentaria.exemplo.pt/ferramentas', focus: vi.fn().mockResolvedValue(undefined), navigate: vi.fn().mockResolvedValue(undefined) }
    const sw = carregar([janela])
    const n = notificacao('/ferramentas/f1?separador=manutencao')
    await disparar(sw.ouvintes.notificationclick, { notification: n })
    expect(n.close).toHaveBeenCalled()
    expect(janela.focus).toHaveBeenCalled()
    expect(janela.navigate).toHaveBeenCalledWith('https://ferramentaria.exemplo.pt/ferramentas/f1?separador=manutencao')
    expect(sw.abrir).not.toHaveBeenCalled()
  })

  it('abre uma janela nova se a aplicação não estiver aberta', async () => {
    const outra = { url: 'https://outro-site.pt/', focus: vi.fn(), navigate: vi.fn() }
    const sw = carregar([outra])
    await disparar(sw.ouvintes.notificationclick, { notification: notificacao('/minhas') })
    expect(outra.focus).not.toHaveBeenCalled()
    expect(sw.abrir).toHaveBeenCalledWith('https://ferramentaria.exemplo.pt/minhas')
  })

  it('sem ligação abre as notificações', async () => {
    const sw = carregar()
    await disparar(sw.ouvintes.notificationclick, { notification: notificacao() })
    expect(sw.abrir).toHaveBeenCalledWith('https://ferramentaria.exemplo.pt/notificacoes')
  })

  it('nunca abre endereços fora da aplicação', async () => {
    for (const url of ['https://mau.exemplo.pt/x', '//mau.exemplo.pt/x', 'javascript:alert(1)']) {
      const sw = carregar()
      await disparar(sw.ouvintes.notificationclick, { notification: notificacao(url) })
      expect(sw.abrir).toHaveBeenCalledWith('https://ferramentaria.exemplo.pt/notificacoes')
    }
  })
})

describe('service worker: ciclo de vida', () => {
  it('ativa-se logo e assume o controlo das páginas abertas', async () => {
    const sw = carregar()
    sw.ouvintes.install({})
    expect(sw.falso.skipWaiting).toHaveBeenCalled()
    await disparar(sw.ouvintes.activate, {})
    expect(sw.falso.clients.claim).toHaveBeenCalled()
  })
})
