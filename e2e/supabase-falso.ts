import type { Page } from '@playwright/test'

/** Supabase simulado: responde ao que a aplicação pede, sem rede nem base de dados. */
export type Papel = 'utilizador' | 'responsavel' | 'administrador'

const URL_BASE = 'http://127.0.0.1:54321'
export const PALAVRA_PASSE_CORRETA = 'correta123'

const base64url = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')

function sessao(id: string, email: string) {
  const exp = Math.floor(Date.now() / 1000) + 3600
  return {
    access_token: `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url({ sub: id, exp, role: 'authenticated' })}.assinatura`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    refresh_token: 'refresh-falso',
    user: {
      id,
      aud: 'authenticated',
      role: 'authenticated',
      email,
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    },
  }
}

const categoria = { id: 'c1', nome: 'Elétricas' }

export function ferramenta(id: string, nome: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    nome,
    categoria_id: 'c1',
    codigo_interno: `FER-${id}`,
    id_rastreamento: null,
    tipo_identificacao: null,
    local_fisico: 'Armário 1',
    peso_kg: null,
    estado_conservacao: 'bom',
    observacoes: null,
    disponibilidade: 'disponivel',
    motivo_indisponibilidade: null,
    nota_indisponibilidade: null,
    utilizador_em_posse: null,
    foto_path: null,
    arquivada: false,
    arquivada_em: null,
    criado_por: null,
    criado_em: '2026-01-01T00:00:00Z',
    atualizado_em: '2026-01-01T00:00:00Z',
    categoria,
    posse: null,
    ...extra,
  }
}

export const FERRAMENTAS = [
  ferramenta('1', 'Berbequim Bosch'),
  ferramenta('2', 'Rebarbadora', { disponibilidade: 'em_uso', utilizador_em_posse: 'u9', posse: { id: 'u9', nome: 'Rui Costa' } }),
  ferramenta('3', 'Serra circular', { disponibilidade: 'indisponivel', motivo_indisponibilidade: 'em_reparacao', nota_indisponibilidade: 'Lâmina partida' }),
]

/** Instala as respostas simuladas. Qualquer pedido não previsto devolve uma lista vazia. */
export async function simularSupabase(page: Page, papel: Papel = 'utilizador'): Promise<void> {
  const perfil = {
    id: 'u1',
    nome: 'Ana Silva',
    email: 'ana@cimertex.pt',
    papel,
    ativo: true,
    criado_em: '2026-01-01T00:00:00Z',
    atualizado_em: '2026-01-01T00:00:00Z',
  }

  await page.route(`${URL_BASE}/**`, async (route) => {
    const pedido = route.request()
    const url = new URL(pedido.url())
    const json = (corpo: unknown, status = 200, cabecalhos: Record<string, string> = {}) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*', ...cabecalhos },
        body: JSON.stringify(corpo),
      })

    if (pedido.method() === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': '*',
        },
      })
    }

    if (url.pathname === '/auth/v1/token') {
      const dados = pedido.postDataJSON() as { email?: string; password?: string }
      if (dados.password === PALAVRA_PASSE_CORRETA) return json(sessao(perfil.id, dados.email ?? perfil.email))
      return json({ error: 'invalid_grant', error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400)
    }
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })

    if (url.pathname === '/rest/v1/perfis') {
      const queUm = (pedido.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      return json(queUm ? perfil : [perfil])
    }
    if (url.pathname === '/rest/v1/ferramentas') {
      const queUm = (pedido.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      const filtro = url.searchParams.get('id')
      if (!filtro) return json(FERRAMENTAS)
      const encontradas = FERRAMENTAS.filter((f) => f.id === filtro.replace('eq.', ''))
      return json(queUm ? (encontradas[0] ?? null) : encontradas)
    }
    if (url.pathname === '/rest/v1/categorias') return json([categoria])
    // Contagens (notificações por ler): o total vem no cabeçalho Content-Range
    if (url.pathname === '/rest/v1/notificacoes') return json([], 200, { 'content-range': '*/0' })
    return json([])
  })
}

/** Inicia sessão pelo formulário, como um utilizador. */
export async function iniciarSessao(page: Page): Promise<void> {
  await page.goto('/entrar')
  await page.getByLabel('Email').fill('ana@cimertex.pt')
  await page.getByLabel('Palavra-passe', { exact: true }).fill(PALAVRA_PASSE_CORRETA)
  await page.getByRole('button', { name: 'Entrar' }).click()
}
