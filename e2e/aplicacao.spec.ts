import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { iniciarSessao, simularSupabase } from './supabase-falso.ts'

test.describe('Sem sessão', () => {
  test.beforeEach(async ({ page }) => {
    await simularSupabase(page)
  })

  test('envia para o ecrã de entrada', async ({ page }) => {
    await page.goto('/ferramentas')
    await expect(page).toHaveURL(/\/entrar$/)
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  })

  test('já não existe registo público: /registar volta ao login', async ({ page }) => {
    await page.goto('/registar')
    await expect(page).toHaveURL(/\/entrar$/)
    await expect(page.getByRole('link', { name: /criar conta/i })).toHaveCount(0)
  })

  test('valida os campos antes de enviar', async ({ page }) => {
    await page.goto('/entrar')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByText('Indique a palavra-passe.')).toBeVisible()
    await expect(page).toHaveURL(/\/entrar$/)
  })

  test('mostra em português o erro de credenciais', async ({ page }) => {
    await page.goto('/entrar')
    await page.getByLabel('Email').fill('ana@cimertex.pt')
    await page.getByLabel('Palavra-passe', { exact: true }).fill('errada')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByRole('alert')).toHaveText('Email ou palavra-passe incorretos.')
  })

  test('o olho mostra e esconde a palavra-passe no login', async ({ page }) => {
    for (const rota of ['/entrar']) {
      await page.goto(rota)
      const campo = page.getByLabel('Palavra-passe', { exact: true })
      await campo.fill('segredo123')
      await expect(campo).toHaveAttribute('type', 'password')
      await page.getByRole('button', { name: 'Mostrar palavra-passe' }).first().click()
      await expect(campo).toHaveAttribute('type', 'text')
      await expect(campo).toHaveValue('segredo123')
      await page.getByRole('button', { name: 'Esconder palavra-passe' }).first().click()
      await expect(campo).toHaveAttribute('type', 'password')
    }
  })
})

test.describe('Utilizador com sessão', () => {
  test.beforeEach(async ({ page }) => {
    await simularSupabase(page, 'utilizador')
    await iniciarSessao(page)
  })

  test('vê o início com as ferramentas e o título do separador', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible()
    await expect(page.getByText('Bem-vindo, Ana Silva.')).toBeVisible()
    await expect(page.getByText('Rebarbadora').first()).toBeVisible()
    await expect(page).toHaveTitle('Início | Ferramentaria Cimertex')
  })

  test('a lista de ferramentas mostra estado e localização', async ({ page }) => {
    await page.goto('/ferramentas')
    await expect(page.getByText('Na posse de Rui Costa').first()).toBeVisible()
    await expect(page.getByText('Em reparação').first()).toBeVisible()
    await expect(page.getByText('Na ferramentaria: Armário 1').first()).toBeVisible()
    await expect(page).toHaveTitle('Ferramentas | Ferramentaria Cimertex')
  })

  test('não vê as áreas de gestão nem consegue abri-las', async ({ page, viewport }) => {
    test.skip((viewport?.width ?? 0) < 1024, 'o menu lateral só existe em ecrãs largos')
    const lateral = page.getByRole('navigation', { name: 'Navegação principal' })
    await expect(lateral.getByRole('link', { name: 'Ferramentas', exact: true })).toBeVisible()
    await expect(lateral.getByRole('link', { name: 'Auditoria' })).toHaveCount(0)
    await expect(lateral.getByRole('link', { name: 'Exportar dados' })).toHaveCount(0)
    await page.goto('/auditoria')
    await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible()
    await page.goto('/painel')
    await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible()
  })

  test('a ligação "Saltar para o conteúdo" leva ao conteúdo principal', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible()
    await page.keyboard.press('Tab')
    const saltar = page.getByRole('link', { name: 'Saltar para o conteúdo' })
    await expect(saltar).toBeFocused()
    await expect(saltar).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#conteudo$/)
  })

  test('avisa quando a ligação à internet falha', async ({ page, context }) => {
    await context.setOffline(true)
    await expect(page.getByRole('status').filter({ hasText: 'Sem ligação à internet' })).toBeVisible()
    await context.setOffline(false)
    await expect(page.getByRole('status').filter({ hasText: 'Sem ligação à internet' })).toHaveCount(0)
  })
})

test.describe('Responsável com sessão', () => {
  test('vê as áreas de gestão no menu', async ({ page, viewport }) => {
    test.skip((viewport?.width ?? 0) < 1024, 'o menu lateral só existe em ecrãs largos')
    await simularSupabase(page, 'responsavel')
    await iniciarSessao(page)
    const lateral = page.getByRole('navigation', { name: 'Navegação principal' })
    for (const nome of ['Dashboard', 'Auditoria', 'Exportar dados', 'A vencer e vencidos']) {
      await expect(lateral.getByRole('link', { name: nome })).toBeVisible()
    }
    await expect(lateral.getByRole('link', { name: 'Utilizadores' })).toHaveCount(0)
  })
})

test.describe('Telemóvel', () => {
  test.use({ viewport: { width: 390, height: 800 } })

  test('menu inferior e menu "Mais"', async ({ page }) => {
    await simularSupabase(page, 'utilizador')
    await iniciarSessao(page)
    const rapida = page.getByRole('navigation', { name: 'Navegação rápida' })
    await expect(rapida).toBeVisible()
    await rapida.getByRole('button', { name: 'Mais' }).click()
    await expect(page.getByRole('navigation', { name: 'Todas as áreas' }).getByRole('link', { name: 'Reservas' })).toBeVisible()
    await page.getByRole('button', { name: 'Fechar menu' }).click({ position: { x: 20, y: 20 } })
    await expect(page.getByRole('navigation', { name: 'Todas as áreas' })).toHaveCount(0)
  })

  test('sem deslocação horizontal na lista de ferramentas', async ({ page }) => {
    await simularSupabase(page, 'utilizador')
    await iniciarSessao(page)
    await page.goto('/ferramentas')
    await expect(page.getByText('Berbequim Bosch').filter({ visible: true }).first()).toBeVisible()
    const largura = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, janela: window.innerWidth }))
    expect(largura.doc).toBeLessThanOrEqual(largura.janela)
  })
})

test.describe('Telemóvel pequeno: diálogos', () => {
  test.use({ viewport: { width: 324, height: 622 } })

  test('o formulário de manutenção cabe no ecrã e deixa-se percorrer, com os botões sempre visíveis', async ({ page }) => {
    await simularSupabase(page, 'responsavel')
    await iniciarSessao(page)
    await page.goto('/ferramentas/1?separador=manutencao')
    await page.getByRole('button', { name: 'Registar manutenção' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Registar manutenção' })
    await expect(dialogo).toBeVisible()

    const caixa = await dialogo.boundingBox()
    expect(caixa!.y).toBeGreaterThanOrEqual(0)
    expect(caixa!.y + caixa!.height).toBeLessThanOrEqual(622)

    // Os botões ficam à vista sem percorrer, e o último campo alcança-se a percorrer o conteúdo
    await expect(dialogo.getByRole('button', { name: 'Registar', exact: true })).toBeInViewport()
    await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeInViewport()
    const notas = dialogo.getByLabel('Notas')
    await notas.scrollIntoViewIfNeeded()
    await expect(notas).toBeInViewport()
    await expect(dialogo.getByRole('button', { name: 'Registar', exact: true })).toBeInViewport()
  })
})

test.describe('Ajuda', () => {
  for (const [papel, vê, nãoVê] of [
    ['utilizador', 'Levantar uma ferramenta', 'Dashboard'],
    ['responsavel', 'Dashboard', 'Gerir utilizadores'],
    ['administrador', 'Gerir utilizadores', ''],
  ] as const) {
    test(`mostra só o que o ${papel} pode usar`, async ({ page }) => {
      await simularSupabase(page, papel)
      await iniciarSessao(page)
      await page.goto('/ajuda')
      await expect(page.getByRole('heading', { name: 'Ajuda', level: 1 })).toBeVisible()
      await expect(page.getByRole('heading', { name: vê, level: 3, exact: true })).toBeVisible()
      if (nãoVê) await expect(page.getByRole('heading', { name: nãoVê, level: 3, exact: true })).toHaveCount(0)
      await expect(page).toHaveTitle('Ajuda | Ferramentaria Cimertex')
    })
  }

  test('a pesquisa filtra os tópicos', async ({ page }) => {
    await simularSupabase(page, 'utilizador')
    await iniciarSessao(page)
    await page.goto('/ajuda')
    await page.getByLabel('Pesquisar na ajuda').fill('zzzz')
    await expect(page.getByText('Nada na ajuda corresponde')).toBeVisible()
    await page.getByLabel('Pesquisar na ajuda').fill('reserva')
    await expect(page.getByRole('heading', { name: 'Reservas', level: 3 })).toBeVisible()
  })
})
test('o manifesto e os ícones são servidos', async ({ request }) => {
  const manifesto = await (await request.get('/manifest.webmanifest')).json()
  expect(manifesto.lang).toBe('pt-PT')
  expect(manifesto.display).toBe('standalone')
  for (const icone of manifesto.icons as Array<{ src: string }>) {
    const r = await request.get(icone.src)
    expect(r.ok(), icone.src).toBe(true)
  }
  const purposes = (manifesto.icons as Array<{ purpose: string }>).map((i) => i.purpose)
  expect(purposes).toContain('maskable')
})

test.describe('Acessibilidade (axe)', () => {
  const etiquetas = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

  test('ecrã de entrada', async ({ page }) => {
    await simularSupabase(page)
    await page.goto('/entrar')
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
    const r = await new AxeBuilder({ page }).withTags(etiquetas).analyze()
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.length} | ${v.nodes[0]?.target.join(' ')}`)).toEqual([])
  })

  test('início e lista de ferramentas', async ({ page }) => {
    await simularSupabase(page, 'responsavel')
    await iniciarSessao(page)
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible()
    for (const rota of ['/', '/ferramentas']) {
      await page.goto(rota)
      await expect(page.getByText('Rebarbadora').first()).toBeVisible()
      const r = await new AxeBuilder({ page }).withTags(etiquetas).analyze()
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.length} | ${v.nodes[0]?.target.join(' ')}`), rota).toEqual([])
    }
  })
})
