import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cameraDisponivel, mensagemErroCamara } from './camera'
import { LeitorCamera } from './LeitorCamera'

const zxing = vi.hoisted(() => ({
  callback: null as null | ((r: { getText: () => string } | undefined) => void),
  parar: vi.fn(),
  falha: null as unknown,
}))

vi.mock('@zxing/browser', () => ({
  BrowserMultiFormatReader: class {
    async decodeFromConstraints(_c: unknown, _v: unknown, cb: (r: { getText: () => string } | undefined) => void) {
      if (zxing.falha) throw zxing.falha
      zxing.callback = cb
      return { stop: zxing.parar }
    }
  },
}))

vi.mock('@zxing/library', () => ({
  BarcodeFormat: { QR_CODE: 1, CODE_128: 2, CODE_39: 3, EAN_13: 4, EAN_8: 5, UPC_A: 6, ITF: 7, DATA_MATRIX: 8 },
  DecodeHintType: { POSSIBLE_FORMATS: 2, TRY_HARDER: 3 },
}))

function ativarCamera(ativa: boolean) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: ativa ? { getUserMedia: vi.fn() } : undefined,
  })
}

describe('LeitorCamera', () => {
  beforeEach(() => {
    zxing.callback = null
    zxing.falha = null
    zxing.parar.mockReset()
    ativarCamera(true)
  })
  afterEach(() => ativarCamera(false))

  it('só arranca depois do toque e entrega o primeiro código lido', async () => {
    const aoLer = vi.fn()
    render(<LeitorCamera aoLer={aoLer} />)
    expect(zxing.callback).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Iniciar câmara' }))
    expect(await screen.findByRole('button', { name: 'Parar câmara' })).toBeInTheDocument()

    zxing.callback?.(undefined) // fotograma sem código
    expect(aoLer).not.toHaveBeenCalled()

    zxing.callback?.({ getText: () => 'FER-0001' })
    zxing.callback?.({ getText: () => 'FER-0002' }) // leitura repetida é ignorada
    expect(aoLer).toHaveBeenCalledTimes(1)
    expect(aoLer).toHaveBeenCalledWith('FER-0001')
    expect(zxing.parar).toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: 'Iniciar câmara' })).toBeInTheDocument()
  })

  it('para a câmara ao sair do ecrã', async () => {
    const { unmount } = render(<LeitorCamera aoLer={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar câmara' }))
    await screen.findByRole('button', { name: 'Parar câmara' })
    unmount()
    expect(zxing.parar).toHaveBeenCalled()
  })

  it('mostra uma mensagem em português quando a permissão é recusada', async () => {
    zxing.falha = { name: 'NotAllowedError' }
    render(<LeitorCamera aoLer={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar câmara' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('permissão para usar a câmara foi recusada'))
    expect(screen.getByRole('button', { name: 'Iniciar câmara' })).toBeInTheDocument()
  })

  it('sem suporte de câmara, indica a pesquisa manual', () => {
    ativarCamera(false)
    render(<LeitorCamera aoLer={vi.fn()} />)
    expect(screen.getByText(/Use a pesquisa manual/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Iniciar câmara' })).not.toBeInTheDocument()
  })
})

describe('camera', () => {
  it('traduz os erros de acesso à câmara', () => {
    expect(mensagemErroCamara({ name: 'NotAllowedError' })).toMatch(/recusada/)
    expect(mensagemErroCamara({ name: 'NotFoundError' })).toMatch(/nenhuma câmara/)
    expect(mensagemErroCamara({ name: 'NotReadableError' })).toMatch(/outra aplicação/)
    expect(mensagemErroCamara(new Error('x'))).toBe('Não foi possível iniciar a câmara.')
  })

  it('indica o motivo quando a câmara não está disponível', () => {
    ativarCamera(false)
    expect(cameraDisponivel().disponivel).toBe(false)
    expect(cameraDisponivel().motivo).toBeTruthy()
  })
})
