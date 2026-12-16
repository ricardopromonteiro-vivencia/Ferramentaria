// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { montarPayload, processar, type Enviar, type LinhaPendente } from './logica.ts'
import type { ResultadoEnvio } from './webpush.ts'

function linha(notificacao: string, subscricao: string | null, parcial: Partial<LinhaPendente> = {}): LinhaPendente {
  return {
    notificacao_id: notificacao,
    titulo: `Título ${notificacao}`,
    corpo: `Corpo ${notificacao}`,
    url: '/ferramentas/f1',
    subscricao_id: subscricao,
    endpoint: subscricao ? `https://push.exemplo.pt/${subscricao}` : null,
    p256dh: subscricao ? 'p' : null,
    auth: subscricao ? 'a' : null,
    ...parcial,
  }
}

/** Resultado por dispositivo (a ligação /<id> do endpoint). */
const por = (resultados: Record<string, ResultadoEnvio>): Enviar =>
  vi.fn(async (s) => resultados[s.endpoint.split('/').pop()!] ?? 'enviado')

describe('montarPayload', () => {
  it('leva o que o service worker mostra, com a etiqueta do aviso', () => {
    expect(JSON.parse(montarPayload(linha('n1', 's1')))).toEqual({
      titulo: 'Título n1',
      corpo: 'Corpo n1',
      url: '/ferramentas/f1',
      tag: 'n1',
    })
  })

  it('sem ligação, abre o centro de notificações', () => {
    expect(JSON.parse(montarPayload(linha('n1', 's1', { url: null }))).url).toBe('/notificacoes')
  })
})

describe('processar', () => {
  it('envia cada aviso a todos os dispositivos e conclui', async () => {
    const enviar = por({})
    const r = await processar([linha('n1', 's1'), linha('n1', 's2'), linha('n2', 's3')], enviar)
    expect(enviar).toHaveBeenCalledTimes(3)
    expect(r).toEqual({ concluidas: ['n1', 'n2'], expiradas: [], enviados: 3, falhas: 0 })
  })

  it('um aviso sem dispositivos fica concluído, para não voltar a ser reservado', async () => {
    const enviar = por({})
    const r = await processar([linha('n1', null)], enviar)
    expect(enviar).not.toHaveBeenCalled()
    expect(r.concluidas).toEqual(['n1'])
  })

  it('apaga dispositivos expirados e conclui o aviso se chegou a outro', async () => {
    const r = await processar([linha('n1', 's1'), linha('n1', 's2')], por({ s2: 'expirada' }))
    expect(r.concluidas).toEqual(['n1'])
    expect(r.expiradas).toEqual(['s2'])
    expect(r.enviados).toBe(1)
  })

  it('se todos os dispositivos expiraram, o aviso fica concluído e os dispositivos são apagados', async () => {
    const r = await processar([linha('n1', 's1'), linha('n1', 's2')], por({ s1: 'expirada', s2: 'expirada' }))
    expect(r.concluidas).toEqual(['n1'])
    expect(r.expiradas.sort()).toEqual(['s1', 's2'])
  })

  it('falhas que podem passar deixam o aviso por concluir, para nova tentativa', async () => {
    const r = await processar([linha('n1', 's1'), linha('n2', 's2')], por({ s1: 'erro' }))
    expect(r.concluidas).toEqual(['n2'])
    expect(r.falhas).toBe(1)
    expect(r.expiradas).toEqual([])
  })

  it('erro num dispositivo e envio noutro conclui o aviso', async () => {
    const r = await processar([linha('n1', 's1'), linha('n1', 's2')], por({ s1: 'erro' }))
    expect(r.concluidas).toEqual(['n1'])
    expect(r.enviados).toBe(1)
    expect(r.falhas).toBe(1)
  })

  it('uma exceção ao enviar conta como erro e não interrompe os outros', async () => {
    const enviar: Enviar = vi.fn(async (s) => {
      if (s.endpoint.endsWith('/s1')) throw new Error('rede')
      return 'enviado'
    })
    const r = await processar([linha('n1', 's1'), linha('n2', 's2')], enviar)
    expect(r.concluidas).toEqual(['n2'])
    expect(r.falhas).toBe(1)
  })

  it('o mesmo dispositivo expirado, em vários avisos, só se apaga uma vez', async () => {
    const r = await processar([linha('n1', 's1'), linha('n2', 's1')], por({ s1: 'expirada' }))
    expect(r.expiradas).toEqual(['s1'])
    expect(r.concluidas).toEqual(['n1', 'n2'])
  })

  it('limita os envios em simultâneo', async () => {
    let ativos = 0
    let maximo = 0
    const enviar: Enviar = async () => {
      ativos++
      maximo = Math.max(maximo, ativos)
      await new Promise((resolver) => setTimeout(resolver, 5))
      ativos--
      return 'enviado'
    }
    const linhas = Array.from({ length: 7 }, (_, i) => linha(`n${i}`, `s${i}`))
    const r = await processar(linhas, enviar, 3)
    expect(r.enviados).toBe(7)
    expect(maximo).toBe(3)
  })

  it('sem linhas não faz nada', async () => {
    expect(await processar([], por({}))).toEqual({ concluidas: [], expiradas: [], enviados: 0, falhas: 0 })
  })
})
