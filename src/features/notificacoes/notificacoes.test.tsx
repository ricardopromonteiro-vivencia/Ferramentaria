import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addMinutes } from 'date-fns'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/AppLayout'
import type { Notificacao } from '../../lib/database.types'
import { Notificacoes } from '../../pages/Notificacoes'
import { CartaoPush } from './CartaoPush'
import type { EstadoPush } from './push'

const marcar = vi.fn()
const teste = vi.fn()
const estado = vi.hoisted(() => ({ atual: { tipo: 'desativado' } as EstadoPush }))
const ativar = vi.fn()
const desativar = vi.fn()
const dados = vi.hoisted(() => ({
  notificacoes: [] as Notificacao[],
  dispositivos: [] as Array<{ id: string; agente: string | null; criada_em: string }>,
}))

vi.mock('./api', () => ({
  useNotificacoes: () => ({ data: dados.notificacoes, isPending: false, error: null }),
  useMarcarLidas: () => ({ mutate: marcar, isPending: false }),
  useEnviarTeste: () => ({ mutateAsync: teste, isPending: false }),
  useDispositivos: () => ({ data: dados.dispositivos }),
}))

vi.mock('./push', () => ({
  estadoPush: vi.fn(async () => estado.atual),
  ativarPush: (...args: unknown[]) => ativar(...args),
  desativarPush: (...args: unknown[]) => desativar(...args),
}))

function notificacao(id: string, parcial: Partial<Notificacao> = {}): Notificacao {
  return {
    id,
    destinatario_id: 'u1',
    tipo: 'vencimento',
    titulo: `Título ${id}`,
    corpo: `Corpo ${id}`,
    url: `/ferramentas/${id}`,
    ferramenta_id: null,
    chave: id,
    criada_em: addMinutes(new Date(2026, 11, 15, 9, 0), Number(id.replace(/\D/g, '')) || 0).toISOString(),
    lida_em: null,
    push_enviado_em: null,
    push_tentativas: 0,
    ...parcial,
  }
}

function comProvider(ui: ReactNode) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return (
    <QueryClientProvider client={cliente}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  )
}

describe('Notificacoes (página)', () => {
  beforeEach(() => {
    marcar.mockReset()
    dados.notificacoes = [
      notificacao('n3', { tipo: 'atraso', titulo: 'Devolução em atraso: Berbequim', url: '/minhas' }),
      notificacao('n2', { lida_em: new Date().toISOString() }),
      notificacao('n1', { url: 'https://mau.exemplo.pt/x' }),
    ]
  })

  it('mostra os avisos, destacando os por ler', () => {
    render(comProvider(<Notificacoes />))
    expect(screen.getByText('2 por ler')).toBeInTheDocument()
    expect(screen.getAllByText('Nova')).toHaveLength(2)
    expect(screen.getByText('Devolução em atraso: Berbequim')).toBeInTheDocument()
    expect(screen.getByText('Corpo n2')).toBeInTheDocument()
  })

  it('"Abrir" marca como lida e segue só ligações da aplicação', async () => {
    render(comProvider(<Notificacoes />))
    const ligacoes = screen.getAllByRole('link', { name: 'Abrir' })
    expect(ligacoes[0]).toHaveAttribute('href', '/minhas')
    // Ligação para fora da aplicação: vai para as notificações
    expect(ligacoes[2]).toHaveAttribute('href', '/notificacoes')
    await userEvent.click(ligacoes[0])
    expect(marcar).toHaveBeenCalledWith(['n3'])
  })

  it('marca uma como lida, ou todas', async () => {
    render(comProvider(<Notificacoes />))
    await userEvent.click(screen.getAllByRole('button', { name: 'Marcar como lida' })[0])
    expect(marcar).toHaveBeenCalledWith(['n3'])

    await userEvent.click(screen.getByRole('button', { name: 'Marcar todas como lidas' }))
    expect(marcar).toHaveBeenLastCalledWith(undefined)
  })

  it('filtra só os por ler', async () => {
    render(comProvider(<Notificacoes />))
    await userEvent.click(screen.getByLabelText('Só por ler'))
    expect(screen.queryByText('Título n2')).not.toBeInTheDocument()
    expect(screen.getByText('Devolução em atraso: Berbequim')).toBeInTheDocument()
  })

  it('sem avisos, explica; sem nada por ler, não oferece "marcar todas"', async () => {
    dados.notificacoes = [notificacao('n1', { lida_em: new Date().toISOString() })]
    render(comProvider(<Notificacoes />))
    expect(screen.getByText('Nada por ler')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Marcar todas como lidas' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Só por ler'))
    expect(screen.getByText('Não tem avisos por ler.')).toBeInTheDocument()
  })

  it('sem nenhuma notificação, diz que ainda não há', () => {
    dados.notificacoes = []
    render(comProvider(<Notificacoes />))
    expect(screen.getByText('Ainda não tem notificações.')).toBeInTheDocument()
  })
})

describe('CartaoPush', () => {
  beforeEach(() => {
    ativar.mockReset().mockResolvedValue(undefined)
    desativar.mockReset().mockResolvedValue(undefined)
    teste.mockReset().mockResolvedValue(undefined)
    dados.dispositivos = []
  })

  const montar = () => render(comProvider(<CartaoPush />))

  it('no iPhone sem instalar, explica como instalar a aplicação', async () => {
    estado.atual = { tipo: 'ios_sem_instalar' }
    montar()
    expect(await screen.findByText(/Adicionar ao ecrã principal/)).toBeInTheDocument()
    expect(screen.getByText(/iOS 16.4 ou superior/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ativar notificações' })).not.toBeInTheDocument()
  })

  it.each([
    ['nao_suportado', /não suporta notificações push/],
    ['sem_configuracao', /falta a chave VAPID/],
    ['bloqueado', /estão bloqueadas/],
  ] as const)('estado %s mostra a explicação', async (tipo, texto) => {
    estado.atual = { tipo }
    montar()
    expect(await screen.findByText(texto)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ativar notificações' })).not.toBeInTheDocument()
  })

  it('ativa as notificações e confirma', async () => {
    estado.atual = { tipo: 'desativado' }
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Ativar notificações' }))
    expect(ativar).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Notificações ativadas neste dispositivo.')).toBeInTheDocument()
  })

  it('mostra o motivo se a ativação falhar', async () => {
    estado.atual = { tipo: 'desativado' }
    ativar.mockRejectedValue(new Error('As notificações estão bloqueadas neste browser. Permita-as nas definições do site.'))
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Ativar notificações' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('bloqueadas neste browser')
  })

  it('com push ativo, envia teste e desativa', async () => {
    estado.atual = { tipo: 'ativo' }
    dados.dispositivos = [{ id: 'd1', agente: 'Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile Safari/537.36', criada_em: '2026-12-10T10:00:00Z' }]
    montar()
    expect(await screen.findByText('Ativadas neste dispositivo.')).toBeInTheDocument()
    expect(screen.getByText('Chrome em Android, desde 10/12/2026')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Enviar notificação de teste' }))
    expect(teste).toHaveBeenCalled()
    expect(await screen.findByText(/Notificação de teste criada/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Desativar neste dispositivo' }))
    await waitFor(() => expect(desativar).toHaveBeenCalled())
    expect(await screen.findByText('Notificações desativadas neste dispositivo.')).toBeInTheDocument()
  })
})

describe('contador de notificações no menu', () => {
  const montar = (naoLidas: number) =>
    render(
      <MemoryRouter>
        <AppLayout papel="utilizador" nome="Ana" naoLidas={naoLidas} />
      </MemoryRouter>,
    )
  const lateral = () => within(screen.getByRole('navigation', { name: 'Navegação principal' }))

  it('mostra quantas por ler', () => {
    montar(3)
    expect(lateral().getByRole('link', { name: /Notificações\s*3/ })).toBeInTheDocument()
  })

  it('não mostra nada quando não há avisos por ler, e limita a 99+', () => {
    const { unmount } = montar(0)
    expect(lateral().getByRole('link', { name: 'Notificações' })).toBeInTheDocument()
    unmount()
    montar(250)
    expect(lateral().getByRole('link', { name: /Notificações\s*99\+/ })).toBeInTheDocument()
  })
})
