import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Anexo } from '../../lib/database.types'
import { SeparadorAnexos } from './SeparadorAnexos'

const carregarFoto = vi.fn()
const remover = vi.fn()
const carregarLink = vi.fn()

function anexo(parcial: Partial<Anexo>): Anexo {
  return {
    id: 'a1',
    ferramenta_id: 'f1',
    tipo: 'foto',
    nome: 'frente.webp',
    descricao: null,
    bucket: 'fotos',
    caminho: 'f1/a.webp',
    caminho_miniatura: 'f1/a_mini.webp',
    mime: 'image/webp',
    tamanho_bytes: 150_000,
    largura: 1280,
    altura: 960,
    carregado_por: null,
    criado_em: '2026-12-10T10:00:00Z',
    ...parcial,
  }
}

const anexos: Anexo[] = [
  anexo({}),
  anexo({ id: 'a2', nome: 'lado.webp', caminho: 'f1/b.webp', caminho_miniatura: 'f1/b_mini.webp' }),
  anexo({
    id: 'a3',
    tipo: 'certificado',
    nome: 'calibracao.pdf',
    bucket: 'anexos',
    caminho: 'f1/c.pdf',
    caminho_miniatura: null,
    mime: 'application/pdf',
    tamanho_bytes: 250_000,
    largura: null,
    altura: null,
    descricao: 'Calibração 2026',
  }),
]

vi.mock('./api', () => ({
  useAnexos: () => ({ data: anexos, isPending: false, error: null }),
  useUrlsAssinadas: (_bucket: string, caminhos: string[]) => ({
    data: Object.fromEntries(caminhos.filter(Boolean).map((c) => [c, `https://exemplo/${c}`])),
  }),
  useCarregarFoto: () => ({ mutateAsync: carregarFoto, isPending: false }),
  useCarregarDocumento: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCarregarLink: () => ({ mutateAsync: carregarLink, isPending: false }),
  useRemoverAnexo: () => ({ mutate: remover, isPending: false }),
  useDefinirFotoPrincipal: () => ({ mutate: vi.fn(), isPending: false }),
}))

function montar(podeGerir: boolean) {
  render(<SeparadorAnexos ferramentaId="f1" nomeFerramenta="Berbequim" fotoPrincipal="f1/a.webp" podeGerir={podeGerir} />)
}

describe('SeparadorAnexos', () => {
  beforeEach(() => {
    carregarFoto.mockReset()
    remover.mockReset()
  })

  it('mostra fotos com miniatura, a principal e os documentos', () => {
    montar(false)
    expect(screen.getByAltText('frente.webp')).toHaveAttribute('src', 'https://exemplo/f1/a_mini.webp')
    expect(screen.getAllByText('Principal')).toHaveLength(1)
    expect(screen.getByText('calibracao.pdf')).toBeInTheDocument()
    expect(screen.getByText('Calibração 2026')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Abrir' })).toHaveAttribute('href', 'https://exemplo/f1/c.pdf')
  })

  it('o utilizador não pode carregar nem remover', () => {
    montar(false)
    expect(screen.queryByRole('button', { name: 'Adicionar fotografias' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remover' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Carregar documento' })).not.toBeInTheDocument()
  })

  it('carrega fotografias e mostra a redução de tamanho', async () => {
    carregarFoto.mockResolvedValue({ nome: 'x.jpg', tamanhoOriginal: 4_404_019, tamanhoFinal: 184_320 })
    montar(true)
    const ficheiro = new File(['x'], 'x.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText('Escolher fotografias'), ficheiro)
    expect(carregarFoto).toHaveBeenCalledWith(ficheiro)
    expect(await screen.findByText(/reduzido de 4,2 MB para 180 KB/)).toBeInTheDocument()
  })

  it('recusa ficheiros que não são imagens', async () => {
    montar(true)
    const ficheiro = new File(['x'], 'lista.pdf', { type: 'application/pdf' })
    await userEvent.upload(screen.getByLabelText('Escolher fotografias'), ficheiro, { applyAccept: false })
    expect(carregarFoto).not.toHaveBeenCalled()
    expect(await screen.findByText(/não é uma imagem/)).toBeInTheDocument()
  })

  it('pede confirmação antes de remover', async () => {
    montar(true)
    await userEvent.click(screen.getAllByRole('button', { name: 'Remover' })[0])
    const dialogo = screen.getByRole('dialog')
    expect(dialogo).toHaveTextContent('frente.webp')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Remover' }))
    expect(remover).toHaveBeenCalledWith(anexos[0], expect.any(Object))
  })

  it('adiciona uma fotografia por link', async () => {
    carregarLink.mockResolvedValue({ id: 'n1', nome: 'x.jpg' })
    montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar por link' }))
    const dialogo = screen.getByRole('dialog', { name: 'Adicionar fotografia por link' })
    await userEvent.type(within(dialogo).getByLabelText('Link da imagem'), 'javascript:alert(1)')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Adicionar' }))
    expect(within(dialogo).getByText(/http:\/\/ ou https:\/\//)).toBeInTheDocument()
    expect(carregarLink).not.toHaveBeenCalled()

    await userEvent.clear(within(dialogo).getByLabelText('Link da imagem'))
    await userEvent.type(within(dialogo).getByLabelText('Link da imagem'), 'https://exemplo.pt/x.jpg')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Adicionar' }))
    expect(carregarLink).toHaveBeenCalledWith({ endereco: 'https://exemplo.pt/x.jpg', tipo: 'foto' })
  })

  it('adiciona um documento por link', async () => {
    carregarLink.mockResolvedValue({ id: 'n2', nome: 'c.pdf' })
    montar(true)
    await userEvent.selectOptions(screen.getByLabelText('Origem'), 'link')
    await userEvent.type(screen.getByLabelText('Link do documento'), 'https://exemplo.pt/c.pdf')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar link' }))
    expect(carregarLink).toHaveBeenCalledWith({ endereco: 'https://exemplo.pt/c.pdf', tipo: 'certificado', descricao: '' })
  })})
